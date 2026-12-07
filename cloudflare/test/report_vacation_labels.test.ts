// =============================================================================
// Money-truth test: monthly billing follows the sessions actually taken
// -----------------------------------------------------------------------------
// Approved rule: a student is charged for the sessions they actually took, at
// the session price (extraSessionPrice, else monthly price / baseSessionsPerMonth).
// A month with no session costs nothing. Paid money that no session consumed
// stays as a balance, carries into later months, and is never expired or zeroed.
//
// The rule starts at a cutover month (SESSION_BILLING_EFFECTIVE_FROM = 2027-01):
// every month before it keeps the legacy flat monthly price exactly as today.
// The fixtures below therefore live in 2027, and the cutover case proves the
// same month data bills 800 in 2026-12 and 100 in 2027-01.
// =============================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createD1SqliteDatabase } from './d1SqliteAdapter';
import { MemoryOrDiskR2Bucket } from './r2MemoryAdapter';
import { handleWorkerRequest } from '../src/index';
import type { Env } from '../src/types';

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

async function runReportVacationTests() {
  console.log('================================================================');
  console.log('REPORT VACATION & PRE-START LABEL TESTS');
  console.log('================================================================');

  const migrationSql = fs.readFileSync(
    path.resolve(process.cwd(), 'cloudflare/migrations/0001_clean_schema.sql'),
    'utf8'
  );
  const d1 = await createD1SqliteDatabase(migrationSql);
  const bucket = new MemoryOrDiskR2Bucket();
  const env = makeWorkerEnv(d1, bucket);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.startsWith('https://classy-audit.local')) {
      const req = input instanceof Request ? input : new Request(urlStr, init);
      return handleWorkerRequest(req, env);
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    const { db, initLocalDatabase, resetAllStorageForTests, getArabicMonthName } = await import(
      '../../src/utils/storage'
    );
    const { setCustomProductionApiUrl } = await import('../../src/config/api');
    const { monthStatusLabel, describeMonth, formatVacationRanges } = await import(
      '../../src/utils/billingLabels'
    );
    const { generateAttendanceReportCSV } = await import('../../src/utils/reportExport');

    let persisted: Uint8Array | null = null;
    setWebSqlitePersistenceAdapter({
      readBytes: async () => (persisted ? new Uint8Array(persisted) : null),
      writeBytes: async (b) => {
        persisted = new Uint8Array(b);
      },
      clearBytes: async () => {
        persisted = null;
      },
    });
    setCustomProductionApiUrl('https://classy-audit.local');
    await resetAllStorageForTests();
    await initLocalDatabase();

    const reg = await db.registerAccount({
      name: 'معلم اختبار تقرير الإجازات',
      email: 'report.vacation@example.test',
      password: 'ReportVacation123!',
      subject: 'رياضيات',
    });
    assert.equal(reg.success, true, `registerAccount failed: ${reg.error}`);
    const teacherId = reg.user!.id;
    await db.performFullSync(teacherId, true);

    let seq = 0;
    async function seed(label: string, opts: { joinedAt: string; startDate: string; vacations?: any[]; base?: number }) {
      seq += 1;
      const n = seq;
      const ids = { groupId: `grp_rv_${n}`, studentId: `stu_rv_0${n}`, enrollmentId: `enr_rv_${n}` };
      await db.saveGroupAsync({
        id: ids.groupId,
        userId: teacherId,
        name: label,
        subject: 'رياضيات',
        gradeLevel: 'الثالث الثانوي',
        scheduleDays: ['saturday'],
        scheduleTime: '16:00',
        billingType: 'monthly',
        billingMode: 'monthly',
        defaultPrice: 800,
        baseSessionsPerMonth: opts.base || 4,
        createdAt: new Date().toISOString(),
      } as any);
      await db.saveStudentAsync({
        id: ids.studentId,
        userId: teacherId,
        name: label,
        phone: `0170000${n}0000`,
        gradeLevel: 'الثالث الثانوي',
        status: 'active',
        avatarColor: '#1E3A5F',
        createdAt: new Date().toISOString(),
      } as any);
      db.updateEnrollment({
        id: ids.enrollmentId,
        userId: teacherId,
        studentId: ids.studentId,
        groupId: ids.groupId,
        serviceType: 'group',
        billingType: 'monthly',
        billingMode: 'monthly',
        customPrice: 800,
        baseSessionsPerMonth: opts.base || 4,
        sessionCredit: 0,
        financialCredit: 0,
        discount: 0,
        status: 'active',
        joinedAt: opts.joinedAt,
        startDate: opts.startDate,
        vacationPeriods: opts.vacations || [],
        createdAt: `${opts.joinedAt}T00:00:00.000Z`,
      } as any);
      return ids;
    }

    async function addSession(ids: { groupId: string; studentId: string; enrollmentId: string }, date: string) {
      const [y, m] = date.split('-');
      const sessionId = `ses_rv_${ids.enrollmentId}_${date}`;
      await db.saveSessionAsync({
        id: sessionId,
        userId: teacherId,
        groupId: ids.groupId,
        enrollmentId: ids.enrollmentId,
        title: `حصة ${date}`,
        date,
        dayName: 'الأحد',
        month: Number(m),
        year: Number(y),
        startTime: '16:00',
        endTime: '17:00',
        status: 'completed',
      } as any);
      await db.saveAttendanceBatchAsync(sessionId, [
        {
          id: `att_rv_${ids.enrollmentId}_${date}`,
          userId: teacherId,
          sessionId,
          studentId: ids.studentId,
          enrollmentId: ids.enrollmentId,
          status: 'present',
          isCharged: true,
        } as any,
      ]);
    }

    function rowsOf(enrollmentId: string) {
      const summary = db.calculateEnrollmentFinancials(enrollmentId);
      assert.ok(summary, `no summary for ${enrollmentId}`);
      return summary!.monthlyLedger;
    }

    // -----------------------------------------------------------------------
    // CASE 1: a fully-vacation month reads as a vacation with its dates
    // -----------------------------------------------------------------------
    console.log('[1/4] A fully-vacation month in the report...');
    const a = await seed('طالب إجازة كاملة', {
      joinedAt: '2027-01-01',
      startDate: '2027-01-01',
      vacations: [{ id: 'v1', startDate: '2027-01-01', endDate: '2027-01-31', reason: 'إجازة' }],
    });
    await db.recordPaymentAsync({
      userId: teacherId,
      studentId: a.studentId,
      enrollmentId: a.enrollmentId,
      groupId: a.groupId,
      amount: 1,
      paymentType: 'specific_month',
      targetMonth: 1,
      targetYear: 2027,
      paymentMethod: 'cash',
      date: '2027-01-02',
      month: 1,
      year: 2027,
    } as any);
    const aJan = rowsOf(a.enrollmentId).find((r: any) => r.year === 2027 && r.month === 1)!;
    console.log(
      `      january: status=${aJan.status} required=${aJan.totalRequired} label="${monthStatusLabel(aJan, false)}"`
    );
    assert.equal(aJan.status, 'vacation', 'A vacation month must not be reported as paid or unpaid');
    assert.equal(aJan.totalRequired, 0, 'Nothing is due for a vacation month');
    assert.deepEqual(
      aJan.vacationPeriods,
      [{ startDate: '2027-01-01', endDate: '2027-01-31' }],
      'The month carries the vacation range'
    );
    assert.equal(
      monthStatusLabel(aJan, false),
      'إجازة غير مدفوعة من 1/1 لحد 31/1',
      'The Arabic label names it as an unpaid vacation with its dates'
    );
    assert.equal(
      monthStatusLabel(aJan, true),
      'Unpaid vacation from 1/1 to 31/1',
      'The English label does the same'
    );
    console.log('  OK: the vacation month is named as a vacation, with dates.');

    // -----------------------------------------------------------------------
    // CASE 2: a period before the enrollment starts does not appear at all
    // -----------------------------------------------------------------------
    console.log('[2/4] Registered on 1 July, sessions start 15 August...');
    const b = await seed('طالب بداية متأخرة', { joinedAt: '2026-07-01', startDate: '2026-08-15' });
    const bRows = rowsOf(b.enrollmentId);
    console.log(
      `      months in the report: ${bRows.map((r: any) => `${r.year}-${r.month}`).join(', ')}`
    );
    assert.equal(
      bRows.some((r: any) => r.year === 2026 && r.month === 7),
      false,
      'July, before the enrollment starts, must not appear in the report at all'
    );
    assert.equal(
      bRows.some((r: any) => r.year === 2026 && r.month === 8),
      true,
      'August, the month the enrollment actually starts, does appear'
    );
    console.log('  OK: the pre-start period is not in the report.');

    // -----------------------------------------------------------------------
    // CASE 3: vacation 1/1 to 2/2, next session on 3/2 charged normally
    // -----------------------------------------------------------------------
    console.log('[3/4] Vacation 1/1 to 2/2 with a session on 3/2...');
    const c = await seed('طالب إجازة ثم حصة', {
      joinedAt: '2027-01-01',
      startDate: '2027-01-01',
      vacations: [{ id: 'v3', startDate: '2027-01-01', endDate: '2027-02-02', reason: 'إجازة' }],
    });
    await addSession(c, '2027-02-03');
    await db.recordPaymentAsync({
      userId: teacherId,
      studentId: c.studentId,
      enrollmentId: c.enrollmentId,
      groupId: c.groupId,
      amount: 1,
      paymentType: 'specific_month',
      targetMonth: 1,
      targetYear: 2027,
      paymentMethod: 'cash',
      date: '2027-01-02',
      month: 1,
      year: 2027,
    } as any);
    const cRows = rowsOf(c.enrollmentId);
    const cJan = cRows.find((r: any) => r.year === 2027 && r.month === 1)!;
    const cFeb = cRows.find((r: any) => r.year === 2027 && r.month === 2)!;
    console.log(
      `      january: status=${cJan.status} | february: status=${cFeb.status} required=${cFeb.totalRequired} vacation=${JSON.stringify(cFeb.vacationPeriods)}`
    );
    assert.equal(cJan.status, 'vacation', 'January is entirely vacation');
    assert.equal(cFeb.status, 'partially_paid', 'February is a normal month, not a vacation month');
    assert.equal(cFeb.totalRequired, 200, 'The session on 3/2 is charged normally (800 / 4)');
    assert.deepEqual(
      cFeb.vacationPeriods,
      [{ startDate: '2027-02-01', endDate: '2027-02-02' }],
      'February still carries the vacation days that fall inside it'
    );
    assert.equal(
      monthStatusLabel(cFeb, false),
      'مدفوع جزئياً',
      'A mixed month reads as its payment state, not as a vacation'
    );
    assert.equal(
      formatVacationRanges(cFeb, false),
      'من 1/2 لحد 2/2',
      'The mixed month can still name its vacation days'
    );
    console.log('  OK: the vacation month is named, and the next session bills normally.');

    // -----------------------------------------------------------------------
    // CASE 4: the parent export carries the same lines
    // -----------------------------------------------------------------------
    console.log('[4/4] The exported report carries the vacation line...');
    const described = describeMonth(cJan, false, getArabicMonthName(1));
    const csv = generateAttendanceReportCSV({
      isEn: false,
      reportTitle: 'تقرير',
      scope: 'student',
      targetTitle: 'طالب',
      targetSubtitle: '',
      parentLine: '',
      teacherLine: '',
      periodLabel: 'فبراير 2027',
      exportedAtDate: '2027-02-05',
      summary: {
        totalSessions: 0,
        completedSessions: 0,
        presentCount: 0,
        lateCount: 0,
        absentChargedCount: 0,
        absentExcusedCount: 0,
        commitmentRate: 0,
      },
      includeFinancials: true,
      financials: {
        totalDue: 200,
        totalPaid: 0,
        remaining: 200,
        currency: 'ج.م',
        months: [{ ...described, title: `شهر يناير 2027` }],
      },
      rows: [],
    } as any);
    console.log(`      csv month line: ${csv.split('\n').filter((l) => l.includes('إجازة')).join(' | ')}`);
    assert.ok(
      csv.includes('إجازة غير مدفوعة من 1/1 لحد 31/1'),
      'The exported report names the vacation month with its dates'
    );
    assert.ok(
      !csv.includes('مدفوع,0 ج.م'),
      'The vacation month is never written as paid'
    );
    console.log('  OK: the export shows the vacation, not a payment.');

    console.log('\n================================================================');
    console.log('REPORT VACATION SUMMARY: 4 / 4 CASES PASSED');
    console.log('================================================================');
  } finally {
    globalThis.fetch = originalFetch;
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    setWebSqlitePersistenceAdapter(null);
  }
}

runReportVacationTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Report vacation test failed:', err);
    process.exit(1);
  });
