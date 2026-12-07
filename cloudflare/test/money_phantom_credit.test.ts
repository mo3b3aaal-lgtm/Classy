// =============================================================================
// Money-truth regression test: no phantom session credit
// -----------------------------------------------------------------------------
// A prepaid enrollment only refunds a credit when that credit was actually
// consumed for the session. Attendance recorded while the balance was already 0
// is logged with sessionsDelta 0 and charged as a due session, so deleting or
// un-charging it must not invent a credit that never existed.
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

async function runPhantomCreditTests() {
  console.log('================================================================');
  console.log('PHANTOM SESSION CREDIT MONEY-TRUTH TESTS');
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
      name: 'معلم اختبار الرصيد',
      email: 'credit.teacher@example.test',
      password: 'CreditPassword123!',
      subject: 'رياضيات',
    });
    assert.equal(reg.success, true, `registerAccount failed: ${reg.error}`);
    const teacherId = reg.user!.id;
    await db.performFullSync(teacherId, true);

    async function makeGroup(id: string, name: string) {
      await db.saveGroupAsync({
        id,
        userId: teacherId,
        name,
        subject: 'رياضيات',
        gradeLevel: 'الثالث الثانوي',
        scheduleDays: ['السبت'],
        scheduleTime: '16:00',
        billingType: 'prepaid',
        billingMode: 'prepaid',
        defaultPrice: 200,
        baseSessionsPerMonth: 4,
        createdAt: new Date().toISOString(),
      } as any);
    }

    async function makeStudent(id: string, name: string) {
      await db.saveStudentAsync({
        id,
        userId: teacherId,
        name,
        phone: `0110000${id.slice(-2).padStart(4, '0')}`,
        gradeLevel: 'الثالث الثانوي',
        status: 'active',
        avatarColor: '#1E3A5F',
        createdAt: new Date().toISOString(),
      } as any);
    }

    function makeEnrollment(id: string, studentId: string, groupId: string, credit: number) {
      db.updateEnrollment({
        id,
        userId: teacherId,
        studentId,
        groupId,
        serviceType: 'group',
        billingType: 'prepaid',
        billingMode: 'prepaid',
        customPrice: 200,
        baseSessionsPerMonth: 4,
        sessionCredit: credit,
        financialCredit: 0,
        discount: 0,
        status: 'active',
        joinedAt: '2026-01-01',
        startDate: '2026-01-01',
        createdAt: '2026-01-01T00:00:00.000Z',
      } as any);
    }

    function makeSession(id: string, groupId: string, enrollmentId: string, date: string, month: number) {
      return {
        id,
        userId: teacherId,
        groupId,
        enrollmentId,
        title: 'حصة اختبار الرصيد',
        date,
        dayName: 'الأحد',
        month,
        year: 2026,
        startTime: '16:00',
        endTime: '17:00',
        status: 'completed',
      } as any;
    }

    function attendance(id: string, sessionId: string, studentId: string, enrollmentId: string, charged: boolean) {
      return {
        id,
        userId: teacherId,
        sessionId,
        studentId,
        enrollmentId,
        status: charged ? 'present' : 'excused',
        isCharged: charged,
      } as any;
    }

    function creditOf(enrollmentId: string): number {
      const enr = db.getEnrollmentById(enrollmentId);
      assert.ok(enr, `enrollment ${enrollmentId} missing`);
      return enr!.sessionCredit || 0;
    }

    // -----------------------------------------------------------------------
    // CASE 1: charged at zero balance, then the session is deleted
    // -----------------------------------------------------------------------
    console.log('[1/4] Delete a session whose attendance was recorded at zero balance...');
    await makeGroup('grp_cr_1', 'مجموعة رصيد صفر');
    await makeStudent('stu_cr_01', 'طالب رصيد صفر');
    makeEnrollment('enr_cr_1', 'stu_cr_01', 'grp_cr_1', 0);
    await db.saveSessionAsync(makeSession('ses_cr_1', 'grp_cr_1', 'enr_cr_1', '2026-05-10', 5));
    await db.saveAttendanceBatchAsync('ses_cr_1', [attendance('att_cr_1', 'ses_cr_1', 'stu_cr_01', 'enr_cr_1', true)]);
    assert.equal(creditOf('enr_cr_1'), 0, 'Recording attendance at zero balance must not create credit');

    const logsBefore1 = db.getEnrollmentCreditLogs('enr_cr_1');
    console.log(`      consumption log deltas: ${logsBefore1.map((l: any) => l.sessionsDelta).join(', ')}`);
    assert.ok(
      logsBefore1.some((l: any) => l.type === 'consumption' && l.sessionsDelta === 0),
      'Attendance at zero balance must be logged as a 0-delta consumption'
    );

    db.deleteSession('ses_cr_1');
    console.log(`      credit after deleting the session: ${creditOf('enr_cr_1')}`);
    assert.equal(creditOf('enr_cr_1'), 0, 'Deleting a zero-balance session must not refund a credit that was never taken');
    console.log('  OK: no phantom credit after deleting a zero-balance session.');

    // -----------------------------------------------------------------------
    // CASE 2: a real consumed credit is still refunded on delete
    // -----------------------------------------------------------------------
    console.log('[2/4] Delete a session that really did consume a credit...');
    await makeGroup('grp_cr_2', 'مجموعة رصيد حقيقي');
    await makeStudent('stu_cr_02', 'طالب رصيد حقيقي');
    makeEnrollment('enr_cr_2', 'stu_cr_02', 'grp_cr_2', 2);
    await db.saveSessionAsync(makeSession('ses_cr_2', 'grp_cr_2', 'enr_cr_2', '2026-05-11', 5));
    await db.saveAttendanceBatchAsync('ses_cr_2', [attendance('att_cr_2', 'ses_cr_2', 'stu_cr_02', 'enr_cr_2', true)]);
    console.log(`      credit after attendance (started at 2): ${creditOf('enr_cr_2')}`);
    assert.equal(creditOf('enr_cr_2'), 1, 'A charged attendance must consume exactly one credit');

    db.deleteSession('ses_cr_2');
    console.log(`      credit after deleting the session: ${creditOf('enr_cr_2')}`);
    assert.equal(creditOf('enr_cr_2'), 2, 'Deleting a session that consumed a credit must refund exactly one credit');
    console.log('  OK: a real consumed credit is still refunded.');

    // -----------------------------------------------------------------------
    // CASE 3: charged -> uncharged at zero balance must not refund
    // -----------------------------------------------------------------------
    console.log('[3/4] Un-charge an attendance that was recorded at zero balance...');
    await makeGroup('grp_cr_3', 'مجموعة إلغاء احتساب رصيد صفر');
    await makeStudent('stu_cr_03', 'طالب إلغاء احتساب');
    makeEnrollment('enr_cr_3', 'stu_cr_03', 'grp_cr_3', 0);
    await db.saveSessionAsync(makeSession('ses_cr_3', 'grp_cr_3', 'enr_cr_3', '2026-05-12', 5));
    await db.saveAttendanceBatchAsync('ses_cr_3', [attendance('att_cr_3', 'ses_cr_3', 'stu_cr_03', 'enr_cr_3', true)]);
    assert.equal(creditOf('enr_cr_3'), 0, 'Recording attendance at zero balance must not create credit');

    await db.saveAttendanceBatchAsync('ses_cr_3', [attendance('att_cr_3', 'ses_cr_3', 'stu_cr_03', 'enr_cr_3', false)]);
    console.log(`      credit after un-charging: ${creditOf('enr_cr_3')}`);
    assert.equal(creditOf('enr_cr_3'), 0, 'Un-charging a zero-balance attendance must not refund a credit that was never taken');
    console.log('  OK: no phantom credit after un-charging a zero-balance attendance.');

    // -----------------------------------------------------------------------
    // CASE 4: charged -> uncharged after a real consumption still refunds
    // -----------------------------------------------------------------------
    console.log('[4/4] Un-charge an attendance that really did consume a credit...');
    await makeGroup('grp_cr_4', 'مجموعة إلغاء احتساب رصيد حقيقي');
    await makeStudent('stu_cr_04', 'طالب إلغاء احتساب حقيقي');
    makeEnrollment('enr_cr_4', 'stu_cr_04', 'grp_cr_4', 1);
    await db.saveSessionAsync(makeSession('ses_cr_4', 'grp_cr_4', 'enr_cr_4', '2026-05-13', 5));
    await db.saveAttendanceBatchAsync('ses_cr_4', [attendance('att_cr_4', 'ses_cr_4', 'stu_cr_04', 'enr_cr_4', true)]);
    assert.equal(creditOf('enr_cr_4'), 0, 'A charged attendance must consume exactly one credit');

    await db.saveAttendanceBatchAsync('ses_cr_4', [attendance('att_cr_4', 'ses_cr_4', 'stu_cr_04', 'enr_cr_4', false)]);
    console.log(`      credit after un-charging: ${creditOf('enr_cr_4')}`);
    assert.equal(creditOf('enr_cr_4'), 1, 'Un-charging an attendance that consumed a credit must refund exactly one credit');
    console.log('  OK: a real consumed credit is still refunded.');

    console.log('\n================================================================');
    console.log('PHANTOM CREDIT SUMMARY: 4 / 4 CASES PASSED');
    console.log('================================================================');
  } finally {
    globalThis.fetch = originalFetch;
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    setWebSqlitePersistenceAdapter(null);
  }
}

runPhantomCreditTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Phantom credit test failed:', err);
    process.exit(1);
  });
