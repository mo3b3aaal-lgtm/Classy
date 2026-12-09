import type { Env } from '../../types';
import type { Attendance, Enrollment, Group, Payment, Session, Student } from './types';
import { evaluateStudentPaymentAlerts, getConsumedUnitsForAttendance } from './studentPaymentAlerts';

/**
 * Read-only money view for the assistant.
 *
 * Every figure here comes from the teacher's own rows, and the outstanding
 * amount is produced by the SAME engine the app uses for its payment badge
 * (src/utils/studentPaymentAlerts.ts, copied verbatim into ./). Nothing in this
 * module writes: it only SELECTs.
 */

export interface StudentMoney {
  studentId: string;
  name: string;
  outstanding: number;
  hasOutstanding: boolean;
  netBalance: number;
  sessionBalance: number | null;
  /** True when an active enrollment has no configured price, so a default was used. */
  assumedPrice: boolean;
}

interface Dataset {
  students: Student[];
  groups: Group[];
  enrollments: Enrollment[];
  sessions: Session[];
  attendance: Attendance[];
  payments: Payment[];
}

function parseRow<T>(row: any): T {
  let extra: any = {};
  if (row && row.data_json) {
    try {
      extra = JSON.parse(row.data_json);
    } catch {
      extra = {};
    }
  }
  return { ...extra, id: row.id ?? extra.id, name: row.name ?? extra.name } as T;
}

async function loadDataset(env: Env, teacherId: string): Promise<Dataset> {
  const run = async (sql: string): Promise<any[]> => {
    const res = await env.DB.prepare(sql).bind(teacherId).all();
    return (res.results || []) as any[];
  };
  const [students, groups, enrollments, sessions, attendance, payments] = await Promise.all([
    run(`SELECT id, name, data_json FROM students WHERE teacher_id = ? AND deleted = 0`),
    run(`SELECT id, name, data_json FROM groups WHERE teacher_id = ? AND deleted = 0`),
    run(`SELECT id, student_id, group_id, data_json FROM enrollments WHERE teacher_id = ? AND deleted = 0`),
    run(`SELECT id, data_json FROM sessions WHERE teacher_id = ? AND deleted = 0`),
    run(`SELECT id, session_id, student_id, data_json FROM attendance WHERE teacher_id = ? AND deleted = 0`),
    run(`SELECT id, student_id, data_json FROM payments WHERE teacher_id = ? AND deleted = 0`),
  ]);
  return {
    students: students.map((r) => parseRow<Student>(r)),
    groups: groups.map((r) => parseRow<Group>(r)),
    enrollments: enrollments.map((r) => parseRow<Enrollment>(r)),
    sessions: sessions.map((r) => parseRow<Session>(r)),
    attendance: attendance.map((r) => parseRow<Attendance>(r)),
    payments: payments.map((r) => parseRow<Payment>(r)),
  };
}

function hasConfiguredPrice(enr: Enrollment, group?: Group): boolean {
  const own = Number(enr.customPrice || 0);
  const grp = Number((group as any)?.defaultPrice || 0);
  return own > 0 || grp > 0;
}

export async function computeStudentMoney(
  env: Env,
  teacherId: string,
  todayIso: string
): Promise<StudentMoney[]> {
  const ds = await loadDataset(env, teacherId);
  const alerts = evaluateStudentPaymentAlerts({
    students: ds.students,
    groups: ds.groups,
    enrollments: ds.enrollments,
    sessions: ds.sessions,
    allAttendance: ds.attendance,
    payments: ds.payments,
    referenceDateStr: todayIso,
  });
  const groupsById = new Map<string, Group>();
  for (const g of ds.groups) groupsById.set(g.id, g);

  const out: StudentMoney[] = [];
  for (const student of ds.students) {
    const info = alerts.get(student.id);
    if (!info) continue;
    const activeEnrollments = ds.enrollments.filter(
      (e) => e.studentId === student.id && e.status !== 'stopped'
    );
    const assumedPrice = activeEnrollments.some(
      (e) => !hasConfiguredPrice(e, e.groupId ? groupsById.get(e.groupId) : undefined)
    );
    out.push({
      studentId: student.id,
      name: String(student.name || ''),
      outstanding: Math.round((info.outstandingAmount || 0) * 100) / 100,
      hasOutstanding: Boolean(info.hasOutstandingPayment),
      netBalance: Math.round((info.netBalance || 0) * 100) / 100,
      sessionBalance:
        typeof info.lowSessionRemaining === 'number' ? Math.round(info.lowSessionRemaining * 100) / 100 : null,
      assumedPrice,
    });
  }
  return out;
}

export async function moneyOverview(
  env: Env,
  teacherId: string,
  todayIso: string,
  period?: { year: number; month: number }
) {
  const all = await computeStudentMoney(env, teacherId, todayIso);
  const owing = all
    .filter((s) => s.hasOutstanding && s.outstanding > 0)
    .sort((a, b) => b.outstanding - a.outstanding);
  const total = owing.reduce((sum, s) => sum + s.outstanding, 0);
  let unpaidInPeriod: Array<{ name: string; studentId: string; amount: number }> | null = null;
  if (period) {
    const paidRows = ((await env.DB.prepare(
      `SELECT DISTINCT student_id FROM payments
        WHERE teacher_id = ? AND deleted = 0 AND year = ? AND month = ?`
    ).bind(teacherId, period.year, period.month).all()).results || []) as any[];
    const paidIds = new Set(paidRows.map((r) => String(r.student_id)));
    unpaidInPeriod = all
      .filter((s) => !paidIds.has(s.studentId))
      .map((s) => ({ name: s.name, studentId: s.studentId, amount: s.outstanding }))
      .sort((a, b) => b.amount - a.amount);
  }
  return {
    period: period ? `${period.year}-${String(period.month).padStart(2, '0')}` : null,
    unpaidInPeriod: unpaidInPeriod ? unpaidInPeriod.slice(0, 25) : null,
    unpaidInPeriodCount: unpaidInPeriod ? unpaidInPeriod.length : null,
    totalOutstanding: Math.round(total * 100) / 100,
    owingCount: owing.length,
    owing: owing.map((s) => ({ name: s.name, studentId: s.studentId, amount: s.outstanding })),
    studentsChecked: all.length,
    studentsWithNoDue: all.length - owing.length,
    assumedPrices: owing.filter((s) => s.assumedPrice).map((s) => s.name),
  };
}

export async function studentBalance(
  env: Env,
  teacherId: string,
  todayIso: string,
  studentId: string,
  studentName: string
) {
  const all = await computeStudentMoney(env, teacherId, todayIso);
  const mine = all.find((s) => s.studentId === studentId);
  const ds = await loadDataset(env, teacherId);
  const groupsById = new Map<string, Group>();
  for (const g of ds.groups) groupsById.set(g.id, g);
  const enrollments = ds.enrollments
    .filter((e) => e.studentId === studentId && e.status !== 'stopped')
    .map((e) => ({
      mode: String(e.billingMode || e.billingType || 'monthly'),
      service: String(e.serviceType || 'group'),
      price: Number(e.customPrice || (e.groupId ? (groupsById.get(e.groupId) as any)?.defaultPrice : 0) || 0),
      priceConfigured: hasConfiguredPrice(e, e.groupId ? groupsById.get(e.groupId) : undefined),
    }));
  const payments = ds.payments
    .filter((p) => p.studentId === studentId)
    .sort((a, b) => String((b as any).date || '').localeCompare(String((a as any).date || '')))
    .slice(0, 5)
    .map((p) => ({ amount: Number((p as any).amount || 0), date: String((p as any).date || ''), type: String((p as any).paymentType || '') }));
  return {
    student: { id: studentId, name: studentName },
    outstanding: mine?.outstanding ?? 0,
    hasOutstanding: Boolean(mine?.hasOutstanding),
    netBalance: mine?.netBalance ?? 0,
    sessionBalance: mine?.sessionBalance ?? null,
    assumedPrice: Boolean(mine?.assumedPrice),
    enrollments,
    recentPayments: payments,
  };
}

export interface LessonUnitRow {
  date: string;
  time: string;
  studentId: string;
  studentName: string;
  units: number;
}

/**
 * How many LESSONS a period was worth, not how many rows it has.
 *
 * Uses the app's own quantity rule (getConsumedUnitsForAttendance, the same rule as
 * src/utils/storage.ts getSessionLessonQuantity) and the same exclusion the app makes in
 * calculateAttendanceLessonUnits: an hourly row is measured in hours, so it never counts
 * as a lesson unit. Read only.
 */
export async function lessonUnits(
  env: Env,
  teacherId: string,
  from: string,
  to: string,
  studentId?: string | null
) {
  const ds = await loadDataset(env, teacherId);
  const sessionsById = new Map<string, Session>();
  for (const s of ds.sessions) sessionsById.set(s.id, s);
  const names = new Map<string, string>();
  for (const s of ds.students) names.set(s.id, String(s.name || ''));

  const detail: LessonUnitRow[] = [];
  const perStudent = new Map<string, { studentId: string; name: string; units: number; rows: number; hourlyRows: number }>();

  for (const att of ds.attendance) {
    const sess: any = sessionsById.get(att.sessionId);
    if (!sess) continue;
    const date = String(sess.date || '');
    if (!date || date < from || date > to) continue;
    if (studentId && att.studentId !== studentId) continue;
    const rec =
      perStudent.get(att.studentId) ||
      { studentId: att.studentId, name: names.get(att.studentId) || '', units: 0, rows: 0, hourlyRows: 0 };
    rec.rows += 1;
    const hourly = sess.isHourly === true || (att.hours !== undefined && att.hours !== null && Number(att.hours) > 0);
    if (hourly) {
      rec.hourlyRows += 1;
    } else {
      const units = getConsumedUnitsForAttendance(att as any, sess);
      rec.units = Math.round((rec.units + units) * 100) / 100;
      detail.push({
        date,
        time: String(sess.startTime || '').slice(0, 5),
        studentId: att.studentId,
        studentName: rec.name,
        units,
      });
    }
    perStudent.set(att.studentId, rec);
  }

  const students = Array.from(perStudent.values()).sort((a, b) => b.units - a.units);
  detail.sort((a, b) => (a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date)));
  return {
    from,
    to,
    totalUnits: Math.round(students.reduce((sum, s) => sum + s.units, 0) * 100) / 100,
    students,
    hourlyRows: students.reduce((n, s) => n + s.hourlyRows, 0),
    detail: detail.slice(0, 25),
  };
}
