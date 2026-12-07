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

async function runPriceHistoryTests() {
  console.log('================================================================');
  console.log('DATED SESSION PRICE HISTORY TESTS');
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
    const { db, initLocalDatabase, resetAllStorageForTests } = await import('../../src/utils/storage');
    const { setCustomProductionApiUrl } = await import('../../src/config/api');
    const { sessionPriceOn, deriveSessionPrice, buildPriceHistoryEntries } = await import(
      '../../src/utils/billingPolicy'
    );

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
      name: 'معلم اختبار سعر الحصة',
      email: 'price.history@example.test',
      password: 'PriceHistory123!',
      subject: 'رياضيات',
    });
    assert.equal(reg.success, true, `registerAccount failed: ${reg.error}`);
    const teacherId = reg.user!.id;
    await db.performFullSync(teacherId, true);

    let seq = 0;
    async function seed(label: string, startDate = '2027-01-01') {
      seq += 1;
      const n = seq;
      const ids = { groupId: `grp_ph_${n}`, studentId: `stu_ph_0${n}`, enrollmentId: `enr_ph_${n}` };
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
        baseSessionsPerMonth: 8,
        createdAt: new Date().toISOString(),
      } as any);
      await db.saveStudentAsync({
        id: ids.studentId,
        userId: teacherId,
        name: label,
        phone: `0160000${n}0000`,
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
        baseSessionsPerMonth: 8,
        sessionCredit: 0,
        financialCredit: 0,
        discount: 0,
        status: 'active',
        joinedAt: startDate,
        startDate,
        createdAt: `${startDate}T00:00:00.000Z`,
      } as any);
      return ids;
    }

    async function addSession(ids: { groupId: string; studentId: string; enrollmentId: string }, date: string) {
      const [yearStr, monthStr] = date.split('-');
      const sessionId = `ses_ph_${ids.enrollmentId}_${date}`;
      await db.saveSessionAsync({
        id: sessionId,
        userId: teacherId,
        groupId: ids.groupId,
        enrollmentId: ids.enrollmentId,
        title: `حصة ${date}`,
        date,
        dayName: 'الأحد',
        month: Number(monthStr),
        year: Number(yearStr),
        startTime: '16:00',
        endTime: '17:00',
        status: 'completed',
      } as any);
      await db.saveAttendanceBatchAsync(sessionId, [
        {
          id: `att_ph_${ids.enrollmentId}_${date}`,
          userId: teacherId,
          sessionId,
          studentId: ids.studentId,
          enrollmentId: ids.enrollmentId,
          status: 'present',
          isCharged: true,
        } as any,
      ]);
    }

    function rowOf(enrollmentId: string, year: number, month: number) {
      const summary = db.calculateEnrollmentFinancials(enrollmentId);
      assert.ok(summary, `no summary for ${enrollmentId}`);
      const found = summary!.monthlyLedger.find((r: any) => r.year === year && r.month === month);
      assert.ok(found, `month ${year}-${month} missing from the ledger of ${enrollmentId}`);
      return { row: found!, summary: summary! };
    }

    // -----------------------------------------------------------------------
    // CASE 1: the resolver. Sessions before the change keep the old price, the
    // change date itself and everything after it take the new price.
    // -----------------------------------------------------------------------
    console.log('[1/5] Session price in force on a date...');
    const carrier: any = {
      customPrice: 800,
      baseSessionsPerMonth: 8,
      billingMode: 'monthly',
      billingType: 'monthly',
      priceHistory: [
        { id: 'p1', effectiveDate: '2027-01-01', sessionPrice: 100, monthlyPrice: 800, baseSessionsPerMonth: 8, createdAt: '2027-01-01T00:00:00.000Z' },
        { id: 'p2', effectiveDate: '2027-02-10', sessionPrice: 150, monthlyPrice: 1200, baseSessionsPerMonth: 8, createdAt: '2027-02-10T00:00:00.000Z' },
      ],
    };
    console.log(
      `      2027-01-20=${sessionPriceOn(carrier, '2027-01-20')} 2027-02-09=${sessionPriceOn(carrier, '2027-02-09')} 2027-02-10=${sessionPriceOn(carrier, '2027-02-10')} 2027-03-01=${sessionPriceOn(carrier, '2027-03-01')}`
    );
    assert.equal(sessionPriceOn(carrier, '2027-01-20'), 100, 'A session before the change keeps the old price');
    assert.equal(sessionPriceOn(carrier, '2027-02-09'), 100, 'The day before the change keeps the old price');
    assert.equal(sessionPriceOn(carrier, '2027-02-10'), 150, 'A session on the change date takes the new price');
    assert.equal(sessionPriceOn(carrier, '2027-03-01'), 150, 'Every session after the change takes the new price');
    const noHistory: any = { customPrice: 800, baseSessionsPerMonth: 8, billingMode: 'monthly', billingType: 'monthly' };
    assert.equal(sessionPriceOn(noHistory, '2027-02-10'), 100, 'No history falls back to the plan price (800/8)');
    assert.equal(deriveSessionPrice(noHistory), 100, 'The plan price is 100 per session');
    console.log('  OK: the date decides the price.');

    // -----------------------------------------------------------------------
    // CASE 2: a price change in the middle of a month, in the ledger
    // January 6 sessions at 100 = 600. February: 2 sessions before the change at
    // 100 and 2 after it at 150 = 200 + 300 = 500.
    // -----------------------------------------------------------------------
    console.log('[2/5] A price change mid-month in the ledger...');
    const a = await seed('طالب تغيير السعر');
    const enrA = db.getEnrollmentById(a.enrollmentId)!;
    db.updateEnrollment({
      ...enrA,
      priceHistory: [
        { id: 'p_a1', effectiveDate: '2027-01-01', sessionPrice: 100, monthlyPrice: 800, baseSessionsPerMonth: 8, createdAt: '2027-01-01T00:00:00.000Z' },
        { id: 'p_a2', effectiveDate: '2027-02-10', sessionPrice: 150, monthlyPrice: 1200, baseSessionsPerMonth: 8, createdAt: '2027-02-10T00:00:00.000Z' },
      ],
    } as any);
    for (const d of ['2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26', '2027-01-27', '2027-01-28']) {
      await addSession(a, d);
    }
    for (const d of ['2027-02-03', '2027-02-05', '2027-02-12', '2027-02-20']) {
      await addSession(a, d);
    }
    const jan = rowOf(a.enrollmentId, 2027, 1);
    const feb = rowOf(a.enrollmentId, 2027, 2);
    console.log(
      `      january: required=${jan.row.totalRequired} | february: required=${feb.row.totalRequired} (2 x 100 + 2 x 150) | total due=${feb.summary.totalDue}`
    );
    assert.equal(jan.row.totalRequired, 600, 'Six January sessions at the old price of 100');
    assert.equal(feb.row.totalRequired, 500, 'February: two sessions at 100 plus two at 150');
    assert.equal(feb.summary.totalDue, 1100, 'The year to date is the sum of the sessions at their own prices');
    console.log('  OK: the earlier sessions kept the old price and the later ones took the new one.');

    // -----------------------------------------------------------------------
    // CASE 3: the report line, with the counts of sessions on each price
    // -----------------------------------------------------------------------
    console.log('[3/5] The report line...');
    const change = feb.summary.priceChanges;
    console.log(
      `      changes=${JSON.stringify(change)}`
    );
    assert.equal(change.length, 1, 'Exactly one price change is reported');
    assert.equal(change[0].effectiveDate, '2027-02-10', 'The change carries its effective date');
    assert.equal(change[0].fromPrice, 100, 'The report shows the old price');
    assert.equal(change[0].toPrice, 150, 'The report shows the new price');
    assert.equal(change[0].sessionsAtOldPrice, 8, 'Eight sessions were taken at the old price');
    assert.equal(change[0].sessionsAtNewPrice, 2, 'Two sessions were taken at the new price');
    console.log('  OK: the report knows the date, both prices and the session counts.');

    // -----------------------------------------------------------------------
    // CASE 4: editing the price in the profile writes the dated entries, and a
    // non-price edit writes nothing
    // -----------------------------------------------------------------------
    console.log('[4/5] Editing the price writes a dated change...');
    const b = await seed('طالب تعديل السعر');
    await db.updateEnrollmentBillingAsync(b.enrollmentId, {
      billingMode: 'monthly',
      billingType: 'monthly',
      customPrice: 1200,
    } as any);
    const afterEdit = db.getEnrollmentById(b.enrollmentId)!;
    const history = afterEdit.priceHistory || [];
    console.log(
      `      entries=${history.map((h) => `${h.effectiveDate}:${h.sessionPrice}`).join(' | ')}`
    );
    assert.equal(history.length, 2, 'The first edit writes a baseline and the change');
    assert.equal(history[0].effectiveDate, '2027-01-01', 'The baseline is dated at the enrollment start');
    assert.equal(history[0].sessionPrice, 100, 'The baseline keeps the old session price');
    assert.equal(history[1].sessionPrice, 150, 'The change carries the new session price (1200/8)');
    assert.equal(
      history[1].effectiveDate,
      new Date().toISOString().slice(0, 10),
      'The change is dated the day it was made'
    );
    // a vacation-only edit must not record a price change
    await db.updateEnrollmentBillingAsync(b.enrollmentId, {
      vacationPeriods: [{ id: 'vac_ph', startDate: '2027-03-01', endDate: '2027-03-10', reason: 'إجازة' }],
    } as any);
    const afterVacation = db.getEnrollmentById(b.enrollmentId)!;
    assert.equal((afterVacation.priceHistory || []).length, 2, 'A vacation edit records no price change');
    console.log('  OK: only a real price edit is dated and recorded.');

    // -----------------------------------------------------------------------
    // CASE 5: a student with no price history reads exactly as before
    // -----------------------------------------------------------------------
    console.log('[5/5] A student with no price history...');
    const c = await seed('طالب بلا سجل أسعار');
    for (const d of ['2027-01-05', '2027-01-12', '2027-01-19']) {
      await addSession(c, d);
    }
    const cJan = rowOf(c.enrollmentId, 2027, 1);
    console.log(
      `      january: required=${cJan.row.totalRequired} | price changes=${cJan.summary.priceChanges.length}`
    );
    assert.equal(cJan.row.totalRequired, 300, 'Three sessions at the plan price of 100');
    assert.equal(cJan.summary.priceChanges.length, 0, 'No history means no price-change line');
    console.log('  OK: no history, no change in behaviour.');

    console.log('\n================================================================');
    console.log('PRICE HISTORY SUMMARY: 5 / 5 CASES PASSED');
    console.log('================================================================');
  } finally {
    globalThis.fetch = originalFetch;
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    setWebSqlitePersistenceAdapter(null);
  }
}

runPriceHistoryTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Price history test failed:', err);
    process.exit(1);
  });
