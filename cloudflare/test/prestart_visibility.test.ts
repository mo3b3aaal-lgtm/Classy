// =============================================================================
// Pre-start visibility test
// -----------------------------------------------------------------------------
// A student registered early (1 July) whose sessions only start later (15 August)
// appears nowhere before that start date: not in the weekly timetable, not in the
// day schedule, not on the calendar, and not in the reminders or notifications.
// From the start date the student appears normally.
// =============================================================================

import assert from 'node:assert/strict';
import { buildFixedWeeklyTimetable } from '../../src/utils/weeklyTimetable';
import {
  getMonthClassStatsMap,
  getScheduledClassesForDate,
  isExplicitPrivateSessionOperationalOnDate,
} from '../../src/utils/schedule';
import { findNextUpcomingLessonForStudent } from '../../src/utils/studentReminders';

// Minimal storage polyfill so i18n and date helpers run under Node
const mockStore: Record<string, string> = {};
const mockStorage = {
  getItem: (key: string) => (Object.prototype.hasOwnProperty.call(mockStore, key) ? mockStore[key] : null),
  setItem: (key: string, val: string) => {
    mockStore[key] = String(val);
  },
  removeItem: (key: string) => {
    delete mockStore[key];
  },
  clear: () => {
    Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  },
  key: (i: number) => Object.keys(mockStore)[i] || null,
  get length() {
    return Object.keys(mockStore).length;
  },
};
(globalThis as any).localStorage = mockStorage;
(globalThis as any).window = {
  localStorage: mockStorage,
  navigator: { onLine: true },
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
};
(globalThis as any).document = {
  addEventListener: () => {},
  removeEventListener: () => {},
  visibilityState: 'visible',
};
Object.defineProperty(globalThis, 'navigator', {
  value: { onLine: true, language: 'ar' },
  configurable: true,
  writable: true,
});

// 2026-07-11 and 2026-08-15 are both Saturdays; 15 August is the start date.
const BEFORE_START = '2026-07-11';
const START_DATE = '2026-08-15';

function makeGroup(id: string, name: string, overrides: Record<string, any> = {}) {
  return {
    id,
    userId: 'teacher-1',
    name,
    subject: 'رياضيات',
    gradeLevel: 'الثالث الثانوي',
    type: 'group',
    scheduleDays: ['saturday'],
    scheduleTime: '16:00',
    billingType: 'monthly',
    billingMode: 'monthly',
    defaultPrice: 800,
    baseSessionsPerMonth: 8,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as any;
}

function makeStudent(id: string, name: string, overrides: Record<string, any> = {}) {
  return {
    id,
    userId: 'teacher-1',
    name,
    status: 'active',
    gradeLevel: 'الثالث الثانوي',
    createdAt: '2026-07-01T00:00:00.000Z',
    ...overrides,
  } as any;
}

function makeEnrollment(id: string, studentId: string, groupId: string, overrides: Record<string, any> = {}) {
  return {
    id,
    userId: 'teacher-1',
    studentId,
    groupId,
    serviceType: 'group',
    billingType: 'monthly',
    billingMode: 'monthly',
    customPrice: 800,
    sessionCredit: 0,
    financialCredit: 0,
    discount: 0,
    status: 'active',
    joinedAt: '2026-07-01',
    startDate: START_DATE,
    createdAt: '2026-07-01T00:00:00.000Z',
    ...overrides,
  } as any;
}

function timetableEntriesFor(operationalDateStr: string, groups: any[], students: any[], enrollments: any[]) {
  const timetable = buildFixedWeeklyTimetable({
    students,
    groups,
    enrollments,
    operationalDateStr,
    isRTLOrLang: false,
    includeBaselineHours: false,
  });
  return timetable.allEntries;
}

function runPrestartTests() {
  console.log('================================================================');
  console.log('PRE-START VISIBILITY TESTS');
  console.log('================================================================');

  assert.equal(new Date(`${BEFORE_START}T12:00:00`).getDay(), 6, 'Setup: before-start date is a Saturday');
  assert.equal(new Date(`${START_DATE}T12:00:00`).getDay(), 6, 'Setup: start date is a Saturday');

  // -----------------------------------------------------------------------
  // CASE 1: a group whose only student has not started yet
  // -----------------------------------------------------------------------
  console.log('[1/6] A group whose only student starts on 15 August...');
  {
    const group = makeGroup('grp_pre_1', 'مجموعة بداية متأخرة');
    const student = makeStudent('stu_pre_01', 'طالب لم يبدأ');
    const enrollment = makeEnrollment('enr_pre_1', 'stu_pre_01', 'grp_pre_1');
    const groups = [group];
    const students = [student];
    const enrollments = [enrollment];

    const before = timetableEntriesFor(BEFORE_START, groups, students, enrollments);
    const beforeDay = getScheduledClassesForDate(BEFORE_START, groups, enrollments, students, false);
    const onStart = timetableEntriesFor(START_DATE, groups, students, enrollments);
    const onStartDay = getScheduledClassesForDate(START_DATE, groups, enrollments, students, false);
    console.log(
      `      before start: timetable=${before.length} day=${beforeDay.length} | on start date: timetable=${onStart.length} day=${onStartDay.length}`
    );
    assert.equal(before.length, 0, 'No timetable row before the start date');
    assert.equal(beforeDay.length, 0, 'No day-schedule row before the start date');
    assert.equal(onStart.length, 1, 'The timetable shows the group from the start date');
    assert.equal(onStartDay.length, 1, 'The day schedule shows it from the start date');
    console.log('  OK: absent before, present from 15 August.');
  }

  // -----------------------------------------------------------------------
  // CASE 2: a private student who has not started yet
  // -----------------------------------------------------------------------
  console.log('[2/6] A private student who starts on 15 August...');
  {
    const student = makeStudent('stu_pre_02', 'طالب خاص لم يبدأ');
    const enrollment = makeEnrollment('enr_pre_2', 'stu_pre_02', '', {
      serviceType: 'private',
      groupId: undefined,
      subject: 'رياضيات',
      scheduleDays: ['saturday'],
      scheduleTime: '17:00',
    });
    const groups: any[] = [];
    const students = [student];
    const enrollments = [enrollment];

    const before = timetableEntriesFor(BEFORE_START, groups, students, enrollments);
    const beforeDay = getScheduledClassesForDate(BEFORE_START, groups, enrollments, students, false);
    const onStart = timetableEntriesFor(START_DATE, groups, students, enrollments);
    const onStartDay = getScheduledClassesForDate(START_DATE, groups, enrollments, students, false);
    console.log(
      `      before start: timetable=${before.length} day=${beforeDay.length} | on start date: timetable=${onStart.length} day=${onStartDay.length}`
    );
    assert.equal(before.length, 0, 'No private timetable row before the start date');
    assert.equal(beforeDay.length, 0, 'No private day-schedule row before the start date');
    assert.equal(onStart.length, 1, 'The private lesson shows from the start date');
    assert.equal(onStartDay.length, 1, 'The private day-schedule row shows from the start date');
    console.log('  OK: absent before, present from 15 August.');
  }

  // -----------------------------------------------------------------------
  // CASE 3: the calendar month before the start stays empty
  // -----------------------------------------------------------------------
  console.log('[3/6] The calendar for July (before the start) and August...');
  {
    const group = makeGroup('grp_pre_3', 'مجموعة تقويم');
    const student = makeStudent('stu_pre_03', 'طالب تقويم');
    const enrollment = makeEnrollment('enr_pre_3', 'stu_pre_03', 'grp_pre_3');
    const groups = [group];
    const students = [student];
    const enrollments = [enrollment];

    // Pretend "today" is 1 July, so both months are still ahead and the
    // calendar counts the recurring schedule rather than only saved sessions.
    const todayOpts = { todayStr: '2026-07-01' };
    const july = getMonthClassStatsMap(2026, 6, [], groups, enrollments, students, todayOpts);
    const august = getMonthClassStatsMap(2026, 7, [], groups, enrollments, students, todayOpts);
    const augustDays = [...august.keys()].sort();
    console.log(`      july days=${july.size} | august days=${augustDays.join(', ') || 'none'}`);
    assert.equal(july.size, 0, 'No calendar entry in July, before the start date');
    assert.equal(
      augustDays.some((day) => day < START_DATE),
      false,
      'No calendar entry before 15 August inside the start month'
    );
    assert.equal(augustDays.includes(START_DATE), true, 'The start date itself is on the calendar');
    console.log('  OK: the calendar starts on the start date.');
  }

  // -----------------------------------------------------------------------
  // CASE 4: a scheduled private session before the start is not shown
  // -----------------------------------------------------------------------
  console.log('[4/6] A private session dated before the start...');
  {
    const student = makeStudent('stu_pre_04', 'طالب حصة مبكرة');
    const enrollment = makeEnrollment('enr_pre_4', 'stu_pre_04', '', {
      serviceType: 'private',
      groupId: undefined,
      subject: 'رياضيات',
    });
    const students = [student];
    const enrollments = [enrollment];
    const studentsById = new Map(students.map((s) => [s.id, s]));
    const earlySession = {
      id: 'ses_pre_early',
      userId: 'teacher-1',
      studentId: 'stu_pre_04',
      enrollmentId: 'enr_pre_4',
      title: 'حصة مبكرة',
      date: '2026-08-01',
      dayName: 'السبت',
      month: 8,
      year: 2026,
      startTime: '16:00',
      endTime: '17:00',
      status: 'scheduled',
    } as any;
    const shown = isExplicitPrivateSessionOperationalOnDate(
      earlySession,
      '2026-08-01',
      enrollments,
      studentsById,
      false
    );
    console.log(`      scheduled session before the start is shown: ${shown}`);
    assert.equal(shown, false, 'A session dated before the start date is not shown');

    const august = getMonthClassStatsMap(2026, 7, [earlySession], [], enrollments, students, {
      todayStr: '2026-07-01',
    });
    assert.equal(
      august.has('2026-08-01'),
      false,
      'The calendar does not count a pre-start session'
    );

    const completedEarly = { ...earlySession, status: 'completed' };
    assert.equal(
      isExplicitPrivateSessionOperationalOnDate(
        completedEarly,
        '2026-08-01',
        enrollments,
        studentsById,
        true
      ),
      true,
      'A session that was actually taught and recorded is never hidden'
    );
    console.log('  OK: a planned pre-start session is hidden; a recorded one is kept.');
  }

  // -----------------------------------------------------------------------
  // CASE 5: the next-lesson reminder waits for the start date
  // -----------------------------------------------------------------------
  console.log('[5/6] The next lesson for that student in July...');
  {
    const group = makeGroup('grp_pre_5', 'مجموعة تذكير');
    const student = makeStudent('stu_pre_05', 'طالب تذكير');
    const enrollment = makeEnrollment('enr_pre_5', 'stu_pre_05', 'grp_pre_5');
    const next = findNextUpcomingLessonForStudent({
      student,
      groups: [group],
      enrollments: [enrollment],
      sessions: [],
      now: new Date('2026-07-20T09:00:00Z'),
      lookaheadDays: 60,
    });
    console.log(`      next lesson: ${next ? `${next.dateStr} ${next.timeStr}` : 'none'}`);
    assert.ok(next, 'The reminder finds the first real lesson');
    assert.equal(next!.dateStr, START_DATE, 'The first lesson it offers is on the start date');
    console.log('  OK: the reminder starts on 15 August, not before.');
  }

  // -----------------------------------------------------------------------
  // CASE 6: the same calendar rule for a vacation (no silent regression)
  // -----------------------------------------------------------------------
  console.log('[6/6] A group whose only student is on vacation that month...');
  {
    const group = makeGroup('grp_pre_6', 'مجموعة إجازة تقويم');
    const student = makeStudent('stu_pre_06', 'طالب إجازة تقويم');
    const enrollment = makeEnrollment('enr_pre_6', 'stu_pre_06', 'grp_pre_6', {
      startDate: '2026-01-01',
      vacationPeriods: [{ id: 'v6', startDate: '2026-09-01', endDate: '2026-09-30' }],
    });
    const september = getMonthClassStatsMap(
      2026,
      8,
      [],
      [group],
      [enrollment],
      [student],
      { todayStr: '2026-09-01' }
    );
    console.log(`      september days=${september.size}`);
    assert.equal(september.size, 0, 'A group whose only student is on vacation shows no calendar days');
    console.log('  OK: the calendar honours vacation too.');
  }

  console.log('\n================================================================');
  console.log('PRE-START VISIBILITY SUMMARY: 6 / 6 CASES PASSED');
  console.log('================================================================');
}

try {
  runPrestartTests();
  process.exit(0);
} catch (err) {
  console.error('Pre-start visibility test failed:', err);
  process.exit(1);
}
