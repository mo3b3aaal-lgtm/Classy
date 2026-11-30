// =============================================================================
// Classy Client-to-Worker Bridge Deep Audit Tests (Isolated Local Adapters)
// Covers:
// 1. Frontend SQLite WAL -> Outbox -> /api/sync/ops -> D1 Commit -> Ack -> Cleanup + Restart Survival
// 2. Private Lesson Isolation, Paired private_lessons Sync & Idempotency Guard
// 3. R2 Binary Upload (Init -> Signed PUT -> Complete) -> Cross-Device Download
// 4. 409 CURSOR_INVALID currentEpoch Recovery & Permanent validation_error Skip
// 5. Android Native Java Plugin Protocol Compatibility Check
// =============================================================================

import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import { createD1SqliteDatabase } from './d1SqliteAdapter';
import { MemoryOrDiskR2Bucket } from './r2MemoryAdapter';
import { handleWorkerRequest } from '../src/index';
import type { Env } from '../src/types';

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

// Polyfill URL.createObjectURL / revokeObjectURL for Node Blob tests
const createdBlobUrls = new Map<string, Blob>();
if (typeof URL.createObjectURL !== 'function') {
  (URL as any).createObjectURL = (blob: Blob) => {
    const u = `blob:audit/${createdBlobUrls.size + 1}`;
    createdBlobUrls.set(u, blob);
    return u;
  };
}
if (typeof URL.revokeObjectURL !== 'function') {
  (URL as any).revokeObjectURL = (u: string) => {
    createdBlobUrls.delete(u);
  };
}

function makeWorkerEnv(db: any, bucket: MemoryOrDiskR2Bucket): Env {
  return {
    DB: db,
    BUCKET: bucket as any,
    JWT_HMAC_SECRET: 'audit_test_jwt_hmac_secret_0123456789',
    DRIVE_TOKEN_ENCRYPTION_KEY: 'audit_test_drive_aes_key_0123456789',
    APP_ENV: 'test',
    SYNC_OPS_MAX_BATCH: '250',
  };
}

async function runAuditTests() {
  console.log('================================================================');
  console.log('CLASSY CLIENT <-> WORKER DEEP AUDIT TESTS');
  console.log('================================================================');

  const migrationPath = path.resolve(process.cwd(), 'cloudflare/migrations/0001_clean_schema.sql');
  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const d1 = await createD1SqliteDatabase(migrationSql);
  const bucket = new MemoryOrDiskR2Bucket();
  const env = makeWorkerEnv(d1, bucket);

  let persistedSqliteBytes: Uint8Array | null = null;
  let forceOffline = false;
  let recordedSyncOpsCalls: any[] = [];

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.startsWith('https://classy-audit.local')) {
      if (forceOffline) {
        throw new Error('Simulated offline interruption');
      }
      const req = input instanceof Request ? input : new Request(urlStr, init);
      if (urlStr.includes('/api/sync/ops') && req.method === 'POST') {
        const clone = req.clone();
        try {
          recordedSyncOpsCalls.push(await clone.json());
        } catch {}
      }
      return handleWorkerRequest(req, env);
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    const { setWebSqlitePersistenceAdapter, commitSqliteBatch } = await import('../../src/utils/sqliteDb');
    const sqliteSyncBridge = await import('../../src/utils/sqliteSyncBridge');
    const {
      db,
      initLocalDatabase,
      closeAndReopenLocalDbForTests,
      resetAllStorageForTests,
    } = await import('../../src/utils/storage');
    const { setCustomProductionApiUrl } = await import('../../src/config/api');
    const { uploadFileToR2, fetchAuthorizedFileObjectUrl } = await import('../../src/utils/fileStorage');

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
    // SCENARIO 1: Offline Write -> Outbox -> Restart Survival -> Sync Ack -> Cleanup
    // -----------------------------------------------------------------------
    console.log('[1/5] Testing SQLite Outbox -> Worker /api/sync/ops -> D1 Ack -> Restart Recovery...');
    const reg = await db.registerAccount({
      name: 'معلم اختبار',
      email: 'audit.teacher@example.test',
      password: 'AuditPassword123!',
      subject: 'رياضيات',
    });
    assert.equal(reg.success, true, `Expected registerAccount success, got ${reg.error}`);
    const teacherId = reg.user!.id;

    // Wait initial clean sync to finish
    await db.performFullSync(teacherId, true);

    // Go offline and create a group + student
    forceOffline = true;
    const grpId = 'grp_audit_1';
    const stuId = 'stu_audit_1';
    await db.saveGroupAsync({
      id: grpId,
      userId: teacherId,
      name: 'مجموعة التدقيق الأولى',
      subject: 'رياضيات',
      gradeLevel: 'الثالث الثانوي',
      scheduleDays: ['السبت'],
      scheduleTime: '16:00',
      billingType: 'monthly',
      billingMode: 'monthly',
      defaultPrice: 250,
      baseSessionsPerMonth: 8,
      createdAt: new Date().toISOString(),
    });
    await db.saveStudentAsync({
      id: stuId,
      userId: teacherId,
      name: 'طالب تجريبي ١',
      phone: '01000000001',
      gradeLevel: 'الثالث الثانوي',
      status: 'active',
      avatarColor: '#1E3A5F',
      createdAt: new Date().toISOString(),
    });

    const offlineSyncRes = await db.performFullSync(teacherId, true);
    assert.equal(offlineSyncRes.success, false, 'Offline sync must NOT falsely report success');

    // Outbox ops must STILL be pending/failed (never silently marked synced)
    const pendingBeforeRestart = db.getOutboxOps(teacherId).filter((o) => o.status !== 'synced');
    assert.ok(pendingBeforeRestart.length >= 2, `Expected >=2 unacked outbox ops, got ${pendingBeforeRestart.length}`);

    // Simulate complete app termination and cold restart
    await closeAndReopenLocalDbForTests();
    const reopenedStudent = db.getStudentById(stuId);
    const reopenedGroup = db.getGroupById(grpId);
    assert.ok(reopenedStudent, 'Student must survive app restart via persisted SQLite bytes');
    assert.ok(reopenedGroup, 'Group must survive app restart via persisted SQLite bytes');

    const pendingAfterRestart = db.getOutboxOps(teacherId).filter((o) => o.status !== 'synced');
    assert.ok(
      pendingAfterRestart.length >= 2,
      `Pending outbox ops must survive app restart, got ${pendingAfterRestart.length}`
    );

    // Reconnect and sync -> D1 commit + ack + outbox cleanup
    forceOffline = false;
    const recoveredSync = await db.performFullSync(teacherId, true);
    assert.equal(recoveredSync.success, true, `Recovered sync failed: ${recoveredSync.message}`);

    const remainingUnacked = db.getOutboxOps(teacherId).filter((o) => o.status !== 'synced');
    assert.equal(remainingUnacked.length, 0, 'All acked outbox ops must be cleaned up after D1 commit');

    const d1Stu = await d1
      .prepare('SELECT id, name FROM students WHERE teacher_id = ? AND id = ?')
      .bind(teacherId, stuId)
      .first<any>();
    assert.equal(d1Stu?.name, 'طالب تجريبي ١');
    console.log('  OK: Offline writes & outbox survived restart, synced to D1, and cleaned up after ack.');

    // -----------------------------------------------------------------------
    // SCENARIO 2: Private Lesson Persistence, Isolation & Session Idempotency
    // -----------------------------------------------------------------------
    console.log('[2/5] Testing Private Lesson D1 Persistence, Zero Synthetic Groups & Idempotency...');
    const groupsCountBefore = db.getGroups(teacherId).length;
    const privRes = await db.createPrivateLessonServiceAsync(stuId, {
      subject: 'فيزياء خاصة',
      gradeLevel: 'الثالث الثانوي',
      sessionPrice: 300,
      billingType: 'prepaid',
      billingMode: 'prepaid',
      scheduleDays: ['الإثنين'],
      scheduleTime: '18:00',
    });

    assert.equal(privRes.enrollment.serviceType, 'private');
    assert.equal(privRes.enrollment.groupId, '');
    assert.equal(db.getGroups(teacherId).length, groupsCountBefore, 'Private lesson MUST NOT create a synthetic group');
    const localPrivLessons = db.getPrivateLessons(teacherId);
    assert.equal(localPrivLessons.length, 1, 'Paired PrivateLesson record must be created locally');

    // Sync to D1 and inspect private_lessons table
    const privSyncRes = await db.performFullSync(teacherId, true);
    assert.equal(privSyncRes.success, true);

    const d1PrivRow = await d1
      .prepare('SELECT id, student_id, subject FROM private_lessons WHERE teacher_id = ?')
      .bind(teacherId)
      .first<any>();
    assert.ok(d1PrivRow, 'Paired private_lessons row must persist in D1');
    assert.equal(d1PrivRow.student_id, stuId);
    assert.equal(d1PrivRow.subject, 'فيزياء خاصة');

    const d1SynthGroups = await d1
      .prepare("SELECT COUNT(*) as cnt FROM groups WHERE teacher_id = ? AND id LIKE 'private_synthetic_%'")
      .bind(teacherId)
      .first<{ cnt: number }>();
    assert.equal(Number(d1SynthGroups?.cnt || 0), 0, 'Zero synthetic groups allowed in D1');

    // Duplicate click prevention via idempotencyKey
    const firstBatch = await db.recordPrivateSessionsForStudentAsync({
      studentId: stuId,
      enrollmentId: privRes.enrollment.id,
      groupId: '',
      date: '2026-11-30',
      startTime: '18:00',
      sessionCount: 1,
      idempotencyKey: 'priv_idem_key_1',
    });
    const dupBatch = await db.recordPrivateSessionsForStudentAsync({
      studentId: stuId,
      enrollmentId: privRes.enrollment.id,
      groupId: '',
      date: '2026-11-30',
      startTime: '18:00',
      sessionCount: 1,
      idempotencyKey: 'priv_idem_key_1',
    });
    const secondDistinctBatch = await db.recordPrivateSessionsForStudentAsync({
      studentId: stuId,
      enrollmentId: privRes.enrollment.id,
      groupId: '',
      date: '2026-11-30',
      startTime: '18:00',
      sessionCount: 1,
      idempotencyKey: 'priv_idem_key_2',
    });
    assert.equal(firstBatch[0].id, dupBatch[0].id, 'Same idempotencyKey must return original session without duplicate');
    assert.notEqual(
      firstBatch[0].id,
      secondDistinctBatch[0].id,
      'Distinct idempotencyKey must allow deliberate second session'
    );
    assert.equal(db.getSessions(teacherId).filter((s) => s.studentId === stuId).length, 2);

    // Sync sessions + remove private enrollment cascade tombstone check
    await db.performFullSync(teacherId, true);
    await db.removeEnrollmentAsync(privRes.enrollment.id);
    assert.equal(db.getPrivateLessons(teacherId).length, 0, 'Removing private enrollment removes paired privateLesson');
    await db.performFullSync(teacherId, true);
    const d1PrivAfterRemove = await d1
      .prepare('SELECT COUNT(*) as cnt FROM private_lessons WHERE teacher_id = ? AND deleted = 0')
      .bind(teacherId)
      .first<{ cnt: number }>();
    assert.equal(Number(d1PrivAfterRemove?.cnt || 0), 0, 'Tombstoning private enrollment soft-deletes D1 private_lessons row');
    console.log('  OK: Private lessons sync cleanly to D1 private_lessons, prevent duplicates, and cascade delete.');

    // -----------------------------------------------------------------------
    // SCENARIO 3: R2 Upload -> Delta Sync to Device B -> Cross-Device Download
    // -----------------------------------------------------------------------
    console.log('[3/5] Testing R2 Avatar & Attachment Upload -> Cross-Device Sync & Download...');
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 11, 22, 33, 44]);
    const pdfBytes = new TextEncoder().encode('%PDF-1.4\nSynthetic Test Worksheet\n%%EOF');

    const avatarUp = await uploadFileToR2({
      userId: teacherId,
      entityType: 'student',
      entityId: stuId,
      category: 'student_profile_photo',
      fileName: 'avatar.png',
      contentType: 'image/png',
      bytes: pngBytes,
    });
    assert.equal(avatarUp.success, true, `Avatar upload failed: ${avatarUp.error}`);
    assert.ok(avatarUp.file?.id);

    const attachUp = await uploadFileToR2({
      userId: teacherId,
      entityType: 'student',
      entityId: stuId,
      category: 'student_attachment',
      fileName: 'sheet.pdf',
      contentType: 'application/pdf',
      bytes: pdfBytes,
    });
    assert.equal(attachUp.success, true, `Attachment upload failed: ${attachUp.error}`);
    assert.ok(attachUp.file?.id);

    // Link student profile photo & sync
    const stuNow = db.getStudentById(stuId)!;
    await db.saveStudentAsync({
      ...stuNow,
      profilePhotoFileId: avatarUp.file!.id,
      attachmentFileIds: [attachUp.file!.id],
    });
    await db.performFullSync(teacherId, true);

    // Wipe local client storage completely to simulate a brand-new second phone logging in
    persistedSqliteBytes = null;
    await resetAllStorageForTests();
    mockStorage.clear();
    setCustomProductionApiUrl('https://classy-audit.local');
    await initLocalDatabase();

    const loginB = await db.login('audit.teacher@example.test', 'AuditPassword123!');
    assert.equal(loginB.success, true, `Device B login failed: ${loginB.error}`);

    const stuOnDeviceB = db.getStudentById(stuId);
    assert.ok(stuOnDeviceB, 'Device B must receive student after login');
    assert.equal(stuOnDeviceB?.profilePhotoFileId, avatarUp.file!.id);

    const dlUrl = await fetchAuthorizedFileObjectUrl(teacherId, avatarUp.file!.id);
    assert.ok(dlUrl, 'Device B must download avatar blob from R2 Worker endpoint');
    const dlBlob = createdBlobUrls.get(dlUrl!) || resolveObjectURL(dlUrl!);
    assert.ok(dlBlob, 'ObjectURL must resolve downloaded Blob');
    const dlBytes = new Uint8Array(await dlBlob.arrayBuffer());
    assert.deepEqual(dlBytes, pngBytes, 'Downloaded bytes on Device B must match uploaded PNG byte-for-byte');
    console.log('  OK: R2 avatar & attachment synced to Device B and downloaded byte-exact.');

    // -----------------------------------------------------------------------
    // SCENARIO 4: 409 CURSOR_INVALID Epoch Recovery & validation_error Permanent Skip
    // -----------------------------------------------------------------------
    console.log('[4/5] Testing 409 CURSOR_INVALID Recovery & Permanent validation_error Outbox Skip...');
    // Artificially set stale cursor epoch (99) so server responds 409 CURSOR_INVALID with currentEpoch=1
    sqliteSyncBridge.setUserSyncCursor(teacherId, 50, 99, true);
    await sqliteSyncBridge.flushPendingSqliteWrites();
    await db.saveStudentAsync({
      id: 'stu_epoch_test',
      userId: teacherId,
      name: 'طالب استعادة المؤشر',
      phone: '01000000002',
      gradeLevel: 'الأول الثانوي',
      status: 'active',
      avatarColor: '#2A9D8F',
      createdAt: new Date().toISOString(),
    });
    const epochSyncRes = await db.performFullSync(teacherId, true);
    assert.equal(
      epochSyncRes.success,
      true,
      `409 CURSOR_INVALID recovery should succeed cleanly, got: ${epochSyncRes.message}`
    );
    assert.equal(sqliteSyncBridge.getUserCursorEpoch(teacherId), 1, 'Client cursorEpoch must reset to server currentEpoch');

    // Enqueue a deliberately invalid operation directly to verify permanent validation_error handling
    recordedSyncOpsCalls = [];
    const invalidOp = sqliteSyncBridge.buildOutboxOp({
      userId: teacherId,
      entityType: 'enrollment',
      entityId: 'private_synthetic_bad_1',
      opType: 'upsert',
      payload: {
        id: 'private_synthetic_bad_1',
        studentId: stuId,
        serviceType: 'private',
        groupId: 'private_synthetic_bad_1',
      },
    });
    const invalidOpId = invalidOp.opId;
    sqliteSyncBridge.upsertMemoryOutboxOps(teacherId, [invalidOp]);
    await commitSqliteBatch([{ kind: 'enqueueOutbox', op: invalidOp }]);

    await db.performFullSync(teacherId, true);
    assert.ok(recordedSyncOpsCalls.length >= 1, 'First sync should attempt the invalid op');
    const rejectedLocal = db.getOutboxOps(teacherId).find((o) => o.opId === invalidOpId);
    assert.equal(rejectedLocal?.opStatus, 'validation_error', 'Outbox op must record permanent validation_error');

    // Run second manual sync and ensure permanent validation_error is NOT resent in an infinite loop
    recordedSyncOpsCalls = [];
    await db.performFullSync(teacherId, true);
    const resent = recordedSyncOpsCalls.some((body) =>
      Array.isArray(body?.ops) && body.ops.some((op: any) => op.opId === invalidOpId)
    );
    assert.equal(resent, false, 'Permanent validation_error op must be skipped on subsequent syncs');
    console.log('  OK: 409 CURSOR_INVALID recovered via currentEpoch and permanent validation_error skipped.');

    // -----------------------------------------------------------------------
    // SCENARIO 5: Android Java Plugin Compatibility & Package ID Verification
    // -----------------------------------------------------------------------
    console.log('[5/5] Verifying Android Plugin Protocol Alignment & Package Identity...');
    const capConfig = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'capacitor.config.json'), 'utf8'));
    assert.equal(capConfig.appId, 'com.teachermanager.app');

    const dbHelperJava = fs.readFileSync(
      path.resolve(process.cwd(), 'android/app/src/main/java/com/teachermanager/app/ClassyLocalDbHelper.java'),
      'utf8'
    );
    const syncWorkerJava = fs.readFileSync(
      path.resolve(process.cwd(), 'android/app/src/main/java/com/teachermanager/app/SyncWorker.java'),
      'utf8'
    );

    for (const token of [
      'enqueueFileUpload',
      'updateFileUploadStatus',
      'removeFileUpload',
      'originalFileName',
      'accepted',
      'already_applied',
      'rejected',
      'validation_error',
    ]) {
      assert.ok(dbHelperJava.includes(token), `ClassyLocalDbHelper.java missing protocol token: ${token}`);
    }
    assert.ok(syncWorkerJava.includes('currentEpoch'), 'SyncWorker.java must parse currentEpoch on 409 CURSOR_INVALID');
    console.log('  OK: Android plugin SQLite/Worker protocol & package ID verified.');

    console.log('\n================================================================');
    console.log('CLIENT BRIDGE AUDIT SUMMARY: 5 / 5 SCENARIOS PASSED');
    console.log('================================================================');
  } finally {
    globalThis.fetch = originalFetch;
    const { setWebSqlitePersistenceAdapter } = await import('../../src/utils/sqliteDb');
    setWebSqlitePersistenceAdapter(null);
  }
}

runAuditTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Client bridge audit failed:', err);
    process.exit(1);
  });
