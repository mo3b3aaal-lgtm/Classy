import type { Enrollment, Student, VacationPeriod } from './types';
import { toLocalISODate } from './localDate';

export function normalizeLocalDateOnly(dateInput?: Date | string | null): string | undefined {
  if (dateInput === null || dateInput === undefined) return undefined;

  if (dateInput instanceof Date) {
    if (isNaN(dateInput.getTime())) return undefined;
    return toLocalISODate(dateInput);
  }

  if (typeof dateInput !== 'string') return undefined;
  const trimmed = dateInput.trim();
  if (!trimmed) return undefined;

  const exactMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (exactMatch) {
    const y = Number(exactMatch[1]);
    const m = Number(exactMatch[2]);
    const d = Number(exactMatch[3]);
    if (m < 1 || m > 12 || d < 1 || d > 31) return undefined;
    const cal = new Date(y, m - 1, d);
    if (cal.getFullYear() !== y || cal.getMonth() !== m - 1 || cal.getDate() !== d) {
      return undefined;
    }
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  const parsed = new Date(trimmed);
  if (isNaN(parsed.getTime())) return undefined;
  return toLocalISODate(parsed);
}

export interface EffectiveEnrollmentPeriod {
  startDate?: string;
  endDate?: string;
  vacationPeriods: VacationPeriod[];
}

/**
 * Resolves the effective operational period for an enrollment or direct student service.
 * If an Enrollment explicitly defines any period field (startDate, endDate, or vacationPeriods),
 * its scope is authoritative and isolated from other enrollments of the same student.
 * Otherwise, falls back to student-level defaults (preserving legacy and direct-schedule records).
 */
export function getEffectiveEnrollmentPeriod(
  enrollment?: Enrollment | null,
  student?: Student | null
): EffectiveEnrollmentPeriod {
  const hasEnrollmentScope =
    Boolean(enrollment) &&
    (enrollment!.startDate !== undefined ||
      enrollment!.endDate !== undefined ||
      enrollment!.vacationPeriods !== undefined);

  if (hasEnrollmentScope && enrollment) {
    return {
      startDate: normalizeLocalDateOnly(enrollment.startDate),
      endDate: normalizeLocalDateOnly(enrollment.endDate),
      vacationPeriods: Array.isArray(enrollment.vacationPeriods) ? enrollment.vacationPeriods : [],
    };
  }

  return {
    startDate: normalizeLocalDateOnly(student?.startDate),
    endDate: normalizeLocalDateOnly(student?.endDate),
    vacationPeriods: Array.isArray(student?.vacationPeriods) ? student!.vacationPeriods! : [],
  };
}

export interface EnrollmentDateActivityStatus {
  active: boolean;
  reason: 'active' | 'invalid_date' | 'archived_or_stopped' | 'before_start' | 'ended' | 'on_vacation';
  startDate?: string;
  endDate?: string;
  activeVacation?: VacationPeriod;
}

/**
 * Detailed pure evaluation of whether an enrollment/service is operational on a local calendar date.
 * - Start date is inclusive.
 * - End date is inclusive.
 * - Vacation startDate and endDate are BOTH inactive; resumes on vacation.endDate + 1 (if <= endDate).
 * - Honors archive/stopped/paused statuses.
 * - Legacy records without dates remain active.
 */
export function getEnrollmentDateStatus(
  enrollment: Enrollment | null | undefined,
  dateInput: Date | string,
  student?: Student | null
): EnrollmentDateActivityStatus {
  const targetDateStr = normalizeLocalDateOnly(dateInput);
  if (!targetDateStr) {
    return { active: false, reason: 'invalid_date' };
  }

  if (student && (student.status === 'archived' || student.status === 'inactive')) {
    return { active: false, reason: 'archived_or_stopped' };
  }

  if (enrollment && (enrollment.status === 'stopped' || enrollment.status === 'paused')) {
    return { active: false, reason: 'archived_or_stopped' };
  }

  const { startDate, endDate, vacationPeriods } = getEffectiveEnrollmentPeriod(enrollment, student);

  if (startDate && targetDateStr < startDate) {
    return { active: false, reason: 'before_start', startDate, endDate };
  }

  if (endDate && targetDateStr > endDate) {
    return { active: false, reason: 'ended', startDate, endDate };
  }

  for (const vp of vacationPeriods) {
    if (!vp) continue;
    const vStart = normalizeLocalDateOnly(vp.startDate);
    const vEnd = normalizeLocalDateOnly(vp.endDate);
    if (vStart && vEnd && vStart <= vEnd) {
      if (targetDateStr >= vStart && targetDateStr <= vEnd) {
        return {
          active: false,
          reason: 'on_vacation',
          startDate,
          endDate,
          activeVacation: vp,
        };
      }
    }
  }

  return { active: true, reason: 'active', startDate, endDate };
}

/**
 * Central pure boolean helper answering whether an enrollment/service is operational on a given local calendar date.
 */
export function isEnrollmentActiveOnDate(
  enrollment: Enrollment | null | undefined,
  dateInput: Date | string,
  student?: Student | null
): boolean {
  return getEnrollmentDateStatus(enrollment, dateInput, student).active;
}
