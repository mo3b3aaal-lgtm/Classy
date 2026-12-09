/**
 * List answers are rendered here, in code, from the tool result.
 *
 * The model writes prose, never lists. Names are copied character for character from the
 * rows, times are normalised to HH:MM and sorted, and a list the data does not contain is
 * rendered as an explicit "nothing" sentence instead of the model's guess. If the model's
 * own sentence disagrees with the block, the block wins and the sentence is dropped.
 */

const clean = (v: any): string => String(v ?? '').trim();

const hhmm = (v: any): string | null => {
  const s = clean(v);
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (!(h >= 0 && h <= 23) || !(mi >= 0 && mi <= 59)) return null;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
};

const timesOf = (v: any): string[] => {
  if (Array.isArray(v)) return v.map(hhmm).filter(Boolean) as string[];
  const one = hhmm(v);
  return one ? [one] : [];
};

const joinAr = (items: string[]): string => items.filter(Boolean).join('، ');

export const MONEY_TOOLS = new Set(['money_overview', 'student_balance']);

/** Tools whose result is a list of facts, so the reply's list must come from here. */
export const LIST_TOOLS = new Set([
  'day_schedule',
  'weekday_schedule',
  'find_free_slot',
  'list_students',
  'get_student',
  'list_groups',
  'grades',
  'lesson_units',
]);

export function renderDisambiguation(data: any): string | null {
  if (!data || !Array.isArray(data.needDisambiguation)) return null;
  const names = data.needDisambiguation.map((x: any) => clean(x && x.name ? x.name : x)).filter(Boolean);
  return names.length ? `مش واضح تقصد مين: ${joinAr(names)}. قولي الاسم كامل.` : null;
}

function renderDaySchedule(data: any): string {
  const sessions = Array.isArray(data?.sessions) ? data.sessions : [];
  const date = clean(data?.date);
  if (!sessions.length) return `مفيش حصص مسجلة ${date ? `يوم ${date}` : 'في اليوم ده'}.`;
  const lines = sessions
    .map((s: any) => {
      const t = hhmm(s?.start_time);
      const label = clean(s?.group_name) || 'حصة خاصة';
      return { t, line: `${t || 'بدون ميعاد'} · ${label}` };
    })
    .sort((a: any, b: any) => String(a.t || '99:99').localeCompare(String(b.t || '99:99')))
    .map((x: any) => x.line);
  return lines.join('\n');
}

function renderWeekdaySchedule(data: any, wantFree: boolean): string {
  const weekday = clean(data?.weekday);
  const list = wantFree
    ? (Array.isArray(data?.freeThatDay) ? data.freeThatDay : [])
    : (Array.isArray(data?.onThatDay) ? data.onThatDay : []);
  if (!list.length) {
    return wantFree ? `مفيش حد فاضي يوم ${weekday}.` : `مفيش حد عنده حصص يوم ${weekday}.`;
  }
  if (wantFree) {
    return `فاضي يوم ${weekday}: ${joinAr(list.map((s: any) => clean(s?.name)).filter(Boolean))}`;
  }
  const rows = list
    .map((s: any) => {
      const name = clean(s?.name);
      const isPrivate = clean(s?.basis) === 'private';
      const times = isPrivate ? timesOf(s?.privateTime) : timesOf(s?.time);
      const t = times[0] || null;
      return { t, line: t ? `${name} ${t}` : `${name} (من غير ميعاد مسجل)` };
    })
    .sort((a: any, b: any) => {
      const at = String(a.t || '99:99');
      const bt = String(b.t || '99:99');
      return at === bt ? 0 : at.localeCompare(bt);
    })
    .map((x: any) => x.line);
  return `حصص يوم ${weekday}:\n${rows.join('\n')}`;
}

function renderFreeSlot(data: any): string {
  const slots = Array.isArray(data?.freeSlots) ? data.freeSlots : [];
  const weekday = clean(data?.weekday);
  const date = clean(data?.date);
  if (!slots.length) return `مفيش مواعيد فاضية يوم ${weekday} ${date}.`.replace(/\s+/g, ' ').trim();
  const rows = slots
    .map((s: any) => {
      const t = hhmm(s?.time);
      return { t, line: `${t || clean(s?.time)} · ${clean(s?.group) || 'مجموعة'}` };
    })
    .sort((a: any, b: any) => String(a.t || '99:99').localeCompare(String(b.t || '99:99')))
    .map((x: any) => x.line);
  return `فاضي يوم ${weekday} ${date}:\n${rows.join('\n')}`;
}

function renderStudents(data: any): string {
  const students = Array.isArray(data?.students) ? data.students : [];
  const count = Number(data?.count ?? students.length);
  if (!students.length) return 'مفيش طلاب مطابقين.';
  if (count > 12) return `عندك ${count} طالب.`;
  return joinAr(students.map((s: any) => clean(s?.name)).filter(Boolean));
}

function renderStudent(data: any): string {
  const name = clean(data?.student?.name);
  if (!name) return '';
  const total = Number(data?.attendance?.total ?? 0);
  const attended = Number(data?.attendance?.attended ?? 0);
  const services = (Array.isArray(data?.enrollments) ? data.enrollments : [])
    .map((e: any) => clean(e?.group_name) || clean(e?.service_type) || 'حصة خاصة')
    .filter(Boolean);
  const parts = [name];
  if (total > 0) parts.push(`حضور ${attended} من ${total}`);
  if (services.length) parts.push(joinAr(Array.from(new Set(services))));
  return parts.join(' · ');
}

function formatQty(units: number): string {
  const u = Math.round(Number(units || 0) * 100) / 100;
  if (u === 0.5) return 'نصف حصة';
  if (u === 1) return 'حصة واحدة';
  if (u === 1.5) return 'حصة ونصف';
  if (u === 2) return 'حصتان';
  if (u === 2.5) return 'حصتان ونصف';
  if (u === 3) return '3 حصص';
  if (u > 2 && u <= 10 && Number.isInteger(u)) return `${u} حصص`;
  return `${u} حصة`;
}

function renderLessonUnits(data: any): string {
  const students = Array.isArray(data?.students) ? data.students : [];
  const detail = Array.isArray(data?.detail) ? data.detail : [];
  const from = clean(data?.from);
  const to = clean(data?.to);
  const hourly = Number(data?.hourlyRows || 0);
  const note = hourly > 0 ? ` (${hourly} صف محسوب بالساعات، مش داخل في عدد الحصص)` : '';
  if (!students.length) return `مفيش حصص محسوبة من ${from} لـ ${to}.${note}`;
  if (students.length === 1) {
    const s: any = students[0];
    const lines = detail.slice(0, 10).map((d: any) => `${clean(d?.date)} ${clean(d?.time)} · ${formatQty(d?.units)}`);
    return `${clean(s?.name)}: ${formatQty(s?.units)} من ${from} لـ ${to}${note}${lines.length ? `\n${lines.join('\n')}` : ''}`;
  }
  const list = students.slice(0, 10).map((s: any) => `${clean(s?.name)} ${formatQty(s?.units)}`).join('\n');
  return `الحصص من ${from} لـ ${to}:\n${list}${note}`;
}

function renderGroups(data: any): string {
  const groups = Array.isArray(data) ? data : [];
  if (!groups.length) return 'مفيش مجموعات مسجلة.';
  return groups.map((g: any) => clean(g?.name)).filter(Boolean).join('، ');
}

function renderGrades(data: any): string {
  const name = clean(data?.student?.name);
  const assignments = Array.isArray(data?.assignments) ? data.assignments : [];
  const behaviour = Array.isArray(data?.behaviour) ? data.behaviour : [];
  if (!assignments.length && !behaviour.length) {
    return name ? `مفيش درجات ولا واجبات ولا سلوك مسجلين لـ ${name}.` : 'مفيش درجات مسجلة.';
  }
  const lines = assignments.slice(0, 10).map((a: any) => `${clean(a?.title) || 'واجب'} · ${clean(a?.status) || '—'}`);
  return lines.join('\n');
}

/** One plain-text block for one tool result, or null when this tool has no renderer. */
export function renderListBlock(tool: string, data: any, userText: string): string | null {
  const dis = renderDisambiguation(data);
  if (dis) return dis;
  if (!data) return null;
  const wantFree = /فاضي|فاضية|متاح|متاحة/.test(String(userText || ''));
  switch (tool) {
    case 'day_schedule':
      return renderDaySchedule(data);
    case 'weekday_schedule':
      return renderWeekdaySchedule(data, wantFree);
    case 'find_free_slot':
      return renderFreeSlot(data);
    case 'list_students':
      return renderStudents(data);
    case 'get_student':
      return renderStudent(data);
    case 'list_groups':
      return renderGroups(data);
    case 'grades':
      return renderGrades(data);
    case 'lesson_units':
      return renderLessonUnits(data);
    default:
      return null;
  }
}

export function renderMoneyBlock(tool: string, data: any): string | null {
  const dis = renderDisambiguation(data);
  if (dis) return dis;
  const fmt = (n: any) => String(Math.round(Number(n || 0) * 100) / 100);
  const d = data || {};
  if (tool === 'money_overview') {
    const owing = Array.isArray(d.owing) ? d.owing : [];
    const unpaid = Array.isArray(d.unpaidInPeriod) ? d.unpaidInPeriod : null;
    const list = (unpaid || owing).slice(0, 8).map((s: any) => `${clean(s?.name)} ${fmt(s?.amount)}`).join('، ');
    if (unpaid) {
      if (!unpaid.length) return `كل الطلاب دفعوا الشهر ${clean(d.period)}.`;
      return `في ${d.unpaidInPeriodCount} طالب مدفعوش الشهر ${clean(d.period)}. المتأخر عليهم: ${list}.`;
    }
    if (!owing.length) return 'مفيش فلوس متأخرة على أي طالب.';
    return `في ${d.owingCount} طالب عليهم فلوس متأخرة، الإجمالي ${fmt(d.totalOutstanding)} جنيه. أبرزهم: ${list}.`;
  }
  if (tool === 'student_balance') {
    const name = clean(d?.student?.name);
    if (!name) return 'مش لاقي بيانات فلوس للطالب ده.';
    return d.hasOutstanding && Number(d.outstanding) > 0
      ? `المتأخر على ${name}: ${fmt(d.outstanding)} جنيه.`
      : `مفيش متأخرات على ${name}.`;
  }
  return null;
}
