// =============================================================================
// Schedule truth test: a vacation period never surfaces in the schedule
// -----------------------------------------------------------------------------
// When every enrollment of a group is inactive on the operational date (on
// vacation, before its start date or after its end date) the group must not
// appear in the weekly timetable nor in the day schedule as a placeholder.
// A group with no enrollments keeps showing, so an empty group stays visible.
// =============================================================================

import assert from 'node:assert/strict';
import { buildFixedWeeklyTimetable } from '../../src/utils/weeklyTimetable';
import { getScheduledClassesForDate } from '../../src/utils/schedule';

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
(globalThis as any).window = { localStorage: mockStorage, navigator: { onLine: true } };
Object.defineProperty(globalThis, 'navigator', {
  value: { onLine: true, language: 'ar' },
  configurable: true,
  writable: true,
});

const OPERATIONAL_DATE = '2026-06-06'; // a Saturday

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

function makeStudent(id: string, name: string) {
  return {
    id,
    userId: 'teacher-1',
    name,
    status: 'active',
    gradeLevel: 'الثالث الثانوي',
    createdAt: '2026-01-01T00:00:00.000Z',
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
    joinedAt: '2026-01-01',
    startDate: '2026-01-01',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as any;
}

function timetableEntriesForGroup(groupId: string, groups: any[], students: any[], enrollments: any[]) {
  const timetable = buildFixedWeeklyTimetable({
    students,
    groups,
    enrollments,
    operationalDateStr: OPERATIONAL_DATE,
    isRTLOrLang: false,
    includeBaselineHours: false,
  });
  return timetable.allEntries.filter((e) => e.groupId === groupId);
}

function dayScheduleItemsForGroup(groupId: string, groups: any[], students: any[], enrollments: any[]) {
  const items = getScheduledClassesForDate(OPERATIONAL_DATE, groups, enrollments, students, false);
  return items.filter((i) => i.groupId === groupId && !i.isPrivate);
}

function runScheduleTests() {
  console.log('================================================================');
  console.log('VACATION SCHEDULE VISIBILITY TESTS');
  console.log('================================================================');

  const weekday = new Date(`${OPERATIONAL_DATE}T12:00:00`).getDay();
  assert.equal(weekday, 6, `Test setup error: ${OPERATIONAL_DATE} must be a Saturday`);
  console.log(`      operational date ${OPERATIONAL_DATE} is a Saturday`);

  // -----------------------------------------------------------------------
  // CASE 1: the group's only enrollment is on vacation that day
  // -----------------------------------------------------------------------
  console.log('[1/4] Group whose only student is on vacation...');
  {
    const group = makeGroup('grp_sched_1', 'مجموعة إجازة');
    const student = makeStudent('stu_sched_01', 'طالب إجازة');
    const enrollment = makeEnrollment('enr_sched_1', 'stu_sched_01', 'grp_sched_1', {
      vacationPeriods: [{ id: 'v1', startDate: '2026-06-01', endDate: '2026-06-30' }],
    });
    const groups = [group];
    const students = [student];
    const enrollments = [enrollment];

    const timetableEntries = timetableEntriesForGroup('grp_sched_1', groups, students, enrollments);
    const dayItems = dayScheduleItemsForGroup('grp_sched_1', groups, students, enrollments);
    console.log(`      weekly timetable entries=${timetableEntries.length} day schedule items=${dayItems.length}`);
    assert.equal(timetableEntries.length, 0, 'A group entirely on vacation must not appear in the weekly timetable');
    assert.equal(dayItems.length, 0, 'A group entirely on vacation must not appear in the day schedule');
    console.log('  OK: the vacation day is empty.');
  }

  // -----------------------------------------------------------------------
  // CASE 2: the same group without a vacation still shows
  // -----------------------------------------------------------------------
  console.log('[2/4] Same group with no vacation...');
  {
    const group = makeGroup('grp_sched_2', 'مجموعة نشطة');
    const student = makeStudent('stu_sched_02', 'طالب نشط');
    const enrollment = makeEnrollment('enr_sched_2', 'stu_sched_02', 'grp_sched_2');
    const groups = [group];
    const students = [student];
    const enrollments = [enrollment];

    const timetableEntries = timetableEntriesForGroup('grp_sched_2', groups, students, enrollments);
    const dayItems = dayScheduleItemsForGroup('grp_sched_2', groups, students, enrollments);
    console.log(`      weekly timetable entries=${timetableEntries.length} day schedule items=${dayItems.length}`);
    assert.equal(timetableEntries.length, 1, 'An active group must keep its weekly timetable entry');
    assert.equal(dayItems.length, 1, 'An active group must keep its day schedule item');
    console.log('  OK: the active group is unchanged.');
  }

  // -----------------------------------------------------------------------
  // CASE 3: one student on vacation, one active -> the group still shows
  // -----------------------------------------------------------------------
  console.log('[3/4] Group with one student on vacation and one active...');
  {
    const group = makeGroup('grp_sched_3', 'مجموعة مختلطة');
    const students = [makeStudent('stu_sched_03', 'طالب إجازة'), makeStudent('stu_sched_04', 'طالب نشط')];
    const enrollments = [
      makeEnrollment('enr_sched_3', 'stu_sched_03', 'grp_sched_3', {
        vacationPeriods: [{ id: 'v3', startDate: '2026-06-01', endDate: '2026-06-30' }],
      }),
      makeEnrollment('enr_sched_4', 'stu_sched_04', 'grp_sched_3'),
    ];
    const groups = [group];

    const timetableEntries = timetableEntriesForGroup('grp_sched_3', groups, students, enrollments);
    const dayItems = dayScheduleItemsForGroup('grp_sched_3', groups, students, enrollments);
    console.log(
      `      weekly timetable entries=${timetableEntries.length} activeStudents=${timetableEntries[0]?.activeStudentCount} day schedule items=${dayItems.length}`
    );
    assert.equal(timetableEntries.length, 1, 'A group with an active student must keep its entry');
    assert.equal(timetableEntries[0]?.activeStudentCount, 1, 'Only the active student is counted');
    assert.equal(dayItems.length, 1, 'A group with an active student must keep its day item');
    console.log('  OK: the mixed group still shows.');
  }

  // -----------------------------------------------------------------------
  // CASE 4: an empty group (no enrollments at all) still shows
  // -----------------------------------------------------------------------
  console.log('[4/4] Group with no enrollments yet...');
  {
    const group = makeGroup('grp_sched_4', 'مجموعة جديدة');
    const groups = [group];

    const timetableEntries = timetableEntriesForGroup('grp_sched_4', groups, [], []);
    const dayItems = dayScheduleItemsForGroup('grp_sched_4', groups, [], []);
    console.log(`      weekly timetable entries=${timetableEntries.length} day schedule items=${dayItems.length}`);
    assert.equal(timetableEntries.length, 1, 'A group with no enrollments must keep its weekly timetable entry');
    assert.equal(dayItems.length, 1, 'A group with no enrollments must keep its day schedule item');
    console.log('  OK: an empty group still shows.');
  }

  console.log('\n================================================================');
  console.log('SCHEDULE VISIBILITY SUMMARY: 4 / 4 CASES PASSED');
  console.log('================================================================');
}

try {
  runScheduleTests();
  process.exit(0);
} catch (err) {
  console.error('Schedule visibility test failed:', err);
  process.exit(1);
}
