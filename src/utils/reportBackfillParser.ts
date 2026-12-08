/**
 * Reads a "تقرير متابعة الحصص والحضور لولي الأمر" PDF (the report this app generates)
 * and returns the lessons it contains, ready to be shown to the teacher for confirmation.
 *
 * The input is the plain text of the PDF, as extracted by pdf.js. It is deliberately
 * NOT parsed with an AI model: the report has a fixed layout, and a parser that keys on
 * ISO dates, clock times and positions is both exact and auditable.
 *
 * Why the parsing looks unusual in places: extracting Arabic from these PDFs scrambles
 * some words (إجمالي comes out اجمايل, الالتزام comes out اللزتام, حاضر comes out حارض).
 * So nothing here trusts an Arabic label. It keys on the ISO date, the clock time, a small
 * set of status words including their scrambled spellings, and the position of numbers.
 * Every number is then cross-checked against the report's own counters, and anything that
 * does not add up is flagged for review instead of being written.
 */

export type ParsedLessonStatus = 'present' | 'excused' | 'absent' | 'unknown';

export interface ParsedLesson {
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM in 24h, or null when the row had no readable time */
  time: string | null;
  status: ParsedLessonStatus;
  /** the duration as written in the report, for display only */
  durationAr: string | null;
  /** the subject/service column, best guess: the Latin-script run in the row, e.g. "English".
   *  The confirm list maps it to one of the teacher's groups by name. */
  serviceAr: string | null;
  /** the row's own text, so the Worker can match a group name that appears in it */
  rawAr: string;
}

export interface ParsedReport {
  /** YYYY-MM-DD the report was issued, for display only */
  issueDate: string | null;
  /** the student's name as printed in the header (used when the report creates the student) */
  studentName: string | null;
  gradeLevel: string | null;
  level: number | null;
  parent: { name: string; phone: string } | null;
  money: { due: number | null; paid: number | null; remaining: number | null };
  attendancePct: number | null;
  lessons: ParsedLesson[];
  counts: { present: number; excused: number; absent: number; unknown: number };
  checks: {
    sessionsMatch: boolean | null;
    absencesMatch: boolean | null;
    moneyConsistent: boolean | null;
    allTimesParsed: boolean;
  };
  needsReview: boolean;
  reviewNotesAr: string[];
}

const BIDI_CONTROLS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\u061c]/g;

function stripBidi(text: string): string {
  return text.replace(BIDI_CONTROLS, '');
}

/** Arabic normalisation that is safe for matching: no diacritics, no tatweel, unified letters. */
function normalizeArabic(text: string): string {
  return stripBidi(text)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/اا+/g, 'ا');
}

const AR_ORDINALS: Record<string, string> = { الاول: 'الأول', الثاني: 'الثاني', الثالث: 'الثالث' };
const AR_STAGES: Record<string, string> = { بتدائي: 'الابتدائي', عدادي: 'الإعدادي', ثانوي: 'الثانوي' };

const PRESENT_WORDS = ['حاضر', 'حارض'];
const EXCUSED_WORDS = ['معتذر', 'معفي'];
const ABSENT_WORDS = ['غايب', 'غائب'];

const DURATION_RE = /(نصف ساعه|ساعتان|ساعه ونصف|ساعه واحده|ساعات|حصتان|حصه ونصف|حصه واحده)/;

function statusOf(chunk: string): ParsedLessonStatus {
  if (PRESENT_WORDS.some((w) => chunk.includes(w))) return 'present';
  if (EXCUSED_WORDS.some((w) => chunk.includes(w))) return 'excused';
  if (ABSENT_WORDS.some((w) => chunk.includes(w))) return 'absent';
  return 'unknown';
}

/** The subject/service cell. The row text also contains the student's and teacher's names
 *  in Latin script, so those are dropped first; what is left is the subject, e.g. "English".
 *  An Arabic-only subject comes back null, and the row is then matched on its raw text. */
function serviceOf(chunk: string, stopWords: string[]): string | null {
  const runs = chunk.match(/[A-Za-z][A-Za-z0-9 .&'-]{1,40}/g) || [];
  const stop = new Set(
    stopWords
      .flatMap((w) => w.toLowerCase().split(/[^a-z]+/))
      .filter((w) => w.length > 2)
  );
  const candidates = runs
    .map((r) => r.replace(/\s+/g, ' ').trim())
    .filter((r) => {
      if (r.length < 3) return false;
      const words = r.toLowerCase().split(/[^a-z]+/).filter(Boolean);
      if (!words.length) return false;
      if (words.some((w) => stop.has(w))) return false;
      if (words.every((w) => w === 'classy' || w === 'page' || w === 'pdf')) return false;
      return true;
    });
  if (!candidates.length) return null;
  return candidates.sort((a, b) => b.length - a.length)[0];
}

/** The student's name, from the header block, ignoring the teacher and parent lines. */
function studentNameOf(text: string, parentName: string | null): string | null {
  const headerEnd = text.search(/الحصص\s*المنفذ/);
  const header = headerEnd > 0 ? text.slice(0, headerEnd) : text.slice(0, 2000);
  const parentFirst = parentName ? parentName.toLowerCase().split(/\s+/)[0] : '';
  for (const line of header.split(/\n+/)) {
    if (/المعلم|موجه|إلي/.test(line)) continue;
    const runs = line.match(/[A-Za-z][A-Za-z .'-]{2,40}/g) || [];
    for (const run of runs) {
      const clean = run.replace(/\s+/g, ' ').trim();
      const words = clean.split(' ').filter((w) => w.length > 1);
      if (words.length < 2) continue;
      if (parentFirst && clean.toLowerCase().includes(parentFirst)) continue;
      return clean;
    }
  }
  return null;
}

function timeOf(chunk: string): string | null {
  const m = chunk.match(/(\d{1,2}):(\d{2})\s*([صم])/);
  if (!m) return null;
  let hours = Number(m[1]);
  const minutes = m[2];
  const meridiem = m[3];
  if (meridiem === 'م' && hours < 12) hours += 12;
  if (meridiem === 'ص' && hours === 12) hours = 0;
  if (hours > 23) return null;
  return `${String(hours).padStart(2, '0')}:${minutes}`;
}

/** Reads the three money numbers on the summary strip, in the order they appear. */
function parseMoney(normalizedText: string): { due: number | null; paid: number | null; remaining: number | null } {
  const line = normalizedText.split('\n').find((l) => l.includes('الرصيد المتبقي'));
  if (!line) return { due: null, paid: null, remaining: null };
  const numbers = (line.match(/\d{1,7}/g) || []).map(Number);
  if (numbers.length < 3) return { due: null, paid: null, remaining: null };
  // Visual order in the RTL strip: remaining, paid, due.
  return { remaining: numbers[0], paid: numbers[1], due: numbers[2] };
}

/** The counter strip: labels on one line, their four values on the line below. */
function parseCounters(normalizedText: string): { sessions: number | null; absences: number | null; attendancePct: number | null } {
  const lines = normalizedText.split('\n');
  const labelIndex = lines.findIndex((l) => l.includes('الحصص المنفذه') || l.includes('الحصص المنفذة'));
  if (labelIndex < 0) return { sessions: null, absences: null, attendancePct: null };
  const valueLine = lines.slice(labelIndex + 1, labelIndex + 4).find((l) => /\d/.test(l)) || '';
  const numbers = (valueLine.match(/\d{1,3}%?/g) || []).map((n) => n.replace('%', ''));
  if (numbers.length < 4) return { sessions: null, absences: null, attendancePct: null };
  // Visual order: absences, attendance, sessions, percentage.
  return {
    absences: Number(numbers[0]),
    sessions: Number(numbers[2]),
    attendancePct: Number(numbers[3]),
  };
}

export function parseFollowUpReport(rawText: string): ParsedReport {
  const text = stripBidi(rawText);
  const normalized = normalizeArabic(rawText);

  // Alefs disappear in extraction (الإعدادي arrives as العدادي), so match the
  // consonant skeleton instead of the exact word.
  const gradeMatch = normalized.match(/الصف\s+(الاول|الثاني|الثالث)\s+(ال\S*(بتدائي|عدادي|ثانوي))/);
  const levelMatch = normalized.match(/المستوي\s*·?\s*(\d+)/);
  const parentMatch = text.match(/([A-Za-z][A-Za-z .]{2,40}?)\s*\((\+\d{8,15})\)/);

  const studentName = studentNameOf(text, parentMatch ? parentMatch[1].trim() : null);
  const money = parseMoney(normalized);
  const counters = parseCounters(normalized);
  const issueDateMatch = normalized.match(/تاريخ\s*\S*صدار\s*:?\s*(\d{4}-\d{2}-\d{2})/);
  const issueDate = issueDateMatch ? issueDateMatch[1] : null;

  // Walk the dates by position, not by splitting: the header's issue date has to be
  // dropped by its exact position, because a real lesson can fall on the same day.
  const dateMatches: Array<{ date: string; index: number }> = [];
  const dateRe = /\d{4}-\d{2}-\d{2}/g;
  let dm: RegExpExecArray | null;
  while ((dm = dateRe.exec(text)) !== null) {
    dateMatches.push({ date: dm[0], index: dm.index });
  }

  // Everything above the lesson-table header belongs to the header block, including
  // the issue date. The table label survives extraction intact, so it is the marker.
  const tableStart = text.search(/الحصص\s*المنفذ/);

  const lessons: ParsedLesson[] = [];

  for (let i = 0; i < dateMatches.length; i += 1) {
    const { date, index } = dateMatches[i];
    const end = i + 1 < dateMatches.length ? dateMatches[i + 1].index : text.length;
    const chunkRaw = text.slice(index + date.length, end);
    const chunk = normalizeArabic(chunkRaw);

    if (tableStart >= 0 && index < tableStart) continue;

    const durationMatch = chunk.match(DURATION_RE);
    lessons.push({
      date,
      time: timeOf(chunk),
      status: statusOf(chunk),
      durationAr: durationMatch ? durationMatch[1] : null,
      serviceAr: serviceOf(chunk, [studentName || '', parentMatch ? parentMatch[1] : '']),
      rawAr: chunkRaw.replace(/\s+/g, ' ').trim().slice(0, 240),
    });
  }

  const counts = {
    present: lessons.filter((l) => l.status === 'present').length,
    excused: lessons.filter((l) => l.status === 'excused').length,
    absent: lessons.filter((l) => l.status === 'absent').length,
    unknown: lessons.filter((l) => l.status === 'unknown').length,
  };

  const checks = {
    sessionsMatch: counters.sessions === null ? null : counters.sessions === lessons.length,
    absencesMatch: counters.absences === null ? null : counters.absences === counts.excused + counts.absent,
    moneyConsistent:
      money.due === null || money.paid === null || money.remaining === null
        ? null
        : money.due === money.paid + money.remaining,
    allTimesParsed: lessons.every((l) => l.time !== null),
  };

  const reviewNotesAr: string[] = [];
  if (lessons.length === 0) reviewNotesAr.push('مفيش حصص مقروءة في التقرير ده.');
  if (checks.sessionsMatch === false) reviewNotesAr.push(`عدد الحصص المقروءة (${lessons.length}) مش مطابق لعدد التقرير (${counters.sessions}).`);
  if (checks.absencesMatch === false) reviewNotesAr.push('عدد الغياب المقروء مش مطابق لعدد التقرير.');
  if (checks.moneyConsistent === false) reviewNotesAr.push('أرقام الفلوس مش متناسقة (المستحق ≠ المسدد + المتبقي).');
  if (!checks.allTimesParsed) reviewNotesAr.push('فيه حصص من غير وقت مقروء.');
  if (counts.unknown > 0) reviewNotesAr.push(`فيه ${counts.unknown} حصة حالة حضورها مش واضحة.`);

  return {
    issueDate,
    studentName,
    gradeLevel: gradeMatch ? `الصف ${AR_ORDINALS[gradeMatch[1]]} ${AR_STAGES[gradeMatch[3]]}` : null,
    level: levelMatch ? Number(levelMatch[1]) : null,
    parent: parentMatch ? { name: parentMatch[1].trim(), phone: parentMatch[2] } : null,
    money,
    attendancePct: counters.attendancePct,
    lessons,
    counts,
    checks,
    needsReview: reviewNotesAr.length > 0,
    reviewNotesAr,
  };
}
