import { applySyncOperations } from '../syncEngine';
import type { Env, IncomingSyncOperation } from '../types';

/**
 * Backfill: turn the confirmed list of lessons from an old report into rows on one student.
 *
 * Rules this file exists to enforce:
 *  - Dates come from the report, never from the timetable. Nothing here compares a lesson to
 *    scheduleDays, so a lesson on a day the student does not usually attend is recorded, not
 *    flagged.
 *  - The service comes from the report row and is matched to his groups by name. A row that
 *    matches nothing is reported, not guessed, and never blocks the rest of the save.
 *  - The student is either the one whose profile the screen was opened from, or exactly one
 *    student created from the confirmed report header. No name matching, so lessons can never
 *    land on a different student.
 *  - The student op goes first in the same batch.
 *  - Re-running the same report reuses the student the first run created and adds only the
 *    lessons that are missing.
 *  - No money: attendance is written with isCharged = false, and no payment, credit or invoice
 *    row is ever created here.
 */

export interface BackfillHeader {
  name: string;
  gradeLevel?: string | null;
  parentName?: string | null;
  parentPhone?: string | null;
}

export interface BackfillLesson {
  date: string; // YYYY-MM-DD as printed on the report
  time?: string | null; // HH:MM as printed on the report
  /** Lesson quantity for this row, derived by the app from the row's duration cell
   *  (2 hours = 2, 1.5 hours = 1.5). Absent means one lesson. */
  units?: number | null;
  status?: 'present' | 'excused' | 'absent' | 'unknown';
  serviceAr?: string | null; // the subject/service cell, e.g. "English"
  rawAr?: string | null; // the row's own text, so a group name inside it can match
}

export interface BackfillRequest {
  reportKey: string; // stable hash of the report text, so a re-run is recognisable
  studentId?: string | null; // the profile the screen was opened from, when there is one
  header: BackfillHeader; // used only when a student has to be created
  lessons: BackfillLesson[];
}

export interface BackfillRowPreview {
  date: string;
  time: string | null;
  status: string;
  serviceAr: string | null;
  groupName: string | null;
  matched: boolean;
  /** True when the row has no group: it is saved as a private session for the student. */
  isPrivate: boolean;
  /** Lesson quantity echoed back so the confirm list shows what will be saved. */
  units: number;
}

export interface BackfillPreview {
  studentId: string | null;
  studentCreatedBefore: boolean;
  possibleDuplicate: { id: string; name: string } | null;
  rows: BackfillRowPreview[];
  matchedCount: number;
  unmatchedCount: number;
  /** Rows whose date or time could not be read: the only rows that are never saved. */
  unreadableCount: number;
}

export interface BackfillResult {
  studentId: string;
  studentCreated: boolean;
  written: number;
  alreadyRecorded: number;
  skippedNoTime: number;
  unmatched: BackfillRowPreview[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const KEY_RE = /^[A-Za-z0-9_-]{8,64}$/;

/** The lesson quantity for one report row. The app derives it from the row's duration and
 *  sends it; when it is missing or unusable the row is one lesson, which is today's rule. */
function unitsOf(lesson: BackfillLesson): number {
  const raw = Number(lesson?.units);
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  return Math.round(raw * 100) / 100;
}

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

/** Arabic-safe name normalisation: no diacritics, unified letters, single spaces, lower case. */
function normalizeName(value: string): string {
  return String(value || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

interface GroupRow {
  id: string;
  name: string;
}

/** Match one report row to one of his groups. Ties are treated as no match, on purpose:
 *  a wrong group is worse than a row he has to look at. */
function matchGroup(groups: GroupRow[], lesson: BackfillLesson): { groupId: string | null; groupName: string | null } {
  const service = normalizeName(lesson.serviceAr || '');
  const raw = normalizeName(lesson.rawAr || '');
  let best: { id: string; name: string; score: number } | null = null;
  let ties = 0;
  for (const group of groups) {
    const name = normalizeName(group.name);
    if (!name) continue;
    let score = 0;
    if (service && service === name) score = 4;
    else if (service && service.length >= 4 && (service.includes(name) || name.includes(service))) score = 3;
    else if (raw && name.length >= 4 && raw.includes(name)) score = 2;
    if (!score) continue;
    if (!best || score > best.score) {
      best = { id: group.id, name: group.name, score };
      ties = 1;
    } else if (score === best.score) {
      ties += 1;
    }
  }
  if (!best || ties > 1) return { groupId: null, groupName: null };
  return { groupId: best.id, groupName: best.name };
}

async function loadGroups(env: Env, teacherId: string): Promise<GroupRow[]> {
  const res = await env.DB.prepare(
    `SELECT id, name FROM groups WHERE teacher_id = ? AND deleted = 0 ORDER BY name`
  )
    .bind(teacherId)
    .all();
  return ((res.results || []) as any[]).map((g) => ({ id: String(g.id), name: String(g.name) }));
}

/** Which student will these lessons land on? Given, reused, or created - never matched by name. */
async function resolveTargetStudent(
  env: Env,
  teacherId: string,
  req: BackfillRequest
): Promise<{ studentId: string | null; createdBefore: boolean; possibleDuplicate: { id: string; name: string } | null }> {
  const given = String(req.studentId || '').trim();
  if (given) {
    const owned: any = await env.DB.prepare(
      `SELECT id FROM students WHERE teacher_id = ? AND id = ? AND deleted = 0`
    )
      .bind(teacherId, given)
      .first();
    if (!owned) throw new Error('الطالب ده مش موجود عندك');
    return { studentId: given, createdBefore: false, possibleDuplicate: null };
  }

  const previous: any = await env.DB.prepare(
    `SELECT result_json FROM assistant_actions
      WHERE teacher_id = ? AND tool_name = 'backfill_report' AND status = 'applied' AND args_json LIKE ?
      ORDER BY created_at DESC LIMIT 1`
  )
    .bind(teacherId, `%"reportKey":"${String(req.reportKey || '').trim()}"%`)
    .first();
  if (previous && previous.result_json) {
    try {
      const parsed = JSON.parse(String(previous.result_json));
      if (parsed && parsed.studentId) {
        return { studentId: String(parsed.studentId), createdBefore: true, possibleDuplicate: null };
      }
    } catch {
      /* a damaged row just means the student gets created again */
    }
  }

  const name = String(req.header?.name || '').trim();
  if (!name) throw new Error('اسم الطالب مش موجود في التقرير');
  const parentPhone = String(req.header?.parentPhone || '').trim() || null;
  // Display only. It never changes what gets written, so nothing can be merged by accident.
  const twin: any = await env.DB.prepare(
    `SELECT id, name FROM students
      WHERE teacher_id = ? AND deleted = 0 AND name = ? AND (? IS NULL OR parent_phone = ?)
      LIMIT 1`
  )
    .bind(teacherId, name, parentPhone, parentPhone)
    .first();
  return {
    studentId: null,
    createdBefore: false,
    possibleDuplicate: twin && twin.id ? { id: String(twin.id), name: String(twin.name) } : null,
  };
}

function validate(req: BackfillRequest): void {
  if (!KEY_RE.test(String(req.reportKey || '').trim())) throw new Error('مفتاح التقرير مش صالح');
  const lessons = Array.isArray(req.lessons) ? req.lessons : [];
  if (!lessons.length) throw new Error('مفيش حصص في القائمة');
}

/** Read-only: what the confirm list shows before anything is written. */
export async function previewBackfill(env: Env, teacherId: string, req: BackfillRequest): Promise<BackfillPreview> {
  validate(req);
  const groups = await loadGroups(env, teacherId);
  const target = await resolveTargetStudent(env, teacherId, req);
  const rows: BackfillRowPreview[] = req.lessons.map((lesson) => {
    const match = matchGroup(groups, lesson);
    // A row with no group is not a failure: it is a private session for this student.
    // Only an unreadable date or time keeps a row out of the save.
    const readable = DATE_RE.test(String(lesson.date || '')) && TIME_RE.test(String(lesson.time || ''));
    return {
      date: String(lesson.date || ''),
      time: lesson.time ? String(lesson.time) : null,
      status: String(lesson.status || 'unknown'),
      serviceAr: lesson.serviceAr ? String(lesson.serviceAr) : null,
      groupName: match.groupName,
      matched: readable,
      isPrivate: !match.groupId,
      units: unitsOf(lesson),
    };
  });
  return {
    studentId: target.studentId,
    studentCreatedBefore: target.createdBefore,
    possibleDuplicate: target.possibleDuplicate,
    rows,
    matchedCount: rows.filter((r) => r.matched).length,
    unmatchedCount: rows.filter((r) => !r.matched).length,
    unreadableCount: rows.filter((r) => !r.matched).length,
  };
}

export async function applyBackfill(env: Env, teacherId: string, req: BackfillRequest): Promise<BackfillResult> {
  validate(req);
  const groups = await loadGroups(env, teacherId);
  const target = await resolveTargetStudent(env, teacherId, req);

  const now = new Date().toISOString();
  const ops: IncomingSyncOperation[] = [];
  let studentId = target.studentId || '';
  let studentCreated = false;

  if (!studentId) {
    studentId = newId('stu');
    studentCreated = true;
    ops.push({
      opId: newId('op'),
      entityType: 'student',
      entityId: studentId,
      opType: 'upsert',
      payload: {
        name: String(req.header?.name || '').trim(),
        gradeLevel: req.header?.gradeLevel || null,
        parentName: req.header?.parentName || null,
        parentPhone: String(req.header?.parentPhone || '').trim() || null,
        status: 'active',
        avatarColor: 'auto',
        revision: 1,
        createdAt: now,
        updatedAt: now,
      },
      clientTs: now,
    });
  }

  const unmatched: BackfillRowPreview[] = [];
  let alreadyRecorded = 0;
  let skippedNoTime = 0;

  for (const lesson of req.lessons) {
    const date = String(lesson.date || '');
    const time = String(lesson.time || '');
    const match = matchGroup(groups, lesson);
    const row: BackfillRowPreview = {
      date,
      time: time || null,
      status: String(lesson.status || 'unknown'),
      serviceAr: lesson.serviceAr ? String(lesson.serviceAr) : null,
      groupName: match.groupName,
      matched: DATE_RE.test(date) && TIME_RE.test(time),
      isPrivate: !match.groupId,
      units: unitsOf(lesson),
    };
    if (!row.matched) {
      // Left out of the save and shown to him, instead of guessed or used as a blocker.
      skippedNoTime += 1;
      unmatched.push(row);
      continue;
    }

    const existing: any = await env.DB.prepare(
      `SELECT id FROM sessions
        WHERE teacher_id = ? AND student_id = ? AND date = ? AND start_time = ? AND deleted = 0 LIMIT 1`
    )
      .bind(teacherId, studentId, date, time)
      .first();
    if (existing && existing.id) {
      alreadyRecorded += 1;
      continue;
    }

    const status =
      lesson.status === 'present' || lesson.status === 'excused' || lesson.status === 'absent'
        ? lesson.status
        : 'present';
    const sessionId = newId('ses');
    ops.push({
      opId: newId('op'),
      entityType: 'session',
      entityId: sessionId,
      opType: 'upsert',
      payload: {
        // '' is how the app itself stores a private session (src/utils/storage.ts).
        groupId: match.groupId || '',
        studentId,
        date,
        startTime: time,
        month: Number(date.slice(5, 7)),
        year: Number(date.slice(0, 4)),
        status: 'completed',
        sessionUnits: row.units,
        revision: 1,
        createdAt: now,
        updatedAt: now,
      },
      clientTs: now,
    });
    ops.push({
      opId: newId('op'),
      entityType: 'attendance',
      entityId: newId('att'),
      opType: 'upsert',
      payload: { sessionId, studentId, status, sessionUnits: row.units, isCharged: false, recordedAt: now, revision: 1 },
      clientTs: now,
    });
  }

  const written = ops.filter((op) => op.entityType === 'session').length;

  if (ops.length) {
    const result = await applySyncOperations(env.DB, teacherId, ops);
    if (result.rejectedOps.length) throw new Error(`التسجيل اترفض: ${result.rejectedOps[0].error}`);
  }

  await env.DB.prepare(
    `INSERT INTO assistant_actions
       (id, teacher_id, thread_id, tool_name, args_json, ops_json, summary_ar, status, result_json, created_at, applied_at)
     VALUES (?, ?, NULL, 'backfill_report', ?, ?, ?, 'applied', ?, ?, ?)`
  )
    .bind(
      newId('act'),
      teacherId,
      JSON.stringify({ reportKey: String(req.reportKey).trim(), lessonCount: req.lessons.length }),
      JSON.stringify(ops),
      `تسجيل ${written} حصة من تقرير قديم`,
      JSON.stringify({ reportKey: String(req.reportKey).trim(), studentId, written, alreadyRecorded }),
      now,
      now
    )
    .run();

  return { studentId, studentCreated, written, alreadyRecorded, skippedNoTime, unmatched };
}
