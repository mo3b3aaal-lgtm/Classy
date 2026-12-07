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

async function runSessionBillingTests() {
  console.log('================================================================');
  console.log('SESSION-BASED MONTHLY BILLING TESTS');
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
      name: 'معلم اختبار المحاسبة بالحصة',
      email: 'session.billing@example.test',
      password: 'SessionBilling123!',
      subject: 'رياضيات',
    });
    assert.equal(reg.success, true, `registerAccount failed: ${reg.error}`);
    const teacherId = reg.user!.id;
    await db.performFullSync(teacherId, true);

    let seq = 0;

    async function seedEnrollment(label: string) {
      seq += 1;
      const n = seq;
      const groupId = `grp_sb_${n}`;
      const studentId = `stu_sb_0${n}`;
      const enrollmentId = `enr_sb_${n}`;
      await db.saveGroupAsync({
        id: groupId,
        userId: teacherId,
        name: label,
        subject: 'رياضيات',
        gradeLevel: 'الثالث الثانوي',
        scheduleDays: ['saturday'],
        scheduleTime: '16:00',
        billingType: 'monthly',
        billingMode: 'monthly',
        defaultPrice: 800,
        baseSessionsPerMonth: 8,
        createdAt: new Date().toISOString(),
      } as any);
      await db.saveStudentAsync({
        id: studentId,
        userId: teacherId,
        name: label,
        phone: `0140000${n}0000`,
        gradeLevel: 'الثالث الثانوي',
        status: 'active',
        avatarColor: '#1E3A5F',
        createdAt: new Date().toISOString(),
      } as any);
      db.updateEnrollment({
        id: enrollmentId,
        userId: teacherId,
        studentId,
        groupId,
        serviceType: 'group',
        billingType: 'monthly',
        billingMode: 'monthly',
        customPrice: 800,
        baseSessionsPerMonth: 8,
        sessionCredit: 0,
        financialCredit: 0,
        discount: 0,
        status: 'active',
        joinedAt: '2027-01-01',
        startDate: '2027-01-01',
        createdAt: '2027-01-01T00:00:00.000Z',
      } as any);
      return { enrollmentId, groupId, studentId };
    }

    async function addSessions(
      ids: { enrollmentId: string; groupId: string; studentId: string },
      month: number,
      count: number
    ) {
      for (let i = 0; i < count; i++) {
        const day = String(5 + i * 7).padStart(2, '0');
        const sessionId = `ses_sb_${ids.enrollmentId}_${month}_${i}`;
        await db.saveSessionAsync({
          id: sessionId,
          userId: teacherId,
          groupId: ids.groupId,
          enrollmentId: ids.enrollmentId,
          title: `حصة ${month}/${i + 1}`,
          date: `2027-${String(month).padStart(2, '0')}-${day}`,
          dayName: 'الأحد',
          month,
          year: 2027,
          startTime: '16:00',
          endTime: '17:00',
          status: 'completed',
        } as any);
        await db.saveAttendanceBatchAsync(sessionId, [
          {
            id: `att_sb_${ids.enrollmentId}_${month}_${i}`,
            userId: teacherId,
            sessionId,
            studentId: ids.studentId,
            enrollmentId: ids.enrollmentId,
            status: 'present',
            isCharged: true,
          } as any,
        ]);
      }
    }

    async function pay(
      ids: { enrollmentId: string; groupId: string; studentId: string },
      amount: number,
      month: number
    ) {
      await db.recordPaymentAsync({
        userId: teacherId,
        studentId: ids.studentId,
        enrollmentId: ids.enrollmentId,
        groupId: ids.groupId,
        amount,
        paymentType: 'specific_month',
        targetMonth: month,
        targetYear: 2027,
        paymentMethod: 'cash',
        date: `2027-${String(month).padStart(2, '0')}-02`,
        month,
        year: 2027,
      } as any);
    }

    function rowOf(enrollmentId: string, month: number) {
      const summary = db.calculateEnrollmentFinancials(enrollmentId);
      assert.ok(summary, `no summary for ${enrollmentId}`);
      const found = summary!.monthlyLedger.find((r: any) => r.year === 2027 && r.month === month);
      assert.ok(found, `month 2027-${month} missing from the ledger of ${enrollmentId}`);
      return { row: found!, summary: summary! };
    }

    // -----------------------------------------------------------------------
    // CASE 1: sessions taken inside a month are charged at the session price
    // 800 / 8 base sessions = 100 per session; 3 sessions -> 300
    // -----------------------------------------------------------------------
    console.log('[1/7] Three sessions taken in January...');
    const a = await seedEnrollment('طالب ثلاث حصص');
    await addSessions(a, 1, 3);
    await pay(a, 800, 1);
    const jan = rowOf(a.enrollmentId, 1);
    console.log(
      `      january: required=${jan.row.totalRequired} paid=${jan.row.totalPaid} remaining=${jan.row.remaining} status=${jan.row.status}`
    );
    assert.equal(jan.row.totalRequired, 300, 'Three sessions at 100 must require 300, not the 800 monthly price');
    assert.equal(jan.row.totalPaid, 800, 'The payment is preserved in full');
    assert.equal(jan.row.remaining, 0, 'The payment covers the sessions taken');
    assert.equal(jan.row.status, 'fully_paid', 'The month is paid');
    console.log('  OK: sessions taken are charged at the session price.');

    // -----------------------------------------------------------------------
    // CASE 2: a month with no session at all costs nothing
    // -----------------------------------------------------------------------
    console.log('[2/7] February with no session at all...');
    await pay(a, 1, 2); // token payment, only to bring February into the ledger
    const feb = rowOf(a.enrollmentId, 2);
    console.log(
      `      february: required=${feb.row.totalRequired} paid=${feb.row.totalPaid} remaining=${feb.row.remaining} status=${feb.row.status}`
    );
    assert.equal(feb.row.totalRequired, 0, 'A month with no session must require nothing');
    assert.equal(feb.row.remaining, 0, 'Nothing is due for an empty month');
    assert.equal(feb.row.status, 'fully_paid', 'An empty month must not read as unpaid');
    console.log('  OK: an empty month costs nothing.');

    // -----------------------------------------------------------------------
    // CASE 3: the leftover balance carries untouched across three months
    // -----------------------------------------------------------------------
    console.log('[3/7] Balance carried across February, March and April...');
    await pay(a, 1, 3); // token payment, only to bring March into the ledger
    await addSessions(a, 4, 2);
    const mar = rowOf(a.enrollmentId, 3);
    const apr = rowOf(a.enrollmentId, 4);
    console.log(
      `      march: required=${mar.row.totalRequired} remaining=${mar.row.remaining} | april: required=${apr.row.totalRequired} remaining=${apr.row.remaining}`
    );
    assert.equal(mar.row.totalRequired, 0, 'March has no session, so it requires nothing');
    assert.equal(apr.row.totalRequired, 200, 'Two sessions in April require 200');
    assert.equal(apr.row.remaining, 0, 'The April sessions are covered by the balance carried from January');
    console.log('  OK: the balance carried and paid the April sessions.');

    // -----------------------------------------------------------------------
    // CASE 4: the balance is consumed exactly once and never zeroed or expired
    // May: 4 sessions = 400; the carried balance is 302 at this point.
    // -----------------------------------------------------------------------
    console.log('[4/7] The balance is spent, never reset, by later months...');
    await addSessions(a, 5, 4);
    const may = rowOf(a.enrollmentId, 5);
    console.log(
      `      may: required=${may.row.totalRequired} remaining=${may.row.remaining} | summary due=${may.summary.totalDue} paid=${may.summary.totalPaid} remaining=${may.summary.remaining}`
    );
    assert.equal(may.row.totalRequired, 400, 'Four sessions in May require 400');
    assert.equal(may.row.remaining, 98, 'The remaining carried balance (302) is applied, so 98 is left');
    assert.equal(may.summary.totalDue, 900, 'Total charged is the sum of sessions taken: 300 + 200 + 400');
    assert.equal(may.summary.totalPaid, 802, 'Every payment is still counted, nothing was reset');
    assert.equal(may.summary.remaining, 98, 'Only the genuinely uncovered amount remains');
    console.log('  OK: the balance was consumed, not expired.');

    // -----------------------------------------------------------------------
    // Extra: a paid student who never attends keeps the money, and owes nothing
    // -----------------------------------------------------------------------
    console.log('[extra] A payment with no session ever taken...');
    const b = await seedEnrollment('طالب دفع ولم يحضر');
    await pay(b, 800, 1);
    const bSummary = db.calculateEnrollmentFinancials(b.enrollmentId);
    assert.ok(bSummary);
    const bJan = bSummary!.monthlyLedger.find((r: any) => r.month === 1 && r.year === 2027);
    console.log(
      `      january: required=${bJan?.totalRequired} paid=${bSummary!.totalPaid} due=${bSummary!.totalDue} remaining=${bSummary!.remaining}`
    );
    assert.equal(bJan?.totalRequired, 0, 'No session means nothing is charged');
    assert.equal(bSummary!.totalPaid, 800, 'The paid money is preserved');
    assert.equal(bSummary!.totalDue, 0, 'Nothing is due');
    assert.equal(bSummary!.remaining, 0, 'Nothing remains');
    console.log('  OK: paid money survives untouched with no session.');

    // -----------------------------------------------------------------------
    // CASE 5: the payment reminder uses the same maths as the ledger
    // -----------------------------------------------------------------------
    console.log('[5/7] Reminder amounts match the ledger...');
    const { evaluateStudentPaymentAlerts } = await import('../../src/utils/studentPaymentAlerts');
    const allStudents = db.getStudents(teacherId);
    const allGroups = db.getGroups(teacherId);
    const allEnrollments = db.getEnrollments(teacherId);
    const allSessions = db.getSessions(teacherId);
    const allPayments = db.getPayments(teacherId);
    const allAttendance = allStudents.flatMap((st: any) => db.getStudentAttendance(st.id));
    const alertsMap = evaluateStudentPaymentAlerts({
      students: allStudents,
      groups: allGroups,
      enrollments: allEnrollments,
      sessions: allSessions,
      allAttendance,
      payments: allPayments,
      referenceDateStr: '2027-05-20',
    } as any);
    for (const [enrollmentId, studentId, label] of [
      [a.enrollmentId, a.studentId, 'student with sessions'],
      [b.enrollmentId, b.studentId, 'student who never attended'],
    ]) {
      const alert = alertsMap.get(studentId) as any;
      const ledger = db.calculateEnrollmentFinancials(enrollmentId)!;
      console.log(
        `      ${label}: reminder outstanding=${alert?.outstandingAmount} | ledger remaining=${ledger.remaining} (due=${ledger.totalDue})`
      );
      assert.equal(
        alert?.outstandingAmount,
        ledger.remaining,
        `The reminder must report the same remaining amount as the ledger (${label})`
      );
      assert.equal(
        alert?.hasOutstandingPayment,
        ledger.remaining > 0,
        `The reminder must agree with the ledger on whether anything is owed (${label})`
      );
    }
    console.log('  OK: reminder and ledger agree on what is owed.');


    // -----------------------------------------------------------------------
    // CASE 6: the cutover. Identical month data, one month on each side.
    // 2026-12 (before the cutover) keeps the legacy flat monthly price;
    // 2027-01 (the cutover month) charges the single session taken.
    // -----------------------------------------------------------------------
    console.log('[6/7] The cutover month...');
    const { isSessionBillingMonth, SESSION_BILLING_EFFECTIVE_FROM, sessionChargeFromPrices } = await import(
      '../../src/utils/billingPolicy'
    );
    assert.equal(isSessionBillingMonth(2026, 11), false, 'November 2026 is before the cutover');
    assert.equal(isSessionBillingMonth(2026, 12), false, 'December 2026 is before the cutover');
    assert.equal(
      isSessionBillingMonth(SESSION_BILLING_EFFECTIVE_FROM.year, SESSION_BILLING_EFFECTIVE_FROM.month),
      true,
      'The cutover month itself is billed the new way'
    );
    assert.equal(isSessionBillingMonth(2027, 2), true, 'Every month after the cutover is billed the new way');

    const c = await seedEnrollment('طالب الحد الفاصل');
    db.updateEnrollment({
      id: c.enrollmentId,
      userId: teacherId,
      studentId: c.studentId,
      groupId: c.groupId,
      serviceType: 'group',
      billingType: 'monthly',
      billingMode: 'monthly',
      customPrice: 800,
      baseSessionsPerMonth: 8,
      sessionCredit: 0,
      financialCredit: 0,
      discount: 0,
      status: 'active',
      joinedAt: '2026-12-01',
      startDate: '2026-12-01',
      createdAt: '2026-12-01T00:00:00.000Z',
    } as any);
    for (const [year, month] of [
      [2026, 12],
      [2027, 1],
    ]) {
      const sessionId = `ses_cut_${year}_${month}`;
      await db.saveSessionAsync({
        id: sessionId,
        userId: teacherId,
        groupId: c.groupId,
        enrollmentId: c.enrollmentId,
        title: `حصة ${year}-${month}`,
        date: `${year}-${String(month).padStart(2, '0')}-05`,
        dayName: 'الأحد',
        month,
        year,
        startTime: '16:00',
        endTime: '17:00',
        status: 'completed',
      } as any);
      await db.saveAttendanceBatchAsync(sessionId, [
        {
          id: `att_cut_${year}_${month}`,
          userId: teacherId,
          sessionId,
          studentId: c.studentId,
          enrollmentId: c.enrollmentId,
          status: 'present',
          isCharged: true,
        } as any,
      ]);
    }
    await db.recordPaymentAsync({
      userId: teacherId,
      studentId: c.studentId,
      enrollmentId: c.enrollmentId,
      groupId: c.groupId,
      amount: 800,
      paymentType: 'specific_month',
      targetMonth: 12,
      targetYear: 2026,
      paymentMethod: 'cash',
      date: '2026-12-02',
      month: 12,
      year: 2026,
    } as any);

    const cSummary = db.calculateEnrollmentFinancials(c.enrollmentId)!;
    const dec = cSummary.monthlyLedger.find((r: any) => r.year === 2026 && r.month === 12)!;
    const janNew = cSummary.monthlyLedger.find((r: any) => r.year === 2027 && r.month === 1)!;
    console.log(
      `      2026-12 (legacy): required=${dec.totalRequired} paid=${dec.totalPaid} remaining=${dec.remaining} status=${dec.status}`
    );
    console.log(
      `      2027-01 (session rule): required=${janNew.totalRequired} paid=${janNew.totalPaid} remaining=${janNew.remaining} status=${janNew.status}`
    );
    assert.equal(dec.totalRequired, 800, 'The month before the cutover keeps the flat monthly price');
    assert.equal(dec.remaining, 0, 'The month before the cutover keeps its own remaining');
    assert.equal(janNew.totalRequired, 100, 'The cutover month charges the single session at the session price');
    assert.equal(janNew.remaining, 100, 'Nothing was carried into the cutover month, so its session is uncovered');
    console.log('  OK: the cutover month is the first month billed the new way.');

    // -----------------------------------------------------------------------
    // CASE 7: the settled pricing rule. Every session costs the price in force on
    // its date, and a session beyond the base sessions costs the same price, not
    // a penalty price.
    // -----------------------------------------------------------------------
    console.log('[7/7] Extra sessions at the same session price...');
    const sixAtBase = sessionChargeFromPrices([100, 100, 100, 100, 100, 100], 8);
    const tenAtBase = sessionChargeFromPrices([100, 100, 100, 100, 100, 100, 100, 100, 100, 100], 8);
    const twelveAcrossChange = sessionChargeFromPrices(
      [100, 100, 100, 100, 100, 100, 100, 100, 150, 150, 150, 150],
      8
    );
    console.log(
      `      6 sessions=${sixAtBase.totalRequired} | 10 sessions=${tenAtBase.totalRequired} (base ${tenAtBase.basePrice} + extra ${tenAtBase.extraCharge}) | 12 across a price change=${twelveAcrossChange.totalRequired}`
    );
    assert.equal(sixAtBase.totalRequired, 600, 'Six sessions at 100 cost 600');
    assert.equal(tenAtBase.totalRequired, 1000, 'Two sessions beyond the base cost 100 each, not a penalty price');
    assert.equal(tenAtBase.extraCharge, 200, 'The extra part is the same session price');
    assert.equal(
      twelveAcrossChange.totalRequired,
      1400,
      'Eight sessions at 100 plus four at the new 150 cost 1400'
    );
    console.log('  OK: extra sessions are at the session price.');

    console.log('\n================================================================');
    console.log('SESSION BILLING SUMMARY: 7 / 7 CASES + EXTRA PASSED');
    console.log('================================================================');
  } finally {
    globalThis.fetch = originalFetch;
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    setWebSqlitePersistenceAdapter(null);
  }
}

runSessionBillingTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Session billing test failed:', err);
    process.exit(1);
  });
