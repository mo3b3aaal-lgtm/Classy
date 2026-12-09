import { applySyncOperations } from '../syncEngine';
import { lessonUnits, moneyOverview, studentBalance } from './billing';
import { bestMatches, lastTokenScore } from './names';
import type { Env } from '../types';

export interface ToolContext {
  env: Env;
  teacherId: string;
  today: string; // YYYY-MM-DD in Africa/Cairo
  /** Set when the assistant was opened from a student profile: that student is the default
   *  for every tool that takes a student, so no name matching is needed. */
  studentId?: string;
}

export interface ProposedOp {
  opId: string;
  entityType: string;
  entityId: string;
  opType: 'upsert' | 'delete';
  payload: any;
}

export interface ToolOutcome {
  data?: any;
  proposal?: { tool: string; summaryAr: string; ops: ProposedOp[] };
  error?: string;
}

const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

async function rows<T = any>(ctx: ToolContext, sql: string, params: any[] = []): Promise<T[]> {
  const res = await ctx.env.DB.prepare(sql).bind(...params).all();
  return (res.results || []) as T[];
}

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

function parseJson<T = any>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const TOOL_SPECS: Array<{ name: string; description: string; args: Record<string, string> }> = [
  { name: 'list_students', description: 'قائمة الطلاب', args: { search: 'نص للبحث في الاسم (اختياري)', status: 'active|archived (اختياري)' } },
  { name: 'get_student', description: 'تفاصيل طالب واحد', args: { studentId: 'المعرف أو جزء من الاسم' } },
  { name: 'list_groups', description: 'المجموعات ومواعيدها الأسبوعية', args: {} },
  { name: 'day_schedule', description: 'حصص يوم معين (قراءة فقط) — للسؤال عن حصص يوم أو تاريخ', args: { date: 'YYYY-MM-DD' } },
  { name: 'weekday_schedule', description: 'مين عنده حصص في يوم من الأسبوع ومين فاضي (قراءة فقط) — للسؤال زي "مين عنده حصص بكرة"', args: { weekday: '0-6 أو اسم اليوم' } },
  { name: 'find_free_slot', description: 'فاضي إيه في يوم معين من مواعيد المجموعات (قراءة فقط)', args: { weekday: '0-6 أو اسم اليوم' } },
  { name: 'money_overview', description: 'مين عليه فلوس متأخرة وإجمالي المتأخرات (قراءة فقط)', args: { month: 'YYYY-MM اختياري: مين مدفعش الشهر ده' } },
  { name: 'student_balance', description: 'رصيد طالب: المتأخر عليه وآخر مدفوعاته (قراءة فقط)', args: { studentId: 'المعرف أو جزء من الاسم' } },
  { name: 'grades', description: 'درجات وواجبات وسلوك طالب', args: { studentId: 'المعرف' } },
  { name: 'lesson_units', description: 'عدد الحصص الفعلي (الكمية) اللي اتحسبت لطالب أو لكل الطلاب في فترة — بيعتمد على sessionUnits بتاعة التطبيق، مش عدد الصفوف (قراءة فقط)', args: { studentId: 'المعرف أو اسم الطالب (اختياري)', from: 'YYYY-MM-DD (اختياري)', to: 'YYYY-MM-DD (اختياري)' } },
  { name: 'parent_facts', description: 'بيانات ولي أمر طالب لصياغة رسالة له: حضور الطالب، أيام حصصه، المتأخر عليه، آخر الدرجات (قراءة فقط)', args: { studentId: 'المعرف أو اسم الطالب' } },
  { name: 'propose_sessions', description: 'اقتراح تسجيل حصص — لما المعلم يطلب تسجيل أو إضافة حصة صراحةً بس، مش للسؤال عن الحصص', args: { groupId: 'المعرف', date: 'YYYY-MM-DD', startTime: 'HH:MM', weeks: 'عدد الأسابيع (اختياري)' } },
  { name: 'propose_private_session', description: 'اقتراح تسجيل حصة لطالب (حصة فردية) — لما المعلم يطلب تسجيل حصة صراحةً', args: { studentId: 'المعرف أو الاسم', date: 'YYYY-MM-DD', startTime: 'HH:MM' } },
  { name: 'propose_attendance', description: 'اقتراح تسجيل حضور — لما المعلم يطلب تسجيل الحضور صراحةً بس', args: { sessionId: 'المعرف', present: 'مصفوفة معرفات الطلاب الحاضرين', absent: 'مصفوفة الغائبين' } },
];

export function toolListForPrompt(): string {
  return TOOL_SPECS.map((t) => `- ${t.name}: ${t.description}${Object.keys(t.args).length ? ` (${Object.entries(t.args).map(([k, v]) => `${k}: ${v}`).join(', ')})` : ''}`).join('\n');
}

async function resolveStudent(ctx: ToolContext, raw: string) {
  const value = String(raw || '').trim();
  // Opened from a student profile: the student is given, so no name matching happens.
  if (!value && ctx.studentId) {
    const current = await rows(
      ctx,
      `SELECT id, name, status, grade_level, phone, parent_phone, data_json FROM students
        WHERE teacher_id = ? AND id = ? AND deleted = 0`,
      [ctx.teacherId, ctx.studentId]
    );
    if (current.length) return current[0];
  }
  if (!value) return null;
  const byId = await rows(ctx, `SELECT id, name, status, grade_level, phone, parent_phone, data_json FROM students WHERE teacher_id = ? AND id = ? AND deleted = 0`, [ctx.teacherId, value]);
  if (byId.length) return byId[0];
  const byName = await rows(ctx, `SELECT id, name, status, grade_level, phone, parent_phone, data_json FROM students WHERE teacher_id = ? AND deleted = 0 AND name LIKE ? ORDER BY name LIMIT 5`, [ctx.teacherId, `%${value}%`]);
  if (byName.length === 1) return byName[0];
  if (byName.length > 1) return { ambiguous: byName.map((s: any) => ({ id: s.id, name: s.name })) };

  // The teacher types names in Arabic while the app stores them in Latin, so fall
  // back to a consonant-skeleton comparison before giving up.
  const all = await rows(ctx, `SELECT id, name, status, grade_level, phone, parent_phone, data_json FROM students WHERE teacher_id = ? AND deleted = 0 AND status = 'active' ORDER BY name`, [ctx.teacherId]);
  const matches = bestMatches(value, all as any[]);
  if (matches.length === 1) return matches[0].item;
  if (matches.length > 1) {
    // Two close candidates: the one whose family name also matches is the person
    // the teacher meant, so a typed "محمود أسامة" does not turn into a question.
    const withFamily = matches
      .map((m) => ({ m, family: lastTokenScore(value, m.name) }))
      .sort((a, b) => b.family - a.family);
    if (withFamily[0].family >= 0.6 && withFamily[1].family < withFamily[0].family - 0.15) return withFamily[0].m.item;
    return { ambiguous: matches.slice(0, 8).map((m) => ({ id: (m.item as any).id, name: m.name })) };
  }
  return null;
}

// Weekday handling. The app stores days as canonical English keys ('saturday') and
// older rows still carry Arabic names, so both are accepted here.
const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_ALIASES: Record<string, number> = {
  sunday: 0, sun: 0, 'الأحد': 0, 'الاحد': 0, 'حد': 0,
  monday: 1, mon: 1, 'الاثنين': 1, 'الإثنين': 1, 'الاتنين': 1, 'اتنين': 1,
  tuesday: 2, tue: 2, 'الثلاثاء': 2, 'التلات': 2, 'التلاتاء': 2,
  wednesday: 3, wed: 3, 'الأربعاء': 3, 'الاربعاء': 3, 'الاربع': 3,
  thursday: 4, thu: 4, 'الخميس': 4, 'خميس': 4,
  friday: 5, fri: 5, 'الجمعة': 5, 'الجمعه': 5, 'جمعة': 5,
  saturday: 6, sat: 6, 'السبت': 6, 'سبت': 6,
};

function dayIndex(value: unknown): number | null {
  if (typeof value === 'number') return value >= 0 && value <= 6 ? value : null;
  const clean = String(value ?? '').trim().toLowerCase().replace(/[\u064B-\u0652]/g, '');
  if (!clean) return null;
  if (clean in DAY_ALIASES) return DAY_ALIASES[clean];
  for (const key of Object.keys(DAY_ALIASES)) {
    if (key.length > 3 && clean.includes(key)) return DAY_ALIASES[key];
  }
  return null;
}

/** Days recorded on a student (or group), normalised to 0 = Sunday ... 6 = Saturday. */
function daysOf(extra: any, field: 'scheduleDays' | 'privateDays'): number[] {
  const raw = Array.isArray(extra?.[field]) ? extra[field] : [];
  return raw.map((d: unknown) => dayIndex(d)).filter((d: number | null): d is number => d !== null);
}

/** The time(s) recorded for one weekday, however the row happens to store them. */
function timesForDay(extra: any, wanted: number): string | string[] | null {
  const map = extra?.scheduleTimes && typeof extra.scheduleTimes === 'object' ? extra.scheduleTimes : {};
  return map[DAY_KEYS[wanted]] ?? map[AR_DAYS[wanted]] ?? extra?.scheduleTime ?? null;
}

function nextDateFor(wanted: number, today: string): string {
  const base = new Date(`${today}T12:00:00Z`);
  const delta = (wanted - base.getUTCDay() + 7) % 7;
  return new Date(base.getTime() + delta * 86400000).toISOString().slice(0, 10);
}

export async function runTool(ctx: ToolContext, name: string, args: any): Promise<ToolOutcome> {
  try {
    switch (name) {
      case 'list_students': {
        const search = String(args?.search || '').trim();
        const status = String(args?.status || '').trim();
        let data = await rows(
          ctx,
          `SELECT id, name, status, grade_level, phone, parent_phone
             FROM students
            WHERE teacher_id = ? AND deleted = 0
              ${status ? 'AND status = ?' : ''}
              ${search ? 'AND name LIKE ?' : ''}
            ORDER BY name LIMIT 80`,
          [ctx.teacherId, ...(status ? [status] : []), ...(search ? [`%${search}%`] : [])]
        );
        if (search && !data.length) {
          // Arabic query against Latin names: match on the skeleton instead of LIKE.
          const all = await rows(
            ctx,
            `SELECT id, name, status, grade_level, phone, parent_phone FROM students
              WHERE teacher_id = ? AND deleted = 0 ${status ? 'AND status = ?' : ''} ORDER BY name LIMIT 200`,
            [ctx.teacherId, ...(status ? [status] : [])]
          );
          data = bestMatches(search, all as any[], 0.55, 0.12).slice(0, 12).map((m) => m.item);
        }
        return { data: { count: data.length, students: data } };
      }

      case 'get_student': {
        const student: any = await resolveStudent(ctx, args?.studentId || args?.name);
        if (!student) return { error: 'مفيش طالب بالاسم أو المعرف ده' };
        if (student.ambiguous) return { data: { needDisambiguation: student.ambiguous } };
        const enrollments = await rows(
          ctx,
          `SELECT e.id, e.group_id, e.service_type, e.status, e.custom_price, g.name AS group_name
             FROM enrollments e LEFT JOIN groups g ON g.teacher_id = e.teacher_id AND g.id = e.group_id
            WHERE e.teacher_id = ? AND e.student_id = ? AND e.deleted = 0`,
          [ctx.teacherId, student.id]
        );
        const att = await rows(
          ctx,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END) AS attended
             FROM attendance WHERE teacher_id = ? AND student_id = ? AND deleted = 0`,
          [ctx.teacherId, student.id]
        );
        return { data: { student, enrollments, attendance: att[0] || { total: 0, attended: 0 } } };
      }

      case 'list_groups': {
        const data = await rows(
          ctx,
          `SELECT id, name, subject, type, billing_type, default_price, data_json
             FROM groups WHERE teacher_id = ? AND deleted = 0 ORDER BY name`,
          [ctx.teacherId]
        );
        return {
          data: data.map((g: any) => {
            const extra = parseJson(g.data_json, {} as any);
            return {
              id: g.id,
              name: g.name,
              subject: g.subject,
              type: g.type,
              price: g.default_price,
              days: extra.scheduleDays || [],
              times: extra.scheduleTimes || (extra.scheduleTime ? { [extra.scheduleTime]: extra.scheduleTime } : {}),
            };
          }),
        };
      }

      case 'day_schedule': {
        const date = String(args?.date || ctx.today);
        const data = await rows(
          ctx,
          `SELECT s.id, s.date, s.start_time, s.status, s.group_id, g.name AS group_name,
                  (SELECT COUNT(*) FROM attendance a WHERE a.teacher_id = s.teacher_id AND a.session_id = s.id AND a.deleted = 0) AS marked
             FROM sessions s LEFT JOIN groups g ON g.teacher_id = s.teacher_id AND g.id = s.group_id
            WHERE s.teacher_id = ? AND s.date = ? AND s.deleted = 0
            ORDER BY s.start_time`,
          [ctx.teacherId, date]
        );
        return { data: { date, sessions: data } };
      }

      case 'weekday_schedule': {
        const wanted = dayIndex(args?.weekday) ?? new Date(`${ctx.today}T12:00:00Z`).getUTCDay();
        const dayName = AR_DAYS[wanted];

        const students = await rows(
          ctx,
          `SELECT id, name, data_json FROM students
            WHERE teacher_id = ? AND deleted = 0 AND status = 'active' ORDER BY name`,
          [ctx.teacherId]
        );
        const groups = await rows(
          ctx,
          `SELECT id, name, data_json FROM groups WHERE teacher_id = ? AND deleted = 0`,
          [ctx.teacherId]
        );
        const groupById = new Map<string, { name: string; days: number[] }>();
        for (const g of groups as any[]) {
          const extra = parseJson(g.data_json, {} as any);
          groupById.set(g.id, { name: g.name, days: daysOf(extra, 'scheduleDays') });
        }
        const enrollments = await rows(
          ctx,
          `SELECT student_id, group_id FROM enrollments WHERE teacher_id = ? AND deleted = 0`,
          [ctx.teacherId]
        );
        const groupsOf = new Map<string, string[]>();
        for (const e of enrollments as any[]) {
          const list = groupsOf.get(e.student_id) || [];
          list.push(e.group_id);
          groupsOf.set(e.student_id, list);
        }

        const onThatDay: any[] = [];
        const freeThatDay: any[] = [];
        const noTimetable: any[] = [];

        for (const s of students as any[]) {
          const extra = parseJson(s.data_json, {} as any);
          const ownDays = daysOf(extra, 'scheduleDays');
          const privateDays = daysOf(extra, 'privateDays');
          const myGroups = (groupsOf.get(s.id) || [])
            .map((id) => groupById.get(id))
            .filter((g): g is { name: string; days: number[] } => Boolean(g));
          const groupNames = myGroups.map((g) => g.name);

          // His timetable lives on the student and he keeps it current. A group's days
          // are only a fallback for a student who has none recorded.
          let basis: 'student' | 'group' = 'student';
          let days = ownDays;
          if (!days.length) {
            const fromGroups = Array.from(new Set(myGroups.flatMap((g) => g.days)));
            if (fromGroups.length) {
              days = fromGroups;
              basis = 'group';
            }
          }
          if (!days.length) {
            noTimetable.push({ studentId: s.id, name: s.name, groups: groupNames });
            continue;
          }

          const isPrivate = privateDays.includes(wanted);
          if (days.includes(wanted) || isPrivate) {
            onThatDay.push({
              studentId: s.id,
              name: s.name,
              groups: groupNames,
              time: timesForDay(extra, wanted),
              privateTime: isPrivate ? extra.privateTime ?? null : null,
              basis: isPrivate && !days.includes(wanted) ? 'private' : basis,
            });
          } else {
            freeThatDay.push({ studentId: s.id, name: s.name, groups: groupNames, basis });
          }
        }
        return { data: { weekday: dayName, onThatDay, freeThatDay, noTimetable } };
      }

      case 'find_free_slot': {
        const wanted = dayIndex(args?.weekday) ?? new Date(`${ctx.today}T12:00:00Z`).getUTCDay();
        const date = nextDateFor(wanted, ctx.today);
        const groups = await rows(
          ctx,
          `SELECT id, name, data_json FROM groups WHERE teacher_id = ? AND deleted = 0 ORDER BY name`,
          [ctx.teacherId]
        );
        const freeSlots: any[] = [];
        for (const g of groups as any[]) {
          const extra = parseJson(g.data_json, {} as any);
          if (!daysOf(extra, 'scheduleDays').includes(wanted)) continue;
          const raw = timesForDay(extra, wanted);
          const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
          const booked = await rows(
            ctx,
            `SELECT start_time FROM sessions WHERE teacher_id = ? AND group_id = ? AND date = ? AND deleted = 0`,
            [ctx.teacherId, g.id, date]
          );
          const taken = new Set((booked as any[]).map((b) => String(b.start_time || '').slice(0, 5)));
          for (const t of list) {
            if (!taken.has(String(t).slice(0, 5))) freeSlots.push({ groupId: g.id, group: g.name, date, time: t });
          }
        }
        return { data: { weekday: AR_DAYS[wanted], date, freeSlots } };
      }

      case 'money_overview': {
        const raw = String(args?.month || '').trim();
        let period: { year: number; month: number } | undefined;
        const m = /^(\d{4})-(\d{1,2})$/.exec(raw);
        if (m) period = { year: Number(m[1]), month: Number(m[2]) };
        const data = await moneyOverview(ctx.env, ctx.teacherId, ctx.today, period);
        return { data };
      }

      case 'student_balance': {
        const student: any = await resolveStudent(ctx, args?.studentId || args?.name);
        if (!student) return { error: 'مفيش طالب بالاسم ده' };
        if (student.ambiguous) return { data: { needDisambiguation: student.ambiguous } };
        const data = await studentBalance(ctx.env, ctx.teacherId, ctx.today, student.id, student.name);
        return { data };
      }

      case 'grades': {
        const student: any = await resolveStudent(ctx, args?.studentId || args?.name);
        if (!student) return { error: 'مفيش طالب بالاسم ده' };
        if (student.ambiguous) return { data: { needDisambiguation: student.ambiguous } };
        const assignments = await rows(
          ctx,
          `SELECT a.id, a.test_id, a.status, a.assigned_at, t.title
             FROM homework_assignments a LEFT JOIN homework_tests t ON t.teacher_id = a.teacher_id AND t.id = a.test_id
            WHERE a.teacher_id = ? AND a.student_id = ? AND a.deleted = 0
            ORDER BY a.assigned_at DESC LIMIT 20`,
          [ctx.teacherId, student.id]
        );
        const results = await rows(
          ctx,
          `SELECT r.assignment_id, SUM(r.points_scored) AS points,
                  SUM(CASE WHEN r.is_correct = 1 THEN 1 ELSE 0 END) AS correct, COUNT(*) AS total
             FROM homework_question_results r
            WHERE r.teacher_id = ? AND r.deleted = 0
              AND r.assignment_id IN (SELECT id FROM homework_assignments WHERE teacher_id = ? AND student_id = ? AND deleted = 0)
            GROUP BY r.assignment_id`,
          [ctx.teacherId, ctx.teacherId, student.id]
        );
        const behaviour = await rows(
          ctx,
          `SELECT category, SUM(points) AS points, COUNT(*) AS count FROM behavior_logs
            WHERE teacher_id = ? AND student_id = ? AND deleted = 0 GROUP BY category`,
          [ctx.teacherId, student.id]
        );
        return { data: { student: { id: student.id, name: student.name }, assignments, results, behaviour } };
      }

      case 'lesson_units': {
        let sid: string | null = null;
        const rawStudent = String(args?.studentId || args?.name || '').trim();
        if (rawStudent) {
          const st: any = await resolveStudent(ctx, rawStudent);
          if (!st) return { error: 'مفيش طالب بالاسم ده' };
          if (st.ambiguous) return { data: { needDisambiguation: st.ambiguous } };
          sid = String(st.id);
        }
        const monthStart = `${ctx.today.slice(0, 7)}-01`;
        const y = Number(ctx.today.slice(0, 4));
        const m = Number(ctx.today.slice(5, 7));
        const monthEnd = `${ctx.today.slice(0, 7)}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
        const isDate = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
        const from = isDate(args?.from) ? String(args.from) : monthStart;
        const to = isDate(args?.to) ? String(args.to) : monthEnd;
        const data = await lessonUnits(ctx.env, ctx.teacherId, from, to, sid);
        return { data };
      }

      case 'parent_facts': {
        const student: any = await resolveStudent(ctx, args?.studentId || args?.name);
        if (!student) return { error: 'مفيش طالب بالاسم ده' };
        if (student.ambiguous) return { data: { needDisambiguation: student.ambiguous } };
        const full = await rows(
          ctx,
          `SELECT id, name, data_json, parent_phone FROM students WHERE teacher_id = ? AND id = ? AND deleted = 0`,
          [ctx.teacherId, student.id]
        );
        const srow: any = full[0] || {};
        const extra = parseJson(srow.data_json, {} as any);
        const weekly = Array.from(new Set([...daysOf(extra, 'scheduleDays'), ...daysOf(extra, 'privateDays')]))
          .sort((a, b) => a - b)
          .map((d) => {
            const raw = timesForDay(extra, d);
            const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
            return { day: AR_DAYS[d], times: list.map((t) => String(t).slice(0, 5)) };
          });
        const att = await rows(
          ctx,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END) AS attended,
                  SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent,
                  SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) AS excused
             FROM attendance WHERE teacher_id = ? AND student_id = ? AND deleted = 0`,
          [ctx.teacherId, student.id]
        );
        const marks = await rows(
          ctx,
          `SELECT a.status, a.assigned_at, t.title FROM homework_assignments a
             LEFT JOIN homework_tests t ON t.teacher_id = a.teacher_id AND t.id = a.test_id
            WHERE a.teacher_id = ? AND a.student_id = ? AND a.deleted = 0
            ORDER BY a.assigned_at DESC LIMIT 3`,
          [ctx.teacherId, student.id]
        );
        const money = await studentBalance(ctx.env, ctx.teacherId, ctx.today, String(student.id), String(student.name || ''));
        const parentName = String(extra.parentName || '').trim() || null;
        const parentPhone = String(extra.parentPhone || srow.parent_phone || '').trim() || null;
        return {
          data: {
            student: { name: String(student.name || '') },
            parent: { name: parentName, phone: parentPhone },
            weekly,
            attendance: att[0] || { total: 0, attended: 0, absent: 0, excused: 0 },
            marks,
            outstanding: money.outstanding,
            hasOutstanding: money.hasOutstanding,
          },
        };
      }

      case 'propose_sessions': {
        const groupId = String(args?.groupId || '').trim();
        if (!groupId) return { error: 'حدد المجموعة' };
        const groupRows = await rows(ctx, `SELECT id, name, default_price FROM groups WHERE teacher_id = ? AND id = ? AND deleted = 0`, [ctx.teacherId, groupId]);
        if (!groupRows.length) return { error: 'المجموعة مش موجودة' };
        const group: any = groupRows[0];
        const date = String(args?.date || ctx.today);
        const startTime = String(args?.startTime || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'التاريخ لازم يكون YYYY-MM-DD' };
        if (!/^\d{2}:\d{2}$/.test(startTime)) return { error: 'الوقت لازم يكون HH:MM' };
        const weeks = Math.max(1, Math.min(12, Number(args?.weeks || 1)));
        const existing = await rows(
          ctx,
          `SELECT id FROM sessions WHERE teacher_id = ? AND group_id = ? AND date = ? AND start_time = ? AND deleted = 0`,
          [ctx.teacherId, groupId, date, startTime]
        );
        if (existing.length) return { error: 'فيه حصة بالفعل بنفس المجموعة والوقت والتاريخ' };
        const ops: ProposedOp[] = [];
        for (let w = 0; w < weeks; w += 1) {
          const d = new Date(`${date}T12:00:00Z`);
          d.setUTCDate(d.getUTCDate() + w * 7);
          const iso = d.toISOString().slice(0, 10);
          const id = newId('sess');
          ops.push({
            opId: newId('op'),
            entityType: 'session',
            entityId: id,
            opType: 'upsert',
            payload: {
              id,
              groupId,
              title: group.name,
              date: iso,
              dayName: AR_DAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()],
              month: Number(iso.slice(5, 7)),
              year: Number(iso.slice(0, 4)),
              startTime,
              status: 'scheduled',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          });
        }
        const summaryAr = weeks === 1
          ? `أسجل حصة "${group.name}" يوم ${date} الساعة ${startTime}؟`
          : `أسجل ${weeks} حصص لـ"${group.name}" بداية من ${date} الساعة ${startTime} كل أسبوع؟`;
        return { proposal: { tool: 'propose_sessions', summaryAr, ops } };
      }

      case 'propose_private_session': {
        const student: any = await resolveStudent(ctx, args?.studentId || args?.name);
        if (!student) return { error: 'مفيش طالب بالاسم ده' };
        if (student.ambiguous) return { data: { needDisambiguation: student.ambiguous } };
        const date = String(args?.date || ctx.today);
        const startTime = String(args?.startTime || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'التاريخ لازم يكون YYYY-MM-DD' };
        if (!/^\d{2}:\d{2}$/.test(startTime)) return { error: 'الوقت لازم يكون HH:MM' };
        const existing = await rows(
          ctx,
          `SELECT id FROM sessions WHERE teacher_id = ? AND student_id = ? AND date = ? AND start_time = ? AND deleted = 0`,
          [ctx.teacherId, student.id, date, startTime]
        );
        if (existing.length) return { error: 'فيه حصة للطالب ده بالفعل في نفس اليوم والوقت' };
        const enr = await rows(
          ctx,
          `SELECT id FROM enrollments WHERE teacher_id = ? AND student_id = ? AND deleted = 0 AND status != 'stopped' ORDER BY created_at LIMIT 1`,
          [ctx.teacherId, student.id]
        );
        const id = newId('sess');
        const ops: ProposedOp[] = [
          {
            opId: newId('op'),
            entityType: 'session',
            entityId: id,
            opType: 'upsert',
            payload: {
              id,
              groupId: '',
              enrollmentId: (enr[0] as any)?.id || '',
              studentId: student.id,
              title: student.name,
              date,
              dayName: AR_DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()],
              month: Number(date.slice(5, 7)),
              year: Number(date.slice(0, 4)),
              startTime,
              status: 'scheduled',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          },
        ];
        return {
          proposal: {
            tool: 'propose_private_session',
            summaryAr: `أسجل حصة لـ"${student.name}" يوم ${date} الساعة ${startTime}؟`,
            ops,
          },
        };
      }

      case 'propose_attendance': {
        const sessionId = String(args?.sessionId || '').trim();
        if (!sessionId) return { error: 'حدد الحصة' };
        const sessionRows = await rows(
          ctx,
          `SELECT s.id, s.group_id, s.date, g.name AS group_name FROM sessions s
             LEFT JOIN groups g ON g.teacher_id = s.teacher_id AND g.id = s.group_id
            WHERE s.teacher_id = ? AND s.id = ? AND s.deleted = 0`,
          [ctx.teacherId, sessionId]
        );
        if (!sessionRows.length) return { error: 'الحصة مش موجودة' };
        const session: any = sessionRows[0];
        const enrolled = await rows(
          ctx,
          `SELECT e.student_id FROM enrollments e
            WHERE e.teacher_id = ? AND e.group_id = ? AND e.deleted = 0 AND e.status = 'active'`,
          [ctx.teacherId, session.group_id]
        );
        const enrolledIds = new Set((enrolled as any[]).map((r) => r.student_id));
        const present = Array.isArray(args?.present) ? args.present.map(String) : [];
        const absent = Array.isArray(args?.absent) ? args.absent.map(String) : [];
        const ops: ProposedOp[] = [];
        for (const sid of [...present, ...absent]) {
          if (!enrolledIds.has(sid)) continue;
          const id = newId('att');
          ops.push({
            opId: newId('op'),
            entityType: 'attendance',
            entityId: id,
            opType: 'upsert',
            payload: {
              id,
              sessionId,
              studentId: sid,
              status: present.includes(sid) ? 'present' : 'absent',
              isCharged: present.includes(sid),
              recordedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          });
        }
        if (!ops.length) return { error: 'مفيش طلاب مطابقين للحضور في الحصة دي' };
        return {
          proposal: {
            tool: 'propose_attendance',
            summaryAr: `أسجل حضور ${present.length} حاضر و${absent.length} غايب في حصة "${session.group_name}" يوم ${session.date}؟`,
            ops,
          },
        };
      }

      default:
        return { error: `أداة غير معروفة: ${name}` };
    }
  } catch (err: any) {
    return { error: `فشل تنفيذ ${name}: ${String(err?.message || err).slice(0, 200)}` };
  }
}

/** Applies a stored proposal through the same path the phone uses, so sync picks it up. */
export async function applyProposal(env: Env, teacherId: string, ops: ProposedOp[]) {
  return applySyncOperations(env.DB, teacherId, ops as any, 0);
}
