import {
  Enrollment,
  Group,
  PrivateLesson,
  Session,
  Student,
  StudentReminder,
} from '../types';
import { getLocalDateParts, parseLocalTimeToStandard } from './localDate';
import {
  formatTimeDisplay,
  getLocalizedWeekdayName,
  getTimesForDayInEnrollment,
  getTimesForDayInGroup,
  isEnrollmentActiveOnDate,
  normalizeScheduleDays,
  normalizeScheduleTimes,
} from './schedule';

export const CAIRO_TIMEZONE = 'Africa/Cairo';
const DEFAULT_LOOKAHEAD_DAYS = 60;

export interface ResolvedUpcomingLesson {
  dateStr: string; // YYYY-MM-DD in Africa/Cairo
  timeStr: string; // normalized 24h HH:MM
  sortMinutes: number;
  isPrivate: boolean;
  groupId?: string;
  groupName?: string;
  enrollmentId?: string;
  subject?: string;
  location?: string;
  sessionId?: string;
  triggerDate: Date;
  triggerAtIso: string;
}

export type ResolvedReminderDisplayStatus = 'pending' | 'overdue' | 'completed';

export interface ResolvedStudentReminder {
  reminder: StudentReminder;
  displayStatus: ResolvedReminderDisplayStatus;
  triggerDate: Date | null;
  triggerAtIso: string | null;
  targetDateStr: string | null;
  targetTimeStr: string | null;
  resolvedLesson: ResolvedUpcomingLesson | null;
  missingLesson: boolean;
}

/**
 * Extracts wall-clock date/time parts in Africa/Cairo timezone.
 */
export function getCairoDateTimeParts(dateInput: Date | number | string = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dateStr: string;
  timeStr: string;
} {
  let d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) {
    d = new Date();
  }
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: CAIRO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(d);
  let year = d.getUTCFullYear();
  let month = d.getUTCMonth() + 1;
  let day = d.getUTCDate();
  let hour = 0;
  let minute = 0;
  let second = 0;
  for (const p of parts) {
    if (p.type === 'year') year = parseInt(p.value, 10);
    if (p.type === 'month') month = parseInt(p.value, 10);
    if (p.type === 'day') day = parseInt(p.value, 10);
    if (p.type === 'hour') hour = parseInt(p.value, 10) % 24;
    if (p.type === 'minute') minute = parseInt(p.value, 10);
    if (p.type === 'second') second = parseInt(p.value, 10);
  }
  const dateStr = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const timeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { year, month, day, hour, minute, second, dateStr, timeStr };
}

/**
 * Converts a YYYY-MM-DD + HH:MM wall-clock timestamp in Africa/Cairo to an exact UTC Date,
 * accounting accurately for Egypt DST / standard UTC+2 / UTC+3 transitions regardless of host timezone.
 */
export function cairoDateTimeToDate(dateStr?: string | null, timeStr?: string | null): Date | null {
  if (!dateStr) return null;
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!dateMatch) return null;
  const year = parseInt(dateMatch[1], 10);
  const month = parseInt(dateMatch[2], 10);
  const day = parseInt(dateMatch[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const { normalizedTime } = parseLocalTimeToStandard(timeStr || '09:00');
  const [hhStr, mmStr] = normalizedTime.split(':');
  const hour = parseInt(hhStr, 10);
  const minute = parseInt(mmStr, 10);

  const desiredWallMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  // Start near Cairo standard UTC+2
  let guessMs = desiredWallMs - 2 * 60 * 60 * 1000;

  for (let i = 0; i < 3; i++) {
    const cairoParts = getCairoDateTimeParts(guessMs);
    const actualWallMs = Date.UTC(
      cairoParts.year,
      cairoParts.month - 1,
      cairoParts.day,
      cairoParts.hour,
      cairoParts.minute,
      cairoParts.second,
      0
    );
    const delta = desiredWallMs - actualWallMs;
    if (delta === 0) break;
    guessMs += delta;
  }

  const result = new Date(guessMs);
  return isNaN(result.getTime()) ? null : result;
}

/**
 * Adds `days` calendar days to a YYYY-MM-DD date string safely.
 */
function addDaysToDateStr(dateStr: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return dateStr;
  const utc = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  const y = utc.getUTCFullYear();
  const mo = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

export function formatCairoDateTimeLabel(
  dateStr?: string | null,
  timeStr?: string | null,
  isEn = false
): string {
  if (!dateStr) return '';
  const parts = getLocalDateParts(dateStr, CAIRO_TIMEZONE);
  const dayName = getLocalizedWeekdayName(parts.canonicalWeekday, !isEn);
  const formattedTime = timeStr ? formatTimeDisplay(timeStr, !isEn) : '';
  return formattedTime ? `${dayName} · ${dateStr} · ${formattedTime}` : `${dayName} · ${dateStr}`;
}

/**
 * Finds the next actual upcoming lesson belonging STRICTLY to `student`
 * (either private or a group actively enrolled by `student`), checking explicit
 * scheduled sessions and recurring schedule slots across a 60-day Cairo horizon.
 *
 * Guarantees:
 * - Never includes other students' private lessons or un-enrolled groups.
 * - Excludes cancelled or completed explicit sessions (and suppresses matching recurring slots).
 * - Respects enrollment operational period (startDate, endDate, vacationPeriods, status).
 * - Never creates fake lessons or mutates data.
 */
export function findNextUpcomingLessonForStudent(params: {
  student: Student | null | undefined;
  groups: Group[];
  enrollments: Enrollment[];
  sessions: Session[];
  privateLessons?: PrivateLesson[];
  now?: Date;
  lookaheadDays?: number;
}): ResolvedUpcomingLesson | null {
  const {
    student,
    groups,
    enrollments,
    sessions,
    privateLessons = [],
    now = new Date(),
    lookaheadDays = DEFAULT_LOOKAHEAD_DAYS,
  } = params;

  if (!student || student.status === 'archived' || student.status === 'inactive') {
    return null;
  }

  const nowMs = now.getTime();
  const cairoNow = getCairoDateTimeParts(now);
  const todayStr = cairoNow.dateStr;
  const horizonEndStr = addDaysToDateStr(todayStr, lookaheadDays);

  const groupsById = new Map<string, Group>();
  for (const g of groups) {
    if (g?.id) groupsById.set(g.id, g);
  }

  // Only non-stopped enrollments owned strictly by THIS student
  const studentEnrollments = enrollments.filter(
    (e) => e.studentId === student.id && e.status !== 'stopped'
  );
  const groupEnrollmentsByGroupId = new Map<string, Enrollment>();
  const activePrivateEnrollments: Enrollment[] = [];

  for (const enr of studentEnrollments) {
    if (enr.serviceType !== 'private' && enr.groupId) {
      const grp = groupsById.get(enr.groupId);
      if (grp && grp.type !== 'private') {
        groupEnrollmentsByGroupId.set(enr.groupId, enr);
      }
    } else {
      activePrivateEnrollments.push(enr);
    }
  }

  // Track explicit cancelled/completed sessions relevant to this student or their enrolled groups
  // so recurring slots at the exact cancelled/completed date+time are never surfaced as upcoming.
  const suppressedSlotKeys = new Set<string>(); // `${dateStr}::${groupOrPrivKey}::${normalizedTime}`
  const suppressedDateGroupKeys = new Set<string>(); // `${dateStr}::${groupOrPrivKey}` when time wasn't recorded

  const candidates: ResolvedUpcomingLesson[] = [];

  for (const sess of sessions) {
    if (!sess?.date) continue;
    const belongsToThisStudentPrivate = sess.studentId === student.id;
    const belongsToThisStudentGroup =
      !sess.studentId && Boolean(sess.groupId) && groupEnrollmentsByGroupId.has(sess.groupId);

    if (!belongsToThisStudentPrivate && !belongsToThisStudentGroup) {
      continue;
    }

    const slotScopeKey = belongsToThisStudentPrivate ? 'private' : `group_${sess.groupId}`;
    const normSessTime = parseLocalTimeToStandard(sess.startTime).normalizedTime;

    if (sess.status === 'cancelled' || sess.status === 'completed') {
      if (sess.startTime && sess.startTime.trim()) {
        suppressedSlotKeys.add(`${sess.date}::${slotScopeKey}::${normSessTime}`);
      } else {
        suppressedDateGroupKeys.add(`${sess.date}::${slotScopeKey}`);
      }
      continue;
    }

    if (sess.status === 'scheduled') {
      if (sess.date < todayStr || sess.date > horizonEndStr) continue;
      if (belongsToThisStudentGroup) {
        const enr = groupEnrollmentsByGroupId.get(sess.groupId);
        if (!isEnrollmentActiveOnDate(enr, sess.date, student)) continue;
      } else {
        const privEnr =
          (sess.enrollmentId
            ? activePrivateEnrollments.find((e) => e.id === sess.enrollmentId)
            : undefined) || activePrivateEnrollments[0];
        if (!isEnrollmentActiveOnDate(privEnr, sess.date, student)) continue;
      }

      const { normalizedTime, sortMinutes } = parseLocalTimeToStandard(sess.startTime || '16:00');
      const triggerDate = cairoDateTimeToDate(sess.date, normalizedTime);
      if (!triggerDate || triggerDate.getTime() <= nowMs) continue;

      const grp = sess.groupId ? groupsById.get(sess.groupId) : undefined;
      candidates.push({
        dateStr: sess.date,
        timeStr: normalizedTime,
        sortMinutes,
        isPrivate: belongsToThisStudentPrivate || grp?.type === 'private' || !sess.groupId,
        groupId: grp?.id || sess.groupId || undefined,
        groupName: grp?.name,
        enrollmentId: sess.enrollmentId,
        subject: sess.title || grp?.subject || student.subject,
        location: grp?.roomOrLocation || student.privateLocation,
        sessionId: sess.id,
        triggerDate,
        triggerAtIso: triggerDate.toISOString(),
      });
    }
  }

  // Scan recurring schedule across Cairo dates [today .. today + lookaheadDays]
  const seenCandidateKeys = new Set<string>(
    candidates.map((c) => `${c.dateStr}::${c.groupId || 'priv'}::${c.timeStr}`)
  );

  for (let offset = 0; offset <= lookaheadDays; offset++) {
    const dateStr = addDaysToDateStr(todayStr, offset);
    const dayParts = getLocalDateParts(dateStr, CAIRO_TIMEZONE);
    const canonDay = dayParts.canonicalWeekday;

    // 1. Enrolled Groups of THIS student
    for (const enr of groupEnrollmentsByGroupId.values()) {
      const grp = groupsById.get(enr.groupId);
      if (!grp || grp.type === 'private') continue;
      if (!isEnrollmentActiveOnDate(enr, dateStr, student)) continue;

      const hasCustomDays = Array.isArray(enr.scheduleDays) && enr.scheduleDays.length > 0;
      const days = hasCustomDays
        ? normalizeScheduleDays(enr.scheduleDays!)
        : normalizeScheduleDays(grp.scheduleDays || []);
      if (!days.includes(canonDay)) continue;

      const rawTimes = hasCustomDays
        ? getTimesForDayInEnrollment(enr, grp, canonDay)
        : getTimesForDayInGroup(grp, canonDay);
      const effectiveTimes = rawTimes.length > 0 ? rawTimes : [enr.scheduleTime || grp.scheduleTime || '16:00'];

      for (const rawTime of effectiveTimes) {
        const { normalizedTime, sortMinutes } = parseLocalTimeToStandard(rawTime);
        const scopeKey = `group_${grp.id}`;
        if (
          suppressedDateGroupKeys.has(`${dateStr}::${scopeKey}`) ||
          suppressedSlotKeys.has(`${dateStr}::${scopeKey}::${normalizedTime}`)
        ) {
          continue;
        }
        const dedupeKey = `${dateStr}::${grp.id}::${normalizedTime}`;
        if (seenCandidateKeys.has(dedupeKey)) continue;

        const triggerDate = cairoDateTimeToDate(dateStr, normalizedTime);
        if (!triggerDate || triggerDate.getTime() <= nowMs) continue;

        seenCandidateKeys.add(dedupeKey);
        candidates.push({
          dateStr,
          timeStr: normalizedTime,
          sortMinutes,
          isPrivate: false,
          groupId: grp.id,
          groupName: grp.name,
          enrollmentId: enr.id,
          subject: grp.subject,
          location: grp.roomOrLocation,
          triggerDate,
          triggerAtIso: triggerDate.toISOString(),
        });
      }
    }

    // 2. Private Enrollments of THIS student
    for (const enr of activePrivateEnrollments) {
      if (!isEnrollmentActiveOnDate(enr, dateStr, student)) continue;

      const privDays =
        enr.scheduleDays && Array.isArray(enr.scheduleDays) && enr.scheduleDays.length > 0
          ? enr.scheduleDays
          : student.privateDays && Array.isArray(student.privateDays) && student.privateDays.length > 0
          ? student.privateDays
          : student.scheduleDays || [];

      if (!normalizeScheduleDays(privDays).includes(canonDay)) continue;

      const timesMap = enr.scheduleTimes || student.privateTimes || student.scheduleTimes;
      const normPT = normalizeScheduleTimes(timesMap);
      const effectiveTimes = normPT[canonDay]?.length
        ? normPT[canonDay]
        : [enr.scheduleTime || student.privateTime || student.scheduleTime || '16:00'];

      for (const rawTime of effectiveTimes) {
        const { normalizedTime, sortMinutes } = parseLocalTimeToStandard(rawTime);
        if (
          suppressedDateGroupKeys.has(`${dateStr}::private`) ||
          suppressedSlotKeys.has(`${dateStr}::private::${normalizedTime}`)
        ) {
          continue;
        }
        const dedupeKey = `${dateStr}::priv::${normalizedTime}`;
        if (seenCandidateKeys.has(dedupeKey)) continue;

        const triggerDate = cairoDateTimeToDate(dateStr, normalizedTime);
        if (!triggerDate || triggerDate.getTime() <= nowMs) continue;

        seenCandidateKeys.add(dedupeKey);
        candidates.push({
          dateStr,
          timeStr: normalizedTime,
          sortMinutes,
          isPrivate: true,
          enrollmentId: enr.id,
          subject: enr.subject || student.subject,
          location: enr.roomOrLocation || student.privateLocation,
          triggerDate,
          triggerAtIso: triggerDate.toISOString(),
        });
      }
    }

    // 3. Direct private schedule fields on Student (when no private Enrollment exists)
    if (activePrivateEnrollments.length === 0 && isEnrollmentActiveOnDate(null, dateStr, student)) {
      const directDays =
        student.privateDays && student.privateDays.length > 0
          ? student.privateDays
          : student.scheduleDays || [];
      if (directDays.length > 0 && normalizeScheduleDays(directDays).includes(canonDay)) {
        const normPT = normalizeScheduleTimes(student.privateTimes || student.scheduleTimes);
        const effectiveTimes = normPT[canonDay]?.length
          ? normPT[canonDay]
          : [student.privateTime || student.scheduleTime || '16:30'];

        for (const rawTime of effectiveTimes) {
          const { normalizedTime, sortMinutes } = parseLocalTimeToStandard(rawTime);
          if (
            suppressedDateGroupKeys.has(`${dateStr}::private`) ||
            suppressedSlotKeys.has(`${dateStr}::private::${normalizedTime}`)
          ) {
            continue;
          }
          const dedupeKey = `${dateStr}::priv::${normalizedTime}`;
          if (seenCandidateKeys.has(dedupeKey)) continue;

          const triggerDate = cairoDateTimeToDate(dateStr, normalizedTime);
          if (!triggerDate || triggerDate.getTime() <= nowMs) continue;

          seenCandidateKeys.add(dedupeKey);
          candidates.push({
            dateStr,
            timeStr: normalizedTime,
            sortMinutes,
            isPrivate: true,
            subject: student.subject,
            location: student.privateLocation,
            triggerDate,
            triggerAtIso: triggerDate.toISOString(),
          });
        }
      }
    }

    // 4. Explicit PrivateLesson entities owned by this student
    for (const pl of privateLessons) {
      if (pl.studentId !== student.id || pl.status === 'stopped' || pl.status === 'paused') continue;
      if (!isEnrollmentActiveOnDate(null, dateStr, student)) continue;
      if (!pl.scheduleDays || !normalizeScheduleDays(pl.scheduleDays).includes(canonDay)) continue;
      const normPT = normalizeScheduleTimes(pl.scheduleTimes);
      const effectiveTimes = normPT[canonDay]?.length ? normPT[canonDay] : [pl.scheduleTime || '16:00'];

      for (const rawTime of effectiveTimes) {
        const { normalizedTime, sortMinutes } = parseLocalTimeToStandard(rawTime);
        if (
          suppressedDateGroupKeys.has(`${dateStr}::private`) ||
          suppressedSlotKeys.has(`${dateStr}::private::${normalizedTime}`)
        ) {
          continue;
        }
        const dedupeKey = `${dateStr}::priv::${normalizedTime}`;
        if (seenCandidateKeys.has(dedupeKey)) continue;

        const triggerDate = cairoDateTimeToDate(dateStr, normalizedTime);
        if (!triggerDate || triggerDate.getTime() <= nowMs) continue;

        seenCandidateKeys.add(dedupeKey);
        candidates.push({
          dateStr,
          timeStr: normalizedTime,
          sortMinutes,
          isPrivate: true,
          enrollmentId: pl.enrollmentId,
          subject: pl.subject || student.subject,
          location: pl.roomOrLocation || student.privateLocation,
          triggerDate,
          triggerAtIso: triggerDate.toISOString(),
        });
      }
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => a.triggerDate.getTime() - b.triggerDate.getTime());
  return candidates[0];
}

/**
 * Resolves trigger timing, status ('pending' | 'overdue' | 'completed'), and Mode B lesson target
 * WITHOUT ever converting scheduleMode between 'fixed' and 'next_lesson'.
 */
export function resolveStudentReminder(
  reminder: StudentReminder,
  context: {
    student: Student | null | undefined;
    groups: Group[];
    enrollments: Enrollment[];
    sessions: Session[];
    privateLessons?: PrivateLesson[];
    now?: Date;
  }
): ResolvedStudentReminder {
  const now = context.now || new Date();
  const nowMs = now.getTime();

  if (reminder.status === 'completed') {
    const fixedDate =
      reminder.scheduleMode === 'fixed'
        ? cairoDateTimeToDate(reminder.targetDate, reminder.targetTime)
        : reminder.scheduledAt
        ? new Date(reminder.scheduledAt)
        : null;
    return {
      reminder,
      displayStatus: 'completed',
      triggerDate: fixedDate && !isNaN(fixedDate.getTime()) ? fixedDate : null,
      triggerAtIso: fixedDate && !isNaN(fixedDate.getTime()) ? fixedDate.toISOString() : reminder.scheduledAt || null,
      targetDateStr: reminder.targetDate || reminder.lastResolvedLessonDate || null,
      targetTimeStr: reminder.targetTime || reminder.lastResolvedLessonTime || null,
      resolvedLesson: null,
      missingLesson: false,
    };
  }

  if (reminder.scheduleMode === 'fixed') {
    const triggerDate =
      cairoDateTimeToDate(reminder.targetDate, reminder.targetTime) ||
      (reminder.scheduledAt ? new Date(reminder.scheduledAt) : null);
    const validTrigger = triggerDate && !isNaN(triggerDate.getTime()) ? triggerDate : null;
    const isOverdue = Boolean(validTrigger && validTrigger.getTime() <= nowMs);
    return {
      reminder,
      displayStatus: isOverdue ? 'overdue' : 'pending',
      triggerDate: validTrigger,
      triggerAtIso: validTrigger ? validTrigger.toISOString() : null,
      targetDateStr: reminder.targetDate || null,
      targetTimeStr: reminder.targetTime || null,
      resolvedLesson: null,
      missingLesson: false,
    };
  }

  // Mode B: 'next_lesson'
  // First check whether a previously resolved lesson has JUST passed (not cancelled) without being notified yet,
  // OR if a new upcoming lesson exists.
  const nextLesson = findNextUpcomingLessonForStudent({
    student: context.student,
    groups: context.groups,
    enrollments: context.enrollments,
    sessions: context.sessions,
    privateLessons: context.privateLessons,
    now,
  });

  // If the previously resolved date+time has passed, verify it wasn't explicitly cancelled
  if (reminder.lastResolvedLessonDate && reminder.lastResolvedLessonTime) {
    const prevTrigger = cairoDateTimeToDate(reminder.lastResolvedLessonDate, reminder.lastResolvedLessonTime);
    if (prevTrigger && prevTrigger.getTime() <= nowMs && !reminder.notifiedAt) {
      const wasExplicitlyCancelled = context.sessions.some((s) => {
        if (s.status !== 'cancelled') return false;
        if (s.date !== reminder.lastResolvedLessonDate) return false;
        const belongs =
          s.studentId === reminder.studentId ||
          (reminder.lastResolvedLessonGroupId && !s.studentId && s.groupId === reminder.lastResolvedLessonGroupId);
        if (!belongs) return false;
        if (!s.startTime) return true;
        return parseLocalTimeToStandard(s.startTime).normalizedTime ===
          parseLocalTimeToStandard(reminder.lastResolvedLessonTime).normalizedTime;
      });
      if (!wasExplicitlyCancelled) {
        return {
          reminder,
          displayStatus: 'overdue',
          triggerDate: prevTrigger,
          triggerAtIso: prevTrigger.toISOString(),
          targetDateStr: reminder.lastResolvedLessonDate,
          targetTimeStr: reminder.lastResolvedLessonTime,
          resolvedLesson: nextLesson,
          missingLesson: false,
        };
      }
    }
  }

  if (nextLesson) {
    return {
      reminder,
      displayStatus: 'pending',
      triggerDate: nextLesson.triggerDate,
      triggerAtIso: nextLesson.triggerAtIso,
      targetDateStr: nextLesson.dateStr,
      targetTimeStr: nextLesson.timeStr,
      resolvedLesson: nextLesson,
      missingLesson: false,
    };
  }

  // If reminder was already notified earlier and no newer upcoming lesson exists, keep as overdue pending completion
  if (reminder.notifiedAt) {
    const notifiedTrigger = reminder.scheduledAt ? new Date(reminder.scheduledAt) : new Date(reminder.notifiedAt);
    const valid = !isNaN(notifiedTrigger.getTime()) ? notifiedTrigger : null;
    return {
      reminder,
      displayStatus: 'overdue',
      triggerDate: valid,
      triggerAtIso: valid ? valid.toISOString() : reminder.scheduledAt || null,
      targetDateStr: reminder.lastResolvedLessonDate || null,
      targetTimeStr: reminder.lastResolvedLessonTime || null,
      resolvedLesson: null,
      missingLesson: false,
    };
  }

  return {
    reminder,
    displayStatus: 'pending',
    triggerDate: null,
    triggerAtIso: null,
    targetDateStr: null,
    targetTimeStr: null,
    resolvedLesson: null,
    missingLesson: true,
  };
}
