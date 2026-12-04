// =============================================================================
// Classy Student-Specific Reminders (تنبيهات الطالب) Comprehensive Verification Suite
// Covers:
// 1. Mode A (fixed Cairo date/time) & status lifecycle (pending -> overdue -> completed preserved in history)
// 2. Mode B (next_lesson) for private & group lessons, strict student isolation, cancellation handling,
//    automatic rescheduling on timetable changes, and zero fake lessons when unscheduled
// 3. Notification scheduling (computeDesiredScheduledNotifications, reconcileScheduledNotifications,
//    dispatchDueStudentReminders, duplicate prevention via notifiedAt, tap target payload)
// 4. Local SQLite persistence across cold restart + D1 outbox/delta sync + Device B restore + tombstones
// =============================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createD1SqliteDatabase } from './d1SqliteAdapter';
import { MemoryOrDiskR2Bucket } from './r2MemoryAdapter';
import { handleWorkerRequest } from '../src/index';
import type { Env } from '../src/types';
import {
  cairoDateTimeToDate,
  findNextUpcomingLessonForStudent,
  resolveStudentReminder,
} from '../../src/utils/studentReminders';

// Minimal DOM/Storage Polyfill for Node tsx Execution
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
  location: {
    protocol: 'https:',
    host: 'classy-reminders.local',
    hostname: 'classy-reminders.local',
    port: '',
    origin: 'https://classy-reminders.local',
  },
  localStorage: mockStorage,
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
  navigator: { onLine: true },
};
(globalThis as any).document = {
  addEventListener: () => {},
  removeEventListener: () => {},
  visibilityState: 'visible',
};
Object.defineProperty(globalThis, 'navigator', {
  value: { onLine: true },
  configurable: true,
  writable: true,
});

function makeWorkerEnv(db: any, bucket: MemoryOrDiskR2Bucket): Env {
  return {
    DB: db,
    BUCKET: bucket as any,
    JWT_HMAC_SECRET: 'reminders_test_jwt_hmac_secret_0123456789',
    DRIVE_TOKEN_ENCRYPTION_KEY: 'reminders_test_drive_aes_key_0123456789',
    APP_ENV: 'test',
    SYNC_OPS_MAX_BATCH: '250',
  };
}

async function runTests() {
  console.log('================================================================');
  console.log('CLASSY STUDENT-SPECIFIC REMINDERS VERIFICATION SUITE');
  console.log('================================================================');

  // ---------------------------------------------------------------------------
  // PART 1: Pure Resolution Engine (Cairo TZ, Mode A, Mode B, Isolation)
  // ---------------------------------------------------------------------------
  console.log('[1/4] Testing Mode A Cairo timezones & Mode B next-lesson resolution...');

  // Egypt winter (UTC+2): 2026-01-15 18:00 Cairo == 2026-01-15T16:00:00.000Z
  const winterUtc = cairoDateTimeToDate('2026-01-15', '18:00');
  assert.ok(winterUtc, 'Winter Cairo date must resolve');
  assert.equal(winterUtc!.toISOString(), '2026-01-15T16:00:00.000Z');

  // Egypt summer DST (UTC+3): 2026-06-15 18:00 Cairo == 2026-06-15T15:00:00.000Z
  const summerUtc = cairoDateTimeToDate('2026-06-15', '18:00');
  assert.ok(summerUtc, 'Summer Cairo DST date must resolve');
  assert.equal(summerUtc!.toISOString(), '2026-06-15T15:00:00.000Z');

  const studentA = {
    id: 'stu_a',
    name: 'أحمد علي',
    phone: '01011111111',
    gradeLevel: 'الثاني الثانوي',
    status: 'active' as const,
    avatarColor: '#17375E',
    createdAt: '2026-01-01T10:00:00.000Z',
  };
  const studentB = {
    id: 'stu_b',
    name: 'سارة محمد',
    phone: '01022222222',
    gradeLevel: 'الثاني الثانوي',
    status: 'active' as const,
    avatarColor: '#17375E',
    createdAt: '2026-01-01T10:00:00.000Z',
  };
  const group1 = {
    id: 'grp_1',
    name: 'مجموعة الفيزياء',
    subject: 'فيزياء',
    gradeLevel: 'الثاني الثانوي',
    scheduleDays: ['Tuesday'],
    scheduleTime: '18:00',
    billingType: 'monthly' as const,
    defaultPrice: 200,
    createdAt: '2026-01-01T10:00:00.000Z',
  };
  const enrollmentGroupB = {
    id: 'enr_b_grp',
    studentId: 'stu_b',
    groupId: 'grp_1',
    serviceType: 'group' as const,
    billingType: 'monthly' as const,
    customPrice: 200,
    status: 'active' as const,
    enrolledAt: '2026-01-01',
  };

  // Fixed now: 2026-01-12 10:00 Cairo (Monday) == 08:00Z
  const nowMon = new Date('2026-01-12T08:00:00.000Z');

  // Student A has NO enrollments and NO sessions, while Student B has Group 1 on Tuesday 18:00.
  // Student A must NEVER inherit Student B's group lesson.
  const noLessonA = findNextUpcomingLessonForStudent({
    student: studentA,
    groups: [group1],
    enrollments: [enrollmentGroupB],
    sessions: [
      {
        id: 'ses_b_priv',
        groupId: '',
        studentId: 'stu_b',
        title: 'Private B',
        date: '2026-01-12',
        dayName: 'الإثنين',
        month: 1,
        year: 2026,
        startTime: '15:00',
        status: 'scheduled',
        pricePerStudent: 250,
        createdAt: '2026-01-01T10:00:00.000Z',
      },
    ],
    now: nowMon,
  });
  assert.equal(noLessonA, null, 'Student A must NOT see Student B private or group lessons');

  // Student B resolves next lesson = Student B's Monday 15:00 private session (earlier than Tuesday 18:00 group)
  const nextB = findNextUpcomingLessonForStudent({
    student: studentB,
    groups: [group1],
    enrollments: [enrollmentGroupB],
    sessions: [
      {
        id: 'ses_b_priv',
        groupId: '',
        studentId: 'stu_b',
        title: 'Private B',
        date: '2026-01-12',
        dayName: 'الإثنين',
        month: 1,
        year: 2026,
        startTime: '15:00',
        status: 'scheduled',
        pricePerStudent: 250,
        createdAt: '2026-01-01T10:00:00.000Z',
      },
    ],
    now: nowMon,
  });
  assert.ok(nextB, 'Student B must resolve private session');
  assert.equal(nextB!.dateStr, '2026-01-12');
  assert.equal(nextB!.timeStr, '15:00');
  assert.equal(nextB!.isPrivate, true);

  // If that Monday private session is cancelled, Student B automatically advances to Tuesday 18:00 group lesson
  const nextBAfterCancel = findNextUpcomingLessonForStudent({
    student: studentB,
    groups: [group1],
    enrollments: [enrollmentGroupB],
    sessions: [
      {
        id: 'ses_b_priv',
        groupId: '',
        studentId: 'stu_b',
        title: 'Private B',
        date: '2026-01-12',
        dayName: 'الإثنين',
        month: 1,
        year: 2026,
        startTime: '15:00',
        status: 'cancelled',
        pricePerStudent: 250,
        createdAt: '2026-01-01T10:00:00.000Z',
      },
    ],
    now: nowMon,
  });
  assert.ok(nextBAfterCancel, 'Student B should advance to Tuesday group lesson');
  assert.equal(nextBAfterCancel!.dateStr, '2026-01-13');
  assert.equal(nextBAfterCancel!.timeStr, '18:00');
  assert.equal(nextBAfterCancel!.isPrivate, false);
  assert.equal(nextBAfterCancel!.groupId, 'grp_1');

  // Verify Mode B missing lesson notice without creating fake lessons
  const remModeBUnscheduled = {
    id: 'srem_unsched',
    studentId: 'stu_a',
    title: 'اعمل امتحان للطالب في الحصة الجاية',
    scheduleMode: 'next_lesson' as const,
    status: 'pending' as const,
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-01-10T10:00:00.000Z',
  };
  const resolvedMissing = resolveStudentReminder(remModeBUnscheduled, {
    student: studentA,
    groups: [group1],
    enrollments: [enrollmentGroupB],
    sessions: [],
    now: nowMon,
  });
  assert.equal(resolvedMissing.missingLesson, true);
  assert.equal(resolvedMissing.triggerDate, null);
  assert.equal(resolvedMissing.reminder.scheduleMode, 'next_lesson');
  console.log('  OK: Cairo TZ offsets, student isolation, cancellation fallback, and Mode B integrity passed.');

  // ---------------------------------------------------------------------------
  // PART 2 & 3 & 4: Full Client DB + Scheduler + SQLite Restart + Worker D1 Sync
  // ---------------------------------------------------------------------------
  const migrationPath = path.resolve(process.cwd(), 'cloudflare/migrations/0001_clean_schema.sql');
  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const d1 = await createD1SqliteDatabase(migrationSql);
  const bucket = new MemoryOrDiskR2Bucket();
  const env = makeWorkerEnv(d1, bucket);

  let persistedSqliteBytes: Uint8Array | null = null;
  let forceOffline = false;
  let syncOpsCount = 0;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.startsWith('https://classy-reminders.local')) {
      if (forceOffline) throw new Error('Simulated offline');
      const req = input instanceof Request ? input : new Request(urlStr, init);
      if (urlStr.includes('/api/sync/ops') && req.method === 'POST') {
        syncOpsCount++;
      }
      return handleWorkerRequest(req, env);
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    const {
      db,
      initLocalDatabase,
      closeAndReopenLocalDbForTests,
      resetAllStorageForTests,
    } = await import('../../src/utils/storage');
    const { setCustomProductionApiUrl } = await import('../../src/config/api');
    const {
      computeDesiredScheduledNotifications,
      reconcileScheduledNotifications,
      dispatchDueStudentReminders,
      evaluateNotifications,
    } = await import('../../src/utils/notificationCenter');

    setWebSqlitePersistenceAdapter({
      readBytes: async () => (persistedSqliteBytes ? new Uint8Array(persistedSqliteBytes) : null),
      writeBytes: async (bytes) => {
        persistedSqliteBytes = new Uint8Array(bytes);
      },
      clearBytes: async () => {
        persistedSqliteBytes = null;
      },
    });

    setCustomProductionApiUrl('https://classy-reminders.local');
    await resetAllStorageForTests();
    await initLocalDatabase();

    console.log('[2/4] Testing notification scheduling, due dispatch, duplicate prevention & tap payload...');
    const reg = await db.registerAccount({
      name: 'أ. كريم',
      email: 'karim.reminders@example.test',
      password: 'StrongPassword123!',
      subject: 'رياضيات',
    });
    assert.equal(reg.success, true);
    const teacherId = reg.user!.id;
    await db.performFullSync(teacherId, true);

    const stu1Id = 'stu_rem_1';
    const stu2Id = 'stu_rem_2';
    await db.saveStudentAsync({
      id: stu1Id,
      userId: teacherId,
      name: 'يوسف طارق',
      phone: '01033333333',
      gradeLevel: 'الأول الثانوي',
      status: 'active',
      avatarColor: '#17375E',
      createdAt: new Date().toISOString(),
    });
    await db.saveStudentAsync({
      id: stu2Id,
      userId: teacherId,
      name: 'مريم حسن',
      phone: '01044444444',
      gradeLevel: 'الأول الثانوي',
      status: 'active',
      avatarColor: '#17375E',
      createdAt: new Date().toISOString(),
    });

    // Give stu1 an upcoming private session 2 days from now at 17:30 Cairo
    const futureMs = Date.now() + 2 * 24 * 60 * 60 * 1000;
    const futureDateStr = new Date(futureMs).toISOString().slice(0, 10);
    await db.saveSessionAsync({
      id: 'ses_rem_future_1',
      userId: teacherId,
      groupId: '',
      studentId: stu1Id,
      title: 'درس رياضة',
      date: futureDateStr,
      dayName: 'الأربعاء',
      month: 1,
      year: 2026,
      startTime: '17:30',
      status: 'scheduled',
      pricePerStudent: 200,
      createdAt: new Date().toISOString(),
    });

    // Save two reminders for stu1 (multiple reminders per student): Mode B + Mode A overdue
    const remNext = await db.saveStudentReminderAsync({
      id: 'srem_next_1',
      userId: teacherId,
      studentId: stu1Id,
      title: 'اعمل امتحان للطالب في الحصة الجاية',
      notes: 'تغطية الوحدة الثانية',
      scheduleMode: 'next_lesson',
      status: 'pending',
    });
    const remFixedPast = await db.saveStudentReminderAsync({
      id: 'srem_fixed_due',
      userId: teacherId,
      studentId: stu1Id,
      title: 'راجع الواجب مع الطالب',
      scheduleMode: 'fixed',
      targetDate: '2025-01-10',
      targetTime: '14:00',
      scheduledAt: cairoDateTimeToDate('2025-01-10', '14:00')!.toISOString(),
      status: 'pending',
    });

    // Ensure Mode B never mutated into Mode A
    assert.equal(remNext.scheduleMode, 'next_lesson');
    assert.equal(remFixedPast.scheduleMode, 'fixed');

    // Compute scheduled local notifications
    const desired = computeDesiredScheduledNotifications({ userId: teacherId, isEn: false });
    const scheduledForRemNext = desired.find((d) => d.key === 'stu_rem_srem_next_1');
    assert.ok(scheduledForRemNext, 'Mode B reminder must appear in desired local notifications');
    assert.equal(scheduledForRemNext!.title, 'تنبيه Classy — يوسف طارق');
    assert.ok(scheduledForRemNext!.body.includes('اعمل امتحان للطالب في الحصة الجاية'));
    assert.equal(scheduledForRemNext!.extra.actionType, 'open_student');
    assert.equal(scheduledForRemNext!.extra.studentId, stu1Id);
    assert.equal(
      scheduledForRemNext!.triggerAt,
      cairoDateTimeToDate(futureDateStr, '17:30')!.toISOString()
    );

    // Reschedule student's session time -> reconcile must update notification trigger automatically
    await db.saveSessionAsync({
      id: 'ses_rem_future_1',
      userId: teacherId,
      groupId: '',
      studentId: stu1Id,
      title: 'درس رياضة',
      date: futureDateStr,
      dayName: 'الأربعاء',
      month: 1,
      year: 2026,
      startTime: '20:00',
      status: 'scheduled',
      pricePerStudent: 200,
      createdAt: new Date().toISOString(),
    });
    const recRes = await reconcileScheduledNotifications({ userId: teacherId, isEn: false });
    assert.ok(recRes.scheduledCount >= 1);
    const updatedDesired = computeDesiredScheduledNotifications({ userId: teacherId, isEn: false });
    const updatedNextNotif = updatedDesired.find((d) => d.key === 'stu_rem_srem_next_1');
    assert.equal(
      updatedNextNotif!.triggerAt,
      cairoDateTimeToDate(futureDateStr, '20:00')!.toISOString(),
      'Mode B reminder must automatically reschedule when lesson time is edited'
    );

    // Due reminder dispatch sets notifiedAt and does NOT duplicate
    const dispatchedFirst = await dispatchDueStudentReminders({ userId: teacherId, isEn: false });
    assert.equal(dispatchedFirst, 1, 'Past fixed reminder must be marked/dispatched once');
    const afterNotify = db.getRemindersForStudent(stu1Id, teacherId).find((r) => r.id === 'srem_fixed_due');
    assert.ok(afterNotify?.notifiedAt, 'notifiedAt must be stamped to prevent duplicate alerts');
    const dispatchedSecond = await dispatchDueStudentReminders({ userId: teacherId, isEn: false });
    assert.equal(dispatchedSecond, 0, 'Duplicate dispatch must be prevented');

    // Notification Center evaluates overdue pending reminder cleanly
    const inAppList = evaluateNotifications({ userId: teacherId, lang: 'ar' });
    const dueCard = inAppList.find((i) => i.id === 'notif_stu_rem_srem_fixed_due');
    assert.ok(dueCard, 'Overdue student reminder must surface in Notification Center');
    assert.equal(dueCard!.actionType, 'open_student');
    assert.equal(dueCard!.studentId, stu1Id);

    // Complete fixed reminder -> MUST stay visible in student reminder history
    await db.completeStudentReminderAsync('srem_fixed_due', teacherId);
    const stu1RemindersAfterComplete = db.getRemindersForStudent(stu1Id, teacherId);
    assert.equal(stu1RemindersAfterComplete.length, 2, 'Completed reminder must remain in student history');
    const doneRec = stu1RemindersAfterComplete.find((r) => r.id === 'srem_fixed_due');
    assert.equal(doneRec?.status, 'completed');
    assert.ok(doneRec?.completedAt);

    // Check strict student filtering on UI query
    assert.equal(db.getRemindersForStudent(stu2Id, teacherId).length, 0);
    console.log('  OK: Scheduler updates, duplicate prevention, Notification Center, and history retention passed.');

    // -------------------------------------------------------------------------
    // PART 3: Offline SQLite + Cold Restart + Reconnect D1 Sync + Device B Pull
    // -------------------------------------------------------------------------
    console.log('[3/4] Testing Offline SQLite -> Cold Restart -> D1 Sync -> Device B Pull...');
    forceOffline = true;
    await db.saveStudentReminderAsync({
      id: 'srem_offline_stu2',
      userId: teacherId,
      studentId: stu2Id,
      title: 'تذكير دفع الباقة',
      notes: 'أونلاين عند الاتصال',
      scheduleMode: 'fixed',
      targetDate: '2026-04-20',
      targetTime: '19:15',
      scheduledAt: cairoDateTimeToDate('2026-04-20', '19:15')!.toISOString(),
      status: 'pending',
    });

    const outboxBeforeRestart = db.getOutboxOps(teacherId).filter((o) => o.status !== 'synced');
    assert.ok(
      outboxBeforeRestart.some((o) => o.entityType === 'studentReminder' && o.entityId === 'srem_offline_stu2'),
      'Offline reminder must enqueue outbox op'
    );

    // Simulate process death & cold SQLite restart
    await closeAndReopenLocalDbForTests();
    const reopenedStu2Reminders = db.getRemindersForStudent(stu2Id, teacherId);
    assert.equal(reopenedStu2Reminders.length, 1);
    assert.equal(reopenedStu2Reminders[0].title, 'تذكير دفع الباقة');

    // Reconnect and sync (plus verify retry idempotency)
    forceOffline = false;
    const syncRes1 = await db.performFullSync(teacherId, true);
    assert.equal(syncRes1.success, true, `Expected sync success, got ${syncRes1.message}`);
    const opsCallsAfterSync1 = syncOpsCount;
    const syncRes2 = await db.performFullSync(teacherId, true);
    assert.equal(syncRes2.success, true);

    const d1Rows = await d1
      .prepare('SELECT id, student_id, title, schedule_mode, status FROM student_reminders WHERE teacher_id = ? AND deleted = 0')
      .bind(teacherId)
      .all<any>();
    assert.equal(d1Rows.results.length, 3, 'All 3 reminders must exist in D1 after sync');
    assert.equal(
      d1Rows.results.find((r: any) => r.id === 'srem_fixed_due')?.status,
      'completed',
      'Completed status must persist to D1'
    );
    assert.ok(opsCallsAfterSync1 >= 1);

    // Wipe local client cleanly (Device B) and log in -> deltas restore all reminders intact
    persistedSqliteBytes = null;
    await resetAllStorageForTests();
    mockStorage.clear();
    setCustomProductionApiUrl('https://classy-reminders.local');
    await initLocalDatabase();
    const loginDeviceB = await db.login('karim.reminders@example.test', 'StrongPassword123!');
    assert.equal(loginDeviceB.success, true);
    await db.performFullSync(loginDeviceB.user!.id, true);

    const deviceBStu1 = db.getRemindersForStudent(stu1Id, teacherId);
    const deviceBStu2 = db.getRemindersForStudent(stu2Id, teacherId);
    assert.equal(deviceBStu1.length, 2, 'Device B must receive all reminders for stu1');
    assert.equal(deviceBStu2.length, 1, 'Device B must receive reminder for stu2');
    assert.equal(deviceBStu1.find((r) => r.id === 'srem_fixed_due')?.status, 'completed');
    assert.equal(deviceBStu1.find((r) => r.id === 'srem_next_1')?.scheduleMode, 'next_lesson');
    console.log('  OK: Offline SQLite, cold restart, D1 commit, and Device B delta restore passed.');

    // -------------------------------------------------------------------------
    // PART 4: Delete Tombstone Sync & Cascade Student Delete
    // -------------------------------------------------------------------------
    console.log('[4/4] Testing reminder deletion tombstone & student cascade delete...');
    await db.deleteStudentReminderAsync('srem_offline_stu2', teacherId);
    await db.performFullSync(teacherId, true);
    const d1DeletedCheck = await d1
      .prepare('SELECT deleted FROM student_reminders WHERE teacher_id = ? AND id = ?')
      .bind(teacherId, 'srem_offline_stu2')
      .first<any>();
    assert.equal(d1DeletedCheck?.deleted, 1, 'Deleted reminder must be tombstoned on D1');

    // Cascade delete when student 1 is permanently removed
    db.deleteStudentPermanently(stu1Id, teacherId);
    assert.equal(db.getRemindersForStudent(stu1Id, teacherId).length, 0);
    await db.performFullSync(teacherId, true);
    const d1ActiveCount = await d1
      .prepare('SELECT COUNT(*) as cnt FROM student_reminders WHERE teacher_id = ? AND deleted = 0')
      .bind(teacherId)
      .first<any>();
    assert.equal(d1ActiveCount?.cnt, 0, 'Deleting student permanently must tombstone remaining D1 reminders');
    console.log('  OK: Deletion tombstones and student cascade cleanup passed.');

    console.log('================================================================');
    console.log('ALL STUDENT REMINDER TESTS PASSED!');
    console.log('================================================================');
  } finally {
    globalThis.fetch = originalFetch;
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    setWebSqlitePersistenceAdapter(null);
  }
}

runTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('TEST FAILED:', err);
    process.exit(1);
  });
