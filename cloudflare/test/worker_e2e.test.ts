// =============================================================================
// Classy Clean Architecture E2E Verification Suite (43 Scenarios)
// - 20 Sync Engine Tests (D1 + Outbox + Cursor Epochs + CAS + Tenant Isolation)
// - 14 Cloudflare R2 Binary File Storage Tests (Signed PUT, Verification, Cleanup)
// - 9 Personal Google Drive Encrypted Backup Tests (OAuth + AES-256-GCM + Restore)
// Runs completely isolated using real SQLite D1 (sql.js), MemoryOrDiskR2Bucket,
// and an in-process HTTP mock for Google OAuth & Drive v3 API.
// =============================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createD1SqliteDatabase, SqlJsD1Database } from './d1SqliteAdapter';
import { MemoryOrDiskR2Bucket } from './r2MemoryAdapter';
import workerDefault, { handleWorkerRequest } from '../src/index';
import { sha256Hex } from '../src/crypto';
import type { EncryptedBackupEnvelope, Env } from '../src/types';

interface MockDriveFile {
  id: string;
  name: string;
  mimeType: string;
  parents?: string[];
  trashed?: boolean;
  createdTime: string;
  modifiedTime: string;
  appProperties?: Record<string, string>;
  content: string;
}

class MockGoogleServer {
  private server: http.Server | null = null;
  public baseUrl = '';

  public failNextUpload = false;
  public revokeRefreshTokens = false;
  public files = new Map<string, MockDriveFile>();
  private idCounter = 1;
  private tokenCounter = 1;

  async start(): Promise<void> {
    this.server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', this.baseUrl || 'http://127.0.0.1');
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const rawBody = Buffer.concat(chunks).toString('utf8');
        this.route(req.method || 'GET', reqUrl, req.headers, rawBody, res);
      });
    });

    await new Promise<void>((resolve) => {
      this.server!.listen(0, '127.0.0.1', () => {
        const addr = this.server!.address() as any;
        this.baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve) => this.server!.close(() => resolve()));
    this.server = null;
  }

  private sendJson(res: http.ServerResponse, status: number, body: unknown) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  }

  private extractBearer(headers: http.IncomingHttpHeaders): string {
    const auth = String(headers.authorization || '');
    return auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  }

  private route(
    method: string,
    url: URL,
    headers: http.IncomingHttpHeaders,
    rawBody: string,
    res: http.ServerResponse
  ) {
    const pathname = url.pathname;

    if (pathname === '/token' && method === 'POST') {
      const params = new URLSearchParams(rawBody);
      const grantType = params.get('grant_type');
      if (grantType === 'authorization_code') {
        const code = params.get('code') || 'code_a';
        const suffix = code.includes('teacher_b') ? 'teacher_b' : 'teacher_a';
        const seq = this.tokenCounter++;
        return this.sendJson(res, 200, {
          access_token: `mock_access_${suffix}_${seq}`,
          refresh_token: `mock_refresh_secret_${suffix}`,
          expires_in: 3600,
          token_type: 'Bearer',
        });
      }
      if (grantType === 'refresh_token') {
        if (this.revokeRefreshTokens) {
          return this.sendJson(res, 400, {
            error: 'invalid_grant',
            error_description: 'Token has been expired or revoked.',
          });
        }
        const rt = params.get('refresh_token') || '';
        const suffix = rt.includes('teacher_b') ? 'teacher_b' : 'teacher_a';
        const seq = this.tokenCounter++;
        return this.sendJson(res, 200, {
          access_token: `mock_access_${suffix}_${seq}`,
          expires_in: 3600,
          token_type: 'Bearer',
        });
      }
      return this.sendJson(res, 400, { error: 'unsupported_grant_type' });
    }

    if (pathname === '/drive/v3/about' && method === 'GET') {
      const tok = this.extractBearer(headers);
      if (!tok || tok === 'invalid_ephemeral') {
        return this.sendJson(res, 401, { error: { message: 'Invalid Credentials' } });
      }
      const isB = tok.includes('teacher_b');
      return this.sendJson(res, 200, {
        user: {
          emailAddress: isB ? 'teacher.b@gmail.com' : 'teacher.a@gmail.com',
          displayName: isB ? 'Teacher B' : 'Teacher A',
        },
      });
    }

    if (pathname === '/upload/drive/v3/files' && method === 'POST') {
      if (this.failNextUpload) {
        this.failNextUpload = false;
        return this.sendJson(res, 502, { error: { message: 'Simulated Drive upload outage' } });
      }
      const ct = String(headers['content-type'] || '');
      const boundaryMatch = ct.match(/boundary=([^\s;]+)/);
      if (!boundaryMatch) {
        return this.sendJson(res, 400, { error: { message: 'Missing multipart boundary' } });
      }
      const boundary = boundaryMatch[1];
      const parts = rawBody.split(`--${boundary}`);
      let meta: any = {};
      let content = '';
      let partIdx = 0;
      for (const part of parts) {
        const idx = part.indexOf('\r\n\r\n');
        if (idx === -1) continue;
        const bodyPart = part.slice(idx + 4).replace(/\r\n$/, '');
        if (partIdx === 0) {
          meta = JSON.parse(bodyPart);
        } else if (partIdx === 1) {
          content = bodyPart;
        }
        partIdx++;
      }
      const id = `drive_file_${this.idCounter++}`;
      const now = new Date().toISOString();
      const file: MockDriveFile = {
        id,
        name: meta.name || `backup_${id}.json`,
        mimeType: meta.mimeType || 'application/json',
        parents: meta.parents || [],
        trashed: false,
        createdTime: now,
        modifiedTime: now,
        appProperties: meta.appProperties || {},
        content,
      };
      this.files.set(id, file);
      return this.sendJson(res, 200, {
        id: file.id,
        name: file.name,
        size: String(Buffer.byteLength(content, 'utf8')),
        createdTime: file.createdTime,
        parents: file.parents,
      });
    }

    if (pathname === '/drive/v3/files' && method === 'POST') {
      const meta = JSON.parse(rawBody || '{}');
      const id = `drive_folder_${this.idCounter++}`;
      const now = new Date().toISOString();
      this.files.set(id, {
        id,
        name: meta.name || 'Classy Backups',
        mimeType: meta.mimeType || 'application/vnd.google-apps.folder',
        parents: ['root'],
        trashed: false,
        createdTime: now,
        modifiedTime: now,
        content: '',
      });
      return this.sendJson(res, 200, { id, name: meta.name });
    }

    if (pathname === '/drive/v3/files' && method === 'GET') {
      const q = url.searchParams.get('q') || '';
      const all = Array.from(this.files.values()).filter((f) => !f.trashed);
      if (q.includes("mimeType = 'application/vnd.google-apps.folder'")) {
        const folders = all.filter((f) => f.mimeType === 'application/vnd.google-apps.folder');
        return this.sendJson(res, 200, { files: folders.map((f) => ({ id: f.id, name: f.name })) });
      }
      const parentMatch = q.match(/'([^']+)' in parents/);
      const parentId = parentMatch ? parentMatch[1] : null;
      const matched = all
        .filter((f) => (!parentId || (f.parents || []).includes(parentId)) && f.mimeType !== 'application/vnd.google-apps.folder')
        .sort((a, b) => b.createdTime.localeCompare(a.createdTime));
      return this.sendJson(res, 200, {
        files: matched.map((f) => ({
          id: f.id,
          name: f.name,
          size: String(Buffer.byteLength(f.content, 'utf8')),
          createdTime: f.createdTime,
          modifiedTime: f.modifiedTime,
          appProperties: f.appProperties || {},
        })),
      });
    }

    const fileMatch = pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (fileMatch) {
      const fileId = decodeURIComponent(fileMatch[1]);
      const file = this.files.get(fileId);
      if (!file) {
        return this.sendJson(res, 404, { error: { message: 'File not found' } });
      }
      if (method === 'GET') {
        if (url.searchParams.get('alt') === 'media') {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(file.content);
        }
        return this.sendJson(res, 200, {
          id: file.id,
          name: file.name,
          size: String(Buffer.byteLength(file.content, 'utf8')),
          parents: file.parents || [],
          trashed: Boolean(file.trashed),
          mimeType: file.mimeType,
          appProperties: file.appProperties || {},
        });
      }
      if (method === 'DELETE') {
        this.files.delete(fileId);
        res.writeHead(204);
        return res.end();
      }
    }

    return this.sendJson(res, 404, { error: `Unhandled mock route: ${method} ${pathname}` });
  }
}

async function callApi(
  env: Env,
  method: string,
  route: string,
  options?: {
    token?: string;
    driveAccessToken?: string;
    body?: any;
  }
): Promise<{ status: number; json: any; text: string; headers: Headers }> {
  const headers: Record<string, string> = {};
  if (options?.token) headers['Authorization'] = `Bearer ${options.token}`;
  if (options?.driveAccessToken) headers['x-drive-access-token'] = options.driveAccessToken;
  if (options?.body !== undefined) headers['Content-Type'] = 'application/json';

  const targetUrl = route.startsWith('http') ? route : `https://classy-api.test${route}`;
  const req = new Request(targetUrl, {
    method,
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const res = await handleWorkerRequest(req, env);
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json, text, headers: res.headers };
}

async function callRawApi(
  env: Env,
  method: string,
  route: string,
  options?: {
    token?: string;
    contentType?: string;
    binaryBody?: Uint8Array;
  }
): Promise<{ status: number; bytes: Uint8Array; json: any; headers: Headers }> {
  const headers: Record<string, string> = {};
  if (options?.token) headers['Authorization'] = `Bearer ${options.token}`;
  if (options?.contentType) headers['Content-Type'] = options.contentType;

  const targetUrl = route.startsWith('http') ? route : `https://classy-api.test${route}`;
  const req = new Request(targetUrl, {
    method,
    headers,
    body: options?.binaryBody !== undefined ? Buffer.from(options.binaryBody) : undefined,
  });
  const res = await handleWorkerRequest(req, env);
  const buf = new Uint8Array(await res.arrayBuffer());
  let json: any = null;
  const ct = res.headers.get('Content-Type') || '';
  if (ct.includes('application/json')) {
    try {
      json = JSON.parse(new TextDecoder().decode(buf));
    } catch {}
  }
  return { status: res.status, bytes: buf, json, headers: res.headers };
}

async function runTests() {
  const migrationSql = fs.readFileSync(
    path.join(process.cwd(), 'cloudflare', 'migrations', '0001_clean_schema.sql'),
    'utf8'
  );
  const r2DiskDir = fs.mkdtempSync(path.join(os.tmpdir(), 'classy-e2e-r2-'));
  let db: SqlJsD1Database = await createD1SqliteDatabase(migrationSql);
  let bucket = new MemoryOrDiskR2Bucket({ diskDir: r2DiskDir });
  const mockGoogle = new MockGoogleServer();
  await mockGoogle.start();

  const makeEnv = (targetDb: any, targetBucket: any = bucket): Env => ({
    DB: targetDb,
    BUCKET: targetBucket,
    APP_VERSION: '2.2.0',
    BACKUP_SCHEMA_VERSION: '1.0',
    GOOGLE_DRIVE_FOLDER_NAME: 'Classy Backups',
    DEFAULT_BACKUP_RETENTION: '2',
    ALLOWED_ORIGINS: '*',
    JWT_HMAC_SECRET: 'e2e_jwt_hmac_secret_32bytes_minimum_key',
    DRIVE_TOKEN_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    BACKUP_KEK_MASTER_SECRET: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
    GOOGLE_OAUTH_CLIENT_ID: 'test_google_client_id.apps.googleusercontent.com',
    GOOGLE_OAUTH_CLIENT_SECRET: 'test_google_client_secret',
    __TEST_GOOGLE_OAUTH_URL__: `${mockGoogle.baseUrl}/oauth`,
    __TEST_GOOGLE_TOKEN_URL__: `${mockGoogle.baseUrl}/token`,
    __TEST_GOOGLE_DRIVE_API_URL__: `${mockGoogle.baseUrl}/drive/v3`,
    __TEST_GOOGLE_DRIVE_UPLOAD_URL__: `${mockGoogle.baseUrl}/upload/drive/v3`,
  });

  try {
    let env = makeEnv(db, bucket);
    let syncPassed = 0;
    let r2Passed = 0;
    let drivePassed = 0;

    // =========================================================================
    // PART A: 20 SYNC ENGINE & AUTH E2E TESTS
    // =========================================================================

    // [Sync 1] Strict health probe verifies BOTH D1 & R2 + returns 503 if D1 fails
    {
      const health = await callApi(env, 'GET', '/api/health?strict=1');
      assert.equal(health.status, 200);
      assert.equal(health.json.database, 'Cloudflare D1');
      assert.equal(health.json.databaseConnected, true);
      assert.equal(health.json.r2Connected, true);

      const brokenDb = {
        prepare() {
          return {
            bind() { return this; },
            async first() { throw new Error('Simulated D1 outage'); },
            async all() { throw new Error('Simulated D1 outage'); },
            async run() { throw new Error('Simulated D1 outage'); },
          };
        },
        async batch() { throw new Error('Simulated D1 outage'); },
        async exec() { throw new Error('Simulated D1 outage'); },
      };
      const brokenEnv = makeEnv(brokenDb, bucket);
      const brokenHealth = await callApi(brokenEnv, 'GET', '/api/health?strict=1');
      assert.equal(brokenHealth.status, 503);
      assert.equal(brokenHealth.json.databaseConnected, false);

      const brokenSync = await callApi(brokenEnv, 'POST', '/api/sync/ops', {
        token: 'anything',
        body: { ops: [], sinceSeq: 0 },
      });
      assert.equal(brokenSync.status, 503);
      assert.equal(brokenSync.json.errorCode, 'DATABASE_UNAVAILABLE');
      syncPassed++;
    }

    // [Sync 2] Register, Wrong Password 401, Refresh Token Rotation, PIN Reset & Logout Revocation
    const regA = await callApi(env, 'POST', '/api/auth/register', {
      body: {
        name: 'أ. محمد عبد العال',
        email: 'teacher.a@classy.app',
        phone: '01000000001',
        subject: 'الرياضيات',
        centerOrSchool: 'مركز التميز',
        password: 'passwordA1',
        recoveryPin: '482913',
      },
    });
    assert.equal(regA.status, 200);
    assert.ok(regA.json.token && regA.json.refreshToken);
    const teacherAId = regA.json.user.id as string;
    let tokenA = regA.json.token as string;
    let refreshTokenA = regA.json.refreshToken as string;

    {
      const badLogin = await callApi(env, 'POST', '/api/auth/login', {
        body: { identifier: 'teacher.a@classy.app', password: 'wrong-password' },
      });
      assert.equal(badLogin.status, 401);

      const refreshRes = await callApi(env, 'POST', '/api/auth/refresh', {
        body: { refreshToken: refreshTokenA },
      });
      assert.equal(refreshRes.status, 200);
      assert.notEqual(refreshRes.json.token, tokenA);
      tokenA = refreshRes.json.token;
      refreshTokenA = refreshRes.json.refreshToken;

      const logoutRes = await callApi(env, 'POST', '/api/auth/logout', { token: tokenA, body: {} });
      assert.equal(logoutRes.status, 200);
      const revokedMe = await callApi(env, 'GET', '/api/auth/me', { token: tokenA });
      assert.equal(revokedMe.status, 401);

      const resetRes = await callApi(env, 'POST', '/api/auth/reset-password', {
        body: {
          identifier: 'teacher.a@classy.app',
          recoveryPin: '482913',
          newPassword: 'passwordA2',
        },
      });
      assert.equal(resetRes.status, 200);

      const relogin = await callApi(env, 'POST', '/api/auth/login', {
        body: { identifier: 'teacher.a@classy.app', password: 'passwordA2' },
      });
      assert.equal(relogin.status, 200);
      tokenA = relogin.json.token;
      refreshTokenA = relogin.json.refreshToken;
      syncPassed++;
    }

    // [Sync 3] Full 13-entity offline create via /api/sync/ops + teacher settings
    const now = '2026-11-29T10:00:00.000Z';
    const fullOps = [
      {
        opId: 'op_stu_1',
        entityType: 'student',
        entityId: 'stu_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'stu_1',
          name: 'أحمد طارق',
          phone: '01111111111',
          parentPhone: '01222222222',
          gradeLevel: '3sec',
          status: 'active',
          creditBalance: 150,
          createdAt: now,
          updatedAt: now,
        },
      },
      {
        opId: 'op_grp_1',
        entityType: 'group',
        entityId: 'grp_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'grp_1',
          name: 'مجموعة الصف الثالث الثانوي',
          subject: 'الرياضيات',
          defaultPrice: 200,
          type: 'group',
          billingType: 'per_session',
          createdAt: now,
          updatedAt: now,
        },
      },
      {
        opId: 'op_enr_1',
        entityType: 'enrollment',
        entityId: 'enr_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'enr_1',
          studentId: 'stu_1',
          groupId: 'grp_1',
          serviceType: 'group',
          billingType: 'per_session',
          customPrice: 200,
          status: 'active',
          joinedAt: now,
          updatedAt: now,
        },
      },
      {
        opId: 'op_priv_1',
        entityType: 'privateLesson',
        entityId: 'priv_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'priv_1',
          studentId: 'stu_1',
          subject: 'الرياضيات البحتة',
          billingMode: 'per_session',
          pricePerSession: 250,
          createdAt: now,
          updatedAt: now,
        },
      },
      {
        opId: 'op_sess_1',
        entityType: 'session',
        entityId: 'sess_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'sess_1',
          groupId: 'grp_1',
          title: 'الجبر والتفاضل - حصة 1',
          date: '2026-11-29',
          startTime: '16:00',
          pricePerStudent: 200,
          status: 'completed',
          month: 11,
          year: 2026,
          createdAt: now,
          updatedAt: now,
        },
      },
      {
        opId: 'op_att_1',
        entityType: 'attendance',
        entityId: 'att_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'att_1',
          sessionId: 'sess_1',
          studentId: 'stu_1',
          enrollmentId: 'enr_1',
          status: 'present',
          isCharged: true,
          recordedAt: now,
          updatedAt: now,
        },
      },
      {
        opId: 'op_pay_1',
        entityType: 'payment',
        entityId: 'pay_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'pay_1',
          studentId: 'stu_1',
          groupId: 'grp_1',
          enrollmentId: 'enr_1',
          amount: 200,
          paymentType: 'per_session',
          month: 11,
          year: 2026,
          date: '2026-11-29',
          createdAt: now,
          updatedAt: now,
        },
      },
      {
        opId: 'op_cred_1',
        entityType: 'creditLog',
        entityId: 'cred_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'cred_1',
          enrollmentId: 'enr_1',
          studentId: 'stu_1',
          groupId: 'grp_1',
          sessionsDelta: 4,
          type: 'top_up',
          date: now,
          createdAt: now,
          updatedAt: now,
        },
      },
      {
        opId: 'op_beh_1',
        entityType: 'behaviorLog',
        entityId: 'beh_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'beh_1',
          studentId: 'stu_1',
          sessionId: 'sess_1',
          category: 'participation',
          points: 5,
          timestamp: now,
          createdAt: now,
          updatedAt: now,
        },
      },
      {
        opId: 'op_hw_test_1',
        entityType: 'homeworkTest',
        entityId: 'hwt_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'hwt_1',
          title: 'اختبار التفاضل الأسبوعي',
          subject: 'الرياضيات',
          status: 'active',
          createdAt: now,
          updatedAt: now,
        },
      },
      {
        opId: 'op_hw_assign_1',
        entityType: 'homeworkAssignment',
        entityId: 'hwa_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'hwa_1',
          testId: 'hwt_1',
          studentId: 'stu_1',
          groupId: 'grp_1',
          status: 'COMPLETED',
          assignedAt: now,
          createdAt: now,
          updatedAt: now,
        },
      },
      {
        opId: 'op_hw_q_1',
        entityType: 'homeworkQuestionResult',
        entityId: 'hwq_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'hwq_1',
          assignmentId: 'hwa_1',
          isCorrect: true,
          pointsScored: 10,
          createdAt: now,
          updatedAt: now,
        },
      },
      {
        opId: 'op_inv_1',
        entityType: 'monthlyInvoice',
        entityId: 'inv_1',
        opType: 'upsert',
        clientTs: now,
        payload: {
          id: 'inv_1',
          studentId: 'stu_1',
          enrollmentId: 'enr_1',
          month: 11,
          year: 2026,
          status: 'paid',
          amountDue: 200,
          amountPaid: 200,
          createdAt: now,
          updatedAt: now,
        },
      },
    ];

    let seqAfterCrud = 0;
    {
      const syncRes = await callApi(env, 'POST', '/api/sync/ops', {
        token: tokenA,
        body: { ops: fullOps, sinceSeq: 0, cursorEpoch: 1 },
      });
      assert.equal(syncRes.status, 200);
      assert.equal(syncRes.json.ackedOpIds.length, fullOps.length);
      assert.equal(syncRes.json.cursorEpoch, 1);
      assert.equal(syncRes.json.opResults.length, fullOps.length);
      assert.ok(syncRes.json.opResults.every((r: any) => r.status === 'accepted' && r.revision === 1));
      seqAfterCrud = syncRes.json.serverSeq;
      assert.equal(seqAfterCrud, fullOps.length);

      const settingsRes = await callApi(env, 'POST', '/api/teacher/settings', {
        token: tokenA,
        body: {
          teacherProfile: { name: 'أ. محمد عبد العال', subject: 'الرياضيات', password: 'should_be_stripped' },
          notificationSettings: { enableNotifications: true, enableDailyReminder: true },
          appSettings: { language: 'ar', theme: 'light' },
        },
      });
      assert.equal(settingsRes.status, 200);
      syncPassed++;
    }

    // [Sync 4] Offline update increments revision cleanly
    {
      const updTs = '2026-11-29T10:02:00.000Z';
      const updRes = await callApi(env, 'POST', '/api/sync/ops', {
        token: tokenA,
        body: {
          ops: [
            {
              opId: 'op_stu_1_upd',
              entityType: 'student',
              entityId: 'stu_1',
              opType: 'upsert',
              baseRevision: 1,
              clientTs: updTs,
              payload: {
                id: 'stu_1',
                name: 'أحمد طارق (محدث)',
                gradeLevel: '3sec',
                status: 'active',
                updatedAt: updTs,
              },
            },
          ],
          sinceSeq: seqAfterCrud,
          cursorEpoch: 1,
        },
      });
      assert.equal(updRes.status, 200);
      assert.equal(updRes.json.opResults[0].status, 'accepted');
      assert.equal(updRes.json.opResults[0].revision, 2);
      seqAfterCrud = updRes.json.serverSeq;
      syncPassed++;
    }

    // [Sync 5] D1 persistence across simulated Worker restart (export -> close -> reopen)
    {
      const persistedBytes = db.exportBytes();
      db.close();
      db = await createD1SqliteDatabase(migrationSql, { initialBytes: persistedBytes });
      env = makeEnv(db, bucket);

      const deltaAfterRestart = await callApi(env, 'GET', '/api/sync/delta?sinceSeq=0&cursorEpoch=1', {
        token: tokenA,
      });
      assert.equal(deltaAfterRestart.status, 200);
      const stuDelta = deltaAfterRestart.json.records.find((r: any) => r.entityId === 'stu_1');
      assert.equal(stuDelta.revision, 2);
      assert.equal(stuDelta.data.name, 'أحمد طارق (محدث)');
      syncPassed++;
    }

    // [Sync 6] Partial validation error in batch leaves valid ops committed cleanly
    {
      const ts = '2026-11-29T10:03:00.000Z';
      const partialRes = await callApi(env, 'POST', '/api/sync/ops', {
        token: tokenA,
        body: {
          ops: [
            {
              opId: 'op_invalid_payment',
              entityType: 'payment',
              entityId: 'pay_bad',
              opType: 'upsert',
              clientTs: ts,
              payload: { id: 'pay_bad', studentId: 'stu_1', amount: -50 },
            },
            {
              opId: 'op_valid_stu_2',
              entityType: 'student',
              entityId: 'stu_2',
              opType: 'upsert',
              clientTs: ts,
              payload: { id: 'stu_2', name: 'كريم وليد', status: 'active', updatedAt: ts },
            },
          ],
          sinceSeq: seqAfterCrud,
          cursorEpoch: 1,
        },
      });
      assert.equal(partialRes.status, 200);
      assert.deepEqual(partialRes.json.ackedOpIds, ['op_valid_stu_2']);
      assert.equal(partialRes.json.rejectedOps.length, 1);
      assert.equal(partialRes.json.opResults[0].status, 'validation_error');
      assert.equal(partialRes.json.opResults[1].status, 'accepted');
      seqAfterCrud = partialRes.json.serverSeq;
      syncPassed++;
    }

    // [Sync 7] Duplicate opId idempotent replay returns already_applied without advancing serverSeq
    {
      const replayRes = await callApi(env, 'POST', '/api/sync/ops', {
        token: tokenA,
        body: { ops: [fullOps[0], fullOps[4]], sinceSeq: seqAfterCrud, cursorEpoch: 1 },
      });
      assert.equal(replayRes.status, 200);
      assert.deepEqual(replayRes.json.ackedOpIds, ['op_stu_1', 'op_sess_1']);
      assert.equal(replayRes.json.serverSeq, seqAfterCrud);
      assert.ok(replayRes.json.opResults.every((r: any) => r.status === 'already_applied'));
      syncPassed++;
    }

    // [Sync 8] Concurrent CAS writes serialize cleanly without data loss
    {
      const [conc1, conc2] = await Promise.all([
        callApi(env, 'POST', '/api/sync/ops', {
          token: tokenA,
          body: {
            ops: [
              {
                opId: 'op_conc_1',
                entityType: 'student',
                entityId: 'stu_c1',
                opType: 'upsert',
                clientTs: '2026-11-29T10:10:00.000Z',
                payload: { id: 'stu_c1', name: 'طالب متزامن 1', status: 'active', updatedAt: '2026-11-29T10:10:00.000Z' },
              },
            ],
            sinceSeq: seqAfterCrud,
            cursorEpoch: 1,
          },
        }),
        callApi(env, 'POST', '/api/sync/ops', {
          token: tokenA,
          body: {
            ops: [
              {
                opId: 'op_conc_2',
                entityType: 'student',
                entityId: 'stu_c2',
                opType: 'upsert',
                clientTs: '2026-11-29T10:10:01.000Z',
                payload: { id: 'stu_c2', name: 'طالب متزامن 2', status: 'active', updatedAt: '2026-11-29T10:10:01.000Z' },
              },
            ],
            sinceSeq: seqAfterCrud,
            cursorEpoch: 1,
          },
        }),
      ]);
      assert.equal(conc1.status, 200);
      assert.equal(conc2.status, 200);
      seqAfterCrud = Math.max(conc1.json.serverSeq, conc2.json.serverSeq);
      syncPassed++;
    }

    // [Sync 9] Stale baseRevision + older timestamp rejected cleanly with server winner
    {
      const staleRes = await callApi(env, 'POST', '/api/sync/ops', {
        token: tokenA,
        body: {
          ops: [
            {
              opId: 'op_stale_stu_1',
              entityType: 'student',
              entityId: 'stu_1',
              opType: 'upsert',
              baseRevision: 1,
              clientTs: '2026-11-29T10:01:00.000Z',
              payload: {
                id: 'stu_1',
                name: 'اسم قديم متأخر',
                status: 'active',
                updatedAt: '2026-11-29T10:01:00.000Z',
              },
            },
          ],
          sinceSeq: seqAfterCrud,
          cursorEpoch: 1,
        },
      });
      assert.equal(staleRes.status, 200);
      assert.equal(staleRes.json.opResults[0].status, 'rejected');
      assert.equal(staleRes.json.opResults[0].errorCode, 'STALE_REVISION_CONFLICT');
      assert.equal(staleRes.json.opResults[0].conflictWinner, 'server');
      syncPassed++;
    }

    // [Sync 10] Completed session downgrade protection via /api/sync/delta
    {
      const staleDowngrade = await callApi(env, 'POST', '/api/sync/ops', {
        token: tokenA,
        body: {
          ops: [
            {
              opId: 'op_sess_downgrade',
              entityType: 'session',
              entityId: 'sess_1',
              opType: 'upsert',
              clientTs: '2026-11-29T10:05:00.000Z',
              payload: {
                id: 'sess_1',
                groupId: 'grp_1',
                date: '2026-11-29',
                status: 'scheduled',
                updatedAt: '2026-11-29T10:05:00.000Z',
              },
            },
          ],
          sinceSeq: seqAfterCrud,
          cursorEpoch: 1,
        },
      });
      assert.equal(staleDowngrade.status, 200);
      const deltaAfter = await callApi(env, 'GET', '/api/sync/delta?sinceSeq=0&cursorEpoch=1', {
        token: tokenA,
      });
      const sess1Pulled = deltaAfter.json.records.find((r: any) => r.entityId === 'sess_1');
      assert.equal(sess1Pulled.data.status, 'completed', 'Completed session must stay completed');
      seqAfterCrud = deltaAfter.json.headServerSeq;
      syncPassed++;
    }

    // [Sync 11] Expired / invalid bearer token returns 401 -> refresh token recovers cleanly
    {
      const unauthDelta = await callApi(env, 'GET', '/api/sync/delta?sinceSeq=0', {
        token: 'expired_or_invalid_bearer_token',
      });
      assert.equal(unauthDelta.status, 401);

      const rotated = await callApi(env, 'POST', '/api/auth/refresh', {
        body: { refreshToken: refreshTokenA },
      });
      assert.equal(rotated.status, 200);
      tokenA = rotated.json.token;
      refreshTokenA = rotated.json.refreshToken;

      const recoveredDelta = await callApi(env, 'GET', '/api/sync/delta?sinceSeq=0', {
        token: tokenA,
      });
      assert.equal(recoveredDelta.status, 200);
      syncPassed++;
    }

    // [Sync 12] Out-of-range sinceSeq (negative or future) -> HTTP 409 CURSOR_INVALID
    {
      const negCursor = await callApi(env, 'GET', '/api/sync/delta?sinceSeq=-5&cursorEpoch=1', {
        token: tokenA,
      });
      assert.equal(negCursor.status, 409);
      assert.equal(negCursor.json.errorCode, 'CURSOR_INVALID');

      const futureCursor = await callApi(env, 'GET', `/api/sync/delta?sinceSeq=${seqAfterCrud + 500}&cursorEpoch=1`, {
        token: tokenA,
      });
      assert.equal(futureCursor.status, 409);
      assert.equal(futureCursor.json.errorCode, 'CURSOR_INVALID');
      assert.equal(futureCursor.json.cursorResetRequired, true);
      syncPassed++;
    }

    // [Sync 13] Cursor epoch mismatch -> HTTP 409 CURSOR_INVALID
    {
      const badEpoch = await callApi(env, 'GET', '/api/sync/delta?sinceSeq=0&cursorEpoch=99', {
        token: tokenA,
      });
      assert.equal(badEpoch.status, 409);
      assert.equal(badEpoch.json.errorCode, 'CURSOR_INVALID');
      assert.equal(badEpoch.json.currentEpoch, 1);
      syncPassed++;
    }

    // [Sync 14] Clean recovery after reset bumps epoch; old epoch triggers 409 then resets cleanly
    {
      const resetRes = await callApi(env, 'POST', '/api/sync/reset', {
        token: tokenA,
        body: { resetAllBefore: '2026-11-29T09:00:00.000Z' },
      });
      assert.equal(resetRes.status, 200);
      assert.equal(resetRes.json.cursorEpoch, 2);

      // Old client still holding epoch=1 & sinceSeq=1 gets 409 CURSOR_INVALID cleanly
      const oldEpochReq = await callApi(env, 'GET', '/api/sync/delta?sinceSeq=1&cursorEpoch=1', {
        token: tokenA,
      });
      assert.equal(oldEpochReq.status, 409);
      assert.equal(oldEpochReq.json.errorCode, 'CURSOR_INVALID');

      // Resetting cursor to (0, currentEpoch=2) recovers cleanly with queued mutation accepted
      const recoveredOp = await callApi(env, 'POST', '/api/sync/ops', {
        token: tokenA,
        body: {
          ops: [
            {
              opId: 'op_after_epoch_reset',
              entityType: 'student',
              entityId: 'stu_epoch_2',
              opType: 'upsert',
              clientTs: '2026-11-29T11:00:00.000Z',
              payload: { id: 'stu_epoch_2', name: 'طالب بعد التزامن', status: 'active', updatedAt: '2026-11-29T11:00:00.000Z' },
            },
          ],
          sinceSeq: 0,
          cursorEpoch: 2,
        },
      });
      assert.equal(recoveredOp.status, 200);
      assert.equal(recoveredOp.json.cursorEpoch, 2);
      assert.equal(recoveredOp.json.opResults[0].status, 'accepted');
      syncPassed++;
    }

    // [Sync 15] Multi-page /api/sync/delta?sinceSeq=0&limit=3 pagination traverses all records
    {
      let cursor = 0;
      let pages = 0;
      const seenIds = new Set<string>();
      while (true) {
        const pageRes = await callApi(
          env,
          'GET',
          `/api/sync/delta?sinceSeq=${cursor}&limit=3&cursorEpoch=2`,
          { token: tokenA }
        );
        assert.equal(pageRes.status, 200);
        pages++;
        for (const r of pageRes.json.records) {
          seenIds.add(`${r.entityType}:${r.entityId}`);
        }
        if (!pageRes.json.hasMore) break;
        assert.ok(pageRes.json.serverSeq > cursor, 'Pagination cursor must advance');
        cursor = pageRes.json.serverSeq;
        assert.ok(pages < 25, 'Pagination loop guard');
      }
      assert.ok(pages >= 4, 'Expected multiple pages when limit=3');
      assert.ok(seenIds.has('student:stu_1'));
      assert.ok(seenIds.has('student:stu_epoch_2'));
      syncPassed++;
    }

    // [Sync 16] Private-only student + privateLesson isolation (rejects synthetic private group enrollments)
    {
      const ts = '2026-11-29T11:05:00.000Z';
      const privRes = await callApi(env, 'POST', '/api/sync/ops', {
        token: tokenA,
        body: {
          ops: [
            {
              opId: 'op_priv_only_stu',
              entityType: 'student',
              entityId: 'stu_priv_only',
              opType: 'upsert',
              clientTs: ts,
              payload: { id: 'stu_priv_only', name: 'طالب برايفت فقط', status: 'active', updatedAt: ts },
            },
            {
              opId: 'op_priv_only_svc',
              entityType: 'privateLesson',
              entityId: 'priv_only_1',
              opType: 'upsert',
              clientTs: ts,
              payload: {
                id: 'priv_only_1',
                studentId: 'stu_priv_only',
                subject: 'الفيزياء',
                billingMode: 'per_session',
                pricePerSession: 300,
                updatedAt: ts,
              },
            },
            {
              opId: 'op_reject_synthetic_enr',
              entityType: 'enrollment',
              entityId: 'private_synthetic_enr_bad',
              opType: 'upsert',
              clientTs: ts,
              payload: {
                id: 'private_synthetic_enr_bad',
                studentId: 'stu_priv_only',
                groupId: 'private_synthetic_grp_bad',
                serviceType: 'private',
              },
            },
          ],
          sinceSeq: 0,
          cursorEpoch: 2,
        },
      });
      assert.equal(privRes.status, 200);
      assert.equal(privRes.json.opResults[0].status, 'accepted');
      assert.equal(privRes.json.opResults[1].status, 'accepted');
      assert.equal(privRes.json.opResults[2].status, 'validation_error');

      const grpRows = await db
        .prepare('SELECT id FROM groups WHERE teacher_id = ?')
        .bind(teacherAId)
        .all<any>();
      assert.ok(
        !(grpRows.results || []).some((g: any) => String(g.id).startsWith('private_synthetic_')),
        'No synthetic groups should exist for private lessons'
      );
      syncPassed++;
    }

    // [Sync 17] Multi-group enrollment (stu_multi enrolled in grp_1 & grp_2 independently)
    {
      const ts = '2026-11-29T11:10:00.000Z';
      const multiRes = await callApi(env, 'POST', '/api/sync/ops', {
        token: tokenA,
        body: {
          ops: [
            {
              opId: 'op_grp_2',
              entityType: 'group',
              entityId: 'grp_2',
              opType: 'upsert',
              clientTs: ts,
              payload: { id: 'grp_2', name: 'مجموعة الميكانيكا', type: 'group', billingType: 'monthly', defaultPrice: 350, updatedAt: ts },
            },
            {
              opId: 'op_stu_multi',
              entityType: 'student',
              entityId: 'stu_multi',
              opType: 'upsert',
              clientTs: ts,
              payload: { id: 'stu_multi', name: 'سيف متعدد المجموعات', status: 'active', updatedAt: ts },
            },
            {
              opId: 'op_enr_m1',
              entityType: 'enrollment',
              entityId: 'enr_m1',
              opType: 'upsert',
              clientTs: ts,
              payload: { id: 'enr_m1', studentId: 'stu_multi', groupId: 'grp_1', serviceType: 'group', billingType: 'per_session', status: 'active', updatedAt: ts },
            },
            {
              opId: 'op_enr_m2',
              entityType: 'enrollment',
              entityId: 'enr_m2',
              opType: 'upsert',
              clientTs: ts,
              payload: { id: 'enr_m2', studentId: 'stu_multi', groupId: 'grp_2', serviceType: 'group', billingType: 'monthly', status: 'active', updatedAt: ts },
            },
          ],
          sinceSeq: 0,
          cursorEpoch: 2,
        },
      });
      assert.equal(multiRes.status, 200);
      assert.ok(multiRes.json.opResults.every((r: any) => r.status === 'accepted'));
      const enrCount = await db
        .prepare('SELECT COUNT(*) AS cnt FROM enrollments WHERE teacher_id = ? AND student_id = ? AND deleted = 0')
        .bind(teacherAId, 'stu_multi')
        .first<{ cnt: number }>();
      assert.equal(Number(enrCount?.cnt), 2);
      syncPassed++;
    }

    // [Sync 18] Tombstone delete blocks stale offline upsert resurrection
    {
      const delTs = '2026-11-29T11:20:00.000Z';
      const delRes = await callApi(env, 'POST', '/api/sync/ops', {
        token: tokenA,
        body: {
          ops: [
            {
              opId: 'op_del_stu_c1',
              entityType: 'student',
              entityId: 'stu_c1',
              opType: 'delete',
              clientTs: delTs,
            },
          ],
          sinceSeq: 0,
          cursorEpoch: 2,
        },
      });
      assert.equal(delRes.status, 200);
      assert.equal(delRes.json.opResults[0].status, 'accepted');

      const staleResurrect = await callApi(env, 'POST', '/api/sync/ops', {
        token: tokenA,
        body: {
          ops: [
            {
              opId: 'op_stale_resurrect_c1',
              entityType: 'student',
              entityId: 'stu_c1',
              opType: 'upsert',
              clientTs: '2026-11-29T11:15:00.000Z',
              payload: { id: 'stu_c1', name: 'محاولة إعادة بعد الحذف', status: 'active' },
            },
          ],
          sinceSeq: 0,
          cursorEpoch: 2,
        },
      });
      assert.equal(staleResurrect.status, 200);
      assert.equal(staleResurrect.json.opResults[0].status, 'rejected');
      assert.equal(staleResurrect.json.opResults[0].errorCode, 'TOMBSTONE_CONFLICT');
      syncPassed++;
    }

    // [Sync 19] Strict cross-teacher tenant isolation on sync/delta and records
    const regB = await callApi(env, 'POST', '/api/auth/register', {
      body: {
        name: 'أ. سارة محمود',
        email: 'teacher.b@classy.app',
        password: 'passwordB1',
      },
    });
    assert.equal(regB.status, 200);
    const tokenB = regB.json.token as string;

    {
      const bDelta = await callApi(env, 'GET', '/api/sync/delta?sinceSeq=0', { token: tokenB });
      assert.equal(bDelta.status, 200);
      assert.equal(bDelta.json.records.length, 0, 'Teacher B must never see Teacher A records');
      syncPassed++;
    }

    // [Sync 20] Removed legacy sync endpoints return HTTP 404 cleanly
    {
      const oldPull = await callApi(env, 'GET', '/api/sync/pull', { token: tokenA });
      const oldMerge = await callApi(env, 'POST', '/api/sync/merge', { token: tokenA, body: {} });
      const oldPush = await callApi(env, 'POST', '/api/sync/push', { token: tokenA, body: {} });
      assert.equal(oldPull.status, 404);
      assert.equal(oldMerge.status, 404);
      assert.equal(oldPush.status, 404);
      syncPassed++;
    }

    // =========================================================================
    // PART B: 14 CLOUDFLARE R2 BINARY FILE STORAGE TESTS
    // =========================================================================
    const pngHeader = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4, 5, 6]);
    const jpgHeader = new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 9, 8, 7]);
    const pdfBytes = new TextEncoder().encode('%PDF-1.4\nClassy Worksheet Sample Content\n%%EOF');

    // [R2 1] Reject unsupported MIME type + profile photo PDF
    {
      const exeInit = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_attachment',
          fileName: 'malware.exe',
          contentType: 'application/x-msdownload',
          byteSize: 120,
        },
      });
      assert.equal(exeInit.status, 415);
      assert.equal(exeInit.json.errorCode, 'UNSUPPORTED_MIME_TYPE');

      const photoPdfInit = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_profile_photo',
          fileName: 'avatar.pdf',
          contentType: 'application/pdf',
          byteSize: pdfBytes.byteLength,
        },
      });
      assert.equal(photoPdfInit.status, 415);
      assert.equal(photoPdfInit.json.errorCode, 'INVALID_PROFILE_PHOTO_TYPE');
      r2Passed++;
    }

    // [R2 2] Reject MIME/extension mismatch
    {
      const mismatch = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_attachment',
          fileName: 'notes.png',
          contentType: 'application/pdf',
          byteSize: 500,
        },
      });
      assert.equal(mismatch.status, 400);
      assert.equal(mismatch.json.errorCode, 'MIME_EXTENSION_MISMATCH');
      r2Passed++;
    }

    // [R2 3] Reject oversized file (413) & empty 0-byte upload (400)
    {
      const tooBig = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_profile_photo',
          fileName: 'huge.png',
          contentType: 'image/png',
          byteSize: 10 * 1024 * 1024, // limit is 5 MB for profile photo
        },
      });
      assert.equal(tooBig.status, 413);
      assert.equal(tooBig.json.errorCode, 'FILE_TOO_LARGE');

      const zeroInit = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_attachment',
          fileName: 'empty.pdf',
          contentType: 'application/pdf',
          byteSize: 0,
        },
      });
      assert.equal(zeroInit.status, 400);
      assert.equal(zeroInit.json.errorCode, 'INVALID_FILE_SIZE');
      r2Passed++;
    }

    // [R2 4] Reject upload init for nonexistent or foreign teacher's student
    {
      const foreignStudent = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenB,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_profile_photo',
          fileName: 'avatar.png',
          contentType: 'image/png',
          byteSize: pngHeader.byteLength,
        },
      });
      assert.equal(foreignStudent.status, 404);
      assert.equal(foreignStudent.json.errorCode, 'ENTITY_NOT_FOUND');
      r2Passed++;
    }

    // [R2 5] Reject tampered upload signature (403) & SHA-256 checksum mismatch (422)
    {
      const shaExpected = await sha256Hex(pngHeader);
      const initRes = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_attachment',
          fileName: 'check.png',
          contentType: 'image/png',
          byteSize: pngHeader.byteLength,
          sha256: shaExpected,
        },
      });
      assert.equal(initRes.status, 200);
      const { uploadUrl, uploadId } = initRes.json;

      const badSigPut = await callRawApi(env, 'PUT', `${uploadUrl}tampered`, {
        contentType: 'image/png',
        binaryBody: pngHeader,
      });
      assert.equal(badSigPut.status, 403);
      assert.equal(badSigPut.json.errorCode, 'INVALID_UPLOAD_SIGNATURE');

      const badHashBytes = new Uint8Array([...pngHeader.slice(0, -1), 99]);
      const badShaPut = await callRawApi(env, 'PUT', uploadUrl, {
        contentType: 'image/png',
        binaryBody: badHashBytes,
      });
      assert.equal(badShaPut.status, 422);
      assert.equal(badShaPut.json.errorCode, 'CHECKSUM_MISMATCH');

      // Ensure failed upload cannot be downloaded
      const badComplete = await callApi(env, 'POST', `/api/files/uploads/${uploadId}/complete`, {
        token: tokenA,
        body: {},
      });
      assert.equal(badComplete.status, 409);
      r2Passed++;
    }

    // [R2 6] Complete flow: init -> signed PUT -> complete promotes files.status='ACTIVE'
    let photoFileId1 = '';
    let attachmentFileId = '';
    {
      const shaPhoto = await sha256Hex(pngHeader);
      const initPhoto = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_profile_photo',
          fileName: 'avatar_v1.png',
          contentType: 'image/png',
          byteSize: pngHeader.byteLength,
          sha256: shaPhoto,
        },
      });
      assert.equal(initPhoto.status, 200);
      photoFileId1 = initPhoto.json.fileId;

      const putPhoto = await callRawApi(env, 'PUT', initPhoto.json.uploadUrl, {
        contentType: 'image/png',
        binaryBody: pngHeader,
      });
      assert.equal(putPhoto.status, 200);
      assert.equal(putPhoto.json.status, 'UPLOADED');

      const compPhoto = await callApi(
        env,
        'POST',
        `/api/files/uploads/${encodeURIComponent(initPhoto.json.uploadId)}/complete`,
        { token: tokenA, body: {} }
      );
      assert.equal(compPhoto.status, 200);
      assert.equal(compPhoto.json.file.status, 'ACTIVE');
      assert.equal(compPhoto.json.file.sha256, shaPhoto);

      // Upload a PDF attachment too
      const shaPdf = await sha256Hex(pdfBytes);
      const initPdf = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_attachment',
          fileName: 'worksheet_1.pdf',
          contentType: 'application/pdf',
          byteSize: pdfBytes.byteLength,
          sha256: shaPdf,
        },
      });
      assert.equal(initPdf.status, 200);
      attachmentFileId = initPdf.json.fileId;
      const putPdf = await callRawApi(env, 'PUT', initPdf.json.uploadUrl, {
        contentType: 'application/pdf',
        binaryBody: pdfBytes,
      });
      assert.equal(putPdf.status, 200);
      const compPdf = await callApi(
        env,
        'POST',
        `/api/files/uploads/${encodeURIComponent(initPdf.json.uploadId)}/complete`,
        { token: tokenA, body: {} }
      );
      assert.equal(compPdf.status, 200);
      r2Passed++;

      // [R2 7] Idempotent PUT and /complete on already completed upload session
      const putReplay = await callRawApi(env, 'PUT', initPhoto.json.uploadUrl, {
        contentType: 'image/png',
        binaryBody: pngHeader,
      });
      assert.equal(putReplay.status, 200);
      assert.equal(putReplay.json.idempotent, true);

      const compReplay = await callApi(
        env,
        'POST',
        `/api/files/uploads/${encodeURIComponent(initPhoto.json.uploadId)}/complete`,
        { token: tokenA, body: {} }
      );
      assert.equal(compReplay.status, 200);
      assert.equal(compReplay.json.idempotent, true);
      r2Passed++;
    }

    // [R2 8] Authenticated download returns exact bytes & nosniff header; list & metadata match
    {
      const dlRes = await callRawApi(env, 'GET', `/api/files/${encodeURIComponent(photoFileId1)}/download`, {
        token: tokenA,
      });
      assert.equal(dlRes.status, 200);
      assert.deepEqual(dlRes.bytes, pngHeader);
      assert.equal(dlRes.headers.get('X-Content-Type-Options'), 'nosniff');

      const metaRes = await callApi(env, 'GET', `/api/files/${encodeURIComponent(photoFileId1)}`, {
        token: tokenA,
      });
      assert.equal(metaRes.status, 200);
      assert.equal(metaRes.json.file.id, photoFileId1);

      const listRes = await callApi(
        env,
        'GET',
        '/api/files?entityType=student&entityId=stu_1',
        { token: tokenA }
      );
      assert.equal(listRes.status, 200);
      assert.equal(listRes.json.files.length, 2);
      r2Passed++;
    }

    // [R2 9] Cross-teacher isolation on R2 metadata, download, complete & delete (403)
    {
      const bMeta = await callApi(env, 'GET', `/api/files/${encodeURIComponent(photoFileId1)}`, { token: tokenB });
      const bDl = await callRawApi(env, 'GET', `/api/files/${encodeURIComponent(photoFileId1)}/download`, { token: tokenB });
      const bDel = await callApi(env, 'DELETE', `/api/files/${encodeURIComponent(photoFileId1)}`, { token: tokenB });
      assert.equal(bMeta.status, 403);
      assert.equal(bDl.status, 403);
      assert.equal(bDel.status, 403);
      r2Passed++;
    }

    // [R2 10] Missing R2 object (404 R2_OBJECT_MISSING) & uncompleted upload download (409 FILE_NOT_READY)
    {
      const pendingInit = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_attachment',
          fileName: 'pending.txt',
          contentType: 'text/plain',
          byteSize: 12,
        },
      });
      const notReadyDl = await callRawApi(env, 'GET', `/api/files/${encodeURIComponent(pendingInit.json.fileId)}/download`, {
        token: tokenA,
      });
      assert.equal(notReadyDl.status, 409);
      assert.equal(notReadyDl.json.errorCode, 'FILE_NOT_READY');

      // Simulate missing R2 object for an ACTIVE attachment
      const attRow = await db.prepare('SELECT r2_key FROM files WHERE id = ?').bind(attachmentFileId).first<{ r2_key: string }>();
      assert.ok(attRow?.r2_key);
      await bucket.delete(attRow!.r2_key);
      const missingR2Dl = await callRawApi(env, 'GET', `/api/files/${encodeURIComponent(attachmentFileId)}/download`, {
        token: tokenA,
      });
      assert.equal(missingR2Dl.status, 404);
      assert.equal(missingR2Dl.json.errorCode, 'R2_OBJECT_MISSING');
      r2Passed++;
    }

    // [R2 11] Replace student profile photo: new becomes ACTIVE, old becomes DELETED + R2 key deleted + delta emitted
    let photoFileId2 = '';
    {
      const oldPhotoRow = await db.prepare('SELECT r2_key FROM files WHERE id = ?').bind(photoFileId1).first<{ r2_key: string }>();
      const initV2 = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_profile_photo',
          fileName: 'avatar_v2.jpg',
          contentType: 'image/jpeg',
          byteSize: jpgHeader.byteLength,
        },
      });
      photoFileId2 = initV2.json.fileId;
      await callRawApi(env, 'PUT', initV2.json.uploadUrl, { contentType: 'image/jpeg', binaryBody: jpgHeader });
      const compV2 = await callApi(
        env,
        'POST',
        `/api/files/uploads/${encodeURIComponent(initV2.json.uploadId)}/complete`,
        { token: tokenA, body: {} }
      );
      assert.equal(compV2.status, 200);
      assert.equal(compV2.json.file.version, 2);

      const oldMetaAfter = await db.prepare('SELECT status, replaced_by_file_id FROM files WHERE id = ?').bind(photoFileId1).first<any>();
      assert.equal(oldMetaAfter.status, 'DELETED');
      assert.equal(oldMetaAfter.replaced_by_file_id, photoFileId2);
      assert.equal(await bucket.head(oldPhotoRow!.r2_key), null, 'Old avatar binary must be deleted from R2');

      const stuRow = await db.prepare('SELECT profile_photo_file_id FROM students WHERE teacher_id = ? AND id = ?').bind(teacherAId, 'stu_1').first<any>();
      assert.equal(stuRow.profile_photo_file_id, photoFileId2);
      r2Passed++;
    }

    // [R2 12] Two-stage delete removes R2 binary, clears profile_photo_file_id & returns 410 afterwards
    {
      const v2Row = await db.prepare('SELECT r2_key FROM files WHERE id = ?').bind(photoFileId2).first<{ r2_key: string }>();
      const delRes = await callApi(env, 'DELETE', `/api/files/${encodeURIComponent(photoFileId2)}`, { token: tokenA });
      assert.equal(delRes.status, 200);
      assert.equal(delRes.json.status, 'DELETED');
      assert.equal(await bucket.head(v2Row!.r2_key), null);

      const afterMeta = await callApi(env, 'GET', `/api/files/${encodeURIComponent(photoFileId2)}`, { token: tokenA });
      const afterDl = await callRawApi(env, 'GET', `/api/files/${encodeURIComponent(photoFileId2)}/download`, { token: tokenA });
      assert.equal(afterMeta.status, 410);
      assert.equal(afterDl.status, 410);

      const stuAfterDel = await db.prepare('SELECT profile_photo_file_id FROM students WHERE teacher_id = ? AND id = ?').bind(teacherAId, 'stu_1').first<any>();
      assert.equal(stuAfterDel.profile_photo_file_id, null);
      r2Passed++;
    }

    // [R2 13] Simulated restart durability of D1 files + disk-backed R2 bucket
    {
      const initKeep = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_profile_photo',
          fileName: 'durable_avatar.png',
          contentType: 'image/png',
          byteSize: pngHeader.byteLength,
        },
      });
      await callRawApi(env, 'PUT', initKeep.json.uploadUrl, { contentType: 'image/png', binaryBody: pngHeader });
      await callApi(env, 'POST', `/api/files/uploads/${encodeURIComponent(initKeep.json.uploadId)}/complete`, { token: tokenA, body: {} });
      const keepId = initKeep.json.fileId;

      // Recreate fresh in-memory map pointed at same r2DiskDir + reload exported D1 bytes
      const d1Bytes = db.exportBytes();
      db.close();
      db = await createD1SqliteDatabase(migrationSql, { initialBytes: d1Bytes });
      bucket = new MemoryOrDiskR2Bucket({ diskDir: r2DiskDir });
      env = makeEnv(db, bucket);

      const durableDl = await callRawApi(env, 'GET', `/api/files/${encodeURIComponent(keepId)}/download`, { token: tokenA });
      assert.equal(durableDl.status, 200);
      assert.deepEqual(durableDl.bytes, pngHeader);
      r2Passed++;
    }

    // [R2 14] Orphan expired upload & PENDING_DELETE cron cleanup (scheduled handler)
    {
      const orphanInit = await callApi(env, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_attachment',
          fileName: 'orphan.pdf',
          contentType: 'application/pdf',
          byteSize: pdfBytes.byteLength,
        },
      });
      await callRawApi(env, 'PUT', orphanInit.json.uploadUrl, { contentType: 'application/pdf', binaryBody: pdfBytes });
      const orphanSessRow = await db.prepare('SELECT r2_key FROM file_upload_sessions WHERE upload_id = ?').bind(orphanInit.json.uploadId).first<{ r2_key: string }>();
      assert.ok(await bucket.head(orphanSessRow!.r2_key), 'Orphan object exists before expiry');

      // Backdate expires_at so Worker scheduled() treats it as expired orphan
      await db
        .prepare(`UPDATE file_upload_sessions SET expires_at = '2020-01-01T00:00:00.000Z' WHERE upload_id = ?`)
        .bind(orphanInit.json.uploadId)
        .run();

      await workerDefault.scheduled({}, env);

      assert.equal(await bucket.head(orphanSessRow!.r2_key), null, 'Cron cleanup must remove orphan R2 binary');
      const cleanedSess = await db.prepare('SELECT status FROM file_upload_sessions WHERE upload_id = ?').bind(orphanInit.json.uploadId).first<{ status: string }>();
      assert.equal(cleanedSess?.status, 'EXPIRED');
      r2Passed++;
    }

    // =========================================================================
    // PART C: 9 PERSONAL GOOGLE DRIVE ENCRYPTED BACKUP TESTS
    // =========================================================================

    // [Drive 1] OAuth URL & callback + encrypted refresh token in D1
    {
      const oauthUrlRes = await callApi(
        env,
        'GET',
        '/api/drive/oauth/url?platform=web&clientOrigin=https://classy.pages.dev',
        { token: tokenA }
      );
      assert.equal(oauthUrlRes.status, 200);
      const parsedAuth = new URL(oauthUrlRes.json.authUrl);
      const stateParam = parsedAuth.searchParams.get('state');
      assert.ok(stateParam);
      assert.equal(parsedAuth.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.file');

      const cbRes = await callApi(
        env,
        'GET',
        `/api/drive/oauth/callback?format=json&code=auth_code_teacher_a&state=${encodeURIComponent(stateParam!)}`
      );
      assert.equal(cbRes.status, 200);
      assert.equal(cbRes.json.success, true);
      assert.equal(cbRes.json.googleEmail, 'teacher.a@gmail.com');

      const connRow = await db
        .prepare('SELECT * FROM google_drive_connections WHERE teacher_id = ?')
        .bind(teacherAId)
        .first<any>();
      assert.ok(connRow.encrypted_refresh_token);
      assert.ok(!String(connRow.encrypted_refresh_token).includes('mock_refresh_secret'));

      const statusRes = await callApi(env, 'GET', '/api/drive/status', { token: tokenA });
      assert.equal(statusRes.status, 200);
      assert.equal(statusRes.json.connected, true);
      assert.equal(statusRes.json.authMode, 'offline');
      assert.ok(!statusRes.text.includes('mock_refresh_secret'));
      drivePassed++;
    }

    // [Drive 2 & 3] Encrypted AES-256-GCM upload + stripped secrets + retention=2 pruning after #3
    let recoveryCodeA = '';
    let driveFileId1 = '';
    let driveFileId2 = '';
    let driveFileId3 = '';
    {
      const bkp1 = await callApi(env, 'POST', '/api/drive/backup', {
        token: tokenA,
        body: { triggerType: 'manual' },
      });
      assert.equal(bkp1.status, 200);
      assert.ok(bkp1.json.generatedRecoveryCode?.startsWith('CLSY-'));
      recoveryCodeA = bkp1.json.generatedRecoveryCode;
      driveFileId1 = bkp1.json.backup.driveFileId;

      const rawFile1 = mockGoogle.files.get(driveFileId1);
      assert.ok(rawFile1);
      assert.ok(!rawFile1.content.includes('أحمد طارق'), 'Backup in Drive must be encrypted');
      assert.ok(!rawFile1.content.includes('should_be_stripped'));
      const parsedEnv1 = JSON.parse(rawFile1.content) as EncryptedBackupEnvelope;
      assert.equal(parsedEnv1.format, 'classy-encrypted-backup-v1');
      assert.equal(parsedEnv1.encryption.algorithm, 'AES-256-GCM');
      drivePassed++;

      const bkp2 = await callApi(env, 'POST', '/api/drive/backup', { token: tokenA, body: { triggerType: 'manual' } });
      const bkp3 = await callApi(env, 'POST', '/api/drive/backup', { token: tokenA, body: { triggerType: 'daily' } });
      assert.equal(bkp2.status, 200);
      assert.equal(bkp3.status, 200);
      driveFileId2 = bkp2.json.backup.driveFileId;
      driveFileId3 = bkp3.json.backup.driveFileId;

      assert.equal(mockGoogle.files.has(driveFileId1), false, 'Oldest backup pruned after verified #3');
      assert.equal(mockGoogle.files.has(driveFileId2), true);
      assert.equal(mockGoogle.files.has(driveFileId3), true);
      drivePassed++;
    }

    // [Drive 4] Failed upload leaves previous backups and D1 untouched
    {
      mockGoogle.failNextUpload = true;
      const failedBkp = await callApi(env, 'POST', '/api/drive/backup', {
        token: tokenA,
        body: { triggerType: 'manual' },
      });
      assert.equal(failedBkp.status, 502);
      assert.equal(mockGoogle.files.has(driveFileId2), true);
      assert.equal(mockGoogle.files.has(driveFileId3), true);
      drivePassed++;
    }

    // [Drive 5] Tampered ciphertext -> 422 BACKUP_DECRYPT_TAMPERED
    const f3 = mockGoogle.files.get(driveFileId3)!;
    const originalF3Content = f3.content;
    {
      const tamperedEnv = JSON.parse(originalF3Content) as EncryptedBackupEnvelope;
      tamperedEnv.ciphertext = 'AAAA' + tamperedEnv.ciphertext.slice(4);
      f3.content = JSON.stringify(tamperedEnv);

      const tamperPreview = await callApi(
        env,
        'POST',
        `/api/drive/backups/${encodeURIComponent(driveFileId3)}/preview`,
        { token: tokenA, body: {} }
      );
      assert.equal(tamperPreview.status, 422);
      assert.equal(tamperPreview.json.errorCode, 'BACKUP_DECRYPT_TAMPERED');
      f3.content = originalF3Content;
      drivePassed++;
    }

    // [Drive 6] Revoked Google grant (invalid_grant) -> 401 DRIVE_AUTH_REVOKED + client-session fallback
    {
      mockGoogle.revokeRefreshTokens = true;
      const revokedList = await callApi(env, 'GET', '/api/drive/backups', { token: tokenA });
      assert.equal(revokedList.status, 401);
      assert.equal(revokedList.json.needsReconnect, true);
      assert.equal(revokedList.json.errorCode, 'DRIVE_AUTH_REVOKED');

      const statusAfterRevoke = await callApi(env, 'GET', '/api/drive/status', { token: tokenA });
      assert.equal(statusAfterRevoke.json.status, 'revoked');
      assert.equal(statusAfterRevoke.json.connected, false);

      mockGoogle.revokeRefreshTokens = false;
      const sessionConn = await callApi(env, 'POST', '/api/drive/client-session', {
        token: tokenA,
        driveAccessToken: 'mock_access_teacher_a_ephemeral',
        body: { googleEmail: 'teacher.a@gmail.com', googleName: 'Teacher A' },
      });
      assert.equal(sessionConn.status, 200);
      assert.equal(sessionConn.json.connected, true);
      drivePassed++;
    }

    // [Drive 7] Verified backup preview counts
    {
      const previewValid = await callApi(
        env,
        'POST',
        `/api/drive/backups/${encodeURIComponent(driveFileId3)}/preview`,
        { token: tokenA, driveAccessToken: 'mock_access_teacher_a_ephemeral', body: {} }
      );
      assert.equal(previewValid.status, 200);
      assert.equal(previewValid.json.preview.verified, true);
      assert.ok(previewValid.json.preview.backupCounts.students >= 5);
      assert.equal(previewValid.json.preview.teacherMeta.email, 'teacher.a@classy.app');
      drivePassed++;
    }

    // [Drive 8] New-device recovery via Recovery Code + merge_prefer_cloud & replace_all modes
    {
      await db.prepare('DELETE FROM backup_key_escrow WHERE teacher_id = ?').bind(teacherAId).run();
      await callApi(env, 'POST', '/api/sync/ops', {
        token: tokenA,
        body: {
          ops: [
            {
              opId: 'op_newer_stu_drive',
              entityType: 'student',
              entityId: 'stu_new_device',
              opType: 'upsert',
              clientTs: '2026-11-30T12:00:00.000Z',
              payload: {
                id: 'stu_new_device',
                name: 'طالب الجهاز الجديد',
                status: 'active',
                updatedAt: '2026-11-30T12:00:00.000Z',
              },
            },
          ],
          sinceSeq: 0,
          cursorEpoch: 2,
        },
      });

      const noKekEnv = {
        ...env,
        BACKUP_KEK_MASTER_SECRET: '0000000000000000000000000000000000000000000000000000000000000000',
      };
      const wrongKeyRestore = await callApi(
        noKekEnv,
        'POST',
        `/api/drive/backups/${encodeURIComponent(driveFileId3)}/restore`,
        {
          token: tokenA,
          driveAccessToken: 'mock_access_teacher_a_ephemeral',
          body: { conflictMode: 'merge_prefer_cloud', recoveryKey: 'CLSY-WRONG-CODE' },
        }
      );
      assert.equal(wrongKeyRestore.status, 403);
      assert.equal(wrongKeyRestore.json.errorCode, 'INVALID_BACKUP_PASSPHRASE');

      const mergeRestore = await callApi(
        noKekEnv,
        'POST',
        `/api/drive/backups/${encodeURIComponent(driveFileId3)}/restore`,
        {
          token: tokenA,
          driveAccessToken: 'mock_access_teacher_a_ephemeral',
          body: { conflictMode: 'merge_prefer_cloud', recoveryKey: recoveryCodeA },
        }
      );
      assert.equal(mergeRestore.status, 200);
      assert.ok(mergeRestore.json.dataPackage.students.some((s: any) => s.id === 'stu_new_device'));
      assert.ok(mergeRestore.json.dataPackage.students.some((s: any) => s.id === 'stu_1'));

      const replaceRestore = await callApi(
        env,
        'POST',
        `/api/drive/backups/${encodeURIComponent(driveFileId3)}/restore`,
        {
          token: tokenA,
          driveAccessToken: 'mock_access_teacher_a_ephemeral',
          body: { conflictMode: 'replace_all', recoveryKey: recoveryCodeA },
        }
      );
      assert.equal(replaceRestore.status, 200);
      assert.equal(
        replaceRestore.json.dataPackage.students.some((s: any) => s.id === 'stu_new_device'),
        false
      );
      drivePassed++;
    }

    // [Drive 9] Cross-teacher Drive isolation & last-backup delete protection
    {
      const bPreviewA = await callApi(
        env,
        'POST',
        `/api/drive/backups/${encodeURIComponent(driveFileId3)}/preview`,
        { token: tokenB, driveAccessToken: 'mock_access_teacher_b_1', body: {} }
      );
      assert.equal(bPreviewA.status, 403);

      const bDeleteA = await callApi(
        env,
        'DELETE',
        `/api/drive/backups/${encodeURIComponent(driveFileId3)}`,
        { token: tokenB, driveAccessToken: 'mock_access_teacher_b_1' }
      );
      assert.equal(bDeleteA.status, 403);

      const del2 = await callApi(
        env,
        'DELETE',
        `/api/drive/backups/${encodeURIComponent(driveFileId2)}`,
        { token: tokenA, driveAccessToken: 'mock_access_teacher_a_ephemeral' }
      );
      assert.equal(del2.status, 200);

      const delLast = await callApi(
        env,
        'DELETE',
        `/api/drive/backups/${encodeURIComponent(driveFileId3)}`,
        { token: tokenA, driveAccessToken: 'mock_access_teacher_a_ephemeral' }
      );
      assert.equal(delLast.status, 409);
      assert.equal(delLast.json.errorCode, 'CANNOT_DELETE_LAST_BACKUP');
      drivePassed++;
    }

    // [Optional Config] Preview mode with ZERO optional secrets (no hardcoded fallbacks)
    let optionalConfigPassed = 0;
    {
      const unconfiguredEnv: Env = {
        ...env,
        JWT_HMAC_SECRET: '',
        DRIVE_TOKEN_ENCRYPTION_KEY: '',
        BACKUP_KEK_MASTER_SECRET: '',
        GOOGLE_OAUTH_CLIENT_ID: '',
        GOOGLE_OAUTH_CLIENT_SECRET: '',
        GEMINI_API_KEY: '',
      };

      const healthRes = await callApi(unconfiguredEnv, 'GET', '/api/health');
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.json.status, 'ok');
      assert.equal(healthRes.json.databaseConnected, true);
      assert.equal(healthRes.json.r2Configured, false);
      assert.equal(healthRes.json.driveOAuthConfigured, false);
      assert.equal(healthRes.json.googleDriveBackupConfigured, false);
      assert.equal(healthRes.json.aiAssistantConfigured, false);
      assert.equal(healthRes.json.capabilities?.r2Storage?.configured, false);
      assert.equal(healthRes.json.capabilities?.googleDriveBackup?.integrationConfigured, false);

      const strictHealthRes = await callApi(unconfiguredEnv, 'GET', '/api/health?strict=1');
      assert.equal(strictHealthRes.status, 503);
      assert.equal(strictHealthRes.json.errorCode, 'R2_CONFIG_REQUIRED');

      const driveStatusRes = await callApi(unconfiguredEnv, 'GET', '/api/drive/status', { token: tokenA });
      assert.equal(driveStatusRes.status, 200);
      assert.equal(driveStatusRes.json.integrationConfigured, false);
      assert.equal(driveStatusRes.json.oauthConfigured, false);
      assert.equal(driveStatusRes.json.backupEncryptionConfigured, false);
      assert.ok(Array.isArray(driveStatusRes.json.missingConfig) && driveStatusRes.json.missingConfig.length === 5);

      const r2InitUnconfigured = await callApi(unconfiguredEnv, 'POST', '/api/files/uploads/init', {
        token: tokenA,
        body: {
          entityType: 'student',
          entityId: 'stu_1',
          category: 'student_attachment',
          fileName: 'notes.txt',
          contentType: 'text/plain',
          byteSize: 10,
        },
      });
      assert.equal(r2InitUnconfigured.status, 503);
      assert.equal(r2InitUnconfigured.json.errorCode, 'R2_CONFIG_REQUIRED');

      const oauthUrlUnconfigured = await callApi(unconfiguredEnv, 'GET', '/api/drive/oauth/url', { token: tokenA });
      assert.equal(oauthUrlUnconfigured.status, 503);
      assert.equal(oauthUrlUnconfigured.json.errorCode, 'GOOGLE_OAUTH_NOT_CONFIGURED');

      const backupUnconfigured = await callApi(unconfiguredEnv, 'POST', '/api/drive/backup', {
        token: tokenA,
        driveAccessToken: 'mock_access_teacher_a_ephemeral',
        body: { triggerType: 'manual' },
      });
      assert.equal(backupUnconfigured.status, 503);
      assert.equal(backupUnconfigured.json.errorCode, 'DRIVE_CONFIG_REQUIRED');
      optionalConfigPassed++;
    }

    assert.equal(syncPassed, 20);
    assert.equal(r2Passed, 14);
    assert.equal(drivePassed, 9);
    assert.equal(optionalConfigPassed, 1);
    console.log(
      `✅ ALL ${syncPassed + r2Passed + drivePassed + optionalConfigPassed} E2E TESTS PASSED (${syncPassed} Sync + ${r2Passed} R2 Storage + ${drivePassed} Google Drive Backup + ${optionalConfigPassed} Zero-Env Optional Integration)!`
    );
  } finally {
    await mockGoogle.stop();
    db.close();
    fs.rmSync(r2DiskDir, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error('❌ E2E Verification Failed:', err);
  process.exit(1);
});
