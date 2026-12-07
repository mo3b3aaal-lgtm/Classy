// =============================================================================
// Money-truth regression test: a deliberate price of 0 stays 0
// -----------------------------------------------------------------------------
// The app offers a scholarship / full-exemption pricing plan, and a custom price
// of 0 is a real price. `a || 100` style fallbacks used to replace it with the
// group price or 100, so a free student was silently billed in full.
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

async function runZeroPriceTests() {
  console.log('================================================================');
  console.log('ZERO PRICE MONEY-TRUTH TESTS');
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
    const { db, initLocalDatabase, resetAllStorageForTests, calculateCustomEnrollmentPrice, getEffectiveSessionPrice } =
      await import('../../src/utils/storage');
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

    // -----------------------------------------------------------------------
    // CASE 1: the scholarship pricing plan really is 0
    // -----------------------------------------------------------------------
    console.log('[1/4] Scholarship pricing plan...');
    const scholarship = calculateCustomEnrollmentPrice(800, 'scholarship' as any, 0);
    console.log(`      scholarship over an 800 group price: ${scholarship}`);
    assert.equal(scholarship, 0, 'The scholarship / full-exemption plan must price the enrollment at 0');
    assert.equal(
      calculateCustomEnrollmentPrice(800, 'same_as_group' as any, 0),
      800,
      'Inheriting the group price must stay unchanged'
    );
    assert.equal(
      calculateCustomEnrollmentPrice(800, 'custom_price' as any, 0),
      0,
      'A custom price of 0 must stay 0'
    );
    console.log('  OK: scholarship and custom 0 both price at 0.');

    // -----------------------------------------------------------------------
    // CASE 2: the session price resolver honours 0
    // -----------------------------------------------------------------------
    console.log('[2/4] Effective session price with a 0 enrollment price...');
    const zeroPrice = getEffectiveSessionPrice({ customPrice: 0 } as any, { defaultPrice: 800 } as any);
    console.log(`      enrollment 0 over an 800 group: ${zeroPrice}`);
    assert.equal(zeroPrice, 0, 'A stored price of 0 must not fall back to the group price');
    assert.equal(
      getEffectiveSessionPrice({ customPrice: 500 } as any, { defaultPrice: 800 } as any),
      500,
      'A normal custom price must stay unchanged'
    );
    assert.equal(
      getEffectiveSessionPrice({} as any, { defaultPrice: 800 } as any),
      800,
      'An enrollment without a price still inherits the group price'
    );
    assert.equal(getEffectiveSessionPrice(null, null), 100, 'The last-resort default stays 100');
    console.log('  OK: 0 is honoured, real prices and defaults unchanged.');

    // -----------------------------------------------------------------------
    // CASE 3 + 4: end to end on a prepaid enrollment
    // -----------------------------------------------------------------------
    const reg = await db.registerAccount({
      name: 'معلم اختبار السعر صفر',
      email: 'zero.teacher@example.test',
      password: 'ZeroPricePassword123!',
      subject: 'رياضيات',
    });
    assert.equal(reg.success, true, `registerAccount failed: ${reg.error}`);
    const teacherId = reg.user!.id;
    await db.performFullSync(teacherId, true);

    async function seed(label: string, n: number, customPrice: number) {
      const groupId = `grp_zero_${n}`;
      const studentId = `stu_zero_0${n}`;
      const enrollmentId = `enr_zero_${n}`;
      await db.saveGroupAsync({
        id: groupId,
        userId: teacherId,
        name: label,
        subject: 'رياضيات',
        gradeLevel: 'الثالث الثانوي',
        scheduleDays: ['السبت'],
        scheduleTime: '16:00',
        billingType: 'prepaid',
        billingMode: 'prepaid',
        defaultPrice: 800,
        baseSessionsPerMonth: 4,
        createdAt: new Date().toISOString(),
      } as any);
      await db.saveStudentAsync({
        id: studentId,
        userId: teacherId,
        name: label,
        phone: `0120000${n}0000`,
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
        billingType: 'prepaid',
        billingMode: 'prepaid',
        customPrice,
        baseSessionsPerMonth: 4,
        sessionCredit: 0,
        financialCredit: 0,
        discount: 0,
        status: 'active',
        joinedAt: '2026-01-01',
        startDate: '2026-01-01',
        createdAt: '2026-01-01T00:00:00.000Z',
      } as any);
      const sessionId = `ses_zero_${n}`;
      await db.saveSessionAsync({
        id: sessionId,
        userId: teacherId,
        groupId,
        enrollmentId,
        title: label,
        date: '2026-06-1' + n,
        dayName: 'الأحد',
        month: 6,
        year: 2026,
        startTime: '16:00',
        endTime: '17:00',
        status: 'completed',
      } as any);
      await db.saveAttendanceBatchAsync(sessionId, [
        {
          id: `att_zero_${n}`,
          userId: teacherId,
          sessionId,
          studentId,
          enrollmentId,
          status: 'present',
          isCharged: true,
          paymentStatus: 'unpaid',
        } as any,
      ]);
      return enrollmentId;
    }

    console.log('[3/4] A free student attends a session that is due...');
    const freeEnr = await seed('طالب منحة', 1, 0);
    const freeSummary = db.calculateEnrollmentFinancials(freeEnr);
    assert.ok(freeSummary, 'no summary for the free enrollment');
    console.log(`      totalDue=${freeSummary!.totalDue} unpaidSessions=${freeSummary!.unpaidSessionsCount}`);
    assert.equal(freeSummary!.totalDue, 0, 'A scholarship student must owe nothing for a due session');
    assert.equal(freeSummary!.remaining, 0, 'A scholarship student must have nothing remaining');
    console.log('  OK: the free session is due at 0.');

    console.log('[4/4] A paying student with the same setup still owes the real price...');
    const paidEnr = await seed('طالب مدفوع', 2, 500);
    const paidSummary = db.calculateEnrollmentFinancials(paidEnr);
    assert.ok(paidSummary, 'no summary for the paying enrollment');
    console.log(`      totalDue=${paidSummary!.totalDue} unpaidSessions=${paidSummary!.unpaidSessionsCount}`);
    assert.equal(paidSummary!.totalDue, 500, 'A real price must still be charged exactly');
    console.log('  OK: a real price is unchanged.');

    console.log('\n================================================================');
    console.log('ZERO PRICE SUMMARY: 4 / 4 CASES PASSED');
    console.log('================================================================');
  } finally {
    globalThis.fetch = originalFetch;
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    setWebSqlitePersistenceAdapter(null);
  }
}

runZeroPriceTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Zero price test failed:', err);
    process.exit(1);
  });
