// =============================================================================
// Money-truth regression test: monthly billing is prorated by operational day
// -----------------------------------------------------------------------------
// A monthly enrollment is charged only for the days it is actually operational:
// vacation days, days before the start date and days after the end date are not
// billable. A partial month is prorated and rounded to the nearest pound, halves
// rounding up. A payment larger than the prorated amount is kept in full and
// never produces a negative remainder.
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

async function runProrationTests() {
  console.log('================================================================');
  console.log('MONTHLY PRORATION MONEY-TRUTH TESTS');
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
      name: 'معلم اختبار التقسيط',
      email: 'proration.teacher@example.test',
      password: 'ProrationPassword123!',
      subject: 'رياضيات',
    });
    assert.equal(reg.success, true, `registerAccount failed: ${reg.error}`);
    const teacherId = reg.user!.id;
    await db.performFullSync(teacherId, true);

    interface SeedOptions {
      price: number;
      startDate?: string;
      vacations?: { id: string; startDate: string; endDate: string }[];
      payment?: { amount: number; month: number; year: number; date: string };
    }

    let counter = 0;
    async function seed(label: string, options: SeedOptions): Promise<string> {
      counter += 1;
      const n = counter;
      const groupId = `grp_pr_${n}`;
      const studentId = `stu_pr_0${n}`;
      const enrollmentId = `enr_pr_${n}`;
      await db.saveGroupAsync({
        id: groupId,
        userId: teacherId,
        name: label,
        subject: 'رياضيات',
        gradeLevel: 'الثالث الثانوي',
        scheduleDays: ['السبت'],
        scheduleTime: '16:00',
        billingType: 'monthly',
        billingMode: 'monthly',
        defaultPrice: options.price,
        baseSessionsPerMonth: 8,
        createdAt: new Date().toISOString(),
      } as any);
      await db.saveStudentAsync({
        id: studentId,
        userId: teacherId,
        name: label,
        phone: `0130000${n}0000`,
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
        customPrice: options.price,
        baseSessionsPerMonth: 8,
        sessionCredit: 0,
        financialCredit: 0,
        discount: 0,
        status: 'active',
        joinedAt: '2025-12-01',
        startDate: options.startDate,
        vacationPeriods: options.vacations,
        createdAt: '2025-12-01T00:00:00.000Z',
      } as any);
      if (options.payment) {
        await db.recordPaymentAsync({
          userId: teacherId,
          studentId,
          enrollmentId,
          groupId,
          amount: options.payment.amount,
          paymentType: 'specific_month',
          targetMonth: options.payment.month,
          targetYear: options.payment.year,
          paymentMethod: 'cash',
          date: options.payment.date,
          month: options.payment.month,
          year: options.payment.year,
        } as any);
      }
      return enrollmentId;
    }

    function row(enrollmentId: string, year: number, month: number) {
      const summary = db.calculateEnrollmentFinancials(enrollmentId);
      assert.ok(summary, `no summary for ${enrollmentId}`);
      const found = summary!.monthlyLedger.find((r: any) => r.year === year && r.month === month);
      assert.ok(found, `month ${year}-${month} missing from the ledger of ${enrollmentId}`);
      return found!;
    }

    // -----------------------------------------------------------------------
    // CASE 1: proration rounds to the nearest pound, halves up
    // June 2026 has 30 days; vacation on the 1st-15th leaves 15 operational days.
    // 101 * 15 / 30 = 50.5 -> 51
    // -----------------------------------------------------------------------
    console.log('[1/6] Proration rounds .5 up...');
    const enr1 = await seed('تقسيط نصف جنيه', {
      price: 101,
      startDate: '2026-01-01',
      vacations: [{ id: 'v1', startDate: '2026-06-01', endDate: '2026-06-15' }],
      payment: { amount: 1, month: 6, year: 2026, date: '2026-06-20' },
    });
    const row1 = row(enr1, 2026, 6);
    console.log(`      june 2026 (15 of 30 days): basePrice=${row1.basePrice} (exact 50.5)`);
    assert.equal(row1.basePrice, 51, 'A prorated amount of 50.5 must round to 51');
    console.log('  OK: half rounds up.');

    // -----------------------------------------------------------------------
    // CASE 2: a clean partial month, 20 of 30 days at 900 -> exactly 600
    // -----------------------------------------------------------------------
    console.log('[2/6] Proration of a partial month...');
    const enr2 = await seed('تقسيط ثلثي الشهر', {
      price: 900,
      startDate: '2026-01-01',
      vacations: [{ id: 'v2', startDate: '2026-06-01', endDate: '2026-06-10' }],
      payment: { amount: 1, month: 6, year: 2026, date: '2026-06-20' },
    });
    const row2 = row(enr2, 2026, 6);
    console.log(`      june 2026 (20 of 30 days): basePrice=${row2.basePrice}`);
    assert.equal(row2.basePrice, 600, '900 over 20 of 30 operational days must be 600');
    console.log('  OK: partial month prorated by day.');

    // -----------------------------------------------------------------------
    // CASE 3: a late start date prorates the first month
    // January 2026 has 31 days; starting on the 11th leaves 21 operational days.
    // 900 * 21 / 31 = 609.68 -> 610
    // -----------------------------------------------------------------------
    console.log('[3/6] A mid-month start date prorates the first month...');
    const enr3 = await seed('تقسيط بداية منتصف الشهر', {
      price: 900,
      startDate: '2026-01-11',
    });
    const row3 = row(enr3, 2026, 1);
    console.log(`      january 2026 (21 of 31 days): basePrice=${row3.basePrice} (exact 609.68)`);
    assert.equal(row3.basePrice, 610, '900 over 21 of 31 operational days must round to 610');
    console.log('  OK: start date prorates the first month.');

    // -----------------------------------------------------------------------
    // CASE 4: a full operational month is charged in full
    // -----------------------------------------------------------------------
    console.log('[4/6] A full month stays full...');
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;
    const enr4 = await seed('شهر كامل', { price: 900, startDate: '2026-01-01' });
    const row4 = row(enr4, curYear, curMonth);
    console.log(`      current month ${curYear}-${curMonth}: basePrice=${row4.basePrice}`);
    assert.equal(row4.basePrice, 900, 'A month with every day operational must be charged in full');
    console.log('  OK: full month unchanged.');

    // -----------------------------------------------------------------------
    // CASE 5: a month with no operational day is charged nothing
    // -----------------------------------------------------------------------
    console.log('[5/6] A month entirely on vacation...');
    const enr5 = await seed('شهر إجازة كامل', {
      price: 900,
      startDate: '2026-01-01',
      vacations: [{ id: 'v5', startDate: '2026-02-01', endDate: '2026-02-28' }],
      payment: { amount: 1, month: 2, year: 2026, date: '2026-02-20' },
    });
    const row5 = row(enr5, 2026, 2);
    console.log(`      february 2026: basePrice=${row5.basePrice} totalRequired=${row5.totalRequired}`);
    assert.equal(row5.basePrice, 0, 'A month with no operational day must be 0');
    assert.equal(row5.totalRequired, 0, 'Nothing is due for a month with no operational day');
    console.log('  OK: fully inactive month is 0.');

    // -----------------------------------------------------------------------
    // CASE 6: a payment larger than the prorated amount is preserved
    // -----------------------------------------------------------------------
    console.log('[6/6] A payment above the prorated amount...');
    const enr6 = await seed('دفعة أكبر من المستحق', {
      price: 900,
      startDate: '2026-01-01',
      vacations: [{ id: 'v6', startDate: '2026-06-01', endDate: '2026-06-10' }],
      payment: { amount: 800, month: 6, year: 2026, date: '2026-06-20' },
    });
    const row6 = row(enr6, 2026, 6);
    console.log(
      `      june 2026: required=${row6.totalRequired} paid=${row6.totalPaid} remaining=${row6.remaining} status=${row6.status}`
    );
    assert.equal(row6.totalRequired, 600, 'The prorated amount stays 600');
    assert.equal(row6.totalPaid, 800, 'The full recorded payment must be preserved');
    assert.equal(row6.remaining, 0, 'The remainder must never go negative');
    assert.equal(row6.status, 'fully_paid', 'An overpaid month is fully paid');
    console.log('  OK: over-payment preserved, remainder floors at 0.');

    console.log('\n================================================================');
    console.log('PRORATION SUMMARY: 6 / 6 CASES PASSED');
    console.log('================================================================');
  } finally {
    globalThis.fetch = originalFetch;
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    setWebSqlitePersistenceAdapter(null);
  }
}

runProrationTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Proration test failed:', err);
    process.exit(1);
  });
