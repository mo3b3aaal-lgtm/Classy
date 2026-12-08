// =============================================================================
// Classy Education Management — Cloudflare Workers + D1 + R2 Entrypoint
// Pure Web Standards (zero Node.js dependencies; zero Firestore/Cloud Run)
// =============================================================================

import {
  AuthDomainError,
  ConflictResolutionMode,
  DatabaseUnavailableError,
  DriveDomainError,
  Env,
  FileDomainError,
  StorageUnavailableError,
  SyncDomainError,
} from './types';
import {
  applySyncOperations,
  authenticateTeacher,
  getSyncDeltaSince,
  getTeacherByToken,
  probeD1Health,
  refreshTeacherSession,
  registerTeacher,
  resetTeacherPassword,
  resetUserCloudData,
  revokeTeacherSessionByToken,
  setRecoveryPin,
  stripSensitiveFieldsFromRecord,
} from './syncEngine';
import {
  cleanupOrphanR2Files,
  completeFileUpload,
  deleteOwnedFile,
  downloadOwnedFileFromR2,
  getOwnedFileMetadata,
  getR2ConfigStatus,
  handleR2BinaryUpload,
  initFileUpload,
  listEntityFiles,
  probeR2Health,
} from './r2Storage';
import {
  createAndUploadEncryptedBackup,
  createDriveAuthUrl,
  deleteTeacherDriveBackup,
  disconnectDrive,
  getDriveIntegrationConfigStatus,
  getDriveStatus,
  getOrProvisionTeacherBackupKey,
  handleDriveOAuthCallback,
  listTeacherDriveBackups,
  previewTeacherDriveBackup,
  registerClientDriveSession,
  restoreFromTeacherDriveBackup,
  rotateBackupRecoveryPassphrase,
  updateDriveSettings,
} from './driveBackup';
import { runAssistantTurn } from './assistant/agent';
import { applyProposal, type ProposedOp } from './assistant/tools';
import { applyBackfill, previewBackfill } from './assistant/backfill';

interface ExecutionCtxLike {
  waitUntil(promise: Promise<unknown>): void;
}

function isAllowedOrigin(origin: string, env: Env): boolean {
  if (!origin) return false;
  if (
    origin === 'capacitor://localhost' ||
    origin === 'https://localhost' ||
    origin.startsWith('http://localhost:') ||
    origin === 'http://localhost' ||
    origin.startsWith('http://127.0.0.1:') ||
    origin === 'http://127.0.0.1'
  ) {
    return true;
  }
  const configured = (env.ALLOWED_ORIGINS || '').trim();
  if (!configured || configured === '*') {
    return true;
  }
  const allowedList = configured
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return allowedList.includes(origin);
}

function buildCorsHeaders(request: Request, env: Env): Headers {
  const headers = new Headers();
  const origin = (request.headers.get('Origin') || '').trim();
  const allowedCfg = (env.ALLOWED_ORIGINS || '').trim();

  if (origin && isAllowedOrigin(origin, env)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'true');
  } else if (!origin && allowedCfg && allowedCfg !== '*') {
    const first = allowedCfg.split(',')[0]?.trim();
    if (first) headers.set('Access-Control-Allow-Origin', first);
  } else if (!origin && allowedCfg === '*') {
    headers.set('Access-Control-Allow-Origin', '*');
  }

  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, HEAD, PATCH');
  headers.set(
    'Access-Control-Allow-Headers',
    'Origin, X-Requested-With, Content-Type, Accept, Authorization, x-auth-token, x-drive-access-token, Cache-Control, Pragma, Expires'
  );
  headers.set('Vary', 'Origin');
  return headers;
}

function jsonResponse(
  request: Request,
  env: Env,
  data: unknown,
  status = 200
): Response {
  const headers = buildCorsHeaders(request, env);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(JSON.stringify(data), { status, headers });
}

function htmlResponse(
  request: Request,
  env: Env,
  html: string,
  status = 200
): Response {
  const headers = buildCorsHeaders(request, env);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(html, { status, headers });
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function readJsonBody(request: Request): Promise<Record<string, any>> {
  try {
    const text = await request.text();
    if (!text) return {};
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function extractAuthToken(request: Request, body?: Record<string, any>, url?: URL): string {
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const xAuth = request.headers.get('x-auth-token');
  if (xAuth) return xAuth.trim();
  if (body?.token) return String(body.token).trim();
  const qTok = url?.searchParams.get('token');
  if (qTok) return qTok.trim();
  return '';
}

async function requireTeacherAuth(
  request: Request,
  env: Env,
  body?: Record<string, any>,
  url?: URL
) {
  const token = extractAuthToken(request, body, url);
  if (!token) {
    throw new AuthDomainError(
      'Unauthorized: Missing authentication token.',
      401,
      'MISSING_TOKEN'
    );
  }
  const user = await getTeacherByToken(env.DB, token);
  if (!user) {
    throw new AuthDomainError(
      'Unauthorized: Invalid or expired authentication session token.',
      401,
      'INVALID_TOKEN'
    );
  }
  return { user, token };
}

function serializeTeacherUser(user: any) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone || '',
    subject: user.subject || 'عام',
    centerOrSchool: user.center_or_school || '',
    // The PIN itself never leaves the server; only whether one is set.
    hasRecoveryPin: Boolean((user.recovery_pin || '').trim()),
    createdAt: user.created_at,
    lastLoginAt: user.updated_at || user.last_login_at,
  };
}

function handleDomainError(request: Request, env: Env, err: unknown, fallbackCode: string): Response {
  if (err instanceof DatabaseUnavailableError) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        retryable: true,
        errorCode: 'DATABASE_UNAVAILABLE',
        error: err.message,
      },
      503
    );
  }
  if (err instanceof StorageUnavailableError) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        retryable: true,
        errorCode: err.errorCode,
        error: err.message,
      },
      503
    );
  }
  if (err instanceof SyncDomainError) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        errorCode: err.code,
        error: err.message,
        ...(err.extra || {}),
      },
      err.status
    );
  }
  if (err instanceof FileDomainError) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        errorCode: err.code,
        error: err.message,
      },
      err.status
    );
  }
  if (err instanceof AuthDomainError) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        errorCode: err.code,
        error: err.message,
      },
      err.status
    );
  }
  if (err instanceof DriveDomainError) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        errorCode: err.code,
        needsReconnect: err.needsReconnect,
        error: err.message,
      },
      err.status
    );
  }
  const msg = String((err as any)?.message || 'Internal server error');
  console.error(`[Worker] Unhandled error (${fallbackCode}): ${msg.slice(0, 140)}`);
  return jsonResponse(
    request,
    env,
    {
      success: false,
      retryable: true,
      errorCode: fallbackCode,
      error: msg,
    },
    500
  );
}

async function callGeminiRest(
  apiKey: string | undefined,
  prompt: string,
  options?: { json?: boolean; systemInstruction?: string }
): Promise<string | null> {
  if (!apiKey || !apiKey.trim()) return null;
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  for (const model of models) {
    try {
      const payload: Record<string, any> = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      };
      if (options?.systemInstruction) {
        payload.systemInstruction = { parts: [{ text: options.systemInstruction }] };
      }
      if (options?.json) {
        payload.generationConfig = { responseMimeType: 'application/json' };
      }
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as any;
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text === 'string' && text.trim()) {
        return text;
      }
    } catch {
      continue;
    }
  }
  return null;
}

function buildOAuthCallbackHtml(result: {
  success: boolean;
  googleEmail?: string;
  platform: 'web' | 'android';
  clientOrigin?: string;
  error?: string;
}): string {
  const payload = JSON.stringify({
    type: 'CLASSY_DRIVE_OAUTH_RESULT',
    success: result.success,
    googleEmail: result.googleEmail || '',
    error: result.error || '',
  });
  const deepLinkParams = new URLSearchParams({
    status: result.success ? 'success' : 'error',
    email: result.googleEmail || '',
    error: result.error || '',
  });
  const androidDeepLink = `com.teachermanager.app://oauth/drive?${deepLinkParams.toString()}`;
  const targetOrigin = result.clientOrigin && result.clientOrigin.startsWith('http') ? result.clientOrigin : '*';

  const title = result.success
    ? 'تم ربط Google Drive بنجاح'
    : 'تعذر ربط Google Drive';
  const subtitle = result.success
    ? `تم توصيل حساب ${escapeHtml(result.googleEmail || 'Google')} بمجلد Classy Backups.`
    : escapeHtml(result.error || 'حدث خطأ أثناء عملية الربط.');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Classy — Google Drive</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #F5FBF9; color: #0B1829; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; }
    .card { background: #FFFFFF; border: 1px solid #DCEEE8; border-radius: 24px; padding: 28px; max-width: 420px; width: 100%; text-align: center; box-shadow: 0 12px 30px rgba(11,24,41,0.08); }
    .badge { width: 56px; height: 56px; border-radius: 999px; margin: 0 auto 14px; display: flex; align-items: center; justify-content: center; font-size: 26px; background: ${result.success ? '#E1F7EF' : '#FEECEB'}; color: ${result.success ? '#0E8F64' : '#D93829'}; }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 14px; color: #4B5D73; line-height: 1.6; margin: 0 0 20px; }
    .btn { display: inline-block; background: #0B1829; color: #fff; text-decoration: none; border-radius: 14px; padding: 11px 22px; font-weight: 700; font-size: 14px; border: none; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${result.success ? '✓' : '!'}</div>
    <h1>${title}</h1>
    <p>${subtitle}</p>
    ${
      result.platform === 'android'
        ? `<a class="btn" href="${escapeHtml(androidDeepLink)}">العودة إلى تطبيق Classy</a>`
        : `<button class="btn" onclick="window.close()">إغلاق النافذة</button>`
    }
  </div>
  <script>
    (function() {
      var msg = ${payload};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(msg, ${JSON.stringify(targetOrigin)});
          if (${JSON.stringify(targetOrigin)} !== '*') {
            try { window.opener.postMessage(msg, '*'); } catch (e) {}
          }
          setTimeout(function() { window.close(); }, 900);
        }
      } catch (e) {}
      if (${JSON.stringify(result.platform === 'android')}) {
        setTimeout(function() {
          window.location.href = ${JSON.stringify(androidDeepLink)};
        }, 350);
      }
    })();
  </script>
</body>
</html>`;
}

export async function handleWorkerRequest(
  request: Request,
  env: Env,
  ctx?: ExecutionCtxLike
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(request, env) });
  }

  // ---------------------------------------------------------------------------
  // Health Check (Probes BOTH D1 and R2; reports optional integration status)
  // ---------------------------------------------------------------------------
  if (path === '/api/health' && method === 'GET') {
    const [dbHealth, r2Health] = await Promise.all([
      probeD1Health(env.DB),
      probeR2Health(env),
    ]);
    const r2Cfg = getR2ConfigStatus(env);
    const driveCfg = getDriveIntegrationConfigStatus(env);
    const aiConfigured = Boolean((env.GEMINI_API_KEY || '').trim());
    // The assistant runs on the Workers AI binding, not on GEMINI_API_KEY, so the
    // health page must report either one.
    const workersAiBound = Boolean((env as any).AI);
    const assistantConfigured = aiConfigured || workersAiBound;
    const strict = url.searchParams.get('strict') === '1';

    if (!dbHealth.connected || (strict && (!r2Health.connected || !r2Cfg.configured))) {
      return jsonResponse(
        request,
        env,
        {
          status: 'degraded',
          backend: 'Cloudflare Workers + D1 + R2',
          database: 'Cloudflare D1',
          databaseConnected: dbHealth.connected,
          r2Connected: r2Health.connected,
          r2Configured: r2Cfg.configured,
          latencyMs: dbHealth.latencyMs,
          r2LatencyMs: r2Health.latencyMs,
          errorCode: !dbHealth.connected
            ? dbHealth.errorCode || 'DATABASE_UNAVAILABLE'
            : !r2Cfg.configured
            ? 'R2_CONFIG_REQUIRED'
            : r2Health.errorCode || 'R2_STORAGE_UNAVAILABLE',
          capabilities: {
            cloudSync: { configured: dbHealth.connected, connected: dbHealth.connected },
            r2Storage: { ...r2Cfg, connected: r2Health.connected },
            googleDriveBackup: driveCfg,
            aiAssistant: { configured: assistantConfigured },
          },
          timestamp: new Date().toISOString(),
        },
        503
      );
    }

    return jsonResponse(request, env, {
      status: 'ok',
      backend: 'Cloudflare Workers + D1 + R2',
      database: 'Cloudflare D1',
      databaseConnected: dbHealth.connected,
      r2Connected: r2Health.connected,
      r2Configured: r2Cfg.configured,
      latencyMs: dbHealth.latencyMs,
      r2LatencyMs: r2Health.latencyMs,
      timestamp: new Date().toISOString(),
      hasApiKey: aiConfigured,
      aiAssistantConfigured: assistantConfigured,
      assistantProvider: workersAiBound ? 'workers-ai' : aiConfigured ? 'gemini' : 'none',
      driveOAuthConfigured: driveCfg.oauthConfigured,
      googleDriveBackupConfigured: driveCfg.integrationConfigured,
      capabilities: {
        cloudSync: { configured: dbHealth.connected, connected: dbHealth.connected },
        r2Storage: { ...r2Cfg, connected: r2Health.connected },
        googleDriveBackup: driveCfg,
        aiAssistant: { configured: aiConfigured },
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Authentication Endpoints (Clean: NO legacy /api/auth/sync-session)
  // ---------------------------------------------------------------------------
  if (path === '/api/auth/login' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const identifier =
        body.identifier || body.email || body.phone || body.id || body.username;
      if (!identifier) {
        return jsonResponse(
          request,
          env,
          {
            success: false,
            errorCode: 'MISSING_IDENTIFIER',
            error: 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف',
          },
          400
        );
      }
      const { user, token, refreshToken } = await authenticateTeacher(
        env.DB,
        identifier,
        body.password
      );
      return jsonResponse(request, env, {
        success: true,
        token,
        refreshToken,
        user: serializeTeacherUser(user),
      });
    } catch (err) {
      return handleDomainError(request, env, err, 'AUTHENTICATION_FAILED');
    }
  }

  if (path === '/api/auth/register' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const phone = String(body.phone || '').trim();
      const password = body.password;
      const subject = body.subject || 'عام';
      const centerOrSchool = body.centerOrSchool || body.center_or_school || '';
      const recoveryPin = body.recoveryPin || body.recovery_pin || '';

      const missingFields: string[] = [];
      if (!name) missingFields.push('name (اسم المعلم)');
      if (!email && !phone) missingFields.push('email or phone (البريد الإلكتروني أو الهاتف)');
      if (!password) {
        missingFields.push('password (كلمة المرور)');
      } else if (String(password).length < 4) {
        missingFields.push('password_too_short (كلمة المرور يجب ألا تقل عن 4 أحرف)');
      }

      if (missingFields.length > 0) {
        return jsonResponse(
          request,
          env,
          {
            success: false,
            error: `Missing field: ${missingFields[0]}`,
            errorCode: 'VALIDATION_FAILED',
            missingFields,
          },
          400
        );
      }

      const { user, token, refreshToken } = await registerTeacher(env.DB, {
        id: body.id,
        email,
        name,
        phone,
        subject,
        centerOrSchool,
        password,
        recoveryPin,
      });

      return jsonResponse(request, env, {
        success: true,
        token,
        refreshToken,
        user: serializeTeacherUser(user),
      });
    } catch (err) {
      return handleDomainError(request, env, err, 'REGISTRATION_FAILED');
    }
  }

  if (path === '/api/auth/refresh' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const rt = String(body.refreshToken || '').trim();
      if (!rt) {
        return jsonResponse(
          request,
          env,
          {
            success: false,
            errorCode: 'MISSING_REFRESH_TOKEN',
            error: 'Unauthorized: Missing refresh token.',
          },
          401
        );
      }
      const refreshed = await refreshTeacherSession(env.DB, rt);
      if (!refreshed) {
        return jsonResponse(
          request,
          env,
          {
            success: false,
            errorCode: 'INVALID_REFRESH_TOKEN',
            error: 'Unauthorized: Invalid or expired refresh token.',
          },
          401
        );
      }
      return jsonResponse(request, env, {
        success: true,
        token: refreshed.token,
        refreshToken: refreshed.refreshToken,
        user: serializeTeacherUser(refreshed.user),
      });
    } catch (err) {
      return handleDomainError(request, env, err, 'REFRESH_FAILED');
    }
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user, token } = await requireTeacherAuth(request, env, body, url);
      await revokeTeacherSessionByToken(env.DB, token, user.id);
      return jsonResponse(request, env, { success: true });
    } catch (err) {
      return handleDomainError(request, env, err, 'LOGOUT_FAILED');
    }
  }

  if (path === '/api/auth/me' && method === 'GET') {
    try {
      const { user } = await requireTeacherAuth(request, env, undefined, url);
      return jsonResponse(request, env, { success: true, user: serializeTeacherUser(user) });
    } catch (err) {
      return handleDomainError(request, env, err, 'ME_FAILED');
    }
  }

  if (path === '/api/auth/reset-password' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const result = await resetTeacherPassword(
        env.DB,
        body.identifier,
        body.newPassword,
        body.recoveryPin
      );
      return jsonResponse(request, env, result);
    } catch (err) {
      return handleDomainError(request, env, err, 'RESET_PASSWORD_FAILED');
    }
  }

  // Set or rotate the recovery PIN from inside a signed-in session. This is the
  // only way back to password recovery once a PIN is cleared or has expired.
  if (path === '/api/auth/recovery-pin' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const result = await setRecoveryPin(env.DB, user.id, body.currentPassword, body.newRecoveryPin);
      return jsonResponse(request, env, result);
    } catch (err) {
      return handleDomainError(request, env, err, 'SET_RECOVERY_PIN_FAILED');
    }
  }

  // ---------------------------------------------------------------------------
  // Clean Outbox Sync Endpoints (NO legacy /api/sync/push|pull|merge)
  // ---------------------------------------------------------------------------
  if (path === '/api/sync/ops' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      if (!Array.isArray(body.ops)) {
        return jsonResponse(
          request,
          env,
          {
            success: false,
            errorCode: 'INVALID_SYNC_OPS',
            error: 'Invalid sync ops payload: expected ops array',
          },
          400
        );
      }
      const sinceSeq = Number(body.sinceSeq ?? 0);
      const cursorEpoch =
        body.cursorEpoch !== undefined && body.cursorEpoch !== null
          ? Number(body.cursorEpoch)
          : undefined;
      const result = await applySyncOperations(env.DB, user.id, body.ops, sinceSeq, cursorEpoch);

      let autoBackupStarted = false;
      if (result.autoBackupDue && env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET) {
        autoBackupStarted = true;
        const backupPromise = createAndUploadEncryptedBackup(env, env.DB, user.id, {
          triggerType: 'post_sync',
        }).catch(() => {});
        if (ctx && typeof ctx.waitUntil === 'function') {
          ctx.waitUntil(backupPromise);
        }
      }

      return jsonResponse(request, env, {
        success: true,
        ackedOpIds: result.ackedOpIds,
        rejectedOps: result.rejectedOps,
        opResults: result.opResults,
        serverSeq: result.serverSeq,
        headServerSeq: result.headServerSeq,
        cursorEpoch: result.cursorEpoch,
        hasMore: result.hasMore,
        deltaRecords: result.deltaRecords,
        autoBackupDue: Boolean(result.autoBackupDue),
        autoBackupStarted,
      });
    } catch (err) {
      return handleDomainError(request, env, err, 'CLOUD_SYNC_SERVER_ERROR');
    }
  }

  if (path === '/api/sync/delta' && method === 'GET') {
    try {
      const { user } = await requireTeacherAuth(request, env, undefined, url);
      const sinceSeq = Number(url.searchParams.get('sinceSeq') ?? 0);
      const limit = Number(url.searchParams.get('limit') || 250);
      const epochRaw = url.searchParams.get('cursorEpoch');
      const cursorEpoch = epochRaw !== null ? Number(epochRaw) : undefined;
      const delta = await getSyncDeltaSince(env.DB, user.id, sinceSeq, limit, cursorEpoch);
      return jsonResponse(request, env, {
        success: true,
        records: delta.records,
        serverSeq: delta.serverSeq,
        headServerSeq: delta.headServerSeq,
        cursorEpoch: delta.cursorEpoch,
        earliestValidSeq: delta.earliestValidSeq,
        hasMore: delta.hasMore,
        resetAllBefore: delta.resetAllBefore,
      });
    } catch (err) {
      return handleDomainError(request, env, err, 'CLOUD_SYNC_SERVER_ERROR');
    }
  }

  if (path === '/api/sync/reset' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const result = await resetUserCloudData(env.DB, user.id, body.resetAllBefore);
      return jsonResponse(request, env, {
        success: true,
        acknowledged: true,
        resetAllBefore: result.resetAllBefore,
        serverSeq: result.serverSeq,
        cursorEpoch: result.cursorEpoch,
        verifiedActiveStudents: result.verifiedActiveStudents,
        verifiedActiveGroups: result.verifiedActiveGroups,
        verifiedActiveSessions: result.verifiedActiveSessions,
      });
    } catch (err) {
      return handleDomainError(request, env, err, 'CLOUD_SYNC_SERVER_ERROR');
    }
  }

  // ---------------------------------------------------------------------------
  // Cloudflare R2 Binary File Storage Routes
  // ---------------------------------------------------------------------------
  if (path === '/api/files/uploads/init' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const session = await initFileUpload(
        env,
        env.DB,
        user.id,
        {
          entityType: body.entityType,
          entityId: body.entityId,
          category: body.category,
          fileName: body.fileName,
          contentType: body.contentType,
          byteSize: body.byteSize !== undefined ? Number(body.byteSize) : undefined,
          sha256: body.sha256,
        },
        url.origin
      );
      return jsonResponse(request, env, { success: true, ...session });
    } catch (err) {
      return handleDomainError(request, env, err, 'FILE_UPLOAD_INIT_FAILED');
    }
  }

  const uploadCompleteMatch = path.match(/^\/api\/files\/uploads\/([^/]+)\/complete$/);
  if (uploadCompleteMatch && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const uploadId = decodeURIComponent(uploadCompleteMatch[1]);
      const result = await completeFileUpload(env, env.DB, user.id, uploadId);
      return jsonResponse(request, env, result);
    } catch (err) {
      return handleDomainError(request, env, err, 'FILE_UPLOAD_COMPLETE_FAILED');
    }
  }

  const uploadPutMatch = path.match(/^\/api\/files\/uploads\/([^/]+)$/);
  if (uploadPutMatch && method === 'PUT') {
    try {
      const uploadId = decodeURIComponent(uploadPutMatch[1]);
      const sigToken = url.searchParams.get('sig');
      let authenticatedTeacherId: string | null = null;
      const authToken = extractAuthToken(request, undefined, url);
      if (authToken) {
        const user = await getTeacherByToken(env.DB, authToken);
        if (user) authenticatedTeacherId = user.id;
      } else if (!sigToken) {
        throw new AuthDomainError('Unauthorized: Missing upload signature or auth token.', 401, 'MISSING_TOKEN');
      }

      const rawBuf = await request.arrayBuffer();
      const bodyBytes = new Uint8Array(rawBuf);
      const result = await handleR2BinaryUpload(env, env.DB, uploadId, {
        sigToken,
        authenticatedTeacherId,
        bodyBytes,
        requestContentType: request.headers.get('Content-Type'),
      });
      return jsonResponse(request, env, result);
    } catch (err) {
      return handleDomainError(request, env, err, 'FILE_UPLOAD_PUT_FAILED');
    }
  }

  if (path === '/api/files/cleanup' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const res = await cleanupOrphanR2Files(env, env.DB, {
        teacherId: user.id,
        beforeIso: typeof body.beforeIso === 'string' ? body.beforeIso : undefined,
      });
      return jsonResponse(request, env, { success: true, ...res });
    } catch (err) {
      return handleDomainError(request, env, err, 'FILE_CLEANUP_FAILED');
    }
  }

  if (path === '/api/files' && method === 'GET') {
    try {
      const { user } = await requireTeacherAuth(request, env, undefined, url);
      const files = await listEntityFiles(env.DB, user.id, {
        entityType: url.searchParams.get('entityType'),
        entityId: url.searchParams.get('entityId'),
        category: url.searchParams.get('category'),
      });
      return jsonResponse(request, env, { success: true, files });
    } catch (err) {
      return handleDomainError(request, env, err, 'FILE_LIST_FAILED');
    }
  }

  const fileDownloadMatch = path.match(/^\/api\/files\/([^/]+)\/download$/);
  if (fileDownloadMatch && method === 'GET') {
    try {
      const { user } = await requireTeacherAuth(request, env, undefined, url);
      const fileId = decodeURIComponent(fileDownloadMatch[1]);
      const { file, r2Object } = await downloadOwnedFileFromR2(env, env.DB, user.id, fileId);
      const headers = buildCorsHeaders(request, env);
      headers.set('Content-Type', file.contentType);
      headers.set('Content-Length', String(r2Object.size || file.byteSize));
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('Cache-Control', 'private, max-age=300');
      headers.set(
        'Content-Disposition',
        `inline; filename="${file.originalFileName.replace(/"/g, '')}"`
      );
      if (r2Object.etag) headers.set('ETag', r2Object.etag);
      return new Response(r2Object.body, { status: 200, headers });
    } catch (err) {
      return handleDomainError(request, env, err, 'FILE_DOWNLOAD_FAILED');
    }
  }

  const fileIdMatch = path.match(/^\/api\/files\/([^/]+)$/);
  if (fileIdMatch && method === 'GET') {
    try {
      const { user } = await requireTeacherAuth(request, env, undefined, url);
      const fileId = decodeURIComponent(fileIdMatch[1]);
      const file = await getOwnedFileMetadata(env.DB, user.id, fileId);
      return jsonResponse(request, env, { success: true, file });
    } catch (err) {
      return handleDomainError(request, env, err, 'FILE_META_FAILED');
    }
  }

  if (fileIdMatch && method === 'DELETE') {
    try {
      const { user } = await requireTeacherAuth(request, env, undefined, url);
      const fileId = decodeURIComponent(fileIdMatch[1]);
      const res = await deleteOwnedFile(env, env.DB, user.id, fileId);
      return jsonResponse(request, env, res);
    } catch (err) {
      return handleDomainError(request, env, err, 'FILE_DELETE_FAILED');
    }
  }

  // Persist non-sensitive app & notification settings alongside D1 teacher_settings
  if (path === '/api/teacher/settings' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const nowIso = new Date().toISOString();
      const cleanProfile = body.teacherProfile
        ? JSON.stringify(stripSensitiveFieldsFromRecord(body.teacherProfile))
        : null;
      const cleanNotif = body.notificationSettings
        ? JSON.stringify(stripSensitiveFieldsFromRecord(body.notificationSettings))
        : null;
      const cleanApp = body.appSettings
        ? JSON.stringify(stripSensitiveFieldsFromRecord(body.appSettings))
        : null;

      await env.DB
        .prepare(
          `INSERT INTO teacher_settings (teacher_id, teacher_profile_json, notification_settings_json, app_settings_json, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(teacher_id) DO UPDATE SET
             teacher_profile_json=COALESCE(excluded.teacher_profile_json, teacher_settings.teacher_profile_json),
             notification_settings_json=COALESCE(excluded.notification_settings_json, teacher_settings.notification_settings_json),
             app_settings_json=COALESCE(excluded.app_settings_json, teacher_settings.app_settings_json),
             updated_at=excluded.updated_at`
        )
        .bind(user.id, cleanProfile, cleanNotif, cleanApp, nowIso)
        .run();

      return jsonResponse(request, env, { success: true, updatedAt: nowIso });
    } catch (err) {
      return handleDomainError(request, env, err, 'SETTINGS_SAVE_ERROR');
    }
  }

  // ---------------------------------------------------------------------------
  // Personal Google Drive OAuth & Encrypted Backup Routes (Independent Layer)
  // ---------------------------------------------------------------------------
  if (path === '/api/drive/oauth/url' && method === 'GET') {
    try {
      const { user } = await requireTeacherAuth(request, env, undefined, url);
      const platform = url.searchParams.get('platform') === 'android' ? 'android' : 'web';
      const clientOrigin = url.searchParams.get('clientOrigin') || request.headers.get('Origin') || '';
      const res = await createDriveAuthUrl(env, env.DB, user.id, {
        platform,
        redirectOrigin: url.origin,
        clientOrigin,
      });
      return jsonResponse(request, env, { success: true, ...res });
    } catch (err) {
      return handleDomainError(request, env, err, 'DRIVE_OAUTH_URL_FAILED');
    }
  }

  if (path === '/api/drive/oauth/callback' && method === 'GET') {
    try {
      const callbackRes = await handleDriveOAuthCallback(env, env.DB, {
        code: url.searchParams.get('code'),
        state: url.searchParams.get('state'),
        error: url.searchParams.get('error'),
        requestOrigin: url.origin,
      });
      if (url.searchParams.get('format') === 'json') {
        return jsonResponse(request, env, callbackRes, callbackRes.success ? 200 : 400);
      }
      return htmlResponse(
        request,
        env,
        buildOAuthCallbackHtml(callbackRes),
        callbackRes.success ? 200 : 400
      );
    } catch (err) {
      const msg = String((err as any)?.message || 'OAuth callback failure');
      if (url.searchParams.get('format') === 'json') {
        return jsonResponse(request, env, { success: false, error: msg }, 400);
      }
      return htmlResponse(
        request,
        env,
        buildOAuthCallbackHtml({ success: false, platform: 'web', error: msg }),
        400
      );
    }
  }

  if (path === '/api/drive/client-session' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const driveAccessToken = (
        request.headers.get('x-drive-access-token') ||
        body.driveAccessToken ||
        ''
      ).trim();
      const status = await registerClientDriveSession(env, env.DB, user.id, driveAccessToken, {
        email: typeof body.googleEmail === 'string' ? body.googleEmail : undefined,
        name: typeof body.googleName === 'string' ? body.googleName : undefined,
      });
      return jsonResponse(request, env, { success: true, ...status });
    } catch (err) {
      return handleDomainError(request, env, err, 'DRIVE_CLIENT_SESSION_FAILED');
    }
  }

  if (path === '/api/drive/status' && method === 'GET') {
    try {
      const { user } = await requireTeacherAuth(request, env, undefined, url);
      const status = await getDriveStatus(env, env.DB, user.id);
      return jsonResponse(request, env, { success: true, ...status });
    } catch (err) {
      return handleDomainError(request, env, err, 'DRIVE_STATUS_FAILED');
    }
  }

  if (path === '/api/drive/disconnect' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const res = await disconnectDrive(env, env.DB, user.id);
      return jsonResponse(request, env, res);
    } catch (err) {
      return handleDomainError(request, env, err, 'DRIVE_DISCONNECT_FAILED');
    }
  }

  if (path === '/api/drive/settings' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const updated = await updateDriveSettingsSafe(env, user.id, body);
      return jsonResponse(request, env, { success: true, ...updated });
    } catch (err) {
      return handleDomainError(request, env, err, 'DRIVE_SETTINGS_FAILED');
    }
  }

  if (path === '/api/drive/recovery-key' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const keyInfo = await getOrProvisionTeacherBackupKey(env, env.DB, user.id, {
        customPassphrase:
          typeof body.customPassphrase === 'string' && body.customPassphrase.trim()
            ? body.customPassphrase.trim()
            : undefined,
      });
      return jsonResponse(request, env, {
        success: true,
        generatedRecoveryCode: keyInfo.generatedRecoveryCode || null,
        hasCustomPassphrase: keyInfo.hasCustomPassphrase,
        keyVersion: keyInfo.keyVersion,
      });
    } catch (err) {
      return handleDomainError(request, env, err, 'BACKUP_KEY_FAILED');
    }
  }

  if (path === '/api/drive/recovery-key/rotate' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const rotated = await rotateBackupRecoveryPassphrase(
        env,
        env.DB,
        user.id,
        typeof body.newPassphrase === 'string' && body.newPassphrase.trim()
          ? body.newPassphrase.trim()
          : undefined
      );
      return jsonResponse(request, env, { success: true, ...rotated });
    } catch (err) {
      return handleDomainError(request, env, err, 'BACKUP_KEY_ROTATE_FAILED');
    }
  }

  if (path === '/api/drive/backup' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const extraSettings = body.extraSettings
        ? {
            notificationSettings: body.extraSettings.notificationSettings
              ? stripSensitiveFieldsFromRecord(body.extraSettings.notificationSettings)
              : null,
            appSettings: body.extraSettings.appSettings
              ? stripSensitiveFieldsFromRecord(body.extraSettings.appSettings)
              : null,
            teacherProfile: body.extraSettings.teacherProfile
              ? stripSensitiveFieldsFromRecord(body.extraSettings.teacherProfile)
              : null,
          }
        : undefined;

      if (extraSettings) {
        const nowIso = new Date().toISOString();
        await env.DB
          .prepare(
            `INSERT INTO teacher_settings (teacher_id, teacher_profile_json, notification_settings_json, app_settings_json, updated_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(teacher_id) DO UPDATE SET
               teacher_profile_json=COALESCE(excluded.teacher_profile_json, teacher_settings.teacher_profile_json),
               notification_settings_json=COALESCE(excluded.notification_settings_json, teacher_settings.notification_settings_json),
               app_settings_json=COALESCE(excluded.app_settings_json, teacher_settings.app_settings_json),
               updated_at=excluded.updated_at`
          )
          .bind(
            user.id,
            extraSettings.teacherProfile ? JSON.stringify(extraSettings.teacherProfile) : null,
            extraSettings.notificationSettings ? JSON.stringify(extraSettings.notificationSettings) : null,
            extraSettings.appSettings ? JSON.stringify(extraSettings.appSettings) : null,
            nowIso
          )
          .run();
      }

      const driveAccessToken = (request.headers.get('x-drive-access-token') || '').trim() || undefined;
      const result = await createAndUploadEncryptedBackup(env, env.DB, user.id, {
        triggerType:
          body.triggerType === 'daily' || body.triggerType === 'post_sync'
            ? body.triggerType
            : 'manual',
        ephemeralAccessToken: driveAccessToken,
        extraSettings,
      });
      return jsonResponse(request, env, result);
    } catch (err) {
      return handleDomainError(request, env, err, 'DRIVE_BACKUP_FAILED');
    }
  }

  if (path === '/api/drive/backups' && method === 'GET') {
    try {
      const { user } = await requireTeacherAuth(request, env, undefined, url);
      const driveAccessToken = (request.headers.get('x-drive-access-token') || '').trim() || undefined;
      const listRes = await listTeacherDriveBackups(env, env.DB, user.id, driveAccessToken);
      return jsonResponse(request, env, { success: true, ...listRes });
    } catch (err) {
      return handleDomainError(request, env, err, 'DRIVE_LIST_FAILED');
    }
  }

  const previewMatch = path.match(/^\/api\/drive\/backups\/([^/]+)\/preview$/);
  if (previewMatch && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const driveFileId = decodeURIComponent(previewMatch[1]);
      const driveAccessToken = (request.headers.get('x-drive-access-token') || '').trim() || undefined;
      const preview = await previewTeacherDriveBackup(
        env,
        env.DB,
        user.id,
        driveFileId,
        typeof body.recoveryKey === 'string' ? body.recoveryKey : undefined,
        driveAccessToken
      );
      return jsonResponse(request, env, { success: true, preview });
    } catch (err) {
      return handleDomainError(request, env, err, 'DRIVE_PREVIEW_FAILED');
    }
  }

  const restoreMatch = path.match(/^\/api\/drive\/backups\/([^/]+)\/restore$/);
  if (restoreMatch && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const driveFileId = decodeURIComponent(restoreMatch[1]);
      const driveAccessToken = (request.headers.get('x-drive-access-token') || '').trim() || undefined;
      const conflictMode: ConflictResolutionMode =
        body.conflictMode === 'replace_all' ||
        body.conflictMode === 'merge_prefer_backup' ||
        body.conflictMode === 'merge_prefer_cloud'
          ? body.conflictMode
          : 'merge_prefer_cloud';

      const restored = await restoreFromTeacherDriveBackup(
        env,
        env.DB,
        user.id,
        driveFileId,
        {
          conflictMode,
          recoveryKeyOrPassphrase:
            typeof body.recoveryKey === 'string' ? body.recoveryKey : undefined,
          ephemeralAccessToken: driveAccessToken,
        }
      );
      return jsonResponse(request, env, restored);
    } catch (err) {
      return handleDomainError(request, env, err, 'DRIVE_RESTORE_FAILED');
    }
  }

  const deleteMatch = path.match(/^\/api\/drive\/backups\/([^/]+)$/);
  if (deleteMatch && method === 'DELETE') {
    try {
      const { user } = await requireTeacherAuth(request, env, undefined, url);
      const driveFileId = decodeURIComponent(deleteMatch[1]);
      const driveAccessToken = (request.headers.get('x-drive-access-token') || '').trim() || undefined;
      const delRes = await deleteTeacherDriveBackup(
        env,
        env.DB,
        user.id,
        driveFileId,
        driveAccessToken
      );
      return jsonResponse(request, env, delRes);
    } catch (err) {
      return handleDomainError(request, env, err, 'DRIVE_DELETE_FAILED');
    }
  }

  // ---------------------------------------------------------------------------
  // AI Assistant Proxy Endpoints (Zero API keys exposed to client)
  // ---------------------------------------------------------------------------
  if (path === '/api/ai/lesson-plan' && method === 'POST') {
    const { topic, subject, gradeLevel, duration = '45 mins', objectives } =
      await readJsonBody(request);
    const fallbackPlan = `# خطة درس: ${topic || 'المفاهيم الأساسية'}\n**المادة:** ${subject || 'عام'} | **الصف:** ${gradeLevel || 'المرحلة الدراسية'} | **المدة:** ${duration}\n\n## 🎯 الأهداف التعليمية\n- فهم الطالب للمفاهيم الأساسية لـ ${topic || 'موضوع الدرس'}.\n- تطبيق 3 أمثلة عملية وتمارين تفاعلية.\n- تقييم استيعاب الطلاب ومتابعة الأداء.`;
    const text = await callGeminiRest(
      env.GEMINI_API_KEY,
      `Create a detailed lesson plan in Arabic. Subject: ${subject}, Grade: ${gradeLevel}, Topic: ${topic}, Duration: ${duration}, Goals: ${objectives || 'Interactive activity'}`
    );
    return jsonResponse(request, env, { plan: text || fallbackPlan });
  }

  if (path === '/api/ai/parent-message' && method === 'POST') {
    const { studentName, parentName, reason, tone = 'professional & warm', details, teacherName = 'المعلم' } =
      await readJsonBody(request);
    const fallbackSubject = `تقرير متابعة بخصوص الطالب/ة ${studentName || 'المحترم/ة'}`;
    const fallbackBody = `السلام عليكم ورحمة الله وبركاته ولي أمر الطالب/ة ${studentName || 'المحترم/ة'}،\n\nنود إحاطتكم علماً بمتابعة أداء الطالب/ة في الحصص الدراسية.\n${details ? `ملاحظات: ${details}\n` : ''}\nمع أطيب التحيات،\n${teacherName}`;
    const text = await callGeminiRest(
      env.GEMINI_API_KEY,
      `Draft parent message JSON {"subject": string, "message": string} in Arabic. Teacher: ${teacherName}, Student: ${studentName}, Parent: ${parentName || 'ولي الأمر'}, Reason: ${reason}, Tone: ${tone}, Details: ${details || ''}`,
      { json: true }
    );
    if (text) {
      try {
        return jsonResponse(request, env, JSON.parse(text));
      } catch {}
    }
    return jsonResponse(request, env, { subject: fallbackSubject, message: fallbackBody });
  }

  if ((path === '/api/ai/quiz' || path === '/api/ai/quiz-generator') && method === 'POST') {
    const { topic, subject, gradeLevel, questionCount = 4, difficulty = 'Medium' } =
      await readJsonBody(request);
    const fallbackQuestions = [
      {
        id: 'q1',
        question: `ما هو المفهوم الأساسي المرتبط بـ (${topic || 'هذا الموضوع'})؟`,
        options: ['مفهوم رئيسي محوري', 'عامل ثانوي غير مباشر', 'حالة شاذة مؤقتة', 'معلومة غير مرتبطة'],
        correctAnswer: 'مفهوم رئيسي محوري',
        explanation: 'هذا هو الأساس الذي ينبني عليه الدرس.',
      },
    ];
    const text = await callGeminiRest(
      env.GEMINI_API_KEY,
      `Generate a ${questionCount}-question multiple choice quiz JSON array in Arabic on Subject: ${subject}, Grade: ${gradeLevel}, Topic: ${topic}, Difficulty: ${difficulty}.`,
      { json: true }
    );
    if (text) {
      try {
        const parsed = JSON.parse(text);
        return jsonResponse(request, env, {
          questions: Array.isArray(parsed) ? parsed : parsed.questions || fallbackQuestions,
        });
      } catch {}
    }
    return jsonResponse(request, env, { questions: fallbackQuestions });
  }

  if (path === '/api/ai/attendance-insights' && method === 'POST') {
    const { attendanceSummary = [], teacherSubject = 'عام', teacherName = 'المعلم' } =
      await readJsonBody(request);
    const fallback = {
      overallHealthScore: 95,
      headline: 'استقرار عام في حضور الطلاب',
      summary: 'يوصى بمتابعة الطلاب المتغيبين للحفاظ على استمرارية التحصيل الأكاديمي.',
      attentionNeededStudents: [],
      positiveNotes: 'معظم الطلاب يحافظون على حضور منتظم.',
      generatedAt: new Date().toISOString(),
    };
    const text =
      attendanceSummary.length > 0
        ? await callGeminiRest(
            env.GEMINI_API_KEY,
            `Analyze attendance JSON in Arabic for ${teacherName} (${teacherSubject}): ${JSON.stringify(attendanceSummary.slice(0, 30))}`,
            { json: true }
          )
        : null;
    if (text) {
      try {
        return jsonResponse(request, env, JSON.parse(text));
      } catch {}
    }
    return jsonResponse(request, env, fallback);
  }

  if ((path === '/api/ai/report' || path === '/api/ai/student-remark') && method === 'POST') {
    const { studentName, subject, gradeAverage, attendanceRate } = await readJsonBody(request);
    const fallbackRemark = {
      remark: `${studentName || 'الطالب'} أظهر التزاماً واجتهاداً ملحوظاً في مادة ${subject || 'الدراسية'}. بمعدل ${gradeAverage || '88%'} وحضور ${attendanceRate || '95%'}.`,
      actionPlan: ['المشاركة المستمرة في الأنشطة', 'المراجعة الأسبوعية للمفاهيم'],
    };
    const text = await callGeminiRest(
      env.GEMINI_API_KEY,
      `Generate Arabic report card JSON {"remark": string, "actionPlan": string[]} for Student: ${studentName}, Subject: ${subject}, Grade: ${gradeAverage}, Attendance: ${attendanceRate}`,
      { json: true }
    );
    if (text) {
      try {
        return jsonResponse(request, env, JSON.parse(text));
      } catch {}
    }
    return jsonResponse(request, env, fallbackRemark);
  }

  if ((path === '/api/ai/copilot' || path === '/api/ai/homework-help') && method === 'POST') {
    const { prompt, context } = await readJsonBody(request);
    const fallbackResponse = {
      response: '1. تقسيم الأنشطة إلى مراحل واضحة.\n2. تشجيع المشاركة التفاعلية.\n3. متابعة الواجبات بشكل مستمر.',
    };
    const text = await callGeminiRest(
      env.GEMINI_API_KEY,
      `${context ? `Context: ${context}\n` : ''}Question: ${prompt}`,
      { systemInstruction: 'You are an expert K-12 educator assisting a teacher in Arabic.' }
    );
    return jsonResponse(request, env, { response: text || fallbackResponse.response });
  }

  // ---------------------------------------------------------------- Assistant
  if (path === '/api/assistant/health' && method === 'GET') {
    try {
      const { user } = await requireTeacherAuth(request, env, undefined, url);
      const model = env.ASSISTANT_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
      let modelOk = false;
      let sample = '';
      try {
        const probe: any = await (env.AI as any).run(model, {
          messages: [{ role: 'user', content: 'قول كلمة: تمام' }],
          max_tokens: 20,
        });
        sample = String(probe?.response || '').slice(0, 60);
        modelOk = true;
      } catch (e: any) {
        sample = String(e?.message || e).slice(0, 160);
      }
      return jsonResponse(request, env, { success: true, teacher: user.email, model, modelOk, sample });
    } catch (err) {
      return handleDomainError(request, env, err, 'ASSISTANT_HEALTH_FAILED');
    }
  }

  if (path === '/api/assistant/chat' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const message = String(body.message || '').trim();
      if (!message) {
        return jsonResponse(request, env, { success: false, errorCode: 'EMPTY_MESSAGE', error: 'الرسالة فاضية' }, 400);
      }

      // Opened from a student profile: the student is given, and it must be his student.
      let currentStudent: { id: string; name: string; gradeLevel: string } | null = null;
      if (body.studentId) {
        const row: any = await env.DB.prepare(
          `SELECT id, name, grade_level FROM students WHERE teacher_id = ? AND id = ? AND deleted = 0`
        ).bind(user.id, String(body.studentId)).first();
        if (!row) {
          return jsonResponse(request, env, { success: false, errorCode: 'STUDENT_NOT_FOUND', error: 'الطالب ده مش موجود عندك' }, 404);
        }
        currentStudent = { id: row.id, name: row.name, gradeLevel: row.grade_level || '' };
      }
      const threadId = String(body.threadId || `thr_${crypto.randomUUID()}`);
      const now = new Date().toISOString();

      await env.DB.prepare(
        `INSERT INTO assistant_threads (id, teacher_id, title, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at`
      ).bind(threadId, user.id, message.slice(0, 60), now, now).run();

      // Read the thread's history BEFORE storing this message: otherwise the current
      // question is loaded as history and then appended again, so the model sees it twice.
      const historyRows = await env.DB.prepare(
        `SELECT role, content FROM assistant_messages
          WHERE thread_id = ? AND teacher_id = ? AND role IN ('user','assistant')
          ORDER BY created_at DESC LIMIT 8`
      ).bind(threadId, user.id).all();
      const history = ((historyRows.results || []) as any[]).reverse();

      await env.DB.prepare(
        `INSERT INTO assistant_messages (id, thread_id, teacher_id, role, content, created_at)
         VALUES (?, ?, ?, 'user', ?, ?)`
      ).bind(`msg_${crypto.randomUUID()}`, threadId, user.id, message, now).run();

      const profile = { name: user.name || 'المعلم', subject: user.subject || 'عام', center: '' };

      const result = await runAssistantTurn(
        env,
        user.id,
        history,
        message,
        profile,
        async (tool, args, summaryAr, ops: ProposedOp[]) => {
          const actionId = `act_${crypto.randomUUID()}`;
          await env.DB.prepare(
            `INSERT INTO assistant_actions (id, teacher_id, thread_id, tool_name, args_json, ops_json, summary_ar, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'proposed', ?)`
          ).bind(actionId, user.id, threadId, tool, JSON.stringify(args), JSON.stringify(ops), summaryAr, new Date().toISOString()).run();
          return actionId;
        },
        currentStudent
      );

      await env.DB.prepare(
        `INSERT INTO assistant_messages (id, thread_id, teacher_id, role, content, created_at)
         VALUES (?, ?, ?, 'assistant', ?, ?)`
      ).bind(`msg_${crypto.randomUUID()}`, threadId, user.id, result.reply, new Date().toISOString()).run();

      return jsonResponse(request, env, {
        success: true,
        threadId,
        reply: result.reply,
        proposals: result.proposals,
        model: result.model,
        steps: result.steps,
      });
    } catch (err) {
      return handleDomainError(request, env, err, 'ASSISTANT_CHAT_FAILED');
    }
  }

  if (path === '/api/assistant/apply' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const actionId = String(body.actionId || '').trim();
      const decision = String(body.decision || 'apply');
      if (!actionId) {
        return jsonResponse(request, env, { success: false, errorCode: 'MISSING_ACTION', error: 'مفيش إجراء محدد' }, 400);
      }
      const row: any = await env.DB.prepare(
        `SELECT id, ops_json, status FROM assistant_actions WHERE teacher_id = ? AND id = ?`
      ).bind(user.id, actionId).first();
      if (!row) {
        return jsonResponse(request, env, { success: false, errorCode: 'ACTION_NOT_FOUND', error: 'الإجراء مش موجود' }, 404);
      }
      if (row.status !== 'proposed') {
        return jsonResponse(request, env, { success: false, errorCode: 'ACTION_ALREADY_HANDLED', error: `الإجراء اتنفذ قبل كده (${row.status})` }, 409);
      }
      if (decision === 'reject') {
        await env.DB.prepare(`UPDATE assistant_actions SET status = 'rejected', applied_at = ? WHERE id = ?`).bind(new Date().toISOString(), actionId).run();
        return jsonResponse(request, env, { success: true, status: 'rejected' });
      }
      const ops = JSON.parse(row.ops_json) as ProposedOp[];
      const applied = await applyProposal(env, user.id, ops);
      const ok = (applied.rejectedOps || []).length === 0;
      await env.DB.prepare(
        `UPDATE assistant_actions SET status = ?, result_json = ?, applied_at = ? WHERE id = ?`
      ).bind(ok ? 'applied' : 'failed', JSON.stringify({ acked: applied.ackedOpIds, rejected: applied.rejectedOps }), new Date().toISOString(), actionId).run();
      return jsonResponse(request, env, {
        success: ok,
        status: ok ? 'applied' : 'failed',
        ackedOpIds: applied.ackedOpIds,
        rejectedOps: applied.rejectedOps,
        serverSeq: applied.serverSeq,
      });
    } catch (err) {
      return handleDomainError(request, env, err, 'ASSISTANT_APPLY_FAILED');
    }
  }

  if (path === '/api/assistant/backfill/preview' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const preview = await previewBackfill(env, user.id, {
        reportKey: String(body.reportKey || ''),
        studentId: body.studentId ? String(body.studentId) : null,
        header: {
          name: String(body.header && body.header.name ? body.header.name : ''),
          gradeLevel: body.header && body.header.gradeLevel ? String(body.header.gradeLevel) : null,
          parentName: body.header && body.header.parentName ? String(body.header.parentName) : null,
          parentPhone: body.header && body.header.parentPhone ? String(body.header.parentPhone) : null,
        },
        lessons: Array.isArray(body.lessons) ? body.lessons : [],
      });
      return jsonResponse(request, env, { success: true, ...preview });
    } catch (err: any) {
      if (typeof err?.status === 'number') return handleDomainError(request, env, err, 'BACKFILL_PREVIEW_FAILED');
      return jsonResponse(request, env, { success: false, errorCode: 'BACKFILL_PREVIEW_FAILED', error: String(err?.message || err) }, 400);
    }
  }

  if (path === '/api/assistant/backfill/apply' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const result = await applyBackfill(env, user.id, {
        reportKey: String(body.reportKey || ''),
        studentId: body.studentId ? String(body.studentId) : null,
        header: {
          name: String(body.header && body.header.name ? body.header.name : ''),
          gradeLevel: body.header && body.header.gradeLevel ? String(body.header.gradeLevel) : null,
          parentName: body.header && body.header.parentName ? String(body.header.parentName) : null,
          parentPhone: body.header && body.header.parentPhone ? String(body.header.parentPhone) : null,
        },
        lessons: Array.isArray(body.lessons) ? body.lessons : [],
      });
      return jsonResponse(request, env, { success: true, ...result });
    } catch (err: any) {
      if (typeof err?.status === 'number') return handleDomainError(request, env, err, 'BACKFILL_APPLY_FAILED');
      return jsonResponse(request, env, { success: false, errorCode: 'BACKFILL_APPLY_FAILED', error: String(err?.message || err) }, 400);
    }
  }

  if (path.startsWith('/api/')) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        errorCode: 'API_ROUTE_NOT_FOUND',
        error: 'Requested API endpoint does not exist.',
      },
      404
    );
  }

  if (env.ASSETS) {
    return env.ASSETS.fetch(request);
  }

  return jsonResponse(request, env, { service: 'classy-api', status: 'ok', version: env.APP_VERSION || '2.2.0' }, 200);
}

async function updateDriveSettingsSafe(env: Env, teacherId: string, body: Record<string, any>) {
  return updateDriveSettings(env, env.DB, teacherId, {
    autoDailyEnabled:
      typeof body.autoDailyEnabled === 'boolean' ? body.autoDailyEnabled : undefined,
    backupEveryNSyncs:
      body.backupEveryNSyncs !== undefined ? Number(body.backupEveryNSyncs) : undefined,
    retentionCount:
      body.retentionCount !== undefined ? Number(body.retentionCount) : undefined,
  });
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionCtxLike): Promise<Response> {
    return handleWorkerRequest(request, env, ctx);
  },
  async scheduled(_event: unknown, env: Env, ctx?: ExecutionCtxLike): Promise<void> {
    const cleanupPromise = cleanupOrphanR2Files(env, env.DB).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(cleanupPromise);
    } else {
      await cleanupPromise;
    }
  },
};
