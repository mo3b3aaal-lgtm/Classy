// =============================================================================
// Personal Google Drive OAuth 2.0 + AES-256-GCM Encrypted Backup & Restore Engine
// Scope: https://www.googleapis.com/auth/drive.file (least privilege)
// Folder: Classy Backups
// =============================================================================

import {
  BackupTriggerType,
  ConflictResolutionMode,
  D1Database,
  DriveDomainError,
  EncryptedBackupEnvelope,
  Env,
  TeacherBackupSnapshot,
} from './types';
import {
  aes256GcmDecryptBytes,
  aes256GcmEncryptBytes,
  BACKUP_KDF_ITERATIONS,
  base64ToBytes,
  bytesToBase64,
  decryptSecretToken,
  encryptSecretToken,
  generateRecoveryKeyCode,
  randomBytes,
  randomHex,
  sha256Hex,
  signHmacState,
  unwrapDekWithPassphrase,
  unwrapDekWithServerMaster,
  verifyHmacState,
  wrapDekWithPassphrase,
  wrapDekWithServerMaster,
} from './crypto';
import {
  collectTeacherBackupSnapshot,
  restoreTeacherBackupAtomically,
} from './syncEngine';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const OAUTH_STATE_TTL_MS = 15 * 60 * 1000;

export interface DriveConnectionRow {
  teacher_id: string;
  google_email: string | null;
  google_name: string | null;
  drive_folder_id: string | null;
  drive_folder_name: string;
  encrypted_refresh_token: string | null;
  status: 'connected' | 'expired' | 'revoked' | 'disconnected' | 'error';
  last_error: string | null;
  auto_daily_enabled: number;
  backup_every_n_syncs: number;
  syncs_since_last_backup: number;
  retention_count: number;
  last_backup_at: string | null;
  last_backup_file_id: string | null;
  last_backup_checksum: string | null;
  connected_at: string | null;
  updated_at: string;
}

interface BackupKeyEscrowRow {
  teacher_id: string;
  kdf_salt: string;
  recovery_key_verifier_hash: string;
  wrapped_master_key_server: string;
  wrapped_master_key_user: string;
  has_custom_passphrase: number;
  key_version: number;
  updated_at: string;
}

interface BackupHistoryRow {
  id: string;
  teacher_id: string;
  drive_file_id: string | null;
  file_name: string;
  schema_version: string;
  app_version: string;
  trigger_type: BackupTriggerType;
  status: 'uploading' | 'verified' | 'failed' | 'pruned';
  checksum_sha256: string;
  byte_size: number;
  record_counts_json: string;
  encryption_mode: string;
  kdf_salt: string | null;
  wrapped_dek_escrow: string | null;
  error_message: string | null;
  created_at: string;
  verified_at: string | null;
}

function getGoogleUrls(env: Env) {
  return {
    oauthAuthUrl: env.__TEST_GOOGLE_OAUTH_URL__ || 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: env.__TEST_GOOGLE_TOKEN_URL__ || 'https://oauth2.googleapis.com/token',
    driveApiUrl: (env.__TEST_GOOGLE_DRIVE_API_URL__ || 'https://www.googleapis.com/drive/v3').replace(/\/+$/, ''),
    driveUploadUrl: (env.__TEST_GOOGLE_DRIVE_UPLOAD_URL__ || 'https://www.googleapis.com/upload/drive/v3').replace(/\/+$/, ''),
  };
}

export function getDriveIntegrationConfigStatus(env: Env): {
  integrationConfigured: boolean;
  oauthConfigured: boolean;
  encryptionConfigured: boolean;
  missingConfig: string[];
} {
  const missingConfig: string[] = [];
  const clientIdOk = Boolean((env.GOOGLE_OAUTH_CLIENT_ID || '').trim());
  const clientSecretOk = Boolean((env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim());
  const hmacOk = Boolean((env.JWT_HMAC_SECRET || '').trim());
  const tokenKeyOk = Boolean((env.DRIVE_TOKEN_ENCRYPTION_KEY || '').trim());
  const kekOk = Boolean((env.BACKUP_KEK_MASTER_SECRET || '').trim());

  if (!clientIdOk) missingConfig.push('GOOGLE_OAUTH_CLIENT_ID');
  if (!clientSecretOk) missingConfig.push('GOOGLE_OAUTH_CLIENT_SECRET');
  if (!hmacOk) missingConfig.push('JWT_HMAC_SECRET');
  if (!tokenKeyOk) missingConfig.push('DRIVE_TOKEN_ENCRYPTION_KEY');
  if (!kekOk) missingConfig.push('BACKUP_KEK_MASTER_SECRET');

  const oauthConfigured = clientIdOk && clientSecretOk && hmacOk;
  const encryptionConfigured = tokenKeyOk && kekOk;

  return {
    integrationConfigured: oauthConfigured && encryptionConfigured,
    oauthConfigured,
    encryptionConfigured,
    missingConfig,
  };
}

function getTokenEncryptionSecret(env: Env): string {
  const s = (env.DRIVE_TOKEN_ENCRYPTION_KEY || '').trim();
  if (!s) {
    throw new DriveDomainError(
      'خدمة النسخ الاحتياطي إلى Google Drive غير مهيأة حالياً (مفقود: DRIVE_TOKEN_ENCRYPTION_KEY).',
      503,
      'DRIVE_CONFIG_REQUIRED'
    );
  }
  return s;
}

function getBackupMasterSecret(env: Env): string {
  const s = (env.BACKUP_KEK_MASTER_SECRET || '').trim();
  if (!s) {
    throw new DriveDomainError(
      'تشفير النسخ الاحتياطية السحابية غير مهيأ حالياً (مفقود: BACKUP_KEK_MASTER_SECRET).',
      503,
      'DRIVE_CONFIG_REQUIRED'
    );
  }
  return s;
}

function getHmacSecret(env: Env): string {
  const s = (env.JWT_HMAC_SECRET || '').trim();
  if (!s) {
    throw new DriveDomainError(
      'توقيع جلسات OAuth لـ Google Drive غير مهيأ حالياً (مفقود: JWT_HMAC_SECRET).',
      503,
      'DRIVE_CONFIG_REQUIRED'
    );
  }
  return s;
}

function getOAuthCredentials(env: Env) {
  const clientId = (env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
  const clientSecret = (env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    throw new DriveDomainError(
      'بيانات Google OAuth غير مهيأة على الخادم بعد (GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET).',
      503,
      'GOOGLE_OAUTH_NOT_CONFIGURED'
    );
  }
  return { clientId, clientSecret };
}

function resolveCallbackUrl(env: Env, requestOrigin: string): string {
  if (env.GOOGLE_OAUTH_REDIRECT_URI && env.GOOGLE_OAUTH_REDIRECT_URI.trim()) {
    return env.GOOGLE_OAUTH_REDIRECT_URI.trim();
  }
  return `${requestOrigin.replace(/\/+$/, '')}/api/drive/oauth/callback`;
}

// -----------------------------------------------------------------------------
// 1. Google OAuth 2.0 Authorization Code URL & Callback
// -----------------------------------------------------------------------------
export async function createDriveAuthUrl(
  env: Env,
  db: D1Database,
  teacherId: string,
  options: { platform?: 'web' | 'android'; redirectOrigin: string; clientOrigin?: string }
): Promise<{ authUrl: string; expiresAt: string }> {
  const { clientId } = getOAuthCredentials(env);
  const hmacSecret = getHmacSecret(env);
  const urls = getGoogleUrls(env);
  const platform = options.platform === 'android' ? 'android' : 'web';
  const callbackUri = resolveCallbackUrl(env, options.redirectOrigin);

  const nonce = randomHex(24);
  const nowMs = Date.now();
  const expiresAt = new Date(nowMs + OAUTH_STATE_TTL_MS).toISOString();

  const statePayload = JSON.stringify({
    tid: teacherId,
    n: nonce,
    p: platform,
    co: options.clientOrigin || '',
    exp: nowMs + OAUTH_STATE_TTL_MS,
  });
  const signedState = await signHmacState(statePayload, hmacSecret);
  const stateHash = await sha256Hex(nonce);

  await db
    .prepare(
      `INSERT INTO oauth_states (state_hash, teacher_id, platform, redirect_origin, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(stateHash, teacherId, platform, options.clientOrigin || options.redirectOrigin, expiresAt, new Date(nowMs).toISOString())
    .run();

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUri,
    response_type: 'code',
    scope: DRIVE_FILE_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state: signedState,
  });

  return {
    authUrl: `${urls.oauthAuthUrl}?${params.toString()}`,
    expiresAt,
  };
}

export async function handleDriveOAuthCallback(
  env: Env,
  db: D1Database,
  params: {
    code?: string | null;
    state?: string | null;
    error?: string | null;
    requestOrigin: string;
  }
): Promise<{
  success: boolean;
  teacherId?: string;
  googleEmail?: string;
  platform: 'web' | 'android';
  clientOrigin?: string;
  error?: string;
}> {
  if (params.error) {
    return {
      success: false,
      platform: 'web',
      error: params.error === 'access_denied' ? 'تم إلغاء ربط Google Drive من قِبل المستخدم.' : `Google OAuth error: ${params.error}`,
    };
  }

  if (!params.code || !params.state) {
    return { success: false, platform: 'web', error: 'Missing authorization code or state parameter.' };
  }

  const hmacSecret = getHmacSecret(env);
  const verifiedPayload = await verifyHmacState(params.state, hmacSecret);
  if (!verifiedPayload) {
    return { success: false, platform: 'web', error: 'Invalid or tampered OAuth state signature.' };
  }

  let parsedState: { tid: string; n: string; p: 'web' | 'android'; co?: string; exp: number };
  try {
    parsedState = JSON.parse(verifiedPayload);
  } catch {
    return { success: false, platform: 'web', error: 'Malformed OAuth state payload.' };
  }

  if (!parsedState?.tid || !parsedState?.n || Date.now() > Number(parsedState.exp || 0)) {
    return { success: false, platform: parsedState?.p || 'web', error: 'OAuth state expired. Please retry.' };
  }

  const stateHash = await sha256Hex(parsedState.n);
  const storedState = await db
    .prepare('SELECT * FROM oauth_states WHERE state_hash = ? AND teacher_id = ? LIMIT 1')
    .bind(stateHash, parsedState.tid)
    .first<{ state_hash: string; expires_at: string }>();

  if (!storedState) {
    return {
      success: false,
      platform: parsedState.p || 'web',
      error: 'OAuth state already consumed or unknown.',
    };
  }

  // Consume single-use state immediately
  await db.prepare('DELETE FROM oauth_states WHERE state_hash = ?').bind(stateHash).run();

  if (new Date(storedState.expires_at).getTime() < Date.now()) {
    return { success: false, platform: parsedState.p || 'web', error: 'OAuth state expired.' };
  }

  const { clientId, clientSecret } = getOAuthCredentials(env);
  const urls = getGoogleUrls(env);
  const callbackUri = resolveCallbackUrl(env, params.requestOrigin);

  const tokenRes = await fetch(urls.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: params.code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: callbackUri,
      grant_type: 'authorization_code',
    }),
  });

  const tokenJson = (await tokenRes.json().catch(() => ({}))) as any;
  if (!tokenRes.ok || !tokenJson?.access_token) {
    return {
      success: false,
      platform: parsedState.p || 'web',
      clientOrigin: parsedState.co,
      error: tokenJson?.error_description || tokenJson?.error || 'Failed to exchange Google OAuth code.',
    };
  }

  const accessToken = String(tokenJson.access_token);
  const refreshToken = tokenJson.refresh_token ? String(tokenJson.refresh_token) : null;

  // Fetch previous connection in case Google didn't re-issue refresh_token
  const existingConn = await db
    .prepare('SELECT * FROM google_drive_connections WHERE teacher_id = ? LIMIT 1')
    .bind(parsedState.tid)
    .first<DriveConnectionRow>();

  let encryptedRefreshToken = existingConn?.encrypted_refresh_token || null;
  if (refreshToken) {
    encryptedRefreshToken = await encryptSecretToken(
      refreshToken,
      getTokenEncryptionSecret(env),
      parsedState.tid
    );
  }

  if (!encryptedRefreshToken) {
    return {
      success: false,
      platform: parsedState.p || 'web',
      clientOrigin: parsedState.co,
      error: 'لم يتم استلام رمز التحديث الدائم (refresh_token) من Google. يرجى الموافقة مجدداً.',
    };
  }

  // Fetch connected Google account email
  let googleEmail = existingConn?.google_email || '';
  let googleName = existingConn?.google_name || '';
  try {
    const aboutRes = await fetch(
      `${urls.driveApiUrl}/about?fields=user(emailAddress,displayName)`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (aboutRes.ok) {
      const aboutJson = (await aboutRes.json()) as any;
      googleEmail = aboutJson?.user?.emailAddress || googleEmail;
      googleName = aboutJson?.user?.displayName || googleName;
    }
  } catch {}

  const folderName = env.GOOGLE_DRIVE_FOLDER_NAME || 'Classy Backups';
  const folderId = await ensureClassyBackupsFolder(
    urls.driveApiUrl,
    accessToken,
    existingConn?.drive_folder_id || null,
    folderName
  );

  const nowIso = new Date().toISOString();
  const defaultRetention = Math.max(1, Number(env.DEFAULT_BACKUP_RETENTION || 30) || 30);

  await db
    .prepare(
      `INSERT INTO google_drive_connections (
        teacher_id, google_email, google_name, drive_folder_id, drive_folder_name,
        encrypted_refresh_token, status, last_error, auto_daily_enabled, backup_every_n_syncs,
        syncs_since_last_backup, retention_count, connected_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'connected', NULL, 0, 0, 0, ?, ?, ?)
      ON CONFLICT(teacher_id) DO UPDATE SET
        google_email=excluded.google_email,
        google_name=excluded.google_name,
        drive_folder_id=excluded.drive_folder_id,
        drive_folder_name=excluded.drive_folder_name,
        encrypted_refresh_token=excluded.encrypted_refresh_token,
        status='connected',
        last_error=NULL,
        connected_at=COALESCE(google_drive_connections.connected_at, excluded.connected_at),
        updated_at=excluded.updated_at`
    )
    .bind(
      parsedState.tid,
      googleEmail,
      googleName,
      folderId,
      folderName,
      encryptedRefreshToken,
      defaultRetention,
      nowIso,
      nowIso
    )
    .run();

  return {
    success: true,
    teacherId: parsedState.tid,
    googleEmail,
    platform: parsedState.p || 'web',
    clientOrigin: parsedState.co,
  };
}

export async function registerClientDriveSession(
  env: Env,
  db: D1Database,
  teacherId: string,
  accessToken: string,
  hints?: { email?: string; name?: string }
) {
  const cleanToken = String(accessToken || '').trim();
  if (!cleanToken) {
    throw new DriveDomainError('Missing Google Drive OAuth access token.', 401, 'DRIVE_TOKEN_MISSING', true);
  }

  const urls = getGoogleUrls(env);
  let googleEmail = String(hints?.email || '').trim();
  let googleName = String(hints?.name || '').trim();

  const aboutRes = await fetch(
    `${urls.driveApiUrl}/about?fields=user(emailAddress,displayName)`,
    { headers: { Authorization: `Bearer ${cleanToken}` } }
  );
  if (aboutRes.status === 401 || aboutRes.status === 403) {
    throw new DriveDomainError(
      'صلاحية الوصول إلى Google Drive غير صالحة أو مرفوضة. يرجى إعادة المحاولة.',
      401,
      'DRIVE_PERMISSION_DENIED',
      true
    );
  }
  if (aboutRes.ok) {
    const aboutJson = (await aboutRes.json().catch(() => ({}))) as any;
    googleEmail = aboutJson?.user?.emailAddress || googleEmail;
    googleName = aboutJson?.user?.displayName || googleName;
  }

  const existingConn = await db
    .prepare('SELECT * FROM google_drive_connections WHERE teacher_id = ? LIMIT 1')
    .bind(teacherId)
    .first<DriveConnectionRow>();

  const folderName = env.GOOGLE_DRIVE_FOLDER_NAME || 'Classy Backups';
  const folderId = await ensureClassyBackupsFolder(
    urls.driveApiUrl,
    cleanToken,
    existingConn?.drive_folder_id || null,
    folderName
  );

  const nowIso = new Date().toISOString();
  const defaultRetention = Math.max(1, Number(env.DEFAULT_BACKUP_RETENTION || 30) || 30);

  // Notice: we NEVER persist the short-lived accessToken to D1 or disk.
  await db
    .prepare(
      `INSERT INTO google_drive_connections (
        teacher_id, google_email, google_name, drive_folder_id, drive_folder_name,
        encrypted_refresh_token, status, last_error, auto_daily_enabled, backup_every_n_syncs,
        syncs_since_last_backup, retention_count, connected_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, NULL, 'connected', NULL, 0, 0, 0, ?, ?, ?)
      ON CONFLICT(teacher_id) DO UPDATE SET
        google_email=COALESCE(NULLIF(excluded.google_email, ''), google_drive_connections.google_email),
        google_name=COALESCE(NULLIF(excluded.google_name, ''), google_drive_connections.google_name),
        drive_folder_id=excluded.drive_folder_id,
        drive_folder_name=excluded.drive_folder_name,
        status='connected',
        last_error=NULL,
        connected_at=COALESCE(google_drive_connections.connected_at, excluded.connected_at),
        updated_at=excluded.updated_at`
    )
    .bind(teacherId, googleEmail, googleName, folderId, folderName, defaultRetention, nowIso, nowIso)
    .run();

  return getDriveStatus(env, db, teacherId);
}

// -----------------------------------------------------------------------------
// 2. Refresh Access Token & Dedicated Folder Management
// -----------------------------------------------------------------------------
async function getValidDriveAccessToken(
  env: Env,
  db: D1Database,
  teacherId: string,
  ephemeralAccessToken?: string
): Promise<{ accessToken: string; connection: DriveConnectionRow }> {
  const conn = await db
    .prepare('SELECT * FROM google_drive_connections WHERE teacher_id = ? LIMIT 1')
    .bind(teacherId)
    .first<DriveConnectionRow>();

  const cleanEphemeral = String(ephemeralAccessToken || '').trim();
  if (cleanEphemeral && conn && conn.status !== 'disconnected') {
    return { accessToken: cleanEphemeral, connection: conn };
  }

  if (!conn || conn.status === 'disconnected') {
    throw new DriveDomainError(
      'حساب Google Drive غير مرتبط حالياً. يرجى ربط حسابك أولاً.',
      400,
      'DRIVE_NOT_CONNECTED',
      true
    );
  }

  if (!conn.encrypted_refresh_token) {
    if (cleanEphemeral) {
      return { accessToken: cleanEphemeral, connection: conn };
    }
    throw new DriveDomainError(
      'انتهت جلسة Google Drive في المتصفح. يرجى الضغط على "إعادة الربط" للمتابعة.',
      401,
      'DRIVE_SESSION_EXPIRED',
      true
    );
  }

  let refreshToken: string;
  try {
    refreshToken = await decryptSecretToken(
      conn.encrypted_refresh_token,
      getTokenEncryptionSecret(env),
      teacherId
    );
  } catch {
    await db
      .prepare(
        `UPDATE google_drive_connections SET status = 'error', last_error = ?, updated_at = ? WHERE teacher_id = ?`
      )
      .bind('تعذر فك تشفير رمز Google Drive. يرجى إعادة الربط.', new Date().toISOString(), teacherId)
      .run();
    throw new DriveDomainError(
      'تعذر فك تشفير جلسة Google Drive، يرجى إعادة ربط حساب Google.',
      401,
      'DRIVE_TOKEN_CORRUPT',
      true
    );
  }

  const { clientId, clientSecret } = getOAuthCredentials(env);
  const urls = getGoogleUrls(env);

  const tokenRes = await fetch(urls.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const tokenJson = (await tokenRes.json().catch(() => ({}))) as any;
  if (!tokenRes.ok || !tokenJson?.access_token) {
    const errCode = String(tokenJson?.error || '');
    const isRevokedOrExpired =
      tokenRes.status === 400 ||
      tokenRes.status === 401 ||
      errCode === 'invalid_grant' ||
      errCode === 'unauthorized_client';
    const nextStatus = isRevokedOrExpired ? 'revoked' : 'error';
    const friendlyMsg = isRevokedOrExpired
      ? 'انتهت صلاحية إذن Google Drive أو تم إلغاؤه من حساب Google. يرجى إعادة الربط للمتابعة.'
      : `تعذر تجديد الوصول إلى Google Drive (${errCode || tokenRes.status}).`;

    await db
      .prepare(
        `UPDATE google_drive_connections SET status = ?, last_error = ?, updated_at = ? WHERE teacher_id = ?`
      )
      .bind(nextStatus, friendlyMsg, new Date().toISOString(), teacherId)
      .run();

    throw new DriveDomainError(
      friendlyMsg,
      isRevokedOrExpired ? 401 : 502,
      isRevokedOrExpired ? 'DRIVE_AUTH_REVOKED' : 'DRIVE_REFRESH_FAILED',
      isRevokedOrExpired
    );
  }

  // Ensure connection status is marked healthy if it recovered
  if (conn.status !== 'connected' || conn.last_error) {
    await db
      .prepare(
        `UPDATE google_drive_connections SET status = 'connected', last_error = NULL, updated_at = ? WHERE teacher_id = ?`
      )
      .bind(new Date().toISOString(), teacherId)
      .run();
  }

  return { accessToken: String(tokenJson.access_token), connection: conn };
}

async function ensureClassyBackupsFolder(
  driveApiUrl: string,
  accessToken: string,
  storedFolderId: string | null,
  folderName: string
): Promise<string> {
  if (storedFolderId) {
    try {
      const checkRes = await fetch(
        `${driveApiUrl}/files/${encodeURIComponent(storedFolderId)}?fields=id,name,trashed,mimeType`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (checkRes.ok) {
        const meta = (await checkRes.json()) as any;
        if (meta?.id && !meta?.trashed && meta?.mimeType === 'application/vnd.google-apps.folder') {
          return String(meta.id);
        }
      }
    } catch {}
  }

  // Search existing folder created by this app
  const q = `'root' in parents and mimeType = 'application/vnd.google-apps.folder' and name = '${folderName.replace(/'/g, "\\'")}' and trashed = false`;
  const searchRes = await fetch(
    `${driveApiUrl}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (searchRes.ok) {
    const searchJson = (await searchRes.json()) as any;
    const first = Array.isArray(searchJson?.files) ? searchJson.files[0] : null;
    if (first?.id) {
      return String(first.id);
    }
  }

  // Create dedicated folder
  const createRes = await fetch(`${driveApiUrl}/files?fields=id,name`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      description: 'Classy Encrypted Teacher Backups',
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '');
    if (createRes.status === 401 || createRes.status === 403) {
      throw new DriveDomainError(
        'تم رفض صلاحية الوصول إلى Google Drive. يرجى إعادة الربط.',
        401,
        'DRIVE_PERMISSION_DENIED',
        true
      );
    }
    throw new DriveDomainError(
      `فشل إنشاء مجلد النسخ الاحتياطي في Google Drive (${createRes.status}): ${errText.slice(0, 120)}`,
      502,
      'DRIVE_FOLDER_CREATE_FAILED'
    );
  }

  const created = (await createRes.json()) as any;
  if (!created?.id) {
    throw new DriveDomainError('Google Drive did not return folder ID', 502, 'DRIVE_FOLDER_INVALID');
  }
  return String(created.id);
}

// -----------------------------------------------------------------------------
// 3. Teacher Backup Encryption Key Management & Cross-Device Escrow
// -----------------------------------------------------------------------------
export async function getOrProvisionTeacherBackupKey(
  env: Env,
  db: D1Database,
  teacherId: string,
  options?: { customPassphrase?: string }
): Promise<{
  masterKeyBytes: Uint8Array;
  kdfSalt: string;
  wrappedDekUser: string;
  wrappedDekServer: string;
  generatedRecoveryCode?: string;
  keyVersion: number;
  hasCustomPassphrase: boolean;
}> {
  const existing = await db
    .prepare('SELECT * FROM backup_key_escrow WHERE teacher_id = ? LIMIT 1')
    .bind(teacherId)
    .first<BackupKeyEscrowRow>();

  const serverSecret = getBackupMasterSecret(env);

  if (existing && !options?.customPassphrase) {
    const masterKeyBytes = await unwrapDekWithServerMaster(
      existing.wrapped_master_key_server,
      serverSecret,
      teacherId
    );
    return {
      masterKeyBytes,
      kdfSalt: existing.kdf_salt,
      wrappedDekUser: existing.wrapped_master_key_user,
      wrappedDekServer: existing.wrapped_master_key_server,
      keyVersion: existing.key_version,
      hasCustomPassphrase: Boolean(existing.has_custom_passphrase),
    };
  }

  // Provision new or rotate passphrase while keeping/creating 256-bit master backup key
  const masterKeyBytes =
    existing && existing.wrapped_master_key_server
      ? await unwrapDekWithServerMaster(existing.wrapped_master_key_server, serverSecret, teacherId)
      : randomBytes(32);

  const recoveryCode = options?.customPassphrase?.trim() || generateRecoveryKeyCode();
  const isCustom = Boolean(options?.customPassphrase?.trim());
  const kdfSalt = bytesToBase64(randomBytes(16));
  const [wrappedUser, wrappedServer, verifierHash] = await Promise.all([
    wrapDekWithPassphrase(masterKeyBytes, recoveryCode, kdfSalt, teacherId),
    wrapDekWithServerMaster(masterKeyBytes, serverSecret, teacherId),
    sha256Hex(`classy-verifier:${teacherId}:${recoveryCode}`),
  ]);

  const nextVersion = existing ? Number(existing.key_version || 1) + (isCustom ? 1 : 0) : 1;
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO backup_key_escrow (
        teacher_id, kdf_salt, recovery_key_verifier_hash, wrapped_master_key_server,
        wrapped_master_key_user, has_custom_passphrase, key_version, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(teacher_id) DO UPDATE SET
        kdf_salt=excluded.kdf_salt,
        recovery_key_verifier_hash=excluded.recovery_key_verifier_hash,
        wrapped_master_key_server=excluded.wrapped_master_key_server,
        wrapped_master_key_user=excluded.wrapped_master_key_user,
        has_custom_passphrase=excluded.has_custom_passphrase,
        key_version=excluded.key_version,
        updated_at=excluded.updated_at`
    )
    .bind(
      teacherId,
      kdfSalt,
      verifierHash,
      wrappedServer,
      wrappedUser,
      isCustom ? 1 : 0,
      nextVersion,
      nowIso
    )
    .run();

  return {
    masterKeyBytes,
    kdfSalt,
    wrappedDekUser: wrappedUser,
    wrappedDekServer: wrappedServer,
    generatedRecoveryCode: isCustom ? undefined : recoveryCode,
    keyVersion: nextVersion,
    hasCustomPassphrase: isCustom,
  };
}

export async function rotateBackupRecoveryPassphrase(
  env: Env,
  db: D1Database,
  teacherId: string,
  newPassphrase?: string
): Promise<{ recoveryCode?: string; hasCustomPassphrase: boolean; keyVersion: number }> {
  const provisioned = await getOrProvisionTeacherBackupKey(env, db, teacherId, {
    customPassphrase: newPassphrase,
  });
  return {
    recoveryCode: provisioned.generatedRecoveryCode,
    hasCustomPassphrase: provisioned.hasCustomPassphrase,
    keyVersion: provisioned.keyVersion,
  };
}

export async function getBackupEncryptionStatus(
  env: Env,
  db: D1Database,
  teacherId: string
): Promise<{ configured: boolean; keyVersion: number; hasCustomPassphrase: boolean }> {
  const row = await db
    .prepare('SELECT key_version, has_custom_passphrase FROM backup_key_escrow WHERE teacher_id = ? LIMIT 1')
    .bind(teacherId)
    .first<{ key_version: number; has_custom_passphrase: number }>();
  if (!row) {
    return { configured: false, keyVersion: 0, hasCustomPassphrase: false };
  }
  return {
    configured: true,
    keyVersion: Number(row.key_version || 1),
    hasCustomPassphrase: Boolean(row.has_custom_passphrase),
  };
}

// -----------------------------------------------------------------------------
// 4. Status, Settings & Disconnect
// -----------------------------------------------------------------------------
export async function getDriveStatus(env: Env, db: D1Database, teacherId: string) {
  const cfg = getDriveIntegrationConfigStatus(env);
  const conn = await db
    .prepare('SELECT * FROM google_drive_connections WHERE teacher_id = ? LIMIT 1')
    .bind(teacherId)
    .first<DriveConnectionRow>();

  const encStatus = await getBackupEncryptionStatus(env, db, teacherId);

  const countRow = await db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM drive_backup_history WHERE teacher_id = ? AND status = 'verified'`
    )
    .bind(teacherId)
    .first<{ cnt: number }>();

  if (!conn) {
    return {
      connected: false,
      status: 'disconnected',
      authMode: 'none' as const,
      googleEmail: null,
      googleName: null,
      folderName: env.GOOGLE_DRIVE_FOLDER_NAME || 'Classy Backups',
      folderId: null,
      lastError: null,
      autoDailyEnabled: false,
      backupEveryNSyncs: 0,
      syncsSinceLastBackup: 0,
      retentionCount: Number(env.DEFAULT_BACKUP_RETENTION || 30) || 30,
      lastBackupAt: null,
      lastBackupFileId: null,
      lastBackupChecksum: null,
      verifiedBackupsCount: Number(countRow?.cnt || 0),
      encryption: encStatus,
      integrationConfigured: cfg.integrationConfigured,
      oauthConfigured: cfg.oauthConfigured,
      backupEncryptionConfigured: cfg.encryptionConfigured,
      missingConfig: cfg.missingConfig,
    };
  }

  return {
    connected: conn.status === 'connected',
    status: conn.status,
    authMode: conn.encrypted_refresh_token
      ? ('offline' as const)
      : conn.status === 'connected'
      ? ('session' as const)
      : ('none' as const),
    googleEmail: conn.google_email,
    googleName: conn.google_name,
    folderName: conn.drive_folder_name || 'Classy Backups',
    folderId: conn.drive_folder_id,
    lastError: conn.last_error,
    autoDailyEnabled: Boolean(conn.auto_daily_enabled),
    backupEveryNSyncs: Number(conn.backup_every_n_syncs || 0),
    syncsSinceLastBackup: Number(conn.syncs_since_last_backup || 0),
    retentionCount: Number(conn.retention_count || 30),
    lastBackupAt: conn.last_backup_at,
    lastBackupFileId: conn.last_backup_file_id,
    lastBackupChecksum: conn.last_backup_checksum,
    verifiedBackupsCount: Number(countRow?.cnt || 0),
    encryption: encStatus,
    integrationConfigured: cfg.integrationConfigured,
    oauthConfigured: cfg.oauthConfigured,
    backupEncryptionConfigured: cfg.encryptionConfigured,
    missingConfig: cfg.missingConfig,
  };
}

export async function updateDriveSettings(
  env: Env,
  db: D1Database,
  teacherId: string,
  patch: {
    autoDailyEnabled?: boolean;
    backupEveryNSyncs?: number;
    retentionCount?: number;
  }
) {
  const existing = await db
    .prepare('SELECT * FROM google_drive_connections WHERE teacher_id = ? LIMIT 1')
    .bind(teacherId)
    .first<DriveConnectionRow>();

  if (!existing) {
    throw new DriveDomainError('يرجى ربط حساب Google Drive أولاً.', 400, 'DRIVE_NOT_CONNECTED', true);
  }

  const autoDaily =
    patch.autoDailyEnabled !== undefined
      ? patch.autoDailyEnabled
        ? 1
        : 0
      : existing.auto_daily_enabled;
  const everyN =
    patch.backupEveryNSyncs !== undefined
      ? Math.max(0, Math.min(100, Math.floor(Number(patch.backupEveryNSyncs) || 0)))
      : existing.backup_every_n_syncs;
  const retention =
    patch.retentionCount !== undefined
      ? Math.max(1, Math.min(200, Math.floor(Number(patch.retentionCount) || 30)))
      : existing.retention_count;

  await db
    .prepare(
      `UPDATE google_drive_connections
       SET auto_daily_enabled = ?, backup_every_n_syncs = ?, retention_count = ?, updated_at = ?
       WHERE teacher_id = ?`
    )
    .bind(autoDaily, everyN, retention, new Date().toISOString(), teacherId)
    .run();

  return getDriveStatus(env, db, teacherId);
}

export async function disconnectDrive(env: Env, db: D1Database, teacherId: string) {
  const existing = await db
    .prepare('SELECT encrypted_refresh_token FROM google_drive_connections WHERE teacher_id = ? LIMIT 1')
    .bind(teacherId)
    .first<{ encrypted_refresh_token: string | null }>();

  // Best-effort token revocation with Google OAuth revoke endpoint
  if (existing?.encrypted_refresh_token) {
    try {
      const rt = await decryptSecretToken(
        existing.encrypted_refresh_token,
        getTokenEncryptionSecret(env),
        teacherId
      );
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(rt)}`, {
        method: 'POST',
      }).catch(() => {});
    } catch {}
  }

  await db
    .prepare(
      `UPDATE google_drive_connections
       SET status = 'disconnected', encrypted_refresh_token = NULL, last_error = NULL,
           auto_daily_enabled = 0, backup_every_n_syncs = 0, updated_at = ?
       WHERE teacher_id = ?`
    )
    .bind(new Date().toISOString(), teacherId)
    .run();

  return { success: true };
}

// -----------------------------------------------------------------------------
// 5. Encrypted Backup Creation, Verification & Retention Pruning
// -----------------------------------------------------------------------------
function buildDriveMultipartBody(
  metadata: Record<string, any>,
  contentJson: string
): { body: string; contentType: string } {
  const boundary = `classy_backup_${randomHex(12)}`;
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${contentJson}\r\n` +
    `--${boundary}--`;
  return {
    body,
    contentType: `multipart/related; boundary=${boundary}`,
  };
}

export async function encryptSnapshotToEnvelope(
  env: Env,
  db: D1Database,
  teacherId: string,
  snapshot: TeacherBackupSnapshot,
  triggerType: BackupTriggerType
): Promise<{
  envelope: EncryptedBackupEnvelope;
  envelopeJson: string;
  generatedRecoveryCode?: string;
}> {
  const plaintextJson = JSON.stringify(snapshot);
  const checksumSha256 = await sha256Hex(plaintextJson);

  const keyInfo = await getOrProvisionTeacherBackupKey(env, db, teacherId);

  // Per-backup DEK encrypted/wrapped cleanly; snapshot encrypted with AES-256-GCM using DEK
  const dekBytes = randomBytes(32);
  const dekCryptoKey = await crypto.subtle.importKey(
    'raw',
    dekBytes as BufferSource,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const aad = `classy-backup-v1:${teacherId}:${snapshot.schemaVersion}:${checksumSha256}`;
  const { ivB64, ciphertextB64 } = await aes256GcmEncryptBytes(
    dekCryptoKey,
    encoder.encode(plaintextJson),
    aad
  );

  // Wrap per-backup DEK using the teacher's Master Backup Key (which itself is dual-wrapped
  // in backup_key_escrow for both user recovery code/passphrase AND cross-device server escrow)
  // Plus wrap DEK with the user's KDF/master key so envelope stays self-contained!
  const masterAesKey = await crypto.subtle.importKey(
    'raw',
    keyInfo.masterKeyBytes as BufferSource,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const wrappedDekWithTmk = await aes256GcmEncryptBytes(
    masterAesKey,
    dekBytes,
    `dek-wrap:${teacherId}`
  );
  const wrappedDekServer = await wrapDekWithServerMaster(
    dekBytes,
    getBackupMasterSecret(env),
    teacherId
  );

  const envelope: EncryptedBackupEnvelope = {
    format: 'classy-encrypted-backup-v1',
    schemaVersion: snapshot.schemaVersion,
    appCompatibilityVersion: snapshot.appCompatibilityVersion,
    teacherId,
    createdAt: snapshot.createdAt,
    triggerType,
    encryption: {
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      kdfIterations: BACKUP_KDF_ITERATIONS,
      kdfSalt: keyInfo.kdfSalt,
      iv: ivB64,
      wrappedDekUser: `tmk1:${wrappedDekWithTmk.ivB64}:${wrappedDekWithTmk.ciphertextB64}::${keyInfo.wrappedDekUser}`,
      wrappedDekServer,
      keyVersion: keyInfo.keyVersion,
    },
    recordCounts: snapshot.recordCounts,
    checksumSha256,
    ciphertext: ciphertextB64,
  };

  return {
    envelope,
    envelopeJson: JSON.stringify(envelope),
    generatedRecoveryCode: keyInfo.generatedRecoveryCode,
  };
}

export async function decryptAndVerifyEnvelope(
  env: Env,
  db: D1Database,
  teacherId: string,
  envelope: EncryptedBackupEnvelope,
  recoveryKeyOrPassphrase?: string
): Promise<TeacherBackupSnapshot> {
  if (!envelope || envelope.format !== 'classy-encrypted-backup-v1') {
    throw new DriveDomainError('صيغة ملف النسخة الاحتياطية غير معروفة أو تالفة.', 422, 'INVALID_BACKUP_FORMAT');
  }
  if (envelope.teacherId && envelope.teacherId !== teacherId) {
    throw new DriveDomainError(
      'هذه النسخة الاحتياطية لا تخص حساب المعلم الحالي.',
      403,
      'BACKUP_TEACHER_MISMATCH'
    );
  }

  let dekBytes: Uint8Array | null = null;
  const enc = envelope.encryption;
  if (!enc || enc.algorithm !== 'AES-256-GCM') {
    throw new DriveDomainError('خوارزمية التشفير غير مدعومة.', 422, 'UNSUPPORTED_ENCRYPTION');
  }

  // Path 1: Explicit user Recovery Code or Passphrase supplied (works even if D1 was recreated!)
  if (recoveryKeyOrPassphrase && recoveryKeyOrPassphrase.trim()) {
    try {
      if (enc.wrappedDekUser.startsWith('tmk1:')) {
        const [tmkPart, userWrappedTmk] = enc.wrappedDekUser.split('::');
        const [, tmkIv, tmkCt] = tmkPart.split(':');
        const tmkBytes = await unwrapDekWithPassphrase(
          userWrappedTmk,
          recoveryKeyOrPassphrase.trim(),
          enc.kdfSalt,
          envelope.teacherId || teacherId
        );
        const masterKey = await crypto.subtle.importKey(
          'raw',
          tmkBytes as BufferSource,
          { name: 'AES-GCM', length: 256 },
          false,
          ['decrypt']
        );
        dekBytes = await aes256GcmDecryptBytes(
          masterKey,
          tmkIv,
          tmkCt,
          `dek-wrap:${envelope.teacherId || teacherId}`
        );
      } else {
        dekBytes = await unwrapDekWithPassphrase(
          enc.wrappedDekUser,
          recoveryKeyOrPassphrase.trim(),
          enc.kdfSalt,
          envelope.teacherId || teacherId
        );
      }
    } catch {
      throw new DriveDomainError(
        'كود أو كلمة مرور الاسترداد غير صحيحة لفك تشفير هذه النسخة.',
        403,
        'INVALID_BACKUP_PASSPHRASE'
      );
    }
  }

  // Path 2: Automatic authenticated cross-device/reinstall recovery using server master secret + teacherId AAD
  if (!dekBytes && enc.wrappedDekServer) {
    try {
      dekBytes = await unwrapDekWithServerMaster(
        enc.wrappedDekServer,
        getBackupMasterSecret(env),
        teacherId
      );
    } catch {}
  }

  // Path 3: Fallback via Teacher's escrowed TMK in D1
  if (!dekBytes && enc.wrappedDekUser.startsWith('tmk1:')) {
    try {
      const escrow = await db
        .prepare('SELECT wrapped_master_key_server FROM backup_key_escrow WHERE teacher_id = ? LIMIT 1')
        .bind(teacherId)
        .first<{ wrapped_master_key_server: string }>();
      if (escrow?.wrapped_master_key_server) {
        const tmkBytes = await unwrapDekWithServerMaster(
          escrow.wrapped_master_key_server,
          getBackupMasterSecret(env),
          teacherId
        );
        const [tmkPart] = enc.wrappedDekUser.split('::');
        const [, tmkIv, tmkCt] = tmkPart.split(':');
        const masterKey = await crypto.subtle.importKey(
          'raw',
          tmkBytes as BufferSource,
          { name: 'AES-GCM', length: 256 },
          false,
          ['decrypt']
        );
        dekBytes = await aes256GcmDecryptBytes(
          masterKey,
          tmkIv,
          tmkCt,
          `dek-wrap:${envelope.teacherId || teacherId}`
        );
      }
    } catch {}
  }

  if (!dekBytes) {
    throw new DriveDomainError(
      'يتطلب فك تشفير هذه النسخة إدخال كود الاسترداد أو كلمة مرور النسخ الاحتياطي.',
      403,
      'BACKUP_PASSPHRASE_REQUIRED'
    );
  }

  let plaintextJson: string;
  try {
    const dekKey = await crypto.subtle.importKey(
      'raw',
      dekBytes as BufferSource,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
    const aad = `classy-backup-v1:${envelope.teacherId || teacherId}:${envelope.schemaVersion}:${envelope.checksumSha256}`;
    const plainBytes = await aes256GcmDecryptBytes(dekKey, enc.iv, envelope.ciphertext, aad);
    plaintextJson = decoder.decode(plainBytes);
  } catch {
    throw new DriveDomainError(
      'فشل فك تشفير النسخة الاحتياطية: قد يكون الملف معدلاً أو تالفاً (AES-GCM Auth Failed).',
      422,
      'BACKUP_DECRYPT_TAMPERED'
    );
  }

  const computedChecksum = await sha256Hex(plaintextJson);
  if (computedChecksum !== envelope.checksumSha256) {
    throw new DriveDomainError(
      'فشل التحقق من سلامة البيانات (SHA-256 Checksum Mismatch).',
      422,
      'BACKUP_CHECKSUM_MISMATCH'
    );
  }

  return JSON.parse(plaintextJson) as TeacherBackupSnapshot;
}

export async function createAndUploadEncryptedBackup(
  env: Env,
  db: D1Database,
  teacherId: string,
  options?: {
    triggerType?: BackupTriggerType;
    ephemeralAccessToken?: string;
    extraSettings?: {
      notificationSettings?: Record<string, any> | null;
      appSettings?: Record<string, any> | null;
      teacherProfile?: Record<string, any> | null;
    };
  }
) {
  const triggerType: BackupTriggerType = options?.triggerType || 'manual';
  const { accessToken, connection } = await getValidDriveAccessToken(
    env,
    db,
    teacherId,
    options?.ephemeralAccessToken
  );
  const urls = getGoogleUrls(env);
  const folderName = connection.drive_folder_name || env.GOOGLE_DRIVE_FOLDER_NAME || 'Classy Backups';
  const folderId = await ensureClassyBackupsFolder(
    urls.driveApiUrl,
    accessToken,
    connection.drive_folder_id,
    folderName
  );

  if (folderId !== connection.drive_folder_id) {
    await db
      .prepare('UPDATE google_drive_connections SET drive_folder_id = ?, updated_at = ? WHERE teacher_id = ?')
      .bind(folderId, new Date().toISOString(), teacherId)
      .run();
  }

  const snapshot = await collectTeacherBackupSnapshot(db, teacherId, {
    schemaVersion: env.BACKUP_SCHEMA_VERSION || '1.0',
    appVersion: env.APP_VERSION || '2.1.0',
    extraSettings: options?.extraSettings,
  });

  const { envelope, envelopeJson, generatedRecoveryCode } = await encryptSnapshotToEnvelope(
    env,
    db,
    teacherId,
    snapshot,
    triggerType
  );

  const backupId = `bkp_${Date.now()}_${randomHex(4)}`;
  const stamp = snapshot.createdAt.replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `Classy_Backup_${stamp}.classybackup.json`;
  const nowIso = new Date().toISOString();

  // Record uploading state first (never deletes any previous backup!)
  await db
    .prepare(
      `INSERT INTO drive_backup_history (
        id, teacher_id, drive_file_id, file_name, schema_version, app_version,
        trigger_type, status, checksum_sha256, byte_size, record_counts_json,
        encryption_mode, kdf_salt, wrapped_dek_escrow, created_at
      ) VALUES (?, ?, NULL, ?, ?, ?, ?, 'uploading', ?, ?, ?, 'AES-256-GCM', ?, ?, ?)`
    )
    .bind(
      backupId,
      teacherId,
      fileName,
      envelope.schemaVersion,
      envelope.appCompatibilityVersion,
      triggerType,
      envelope.checksumSha256,
      encoder.encode(envelopeJson).length,
      JSON.stringify(envelope.recordCounts),
      envelope.encryption.kdfSalt,
      envelope.encryption.wrappedDekServer || null,
      nowIso
    )
    .run();

  try {
    const { body, contentType } = buildDriveMultipartBody(
      {
        name: fileName,
        parents: [folderId],
        mimeType: 'application/json',
        description: `Classy Encrypted Backup v${envelope.schemaVersion}`,
        appProperties: {
          classyBackup: '1',
          classyTeacherId: teacherId,
          schemaVersion: envelope.schemaVersion,
          checksumSha256: envelope.checksumSha256,
        },
      },
      envelopeJson
    );

    const uploadRes = await fetch(
      `${urls.driveUploadUrl}/files?uploadType=multipart&fields=id,name,size,createdTime,parents`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': contentType,
        },
        body,
      }
    );

    if (!uploadRes.ok) {
      const errText = await uploadRes.text().catch(() => '');
      const needsReconnect = uploadRes.status === 401;
      throw new DriveDomainError(
        `فشل رفع النسخة الاحتياطية إلى Google Drive (${uploadRes.status}): ${errText.slice(0, 140)}`,
        needsReconnect ? 401 : 502,
        needsReconnect ? 'DRIVE_AUTH_REVOKED' : 'DRIVE_UPLOAD_FAILED',
        needsReconnect
      );
    }

    const uploadedMeta = (await uploadRes.json()) as any;
    const driveFileId = String(uploadedMeta?.id || '');
    if (!driveFileId) {
      throw new DriveDomainError('Google Drive upload returned no file ID', 502, 'DRIVE_UPLOAD_INVALID');
    }

    // Verify file exists in Drive before marking verified & pruning older ones
    const verifyRes = await fetch(
      `${urls.driveApiUrl}/files/${encodeURIComponent(driveFileId)}?fields=id,name,size,trashed`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!verifyRes.ok) {
      throw new DriveDomainError(
        'تعذر التحقق من وجود ملف النسخة بعد الرفع إلى Google Drive.',
        502,
        'DRIVE_VERIFY_FAILED'
      );
    }
    const verifiedFile = (await verifyRes.json()) as any;
    if (!verifiedFile?.id || verifiedFile?.trashed) {
      throw new DriveDomainError('Uploaded Drive file missing or trashed.', 502, 'DRIVE_VERIFY_FAILED');
    }

    const verifiedAt = new Date().toISOString();
    const byteSize = Number(verifiedFile.size || uploadedMeta.size || encoder.encode(envelopeJson).length);

    await db.batch([
      db
        .prepare(
          `UPDATE drive_backup_history
           SET drive_file_id = ?, status = 'verified', byte_size = ?, verified_at = ?, error_message = NULL
           WHERE id = ? AND teacher_id = ?`
        )
        .bind(driveFileId, byteSize, verifiedAt, backupId, teacherId),
      db
        .prepare(
          `UPDATE google_drive_connections
           SET last_backup_at = ?, last_backup_file_id = ?, last_backup_checksum = ?,
               syncs_since_last_backup = 0, last_error = NULL, updated_at = ?
           WHERE teacher_id = ?`
        )
        .bind(verifiedAt, driveFileId, envelope.checksumSha256, verifiedAt, teacherId),
    ]);

    // Retention pruning ONLY AFTER verified upload succeeded (never deletes the newest backup!)
    const retention = Math.max(1, Number(connection.retention_count || env.DEFAULT_BACKUP_RETENTION || 30));
    const verifiedRows = await db
      .prepare(
        `SELECT id, drive_file_id FROM drive_backup_history
         WHERE teacher_id = ? AND status = 'verified' AND drive_file_id IS NOT NULL
         ORDER BY created_at DESC`
      )
      .bind(teacherId)
      .all<{ id: string; drive_file_id: string }>();

    const allVerified = verifiedRows.results || [];
    if (allVerified.length > retention) {
      const toPrune = allVerified.slice(retention);
      for (const oldRow of toPrune) {
        if (!oldRow.drive_file_id || oldRow.drive_file_id === driveFileId) continue;
        try {
          const delRes = await fetch(
            `${urls.driveApiUrl}/files/${encodeURIComponent(oldRow.drive_file_id)}`,
            {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${accessToken}` },
            }
          );
          if (delRes.ok || delRes.status === 404) {
            await db
              .prepare(`UPDATE drive_backup_history SET status = 'pruned' WHERE id = ? AND teacher_id = ?`)
              .bind(oldRow.id, teacherId)
              .run();
          }
        } catch {}
      }
    }

    return {
      success: true,
      backup: {
        id: backupId,
        driveFileId,
        fileName,
        schemaVersion: envelope.schemaVersion,
        appCompatibilityVersion: envelope.appCompatibilityVersion,
        triggerType,
        checksumSha256: envelope.checksumSha256,
        byteSize,
        recordCounts: envelope.recordCounts,
        createdAt: snapshot.createdAt,
        verifiedAt,
        encryptionMode: 'AES-256-GCM',
      },
      generatedRecoveryCode,
    };
  } catch (err: any) {
    const errMsg = String(err?.message || 'Backup upload failed');
    await db.batch([
      db
        .prepare(
          `UPDATE drive_backup_history SET status = 'failed', error_message = ? WHERE id = ? AND teacher_id = ?`
        )
        .bind(errMsg.slice(0, 300), backupId, teacherId),
      db
        .prepare(
          `UPDATE google_drive_connections SET last_error = ?, updated_at = ? WHERE teacher_id = ?`
        )
        .bind(errMsg.slice(0, 300), new Date().toISOString(), teacherId),
    ]);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// 6. List, Preview, Restore & Delete Teacher's Own Drive Backups
// -----------------------------------------------------------------------------
export async function listTeacherDriveBackups(
  env: Env,
  db: D1Database,
  teacherId: string,
  ephemeralAccessToken?: string
) {
  const { accessToken, connection } = await getValidDriveAccessToken(
    env,
    db,
    teacherId,
    ephemeralAccessToken
  );
  const urls = getGoogleUrls(env);
  const folderName = connection.drive_folder_name || env.GOOGLE_DRIVE_FOLDER_NAME || 'Classy Backups';
  const folderId = await ensureClassyBackupsFolder(
    urls.driveApiUrl,
    accessToken,
    connection.drive_folder_id,
    folderName
  );

  const q = `'${folderId}' in parents and trashed = false`;
  const listRes = await fetch(
    `${urls.driveApiUrl}/files?q=${encodeURIComponent(q)}&orderBy=createdTime desc&pageSize=100&fields=files(id,name,size,createdTime,modifiedTime,appProperties)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!listRes.ok) {
    const needsReconnect = listRes.status === 401;
    throw new DriveDomainError(
      `فشل جلب قائمة النسخ الاحتياطية من Google Drive (${listRes.status})`,
      needsReconnect ? 401 : 502,
      needsReconnect ? 'DRIVE_AUTH_REVOKED' : 'DRIVE_LIST_FAILED',
      needsReconnect
    );
  }

  const driveJson = (await listRes.json()) as any;
  const driveFiles: any[] = Array.isArray(driveJson?.files) ? driveJson.files : [];

  const historyRows = await db
    .prepare(
      `SELECT * FROM drive_backup_history WHERE teacher_id = ? AND status = 'verified' ORDER BY created_at DESC LIMIT 100`
    )
    .bind(teacherId)
    .all<BackupHistoryRow>();

  const historyByFileId = new Map<string, BackupHistoryRow>();
  for (const row of historyRows.results || []) {
    if (row.drive_file_id) historyByFileId.set(row.drive_file_id, row);
  }

  const backups = driveFiles
    .filter((f) => {
      // Strictly ensure any tagged file matches this teacher or is a Classy backup in their folder
      const propTid = f?.appProperties?.classyTeacherId;
      if (propTid && propTid !== teacherId) return false;
      return String(f?.name || '').endsWith('.json') || f?.appProperties?.classyBackup === '1';
    })
    .map((f) => {
      const h = historyByFileId.get(String(f.id));
      let recordCounts = null;
      if (h?.record_counts_json) {
        try {
          recordCounts = JSON.parse(h.record_counts_json);
        } catch {}
      }
      return {
        driveFileId: String(f.id),
        fileName: String(f.name || h?.file_name || 'Backup'),
        createdAt: String(h?.created_at || f.createdTime || ''),
        verifiedAt: h?.verified_at || f.modifiedTime || f.createdTime || null,
        byteSize: Number(f.size || h?.byte_size || 0),
        schemaVersion: h?.schema_version || f?.appProperties?.schemaVersion || '1.0',
        appCompatibilityVersion: h?.app_version || '2.1.0',
        triggerType: h?.trigger_type || 'manual',
        checksumSha256: h?.checksum_sha256 || f?.appProperties?.checksumSha256 || null,
        recordCounts,
        encryptionMode: h?.encryption_mode || 'AES-256-GCM',
      };
    });

  return { folderId, folderName, backups };
}

async function downloadDriveBackupEnvelopeForTeacher(
  env: Env,
  db: D1Database,
  teacherId: string,
  driveFileId: string,
  ephemeralAccessToken?: string
): Promise<EncryptedBackupEnvelope> {
  // Check D1 history isolation: if another teacher owns this fileId record, reject 403 immediately
  const foreignRow = await db
    .prepare('SELECT teacher_id FROM drive_backup_history WHERE drive_file_id = ? LIMIT 1')
    .bind(driveFileId)
    .first<{ teacher_id: string }>();
  if (foreignRow && foreignRow.teacher_id !== teacherId) {
    throw new DriveDomainError('لا تملك صلاحية الوصول إلى هذه النسخة الاحتياطية.', 403, 'FORBIDDEN');
  }

  const { accessToken, connection } = await getValidDriveAccessToken(
    env,
    db,
    teacherId,
    ephemeralAccessToken
  );
  const urls = getGoogleUrls(env);

  const metaRes = await fetch(
    `${urls.driveApiUrl}/files/${encodeURIComponent(driveFileId)}?fields=id,name,parents,trashed,appProperties`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (metaRes.status === 404) {
    throw new DriveDomainError('ملف النسخة الاحتياطية غير موجود في Google Drive.', 404, 'BACKUP_NOT_FOUND');
  }
  if (!metaRes.ok) {
    const needsReconnect = metaRes.status === 401;
    throw new DriveDomainError(
      `فشل قراءة بيانات الملف من Google Drive (${metaRes.status})`,
      needsReconnect ? 401 : 502,
      needsReconnect ? 'DRIVE_AUTH_REVOKED' : 'DRIVE_META_FAILED',
      needsReconnect
    );
  }
  const meta = (await metaRes.json()) as any;
  if (meta?.trashed) {
    throw new DriveDomainError('ملف النسخة الاحتياطية محذوف في سلة مهملات Drive.', 404, 'BACKUP_TRASHED');
  }
  if (
    connection.drive_folder_id &&
    Array.isArray(meta?.parents) &&
    !meta.parents.includes(connection.drive_folder_id)
  ) {
    throw new DriveDomainError('الملف المحدد لا ينتمي لمجلد Classy Backups الخاص بك.', 403, 'FORBIDDEN');
  }

  const dlRes = await fetch(
    `${urls.driveApiUrl}/files/${encodeURIComponent(driveFileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!dlRes.ok) {
    throw new DriveDomainError(`فشل تحميل النسخة الاحتياطية (${dlRes.status})`, 502, 'DRIVE_DOWNLOAD_FAILED');
  }
  const rawText = await dlRes.text();
  try {
    return JSON.parse(rawText) as EncryptedBackupEnvelope;
  } catch {
    throw new DriveDomainError('محتوى ملف النسخة الاحتياطية تالف أو غير صالح.', 422, 'INVALID_BACKUP_JSON');
  }
}

export async function previewTeacherDriveBackup(
  env: Env,
  db: D1Database,
  teacherId: string,
  driveFileId: string,
  recoveryKeyOrPassphrase?: string,
  ephemeralAccessToken?: string
) {
  const envelope = await downloadDriveBackupEnvelopeForTeacher(
    env,
    db,
    teacherId,
    driveFileId,
    ephemeralAccessToken
  );
  const snapshot = await decryptAndVerifyEnvelope(env, db, teacherId, envelope, recoveryKeyOrPassphrase);
  const currentSnapshot = await collectTeacherBackupSnapshot(db, teacherId);

  return {
    verified: true,
    driveFileId,
    schemaVersion: snapshot.schemaVersion,
    appCompatibilityVersion: snapshot.appCompatibilityVersion,
    createdAt: snapshot.createdAt,
    checksumSha256: envelope.checksumSha256,
    teacherMeta: snapshot.teacherMeta,
    backupCounts: snapshot.recordCounts,
    currentCloudCounts: currentSnapshot.recordCounts,
    hasConflicts:
      currentSnapshot.recordCounts.students > 0 ||
      currentSnapshot.recordCounts.groups > 0 ||
      currentSnapshot.recordCounts.sessions > 0 ||
      currentSnapshot.recordCounts.payments > 0,
  };
}

export async function restoreFromTeacherDriveBackup(
  env: Env,
  db: D1Database,
  teacherId: string,
  driveFileId: string,
  options: {
    conflictMode: ConflictResolutionMode;
    recoveryKeyOrPassphrase?: string;
    ephemeralAccessToken?: string;
  }
) {
  const mode: ConflictResolutionMode =
    options.conflictMode === 'replace_all' ||
    options.conflictMode === 'merge_prefer_backup' ||
    options.conflictMode === 'merge_prefer_cloud'
      ? options.conflictMode
      : 'merge_prefer_cloud';

  const envelope = await downloadDriveBackupEnvelopeForTeacher(
    env,
    db,
    teacherId,
    driveFileId,
    options.ephemeralAccessToken
  );
  const snapshot = await decryptAndVerifyEnvelope(
    env,
    db,
    teacherId,
    envelope,
    options.recoveryKeyOrPassphrase
  );

  const result = await restoreTeacherBackupAtomically(db, teacherId, snapshot, mode);
  return {
    success: true,
    conflictMode: mode,
    checksumSha256: envelope.checksumSha256,
    backupCreatedAt: snapshot.createdAt,
    restoredCounts: result.restoredCounts,
    serverSeq: result.serverSeq,
    dataPackage: result.dataPackage,
    notificationSettings: snapshot.notificationSettings || null,
    appSettings: snapshot.appSettings || null,
  };
}

export async function deleteTeacherDriveBackup(
  env: Env,
  db: D1Database,
  teacherId: string,
  driveFileId: string,
  ephemeralAccessToken?: string
) {
  const verifiedRows = await db
    .prepare(`SELECT id, drive_file_id FROM drive_backup_history WHERE teacher_id = ? AND status = 'verified'`)
    .bind(teacherId)
    .all<{ id: string; drive_file_id: string }>();

  const ownRows = verifiedRows.results || [];
  if (ownRows.length <= 1 && ownRows.some((r) => r.drive_file_id === driveFileId)) {
    throw new DriveDomainError(
      'لا يمكن حذف آخر نسخة احتياطية سليمة لحماية بياناتك.',
      409,
      'CANNOT_DELETE_LAST_BACKUP'
    );
  }

  const foreignOwner = await db
    .prepare('SELECT teacher_id FROM drive_backup_history WHERE drive_file_id = ? LIMIT 1')
    .bind(driveFileId)
    .first<{ teacher_id: string }>();
  if (foreignOwner && foreignOwner.teacher_id !== teacherId) {
    throw new DriveDomainError('Access denied', 403, 'FORBIDDEN');
  }

  // Delete file in Google Drive when access token is available (best-effort on 404)
  try {
    const { accessToken } = await getValidDriveAccessToken(env, db, teacherId, ephemeralAccessToken);
    const urls = getGoogleUrls(env);
    await fetch(`${urls.driveApiUrl}/files/${encodeURIComponent(driveFileId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    // Allow pruning metadata even if Drive file was already removed manually
  }

  await db
    .prepare(`UPDATE drive_backup_history SET status = 'pruned' WHERE teacher_id = ? AND drive_file_id = ?`)
    .bind(teacherId, driveFileId)
    .run();

  return { success: true, deletedFileId: driveFileId };
}
