import type { MonthlyBillingLedgerItem } from '../types';

/**
 * How one billing month is named in a report a parent may read.
 *
 * A vacation month must never read as paid, unpaid or overdue: the parent has to
 * see that the student was on vacation, with the dates, so nobody thinks a
 * payment was missed. Everything else reads as its real payment state.
 */

/** "2027-02-10" -> "10/2" (day/month, the way the owner writes dates). */
export function formatDayMonth(dateStr?: string): string {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length < 3) return dateStr;
  const day = String(Number(parts[2]));
  const month = String(Number(parts[1]));
  return `${day}/${month}`;
}

/** The vacation ranges of a month as "من 1/1 لحد 2/2" (or "from 1/1 to 2/2"). */
export function formatVacationRanges(
  row: Pick<MonthlyBillingLedgerItem, 'vacationPeriods'>,
  isEn: boolean
): string {
  const ranges = row.vacationPeriods || [];
  if (ranges.length === 0) return '';
  return ranges
    .map((range) =>
      isEn
        ? `from ${formatDayMonth(range.startDate)} to ${formatDayMonth(range.endDate)}`
        : `من ${formatDayMonth(range.startDate)} لحد ${formatDayMonth(range.endDate)}`
    )
    .join(isEn ? ' and ' : ' و ');
}

/** The status label of one month, with the vacation dates when it is a vacation. */
export function monthStatusLabel(
  row: Pick<MonthlyBillingLedgerItem, 'status' | 'vacationPeriods' | 'isVacationMonth'>,
  isEn: boolean
): string {
  if (row.status === 'vacation' || row.isVacationMonth) {
    const ranges = formatVacationRanges(row, isEn);
    if (isEn) return ranges ? `Unpaid vacation ${ranges}` : 'Unpaid vacation';
    return ranges ? `إجازة غير مدفوعة ${ranges}` : 'إجازة غير مدفوعة';
  }
  switch (row.status) {
    case 'fully_paid':
      return isEn ? 'Paid' : 'مدفوع';
    case 'partially_paid':
      return isEn ? 'Partially paid' : 'مدفوع جزئياً';
    default:
      return isEn ? 'Unpaid' : 'غير مدفوع';
  }
}

/** True when the month has vacation days but is still billed, so the report adds a note. */
export function monthHasMixedVacation(
  row: Pick<MonthlyBillingLedgerItem, 'status' | 'vacationPeriods' | 'isVacationMonth'>
): boolean {
  return (
    row.status !== 'vacation' &&
    !row.isVacationMonth &&
    (row.vacationPeriods || []).length > 0
  );
}

/** One line describing a month, used by the exported report and the on-screen statement. */
export function describeMonth(
  row: Pick<
    MonthlyBillingLedgerItem,
    'month' | 'year' | 'totalRequired' | 'totalPaid' | 'remaining' | 'status' | 'vacationPeriods' | 'isVacationMonth'
  >,
  isEn: boolean,
  monthName: string
): {
  title: string;
  status: string;
  due: string;
  paid: string;
  remaining: string;
  tone: 'paid' | 'partial' | 'unpaid' | 'vacation';
} {
  const title = isEn ? `${monthName} ${row.year}` : `شهر ${monthName} ${row.year}`;
  const tone =
    row.status === 'vacation' || row.isVacationMonth
      ? 'vacation'
      : row.status === 'fully_paid'
      ? 'paid'
      : row.status === 'partially_paid'
      ? 'partial'
      : 'unpaid';
  return {
    title,
    status: monthStatusLabel(row, isEn),
    due: String(row.totalRequired),
    paid: String(row.totalPaid),
    remaining: String(row.remaining),
    tone,
  };
}
