// =============================================================================
// Money-truth regression test: vacation months on both sides of the cutover
// -----------------------------------------------------------------------------
// Before the session-billing cutover (2027-01) a monthly month keeps the legacy
// rule: a month whose every day is outside the enrollment's operational period
// (vacation, or before start / after end) carries no monthly base price, while a
// month with attendance actually recorded in it bills in full.
// From the cutover on, a month costs the sessions actually taken at the session
// price, so a vacation month with no session costs nothing on its own.
// =============================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createD1SqliteDatabase } from './d1SqliteAdapter';
import { MemoryOrDiskR2Bucket } from './r2MemoryAdapter';
import { handleWorkerRequest } from '../src/index';
import type { Env } from '../src/types';

// Minimal DOM/Storage polyfill for Node tsx execution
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
    host: 'classy-audit.local',
    hostname: 'classy-audit.local',
    port: '',
    origin: 'https://classy-audit.local',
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

function makeWorkerEnv(d1: any, bucket: MemoryOrDiskR2Bucket): Env {
  return {
    DB: d1,
    BUCKET: bucket as any,
    JWT_HMAC_SECRET: 'audit_test_jwt_hmac_secret_0123456789',
    DRIVE_TOKEN_ENCRYPTION_KEY: 'audit_test_drive_aes_key_0123456789',
    APP_ENV: 'test',
    SYNC_OPS_MAX_BATCH: '250',
  };
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function monthRange(year: number, month: number): { first: string; last: string; days: number } {
  const days = new Date(year, month, 0).getDate();
  return {
    first: `${year}-${pad(month)}-01`,
    last: `${year}-${pad(month)}-${pad(days)}`,
    days,
  };
}

async function runMoneyTests() {
  console.log('================================================================');
  console.log('VACATION BILLING MONEY-TRUTH TESTS');
  console.log('================================================================');

  const migrationPath = path.resolve(process.cwd(), 'cloudflare/migrations/0001_clean_schema.sql');
  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const d1 = await createD1SqliteDatabase(migrationSql);
  const bucket = new MemoryOrDiskR2Bucket();
  const env = makeWorkerEnv(d1, bucket);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.startsWith('https://classy-audit.local')) {
      const req = input instanceof Request ? input : new Request(urlStr, init);
      return handleWorkerRequest(req, env);
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    const { db, initLocalDatabase, resetAllStorageForTests } = await import('../../src/utils/storage');
    const { setCustomProductionApiUrl } = await import('../../src/config/api');

    let persistedSqliteBytes: Uint8Array | null = null;
    setWebSqlitePersistenceAdapter({
      readBytes: async () => (persistedSqliteBytes ? new Uint8Array(persistedSqliteBytes) : null),
      writeBytes: async (bytes) => {
        persistedSqliteBytes = new Uint8Array(bytes);
      },
      clearBytes: async () => {
        persistedSqliteBytes = null;
      },
    });

    setCustomProductionApiUrl('https://classy-audit.local');
    await resetAllStorageForTests();
    await initLocalDatabase();

    const reg = await db.registerAccount({
      name: 'معلم اختبار الإجازات',
      email: 'vacation.teacher@example.test',
      password: 'VacationPassword123!',
      subject: 'رياضيات',
    });
    assert.equal(reg.success, true, `registerAccount failed: ${reg.error}`);
    const teacherId = reg.user!.id;
    await db.performFullSync(teacherId, true);

    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;
    const cur = monthRange(curYear, curMonth);

    async function makeGroup(id: string, name: string) {
      await db.saveGroupAsync({
        id,
        userId: teacherId,
        name,
        subject: 'رياضيات',
        gradeLevel: 'الثالث الثانوي',
        scheduleDays: ['السبت'],
        scheduleTime: '16:00',
        billingType: 'monthly',
        billingMode: 'monthly',
        defaultPrice: 800,
        baseSessionsPerMonth: 4,
        createdAt: new Date().toISOString(),
      } as any);
    }

    async function makeStudent(id: string, name: string) {
      await db.saveStudentAsync({
        id,
        userId: teacherId,
        name,
        phone: `0100000${id.slice(-2).padStart(4, '0')}`,
        gradeLevel: 'الثالث الثانوي',
        status: 'active',
        avatarColor: '#1E3A5F',
        createdAt: new Date().toISOString(),
      } as any);
    }

    function monthRow(enrollmentId: string, year: number, month: number) {
      const summary = db.calculateEnrollmentFinancials(enrollmentId);
      assert.ok(summary, `no financial summary for ${enrollmentId}`);
      const row = summary!.monthlyLedger.find((r: any) => r.year === year && r.month === month);
      assert.ok(row, `month ${year}-${month} missing from ledger of ${enrollmentId}`);
      return row!;
    }

    // -----------------------------------------------------------------------
    // CASE 1: the whole current month is a vacation -> nothing is due
    // -----------------------------------------------------------------------
    console.log('[1/5] Current month entirely inside a vacation period...');
    await makeGroup('grp_vac_1', 'مجموعة إجازة الشهر الحالي');
    await makeStudent('stu_vac_01', 'طالب إجازة الشهر الحالي');
    db.updateEnrollment({
      id: 'enr_vac_1',
      userId: teacherId,
      studentId: 'stu_vac_01',
      groupId: 'grp_vac_1',
      serviceType: 'group',
      billingType: 'monthly',
      billingMode: 'monthly',
      customPrice: 800,
      baseSessionsPerMonth: 4,
      sessionCredit: 0,
      financialCredit: 0,
      discount: 0,
      status: 'active',
      joinedAt: '2026-01-01',
      startDate: '2026-01-01',
      vacationPeriods: [{ id: 'vac_1', startDate: cur.first, endDate: cur.last, reason: 'إجازة صيفية' }],
      createdAt: '2026-01-01T00:00:00.000Z',
    } as any);

    const row1 = monthRow('enr_vac_1', curYear, curMonth);
    console.log(
      `      current month ${curYear}-${curMonth}: basePrice=${row1.basePrice} totalRequired=${row1.totalRequired} status=${row1.status}`
    );
    assert.equal(row1.basePrice, 0, 'A month entirely covered by vacation must not charge the monthly base price');
    assert.equal(row1.totalRequired, 0, 'Nothing is due for a month entirely covered by vacation');
    assert.equal(row1.remaining, 0, 'Nothing remains due for a month entirely covered by vacation');
    assert.equal(row1.status, 'vacation', 'A fully-vacation month must read as a vacation, not as paid');
    assert.equal(row1.isVacationMonth, true, 'The month is flagged as a vacation month');
    assert.deepEqual(
      row1.vacationPeriods,
      [{ startDate: cur.first, endDate: cur.last }],
      'The month carries the vacation range so a report can name its dates'
    );
    console.log('  OK: a fully-vacation month bills nothing.');

    // -----------------------------------------------------------------------
    // CASE 2: a past month fully on vacation, with a payment already recorded
    // -----------------------------------------------------------------------
    console.log('[2/5] Past month entirely inside a vacation period, partially paid...');
    await makeGroup('grp_vac_2', 'مجموعة إجازة شهر سابق');
    await makeStudent('stu_vac_02', 'طالب إجازة شهر سابق');
    db.updateEnrollment({
      id: 'enr_vac_2',
      userId: teacherId,
      studentId: 'stu_vac_02',
      groupId: 'grp_vac_2',
      serviceType: 'group',
      billingType: 'monthly',
      billingMode: 'monthly',
      customPrice: 800,
      baseSessionsPerMonth: 4,
      sessionCredit: 0,
      financialCredit: 0,
      discount: 0,
      status: 'active',
      joinedAt: '2026-01-01',
      startDate: '2026-01-01',
      vacationPeriods: [{ id: 'vac_2', startDate: '2026-02-01', endDate: '2026-02-28', reason: 'إجازة' }],
      createdAt: '2026-01-01T00:00:00.000Z',
    } as any);
    await db.recordPaymentAsync({
      userId: teacherId,
      studentId: 'stu_vac_02',
      enrollmentId: 'enr_vac_2',
      groupId: 'grp_vac_2',
      amount: 300,
      paymentType: 'specific_month',
      targetMonth: 2,
      targetYear: 2026,
      paymentMethod: 'cash',
      date: '2026-02-10',
      month: 2,
      year: 2026,
    } as any);

    const row2 = monthRow('enr_vac_2', 2026, 2);
    console.log(
      `      february 2026: basePrice=${row2.basePrice} totalRequired=${row2.totalRequired} totalPaid=${row2.totalPaid} remaining=${row2.remaining} status=${row2.status}`
    );
    assert.equal(row2.basePrice, 0, 'A past month entirely covered by vacation must not charge the base price');
    assert.equal(row2.totalRequired, 0, 'Nothing is due for a past month entirely covered by vacation');
    assert.equal(row2.totalPaid, 300, 'Payments already recorded must be preserved untouched');
    assert.equal(row2.remaining, 0, 'An over-payment must not create a negative remainder');
    assert.equal(row2.status, 'vacation', 'A past fully-vacation month reads as a vacation, not as paid');
    assert.deepEqual(
      row2.vacationPeriods,
      [{ startDate: '2026-02-01', endDate: '2026-02-28' }],
      'The past vacation month carries its own date range'
    );
    console.log('  OK: past vacation month bills nothing and keeps the recorded payment.');

    // -----------------------------------------------------------------------
    // CASE 3: before the cutover a half-vacation month still bills the monthly
    // price, exactly as it does today (the session rule starts in 2027-01)
    // -----------------------------------------------------------------------
    console.log('[3/5] Pre-cutover month with no session taken...');
    await makeGroup('grp_vac_3', 'مجموعة إجازة جزئية');
    await makeStudent('stu_vac_03', 'طالب إجازة جزئية');
    db.updateEnrollment({
      id: 'enr_vac_3',
      userId: teacherId,
      studentId: 'stu_vac_03',
      groupId: 'grp_vac_3',
      serviceType: 'group',
      billingType: 'monthly',
      billingMode: 'monthly',
      customPrice: 800,
      baseSessionsPerMonth: 4,
      sessionCredit: 0,
      financialCredit: 0,
      discount: 0,
      status: 'active',
      joinedAt: '2026-01-01',
      startDate: '2026-01-01',
      vacationPeriods: [{ id: 'vac_3', startDate: '2026-03-01', endDate: '2026-03-15', reason: 'إجازة نصف الشهر' }],
      createdAt: '2026-01-01T00:00:00.000Z',
    } as any);
    await db.recordPaymentAsync({
      userId: teacherId,
      studentId: 'stu_vac_03',
      enrollmentId: 'enr_vac_3',
      groupId: 'grp_vac_3',
      amount: 800,
      paymentType: 'specific_month',
      targetMonth: 3,
      targetYear: 2026,
      paymentMethod: 'cash',
      date: '2026-03-20',
      month: 3,
      year: 2026,
    } as any);

    const row3 = monthRow('enr_vac_3', 2026, 3);
    console.log(
      `      march 2026: basePrice=${row3.basePrice} totalRequired=${row3.totalRequired} totalPaid=${row3.totalPaid} status=${row3.status}`
    );
    // Legacy rule, unchanged: the month has active days outside the vacation, so
    // it keeps billing the flat monthly price and keeps its own remaining.
    assert.equal(row3.basePrice, 800, 'A pre-cutover month keeps the flat monthly price');
    assert.equal(row3.totalRequired, 800, 'A pre-cutover month requires the monthly price');
    assert.equal(row3.totalPaid, 800, 'The recorded payment must be preserved');
    assert.equal(row3.remaining, 0, 'The payment covers the month');
    assert.equal(row3.status, 'fully_paid', 'A covered month reads as paid');
    console.log('  OK: a pre-cutover month keeps its figures.');

    // -----------------------------------------------------------------------
    // CASE 4: attendance actually recorded inside a fully-vacation month bills
    // -----------------------------------------------------------------------
    console.log('[4/5] Attendance recorded inside a vacation window still bills (legacy)...');
    await makeGroup('grp_vac_4', 'مجموعة حضور داخل الإجازة');
    await makeStudent('stu_vac_04', 'طالب حضور داخل الإجازة');
    db.updateEnrollment({
      id: 'enr_vac_4',
      userId: teacherId,
      studentId: 'stu_vac_04',
      groupId: 'grp_vac_4',
      serviceType: 'group',
      billingType: 'monthly',
      billingMode: 'monthly',
      customPrice: 800,
      baseSessionsPerMonth: 4,
      sessionCredit: 0,
      financialCredit: 0,
      discount: 0,
      status: 'active',
      joinedAt: '2026-01-01',
      startDate: '2026-01-01',
      vacationPeriods: [{ id: 'vac_4', startDate: '2026-04-01', endDate: '2026-04-30', reason: 'إجازة' }],
      createdAt: '2026-01-01T00:00:00.000Z',
    } as any);
    await db.saveSessionAsync({
      id: 'ses_vac_4',
      userId: teacherId,
      groupId: 'grp_vac_4',
      enrollmentId: 'enr_vac_4',
      title: 'حصة تعويضية',
      date: '2026-04-05',
      dayName: 'الأحد',
      month: 4,
      year: 2026,
      startTime: '16:00',
      endTime: '17:00',
      status: 'completed',
    } as any);
    await db.saveAttendanceBatchAsync('ses_vac_4', [
      {
        id: 'att_vac_4',
        userId: teacherId,
        sessionId: 'ses_vac_4',
        studentId: 'stu_vac_04',
        enrollmentId: 'enr_vac_4',
        status: 'present',
        isCharged: true,
      } as any,
    ]);

    const row4 = monthRow('enr_vac_4', 2026, 4);
    console.log(
      `      april 2026: basePrice=${row4.basePrice} attendedSessions=${row4.attendedSessions} totalRequired=${row4.totalRequired}`
    );
    assert.equal(row4.attendedSessions, 1, 'Recorded attendance must still be counted');
    // Legacy rule: attendance inside a fully-vacation month keeps billing it in
    // full at the flat monthly price (one session is within the four base ones).
    assert.equal(row4.basePrice, 800, 'A pre-cutover month with attendance keeps billing in full');
    assert.equal(row4.totalRequired, 800, 'The pre-cutover month requires the monthly price');
    console.log('  OK: attendance inside a vacation window still bills.');


    // -----------------------------------------------------------------------
    // CASE 5: from the cutover on, a vacation month with no session costs
    // nothing on its own, and a session taken inside a vacation still bills
    // -----------------------------------------------------------------------
    console.log('[5/5] The same vacation situation after the cutover...');
    await makeGroup('grp_vac_5', 'مجموعة إجازة بعد الحد الفاصل');
    await makeStudent('stu_vac_05', 'طالب إجازة بعد الحد الفاصل');
    db.updateEnrollment({
      id: 'enr_vac_5',
      userId: teacherId,
      studentId: 'stu_vac_05',
      groupId: 'grp_vac_5',
      serviceType: 'group',
      billingType: 'monthly',
      billingMode: 'monthly',
      customPrice: 800,
      baseSessionsPerMonth: 4,
      sessionCredit: 0,
      financialCredit: 0,
      discount: 0,
      status: 'active',
      joinedAt: '2027-01-01',
      startDate: '2027-01-01',
      vacationPeriods: [{ id: 'vac_5', startDate: '2027-01-01', endDate: '2027-02-28', reason: 'إجازة' }],
      createdAt: '2027-01-01T00:00:00.000Z',
    } as any);
    await db.recordPaymentAsync({
      userId: teacherId,
      studentId: 'stu_vac_05',
      enrollmentId: 'enr_vac_5',
      groupId: 'grp_vac_5',
      amount: 800,
      paymentType: 'specific_month',
      targetMonth: 1,
      targetYear: 2027,
      paymentMethod: 'cash',
      date: '2027-01-05',
      month: 1,
      year: 2027,
    } as any);
    await db.saveSessionAsync({
      id: 'ses_vac_5',
      userId: teacherId,
      groupId: 'grp_vac_5',
      enrollmentId: 'enr_vac_5',
      title: 'حصة تعويضية بعد الحد الفاصل',
      date: '2027-02-10',
      dayName: 'الأربعاء',
      month: 2,
      year: 2027,
      startTime: '16:00',
      endTime: '17:00',
      status: 'completed',
    } as any);
    await db.saveAttendanceBatchAsync('ses_vac_5', [
      {
        id: 'att_vac_5',
        userId: teacherId,
        sessionId: 'ses_vac_5',
        studentId: 'stu_vac_05',
        enrollmentId: 'enr_vac_5',
        status: 'present',
        isCharged: true,
      } as any,
    ]);

    const row5Jan = monthRow('enr_vac_5', 2027, 1);
    const row5Feb = monthRow('enr_vac_5', 2027, 2);
    console.log(
      `      january 2027: required=${row5Jan.totalRequired} paid=${row5Jan.totalPaid} remaining=${row5Jan.remaining} | february 2027: required=${row5Feb.totalRequired} remaining=${row5Feb.remaining}`
    );
    assert.equal(row5Jan.totalRequired, 0, 'A cutover vacation month with no session costs nothing');
    assert.equal(row5Jan.totalPaid, 800, 'The recorded payment is preserved in full');
    assert.equal(row5Jan.remaining, 0, 'Nothing is due for the empty vacation month');
    assert.equal(row5Feb.totalRequired, 200, 'A session taken inside the vacation bills at the session price (800/4)');
    assert.equal(row5Feb.remaining, 0, 'The January payment carries over and covers the February session');
    console.log('  OK: after the cutover a vacation month bills only the sessions taken.');

    console.log('\n================================================================');
    console.log('VACATION BILLING SUMMARY: 5 / 5 CASES PASSED');
    console.log('================================================================');
  } finally {
    globalThis.fetch = originalFetch;
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    setWebSqlitePersistenceAdapter(null);
  }
}

runMoneyTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Vacation billing test failed:', err);
    process.exit(1);
  });
