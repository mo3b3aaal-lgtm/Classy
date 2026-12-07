/**
 * How a vacation is named in a report a parent may read.
 *
 * The report never turns a vacation into a payment status: it names the period
 * itself, with its dates, and leaves the money to the sessions actually taken.
 */

export interface VacationRange {
  startDate: string;
  endDate: string;
}

/** "2027-02-10" -> "10/2" (day/month, the way the owner writes dates). */
export function formatDayMonth(dateStr?: string): string {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length < 3) return dateStr;
  const day = String(Number(parts[2]));
  const month = String(Number(parts[1]));
  return `${day}/${month}`;
}

/** A vacation span as "من 1/1 لحد 2/2" (or "1/1 to 2/2" in English). */
export function formatVacationRange(range: VacationRange, isEn: boolean): string {
  const from = formatDayMonth(range.startDate);
  const to = formatDayMonth(range.endDate);
  return isEn ? `${from} to ${to}` : `من ${from} لحد ${to}`;
}

/** The one line a report adds for a vacation period. */
export function formatVacationPeriodLine(range: VacationRange, isEn: boolean): string {
  const span = formatVacationRange(range, isEn);
  return isEn ? `The student was on vacation from ${span}` : `كان الطالب في إجازة ${span}`;
}

/** Clip a vacation range to the reported period. Null when it falls entirely outside. */
export function clipVacationRange(
  range: VacationRange,
  startDate?: string,
  endDate?: string
): VacationRange | null {
  if (!range?.startDate || !range?.endDate) return null;
  const start = startDate && startDate > range.startDate ? startDate : range.startDate;
  const end = endDate && endDate < range.endDate ? endDate : range.endDate;
  if (start > end) return null;
  return { startDate: start, endDate: end };
}

/**
 * Every distinct vacation period a student carries, sorted by start date.
 * An enrollment without its own period inherits the student's, which is how the
 * rest of the app resolves the operational period.
 */
export function collectVacationRanges(
  enrollments: { vacationPeriods?: { startDate?: string; endDate?: string }[] }[],
  studentVacationPeriods?: { startDate?: string; endDate?: string }[]
): VacationRange[] {
  const seen = new Set<string>();
  const ranges: VacationRange[] = [];

  const add = (startDate?: string, endDate?: string) => {
    if (!startDate || !endDate) return;
    const key = `${startDate}|${endDate}`;
    if (seen.has(key)) return;
    seen.add(key);
    ranges.push({ startDate, endDate });
  };

  for (const enr of enrollments) {
    for (const vp of enr.vacationPeriods || []) add(vp?.startDate, vp?.endDate);
  }
  for (const vp of studentVacationPeriods || []) add(vp?.startDate, vp?.endDate);

  return ranges.sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0));
}
