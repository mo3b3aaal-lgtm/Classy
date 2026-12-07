// =============================================================================
// Classy Clean Synchronization & Auth Engine — Cloudflare Workers + D1
// Multi-isolate safe (D1 CAS on sync_meta), targeted entity lookups,
// server revisioning + domain invariants, cursor epochs, structured opResults.
// =============================================================================

import {
  AuthDomainError,
  BackupRecordCounts,
  ConflictResolutionMode,
  D1Database,
  D1PreparedStatement,
  DatabaseUnavailableError,
  IncomingSyncOperation,
  SyncDeltaRecord,
  SyncDomainError,
  SyncOpResult,
  TeacherBackupSnapshot,
  TeacherRow,
} from './types';
import {
  hashPasswordPbkdf2,
  randomHex,
  sha256Hex,
  timingSafeEqualStrings,
  verifyPasswordHash,
} from './crypto';

const ACCESS_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const REFRESH_TOKEN_TTL_MS = 180 * 24 * 60 * 60 * 1000; // 180 days
const MAX_CAS_RETRIES = 6;

// Password-recovery PIN hardening (see resetTeacherPassword / setRecoveryPin)
const RECOVERY_PIN_MIN_LENGTH = 6;
const RECOVERY_PIN_MAX_ATTEMPTS = 5;
const RECOVERY_PIN_LOCK_MS = 15 * 60 * 1000; // 15 minutes
const RECOVERY_PIN_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000; // 180 days without a login
const RECOVERY_PIN_STATE_PREFIX = 'recovery_pin_state:';
const RECOVERY_PIN_BLOCKLIST = new Set([
  '123456',
  '1234567',
  '12345678',
  '123456789',
  '000000',
  '111111',
  '121212',
  '123123',
  '123321',
  '654321',
  '112233',
  '666666',
  '888888',
  '999999',
]);

export const ENTITY_CONFIG = [
  { entityType: 'student', field: 'students', table: 'students' },
  { entityType: 'group', field: 'groups', table: 'groups' },
  { entityType: 'enrollment', field: 'enrollments', table: 'enrollments' },
  { entityType: 'privateLesson', field: 'privateLessons', table: 'private_lessons' },
  { entityType: 'session', field: 'sessions', table: 'sessions' },
  { entityType: 'attendance', field: 'attendance', table: 'attendance' },
  { entityType: 'payment', field: 'payments', table: 'payments' },
  { entityType: 'creditLog', field: 'creditLogs', table: 'credit_logs' },
  { entityType: 'behaviorLog', field: 'behaviorLogs', table: 'behavior_logs' },
  { entityType: 'studentReminder', field: 'studentReminders', table: 'student_reminders' },
  { entityType: 'homeworkTest', field: 'homeworkTests', table: 'homework_tests' },
  { entityType: 'homeworkAssignment', field: 'homeworkAssignments', table: 'homework_assignments' },
  { entityType: 'homeworkQuestionResult', field: 'homeworkQuestionResults', table: 'homework_question_results' },
  { entityType: 'monthlyInvoice', field: 'monthlyInvoices', table: 'monthly_invoices' },
] as const;

const ENTITY_MAP = new Map<string, (typeof ENTITY_CONFIG)[number]>(
  ENTITY_CONFIG.map((c) => [c.entityType, c])
);

const SUPPORTED_ENTITY_TYPES = new Set<string>([
  ...ENTITY_CONFIG.map((c) => c.entityType),
  'teacherProfile',
  'systemReset',
]);

function parseSafeTime(str?: string | null): number {
  if (!str || typeof str !== 'string') return 0;
  const ms = new Date(str).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function classifyDbError(err: unknown, context: string): never {
  if (
    err instanceof DatabaseUnavailableError ||
    err instanceof AuthDomainError ||
    err instanceof SyncDomainError
  ) {
    throw err;
  }
  const msg = String((err as any)?.message || err || 'D1 error');
  console.error(`[D1] ${context} failed: ${msg.slice(0, 160)}`);
  throw new DatabaseUnavailableError(
    'تعذر تأكيد العملية في قاعدة البيانات السحابية D1، تم تأمين بياناتك محلياً وسيُعاد المحاولة تلقائياً.',
    msg.slice(0, 80)
  );
}

function sanitizeJsonValue<T>(val: T): T {
  if (val === undefined) return null as unknown as T;
  return JSON.parse(JSON.stringify(val));
}

export function stripSensitiveFieldsFromRecord(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(stripSensitiveFieldsFromRecord);
  const forbiddenKeys = new Set([
    'password',
    'password_hash',
    'passwordHash',
    'offlinePasswordHash',
    'authToken',
    'auth_token',
    'refreshToken',
    'refresh_token',
    'encrypted_refresh_token',
    'recoveryPin',
    'recovery_pin',
    'securityAnswer',
    'active_tokens',
    'active_refresh_token_hashes',
  ]);
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (forbiddenKeys.has(k)) continue;
    clean[k] = v && typeof v === 'object' ? stripSensitiveFieldsFromRecord(v) : v;
  }
  return clean;
}

// Same-isolate micro-serialization queue (paired with D1 CAS for cross-isolate safety)
const teacherLocks = new Map<string, Promise<void>>();

async function withTeacherLock<T>(teacherId: string, fn: () => Promise<T>): Promise<T> {
  const prev = teacherLocks.get(teacherId) || Promise.resolve();
  let release!: () => void;
  const cur = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => cur, () => cur);
  teacherLocks.set(teacherId, chained);
  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (teacherLocks.get(teacherId) === chained) {
      teacherLocks.delete(teacherId);
    }
  }
}

// -----------------------------------------------------------------------------
// Health Probe
// -----------------------------------------------------------------------------
export async function probeD1Health(db: D1Database): Promise<{
  connected: boolean;
  latencyMs: number;
  errorCode?: string;
}> {
  const start = Date.now();
  try {
    await db.prepare('SELECT 1 AS ok').first();
    return { connected: true, latencyMs: Date.now() - start };
  } catch (err: any) {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      errorCode: String(err?.message || 'D1_PROBE_FAILED').slice(0, 80),
    };
  }
}

// -----------------------------------------------------------------------------
// Authentication & Session Persistence
// -----------------------------------------------------------------------------
async function createAuthSession(
  db: D1Database,
  teacherId: string,
  extraStatements: D1PreparedStatement[] = []
): Promise<{ token: string; refreshToken: string }> {
  const token = randomHex(32);
  const refreshToken = randomHex(32);
  const [tokenHash, refreshHash] = await Promise.all([
    sha256Hex(token),
    sha256Hex(refreshToken),
  ]);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + ACCESS_TOKEN_TTL_MS).toISOString();
  const refreshExpiresAt = new Date(nowMs + REFRESH_TOKEN_TTL_MS).toISOString();

  await db.batch([
    ...extraStatements,
    db
      .prepare(
        `INSERT INTO auth_sessions (
          token_hash, refresh_token_hash, teacher_id, expires_at, refresh_expires_at, revoked_at, created_at, last_used_at
        ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`
      )
      .bind(tokenHash, refreshHash, teacherId, expiresAt, refreshExpiresAt, nowIso, nowIso),
    db
      .prepare(`UPDATE teachers SET last_login_at = ?, updated_at = ? WHERE id = ?`)
      .bind(nowIso, nowIso, teacherId),
  ]);

  return { token, refreshToken };
}

export async function authenticateTeacher(
  db: D1Database,
  identifierOrParams: string | { identifier?: string; email?: string; phone?: string; password?: string },
  explicitPassword?: string
): Promise<{ user: TeacherRow; token: string; refreshToken: string }> {
  let clean = '';
  let password = explicitPassword;

  if (typeof identifierOrParams === 'object' && identifierOrParams !== null) {
    clean = (identifierOrParams.identifier || identifierOrParams.email || identifierOrParams.phone || '').trim();
    if (!password) password = identifierOrParams.password;
  } else if (typeof identifierOrParams === 'string') {
    clean = identifierOrParams.trim();
  }

  if (!clean) {
    throw new AuthDomainError(
      'يرجى إدخال البريد الإلكتروني أو رقم الهاتف أو اسم المستخدم',
      400,
      'MISSING_IDENTIFIER'
    );
  }

  let teacher: TeacherRow | null = null;
  try {
    const cleanLower = clean.toLowerCase();
    teacher = await db
      .prepare(
        `SELECT * FROM teachers
         WHERE id = ? OR LOWER(email) = ? OR phone = ? OR name = ?
         LIMIT 1`
      )
      .bind(clean, cleanLower, clean, clean)
      .first<TeacherRow>();
  } catch (err) {
    classifyDbError(err, 'authenticateTeacher.lookup');
  }

  if (!teacher) {
    throw new AuthDomainError(
      'لم يتم العثور على حساب مسجل بهذا البريد الإلكتروني أو الهاتف في السيرفر السحابي',
      401,
      'USER_NOT_FOUND'
    );
  }

  const pwdCheck = await verifyPasswordHash(password || '', teacher.password_hash);
  if (pwdCheck.hasPasswordSet && !pwdCheck.valid) {
    throw new AuthDomainError(
      'كلمة المرور غير صحيحة، يرجى التأكد والمحاولة مجدداً',
      401,
      'INVALID_CREDENTIALS'
    );
  }

  const extra: D1PreparedStatement[] = [];
  if (pwdCheck.needsRehash && password) {
    const rehashed = await hashPasswordPbkdf2(password);
    extra.push(db.prepare('UPDATE teachers SET password_hash = ? WHERE id = ?').bind(rehashed, teacher.id));
  }

  // A successful password login also maintains the recovery PIN: the old shared
  // default is cleared, and a real PIN's age clock restarts while the account is in use.
  const storedRecoveryPin = (teacher.recovery_pin || '').trim();
  if (storedRecoveryPin) {
    if (!isRecoveryPinHashed(storedRecoveryPin) && isGuessableRecoveryPin(storedRecoveryPin)) {
      extra.push(db.prepare('UPDATE teachers SET recovery_pin = ? WHERE id = ?').bind('', teacher.id));
    } else {
      extra.push(
        recoveryPinStateStatement(db, teacher.id, {
          failedAttempts: 0,
          lockedUntil: null,
          pinSetAt: new Date().toISOString(),
        })
      );
    }
  }

  try {
    const { token, refreshToken } = await createAuthSession(db, teacher.id, extra);
    const updated = await db
      .prepare('SELECT * FROM teachers WHERE id = ?')
      .bind(teacher.id)
      .first<TeacherRow>();
    return { user: updated || teacher, token, refreshToken };
  } catch (err) {
    classifyDbError(err, 'authenticateTeacher.session');
  }
}

export async function registerTeacher(
  db: D1Database,
  account: {
    id?: string;
    name?: string;
    email: string;
    phone?: string;
    subject?: string;
    centerOrSchool?: string;
    password?: string;
    recoveryPin?: string;
  }
): Promise<{ user: TeacherRow; token: string; refreshToken: string }> {
  const cleanEmail = (account.email || '').trim().toLowerCase();
  const cleanPhone = (account.phone || '').trim();
  const nowIso = new Date().toISOString();

  try {
    if (cleanEmail) {
      const existing = await db
        .prepare('SELECT * FROM teachers WHERE LOWER(email) = ? LIMIT 1')
        .bind(cleanEmail)
        .first<TeacherRow>();

      if (existing) {
        const pwdCheck = await verifyPasswordHash(account.password || '', existing.password_hash);
        if (pwdCheck.hasPasswordSet && !pwdCheck.valid) {
          throw new AuthDomainError(
            'البريد الإلكتروني مسجل بالفعل بحساب آخر بكلمة مرور مختلفة.',
            409,
            'EMAIL_ALREADY_REGISTERED'
          );
        }
        const extra: D1PreparedStatement[] = [];
        if (pwdCheck.needsRehash && account.password) {
          const rehashed = await hashPasswordPbkdf2(account.password);
          extra.push(db.prepare('UPDATE teachers SET password_hash = ? WHERE id = ?').bind(rehashed, existing.id));
        }
        const { token, refreshToken } = await createAuthSession(db, existing.id, extra);
        return { user: existing, token, refreshToken };
      }
    }

    const teacherId = (account.id || `acc_${Date.now()}_${randomHex(4)}`).replace(/[\/\s]/g, '_');
    const pwdHash = account.password ? await hashPasswordPbkdf2(account.password) : '';
    // No account ever gets the shared default PIN. A missing PIN simply leaves
    // password recovery off until the owner sets one while signed in.
    const rawRecoveryPin = (account.recoveryPin || '').trim();
    const recoveryPinHash = rawRecoveryPin ? await hashPasswordPbkdf2(assertUsableRecoveryPin(rawRecoveryPin)) : '';
    const newTeacher: TeacherRow = {
      id: teacherId,
      email: cleanEmail || `${teacherId}@teachermanager.local`,
      name: (account.name || 'معلم').trim() || 'معلم',
      phone: cleanPhone,
      subject: account.subject || 'عام',
      center_or_school: account.centerOrSchool || '',
      password_hash: pwdHash,
      recovery_pin: recoveryPinHash,
      created_at: nowIso,
      updated_at: nowIso,
      last_login_at: nowIso,
    };

    const insertTeacher = db
      .prepare(
        `INSERT INTO teachers (
          id, email, name, phone, subject, center_or_school, password_hash, recovery_pin, created_at, updated_at, last_login_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        newTeacher.id,
        newTeacher.email,
        newTeacher.name,
        newTeacher.phone,
        newTeacher.subject,
        newTeacher.center_or_school,
        newTeacher.password_hash,
        newTeacher.recovery_pin,
        newTeacher.created_at,
        newTeacher.updated_at,
        newTeacher.last_login_at
      );

    const initMeta = db
      .prepare(
        `INSERT OR IGNORE INTO sync_meta (teacher_id, server_seq, earliest_valid_seq, cursor_epoch, reset_all_before, teacher_profile_json, version, updated_at)
         VALUES (?, 0, 0, 1, NULL, NULL, '2.0', ?)`
      )
      .bind(newTeacher.id, nowIso);

    const { token, refreshToken } = await createAuthSession(db, newTeacher.id, [insertTeacher, initMeta]);
    return { user: newTeacher, token, refreshToken };
  } catch (err) {
    classifyDbError(err, 'registerTeacher');
  }
}

export async function refreshTeacherSession(
  db: D1Database,
  refreshToken: string
): Promise<{ user: TeacherRow; token: string; refreshToken: string } | null> {
  const cleanRt = (refreshToken || '').trim();
  if (cleanRt.length < 16) return null;

  try {
    const rtHash = await sha256Hex(cleanRt);
    const nowIso = new Date().toISOString();
    const row = await db
      .prepare(
        `SELECT s.token_hash, s.teacher_id, s.refresh_expires_at, s.revoked_at
         FROM auth_sessions s
         WHERE s.refresh_token_hash = ? AND s.revoked_at IS NULL AND s.refresh_expires_at > ?
         LIMIT 1`
      )
      .bind(rtHash, nowIso)
      .first<{ token_hash: string; teacher_id: string }>();

    if (!row) return null;

    const teacher = await db
      .prepare('SELECT * FROM teachers WHERE id = ? LIMIT 1')
      .bind(row.teacher_id)
      .first<TeacherRow>();
    if (!teacher) return null;

    const revokeOld = db
      .prepare('UPDATE auth_sessions SET revoked_at = ? WHERE token_hash = ?')
      .bind(nowIso, row.token_hash);

    const { token, refreshToken: nextRefreshToken } = await createAuthSession(db, teacher.id, [revokeOld]);
    return { user: teacher, token, refreshToken: nextRefreshToken };
  } catch (err) {
    classifyDbError(err, 'refreshTeacherSession');
  }
}

export async function revokeTeacherSessionByToken(
  db: D1Database,
  token: string,
  teacherId: string
): Promise<void> {
  const clean = (token || '').trim();
  if (!clean) return;
  try {
    const tokenHash = await sha256Hex(clean);
    await db
      .prepare('UPDATE auth_sessions SET revoked_at = ? WHERE token_hash = ? AND teacher_id = ?')
      .bind(new Date().toISOString(), tokenHash, teacherId)
      .run();
  } catch (err) {
    classifyDbError(err, 'revokeTeacherSessionByToken');
  }
}

// -----------------------------------------------------------------------------
// Password-Recovery PIN: hashing, attempt limiting, lockout and age
// -----------------------------------------------------------------------------
interface RecoveryPinState {
  failedAttempts: number;
  lockedUntil: string | null;
  pinSetAt: string | null;
}

function isRecoveryPinHashed(stored: string): boolean {
  return (stored || '').trim().startsWith('pbkdf2v1:');
}

function isGuessableRecoveryPin(pin: string): boolean {
  const clean = (pin || '').trim();
  if (!clean) return true;
  return RECOVERY_PIN_BLOCKLIST.has(clean) || /^(\d)\1+$/.test(clean);
}

function assertUsableRecoveryPin(rawPin?: string | null): string {
  const pin = String(rawPin || '').trim();
  if (!/^\d{6,12}$/.test(pin)) {
    throw new AuthDomainError(
      `كود الاسترداد يجب أن يتكون من ${RECOVERY_PIN_MIN_LENGTH} إلى 12 رقماً.`,
      400,
      'WEAK_RECOVERY_PIN'
    );
  }
  if (isGuessableRecoveryPin(pin)) {
    throw new AuthDomainError(
      'كود الاسترداد هذا شائع وسهل التخمين، يرجى اختيار كود آخر.',
      400,
      'WEAK_RECOVERY_PIN'
    );
  }
  return pin;
}

async function readRecoveryPinState(db: D1Database, teacherId: string): Promise<RecoveryPinState> {
  try {
    const row = await db
      .prepare('SELECT value FROM app_metadata WHERE key = ? LIMIT 1')
      .bind(`${RECOVERY_PIN_STATE_PREFIX}${teacherId}`)
      .first<{ value: string }>();
    if (!row || !row.value) return { failedAttempts: 0, lockedUntil: null, pinSetAt: null };
    const parsed = JSON.parse(row.value) as Partial<RecoveryPinState>;
    return {
      failedAttempts: Number(parsed.failedAttempts) || 0,
      lockedUntil: typeof parsed.lockedUntil === 'string' ? parsed.lockedUntil : null,
      pinSetAt: typeof parsed.pinSetAt === 'string' ? parsed.pinSetAt : null,
    };
  } catch (err) {
    classifyDbError(err, 'readRecoveryPinState');
  }
}

function recoveryPinStateStatement(
  db: D1Database,
  teacherId: string,
  state: RecoveryPinState
): D1PreparedStatement {
  const nowIso = new Date().toISOString();
  return db
    .prepare(
      `INSERT INTO app_metadata (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .bind(`${RECOVERY_PIN_STATE_PREFIX}${teacherId}`, JSON.stringify(state), nowIso);
}

async function verifyRecoveryPin(
  provided: string,
  storedPin: string
): Promise<{ valid: boolean; needsRehash: boolean }> {
  const cleanStored = (storedPin || '').trim();
  if (isRecoveryPinHashed(cleanStored)) {
    const result = await verifyPasswordHash(provided, cleanStored);
    return { valid: result.valid, needsRehash: result.needsRehash };
  }
  // Legacy plaintext PIN written before this fix: compare, then upgrade to a hash.
  return { valid: timingSafeEqualStrings(provided, cleanStored), needsRehash: true };
}

export async function resetTeacherPassword(
  db: D1Database,
  identifier: string,
  newPassword: string,
  recoveryPin?: string
): Promise<{ success: boolean; message: string }> {
  const rawIdentifier = (identifier || '').trim();
  const clean = rawIdentifier.toLowerCase();
  if (!clean) {
    throw new AuthDomainError('يرجى إدخال البريد الإلكتروني أو رقم الهاتف', 400, 'MISSING_IDENTIFIER');
  }
  if (!newPassword || String(newPassword).length < 4) {
    throw new AuthDomainError('كلمة المرور الجديدة يجب ألا تقل عن 4 أحرف', 400, 'WEAK_PASSWORD');
  }
  const providedPin = (recoveryPin || '').trim();
  if (!providedPin) {
    throw new AuthDomainError('كود الاسترداد السري (PIN) مطلوب.', 400, 'MISSING_RECOVERY_PIN');
  }

  let teacher: TeacherRow | null = null;
  try {
    teacher = await db
      .prepare('SELECT * FROM teachers WHERE LOWER(email) = ? OR phone = ? LIMIT 1')
      .bind(clean, rawIdentifier)
      .first<TeacherRow>();
  } catch (err) {
    classifyDbError(err, 'resetTeacherPassword.lookup');
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // Unknown account, disabled recovery and a wrong PIN all answer identically, so the
  // endpoint cannot be used to find out which phone numbers have accounts.
  const invalidPin = () =>
    new AuthDomainError('كود الاسترداد السري (PIN) غير صحيح.', 403, 'INVALID_RECOVERY_PIN');

  if (!teacher) {
    throw invalidPin();
  }

  const pinState = await readRecoveryPinState(db, teacher.id);
  const lockedUntil = (pinState.lockedUntil || '').trim();
  if (lockedUntil && lockedUntil > nowIso) {
    const minutesLeft = Math.max(1, Math.ceil((new Date(lockedUntil).getTime() - nowMs) / 60000));
    throw new AuthDomainError(
      `تم إيقاف محاولات الاسترداد مؤقتاً بعد ${RECOVERY_PIN_MAX_ATTEMPTS} محاولات خاطئة. حاول مجدداً بعد ${minutesLeft} دقيقة.`,
      429,
      'RECOVERY_LOCKED'
    );
  }

  const storedPin = (teacher.recovery_pin || '').trim();
  // No PIN set, or still the old shared default ("123456"): password recovery stays off.
  if (!storedPin || (!isRecoveryPinHashed(storedPin) && isGuessableRecoveryPin(storedPin))) {
    throw invalidPin();
  }

  if (pinState.pinSetAt && nowMs - new Date(pinState.pinSetAt).getTime() > RECOVERY_PIN_MAX_AGE_MS) {
    throw new AuthDomainError(
      'انتهت صلاحية كود الاسترداد بعد فترة طويلة بدون تسجيل دخول. سجّل الدخول بكلمة المرور ثم عيّن كود استرداد جديداً.',
      403,
      'RECOVERY_PIN_EXPIRED'
    );
  }

  const pinCheck = await verifyRecoveryPin(providedPin, storedPin);
  if (!pinCheck.valid) {
    const attempts = pinState.failedAttempts + 1;
    const lockUntil =
      attempts >= RECOVERY_PIN_MAX_ATTEMPTS ? new Date(nowMs + RECOVERY_PIN_LOCK_MS).toISOString() : null;
    try {
      await recoveryPinStateStatement(db, teacher.id, {
        failedAttempts: lockUntil ? 0 : attempts,
        lockedUntil: lockUntil,
        pinSetAt: pinState.pinSetAt,
      }).run();
    } catch (err) {
      classifyDbError(err, 'resetTeacherPassword.attempts');
    }
    if (lockUntil) {
      throw new AuthDomainError(
        `تم إيقاف محاولات الاسترداد مؤقتاً بعد ${RECOVERY_PIN_MAX_ATTEMPTS} محاولات خاطئة. حاول مجدداً بعد 15 دقيقة.`,
        429,
        'RECOVERY_LOCKED'
      );
    }
    throw invalidPin();
  }

  const newHash = await hashPasswordPbkdf2(newPassword);
  const nextStoredPin = pinCheck.needsRehash ? await hashPasswordPbkdf2(providedPin) : storedPin;

  try {
    await db.batch([
      db
        .prepare('UPDATE teachers SET password_hash = ?, recovery_pin = ?, updated_at = ? WHERE id = ?')
        .bind(newHash, nextStoredPin, nowIso, teacher.id),
      db
        .prepare('UPDATE auth_sessions SET revoked_at = ? WHERE teacher_id = ? AND revoked_at IS NULL')
        .bind(nowIso, teacher.id),
      recoveryPinStateStatement(db, teacher.id, {
        failedAttempts: 0,
        lockedUntil: null,
        pinSetAt: pinState.pinSetAt || nowIso,
      }),
    ]);
  } catch (err) {
    classifyDbError(err, 'resetTeacherPassword.update');
  }

  return {
    success: true,
    message: 'تم تحديث كلمة المرور بنجاح في السيرفر السحابي وتجديد جلسة الأمان.',
  };
}

export async function setRecoveryPin(
  db: D1Database,
  teacherId: string,
  currentPassword: string,
  newRecoveryPin: string
): Promise<{ success: boolean; message: string }> {
  const pin = assertUsableRecoveryPin(newRecoveryPin);

  let teacher: TeacherRow | null = null;
  try {
    teacher = await db
      .prepare('SELECT * FROM teachers WHERE id = ? LIMIT 1')
      .bind(teacherId)
      .first<TeacherRow>();
  } catch (err) {
    classifyDbError(err, 'setRecoveryPin.lookup');
  }
  if (!teacher) {
    throw new AuthDomainError('لم يتم العثور على الحساب.', 404, 'USER_NOT_FOUND');
  }

  const pwdCheck = await verifyPasswordHash(currentPassword || '', teacher.password_hash);
  if (!pwdCheck.hasPasswordSet || !pwdCheck.valid) {
    throw new AuthDomainError('كلمة المرور الحالية غير صحيحة.', 403, 'INVALID_CREDENTIALS');
  }

  const pinHash = await hashPasswordPbkdf2(pin);
  const nowIso = new Date().toISOString();

  try {
    await db.batch([
      db
        .prepare('UPDATE teachers SET recovery_pin = ?, updated_at = ? WHERE id = ?')
        .bind(pinHash, nowIso, teacher.id),
      recoveryPinStateStatement(db, teacher.id, {
        failedAttempts: 0,
        lockedUntil: null,
        pinSetAt: nowIso,
      }),
    ]);
  } catch (err) {
    classifyDbError(err, 'setRecoveryPin.update');
  }

  return { success: true, message: 'تم حفظ كود الاسترداد الجديد.' };
}

export async function getTeacherByToken(db: D1Database, token: string): Promise<TeacherRow | null> {
  const cleanToken = (token || '').trim();
  if (!cleanToken) return null;

  try {
    const tokenHash = await sha256Hex(cleanToken);
    const nowIso = new Date().toISOString();
    const teacher = await db
      .prepare(
        `SELECT t.* FROM auth_sessions s
         JOIN teachers t ON t.id = s.teacher_id
         WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?
         LIMIT 1`
      )
      .bind(tokenHash, nowIso)
      .first<TeacherRow>();
    return teacher || null;
  } catch (err) {
    classifyDbError(err, 'getTeacherByToken');
  }
}

// -----------------------------------------------------------------------------
// Sync Metadata, Cursor Epochs & Log Row Mapping
// -----------------------------------------------------------------------------
interface SyncLogRow {
  teacher_id: string;
  entity_type: string;
  entity_id: string;
  server_seq: number;
  revision: number;
  deleted: number;
  deleted_at: string | null;
  client_updated_at: string;
  updated_at: string;
  data_json: string | null;
}

interface SyncMetaState {
  serverSeq: number;
  earliestValidSeq: number;
  cursorEpoch: number;
  resetAllBefore: string | null;
  teacherProfile: Record<string, any> | null;
  version: string;
  updatedAt: string;
}

export async function getOrInitSyncMeta(db: D1Database, teacherId: string): Promise<SyncMetaState> {
  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT OR IGNORE INTO sync_meta (teacher_id, server_seq, earliest_valid_seq, cursor_epoch, reset_all_before, teacher_profile_json, version, updated_at)
       VALUES (?, 0, 0, 1, NULL, NULL, '2.0', ?)`
    )
    .bind(teacherId, nowIso)
    .run();

  const row = await db
    .prepare('SELECT * FROM sync_meta WHERE teacher_id = ? LIMIT 1')
    .bind(teacherId)
    .first<{
      teacher_id: string;
      server_seq: number;
      earliest_valid_seq: number;
      cursor_epoch: number;
      reset_all_before: string | null;
      teacher_profile_json: string | null;
      version: string;
      updated_at: string;
    }>();

  let teacherProfile: Record<string, any> | null = null;
  if (row?.teacher_profile_json) {
    try {
      teacherProfile = JSON.parse(row.teacher_profile_json);
    } catch {}
  }

  return {
    serverSeq: Number(row?.server_seq || 0),
    earliestValidSeq: Number(row?.earliest_valid_seq || 0),
    cursorEpoch: Number(row?.cursor_epoch || 1),
    resetAllBefore: row?.reset_all_before ?? null,
    teacherProfile,
    version: row?.version || '2.0',
    updatedAt: row?.updated_at || nowIso,
  };
}

function rowToDeltaRecord(r: SyncLogRow): SyncDeltaRecord {
  let data: any = null;
  if (!r.deleted && r.data_json) {
    try {
      data = JSON.parse(r.data_json);
    } catch {}
  }
  return {
    entityType: r.entity_type,
    entityId: r.entity_id,
    deleted: Boolean(r.deleted),
    deletedAt: r.deleted_at ?? null,
    clientUpdatedAt: r.client_updated_at,
    updatedAt: r.updated_at,
    serverSeq: Number(r.server_seq || 0),
    revision: Number(r.revision || 1),
    data,
  };
}

function assertValidCursor(
  meta: SyncMetaState,
  sinceSeq: number,
  cursorEpoch?: number
): number {
  if (!Number.isFinite(sinceSeq) || sinceSeq < 0 || sinceSeq > meta.serverSeq) {
    throw new SyncDomainError(
      'مؤشر المزامنة (cursor) غير صالح أو خارج النطاق؛ يرجى إعادة المزامنة الكاملة.',
      409,
      'CURSOR_INVALID',
      {
        cursorResetRequired: true,
        currentEpoch: meta.cursorEpoch,
        headServerSeq: meta.serverSeq,
        earliestValidSeq: meta.earliestValidSeq,
      }
    );
  }
  if (
    cursorEpoch !== undefined &&
    Number.isFinite(cursorEpoch) &&
    cursorEpoch > 0 &&
    cursorEpoch !== meta.cursorEpoch
  ) {
    throw new SyncDomainError(
      'تغيّر عهد قاعدة البيانات السحابية (cursor epoch)؛ يرجى المزامنة الكاملة.',
      409,
      'CURSOR_INVALID',
      {
        cursorResetRequired: true,
        currentEpoch: meta.cursorEpoch,
        headServerSeq: meta.serverSeq,
        earliestValidSeq: meta.earliestValidSeq,
      }
    );
  }
  if (sinceSeq > 0 && sinceSeq < meta.earliestValidSeq) {
    throw new SyncDomainError(
      'مؤشر المزامنة المحلي أقدم من نقطة الصيانة السحابية؛ يرجى المزامنة الكاملة.',
      409,
      'CURSOR_INVALID',
      {
        cursorResetRequired: true,
        currentEpoch: meta.cursorEpoch,
        headServerSeq: meta.serverSeq,
        earliestValidSeq: meta.earliestValidSeq,
      }
    );
  }
  return Math.floor(sinceSeq);
}

// -----------------------------------------------------------------------------
// Validation & Domain Invariants
// -----------------------------------------------------------------------------
const VALID_STUDENT_STATUSES = new Set(['active', 'inactive', 'archived', 'suspended']);
const VALID_SESSION_STATUSES = new Set(['scheduled', 'completed', 'cancelled']);

function validateDomainOperation(
  entityType: string,
  opType: string,
  entityId: string,
  payload: any
): string | null {
  if (!entityId || typeof entityId !== 'string' || entityId.length > 160) {
    return 'Invalid entityId';
  }
  if (opType === 'delete' || opType === 'reset' || opType === 'profile') {
    return null;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return 'Upsert payload must be a JSON object';
  }

  switch (entityType) {
    case 'student': {
      const name = String(payload.name || '').trim();
      if (!name) return 'Student name is required';
      if (payload.status && !VALID_STUDENT_STATUSES.has(String(payload.status))) {
        return `Invalid student status: ${payload.status}`;
      }
      return null;
    }
    case 'group': {
      const name = String(payload.name || '').trim();
      if (!name) return 'Group name is required';
      if (payload.type && payload.type !== 'group' && payload.type !== 'private') {
        return `Invalid group type: ${payload.type}`;
      }
      return null;
    }
    case 'enrollment': {
      if (!payload.studentId) {
        return 'Enrollment requires studentId';
      }
      const svc = String(payload.serviceType || 'group');
      if (svc !== 'group' && svc !== 'private') {
        return `Invalid enrollment serviceType: ${svc}`;
      }
      if (svc === 'group' && !payload.groupId) {
        return 'Enrollment requires both studentId and groupId';
      }
      // Enforce private vs group separation: private lessons never belong to synthetic groups
      if (String(payload.groupId || '').startsWith('private_synthetic_') || String(payload.id || '').startsWith('private_synthetic_')) {
        return 'Private lessons cannot create synthetic group enrollments';
      }
      return null;
    }
    case 'privateLesson': {
      if (!payload.studentId || !payload.subject) {
        return 'Private lesson requires studentId and subject';
      }
      return null;
    }
    case 'session': {
      if (!payload.date) return 'Session date is required';
      if (payload.status && !VALID_SESSION_STATUSES.has(String(payload.status))) {
        return `Invalid session status: ${payload.status}`;
      }
      return null;
    }
    case 'attendance': {
      if (!payload.sessionId || !payload.studentId) {
        return 'Attendance requires sessionId and studentId';
      }
      return null;
    }
    case 'payment': {
      if (!payload.studentId) return 'Payment requires studentId';
      const amt = Number(payload.amount);
      if (!Number.isFinite(amt) || amt < 0) {
        return 'Payment amount must be a valid non-negative number';
      }
      return null;
    }
    case 'studentReminder': {
      if (!payload.studentId) return 'Student reminder requires studentId';
      if (!String(payload.title || '').trim()) return 'Student reminder title is required';
      const mode = String(payload.scheduleMode || 'fixed');
      if (mode !== 'fixed' && mode !== 'next_lesson') {
        return `Invalid reminder scheduleMode: ${mode}`;
      }
      if (mode === 'fixed' && !payload.targetDate) {
        return 'Fixed reminder requires targetDate';
      }
      if (payload.status && payload.status !== 'pending' && payload.status !== 'completed') {
        return `Invalid reminder status: ${payload.status}`;
      }
      return null;
    }
    default:
      return null;
  }
}

// -----------------------------------------------------------------------------
// Normalized Domain Row Statement Builders (1:1 SQL + Revision + Unified Change Log)
// -----------------------------------------------------------------------------
function buildDomainUpsertStatement(
  db: D1Database,
  teacherId: string,
  entityType: string,
  entityId: string,
  data: any,
  clientTs: string,
  nowIso: string,
  serverSeq: number,
  revision: number
): D1PreparedStatement | null {
  const payloadWithMeta = { ...data, revision, updatedAt: data?.updatedAt || clientTs || nowIso };
  const json = JSON.stringify(payloadWithMeta);
  const createdAt = String(data?.createdAt || data?.joinedAt || data?.recordedAt || clientTs || nowIso);
  const updatedAt = String(data?.updatedAt || clientTs || nowIso);

  switch (entityType) {
    case 'student': {
      const status = VALID_STUDENT_STATUSES.has(String(data?.status || 'active'))
        ? String(data?.status || 'active')
        : 'active';
      return db
        .prepare(
          `INSERT INTO students (teacher_id, id, name, status, grade_level, phone, parent_phone, profile_photo_file_id, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             name=excluded.name, status=excluded.status, grade_level=excluded.grade_level,
             phone=excluded.phone, parent_phone=excluded.parent_phone,
             profile_photo_file_id=COALESCE(excluded.profile_photo_file_id, students.profile_photo_file_id),
             revision=excluded.revision, updated_at=excluded.updated_at,
             deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.name || ''),
          status,
          data?.gradeLevel || null,
          data?.phone || null,
          data?.parentPhone || null,
          data?.profilePhotoFileId || null,
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    }
    case 'group':
      return db
        .prepare(
          `INSERT INTO groups (teacher_id, id, name, subject, type, billing_type, default_price, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             name=excluded.name, subject=excluded.subject, type=excluded.type,
             billing_type=excluded.billing_type, default_price=excluded.default_price,
             revision=excluded.revision, updated_at=excluded.updated_at,
             deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.name || ''),
          data?.subject || null,
          data?.type === 'private' ? 'private' : 'group',
          String(data?.billingType || data?.billingMode || 'monthly'),
          Number(data?.defaultPrice || 0),
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    case 'enrollment':
      return db
        .prepare(
          `INSERT INTO enrollments (teacher_id, id, student_id, group_id, service_type, billing_type, status, custom_price, joined_at, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             student_id=excluded.student_id, group_id=excluded.group_id, service_type=excluded.service_type,
             billing_type=excluded.billing_type, status=excluded.status, custom_price=excluded.custom_price,
             joined_at=excluded.joined_at, revision=excluded.revision, updated_at=excluded.updated_at,
             deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.studentId || ''),
          String(data?.groupId || ''),
          data?.serviceType === 'private' ? 'private' : 'group',
          String(data?.billingType || data?.billingMode || 'monthly'),
          String(data?.status || 'active'),
          Number(data?.customPrice || 0),
          String(data?.joinedAt || createdAt),
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    case 'privateLesson':
      return db
        .prepare(
          `INSERT INTO private_lessons (teacher_id, id, student_id, subject, billing_mode, price_per_session, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             student_id=excluded.student_id, subject=excluded.subject, billing_mode=excluded.billing_mode,
             price_per_session=excluded.price_per_session, revision=excluded.revision, updated_at=excluded.updated_at,
             deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.studentId || ''),
          String(data?.subject || ''),
          String(data?.billingMode || data?.billingType || 'per_session'),
          Number(data?.pricePerSession || 0),
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    case 'session': {
      const status = VALID_SESSION_STATUSES.has(String(data?.status || 'scheduled'))
        ? String(data?.status || 'scheduled')
        : 'scheduled';
      return db
        .prepare(
          `INSERT INTO sessions (teacher_id, id, group_id, enrollment_id, student_id, date, start_time, month, year, status, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             group_id=excluded.group_id, enrollment_id=excluded.enrollment_id, student_id=excluded.student_id,
             date=excluded.date, start_time=excluded.start_time, month=excluded.month, year=excluded.year,
             status=excluded.status, revision=excluded.revision, updated_at=excluded.updated_at,
             deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.groupId || ''),
          data?.enrollmentId || null,
          data?.studentId || null,
          String(data?.date || ''),
          String(data?.startTime || ''),
          Number(data?.month || 1),
          Number(data?.year || 2026),
          status,
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    }
    case 'attendance':
      return db
        .prepare(
          `INSERT INTO attendance (teacher_id, id, session_id, student_id, enrollment_id, status, is_charged, revision, recorded_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             session_id=excluded.session_id, student_id=excluded.student_id, enrollment_id=excluded.enrollment_id,
             status=excluded.status, is_charged=excluded.is_charged, recorded_at=excluded.recorded_at,
             revision=excluded.revision, updated_at=excluded.updated_at, deleted=0, deleted_at=NULL,
             server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.sessionId || ''),
          String(data?.studentId || ''),
          data?.enrollmentId || null,
          String(data?.status || 'present'),
          data?.isCharged === false ? 0 : 1,
          revision,
          String(data?.recordedAt || createdAt),
          updatedAt,
          serverSeq,
          json
        );
    case 'payment':
      return db
        .prepare(
          `INSERT INTO payments (teacher_id, id, student_id, enrollment_id, group_id, amount, payment_type, date, month, year, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             student_id=excluded.student_id, enrollment_id=excluded.enrollment_id, group_id=excluded.group_id,
             amount=excluded.amount, payment_type=excluded.payment_type, date=excluded.date,
             month=excluded.month, year=excluded.year, revision=excluded.revision, updated_at=excluded.updated_at,
             deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.studentId || ''),
          data?.enrollmentId || null,
          data?.groupId || null,
          Number(data?.amount || 0),
          String(data?.paymentType || 'custom_amount'),
          String(data?.date || ''),
          Number(data?.month || 1),
          Number(data?.year || 2026),
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    case 'creditLog':
      return db
        .prepare(
          `INSERT INTO credit_logs (teacher_id, id, enrollment_id, student_id, group_id, type, sessions_delta, date, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             enrollment_id=excluded.enrollment_id, student_id=excluded.student_id, group_id=excluded.group_id,
             type=excluded.type, sessions_delta=excluded.sessions_delta, date=excluded.date,
             revision=excluded.revision, updated_at=excluded.updated_at, deleted=0, deleted_at=NULL,
             server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.enrollmentId || ''),
          String(data?.studentId || ''),
          String(data?.groupId || ''),
          String(data?.type || 'adjustment'),
          Number(data?.sessionsDelta || 0),
          String(data?.date || ''),
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    case 'behaviorLog':
      return db
        .prepare(
          `INSERT INTO behavior_logs (teacher_id, id, student_id, group_id, session_id, category, points, timestamp, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             student_id=excluded.student_id, group_id=excluded.group_id, session_id=excluded.session_id,
             category=excluded.category, points=excluded.points, timestamp=excluded.timestamp,
             revision=excluded.revision, updated_at=excluded.updated_at, deleted=0, deleted_at=NULL,
             server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.studentId || ''),
          data?.groupId || null,
          data?.sessionId || null,
          String(data?.category || 'neutral'),
          Number(data?.points || 0),
          String(data?.timestamp || createdAt),
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    case 'studentReminder': {
      const mode = data?.scheduleMode === 'next_lesson' ? 'next_lesson' : 'fixed';
      const status = data?.status === 'completed' ? 'completed' : 'pending';
      return db
        .prepare(
          `INSERT INTO student_reminders (teacher_id, id, student_id, title, schedule_mode, target_date, target_time, scheduled_at, status, completed_at, notified_at, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             student_id=excluded.student_id, title=excluded.title, schedule_mode=excluded.schedule_mode,
             target_date=excluded.target_date, target_time=excluded.target_time, scheduled_at=excluded.scheduled_at,
             status=excluded.status, completed_at=excluded.completed_at, notified_at=excluded.notified_at,
             revision=excluded.revision, updated_at=excluded.updated_at, deleted=0, deleted_at=NULL,
             server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.studentId || ''),
          String(data?.title || ''),
          mode,
          data?.targetDate || null,
          data?.targetTime || null,
          data?.scheduledAt || null,
          status,
          data?.completedAt || null,
          data?.notifiedAt || null,
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    }
    case 'homeworkTest':
      return db
        .prepare(
          `INSERT INTO homework_tests (teacher_id, id, title, subject, status, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             title=excluded.title, subject=excluded.subject, status=excluded.status,
             revision=excluded.revision, updated_at=excluded.updated_at, deleted=0, deleted_at=NULL,
             server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.title || ''),
          data?.subject || null,
          String(data?.status || 'active'),
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    case 'homeworkAssignment':
      return db
        .prepare(
          `INSERT INTO homework_assignments (teacher_id, id, test_id, student_id, group_id, status, assigned_at, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             test_id=excluded.test_id, student_id=excluded.student_id, group_id=excluded.group_id,
             status=excluded.status, assigned_at=excluded.assigned_at, revision=excluded.revision,
             updated_at=excluded.updated_at, deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.testId || ''),
          String(data?.studentId || ''),
          data?.groupId || null,
          String(data?.status || 'PENDING'),
          String(data?.assignedAt || createdAt),
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    case 'homeworkQuestionResult':
      return db
        .prepare(
          `INSERT INTO homework_question_results (teacher_id, id, assignment_id, is_correct, points_scored, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             assignment_id=excluded.assignment_id, is_correct=excluded.is_correct,
             points_scored=excluded.points_scored, revision=excluded.revision,
             updated_at=excluded.updated_at, deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.assignmentId || ''),
          data?.isCorrect ? 1 : 0,
          Number(data?.pointsScored || 0),
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    case 'monthlyInvoice':
      return db
        .prepare(
          `INSERT INTO monthly_invoices (teacher_id, id, student_id, enrollment_id, month, year, status, amount_due, amount_paid, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             student_id=excluded.student_id, enrollment_id=excluded.enrollment_id,
             month=excluded.month, year=excluded.year, status=excluded.status,
             amount_due=excluded.amount_due, amount_paid=excluded.amount_paid,
             revision=excluded.revision, updated_at=excluded.updated_at, deleted=0, deleted_at=NULL,
             server_seq=excluded.server_seq, data_json=excluded.data_json`
        )
        .bind(
          teacherId,
          entityId,
          String(data?.studentId || ''),
          data?.enrollmentId || null,
          Number(data?.month || 1),
          Number(data?.year || 2026),
          String(data?.status || 'unpaid'),
          Number(data?.amountDue || 0),
          Number(data?.amountPaid || 0),
          revision,
          createdAt,
          updatedAt,
          serverSeq,
          json
        );
    default:
      return null;
  }
}

function buildDomainDeleteStatement(
  db: D1Database,
  teacherId: string,
  entityType: string,
  entityId: string,
  deletedAt: string,
  serverSeq: number,
  revision: number
): D1PreparedStatement | null {
  const cfg = ENTITY_MAP.get(entityType);
  if (!cfg) return null;
  return db
    .prepare(
      `UPDATE ${cfg.table}
       SET deleted = 1, deleted_at = ?, updated_at = ?, server_seq = ?, revision = ?
       WHERE teacher_id = ? AND id = ?`
    )
    .bind(deletedAt, deletedAt, serverSeq, revision, teacherId, entityId);
}

// -----------------------------------------------------------------------------
// Authoritative Conflict Resolution (Server Revision + Domain Invariants)
// -----------------------------------------------------------------------------
function resolveUpsertConflict(
  entityType: string,
  existing: SyncDeltaRecord | undefined,
  incomingData: any,
  incomingTsStr: string,
  baseRevision?: number,
  resetAllBefore?: string | null
): {
  accept: boolean;
  data: any;
  clientUpdatedAt: string;
  nextRevision: number;
  errorCode?: string;
  error?: string;
  conflictWinner?: 'server' | 'client' | 'merged';
} {
  const incomingTime = parseSafeTime(incomingTsStr);
  const resetTime = parseSafeTime(resetAllBefore);
  if (resetTime > 0 && incomingTime > 0 && incomingTime <= resetTime) {
    return {
      accept: false,
      data: existing?.data ?? null,
      clientUpdatedAt: existing?.clientUpdatedAt || incomingTsStr,
      nextRevision: existing?.revision || 1,
      errorCode: 'RESET_BARRIER_REJECTED',
      error: 'Operation timestamp precedes cloud reset barrier',
      conflictWinner: 'server',
    };
  }

  const sanitizedIncoming = sanitizeJsonValue(incomingData);
  if (!existing) {
    return {
      accept: true,
      data: { ...sanitizedIncoming, revision: 1 },
      clientUpdatedAt: incomingTsStr,
      nextRevision: 1,
      conflictWinner: 'client',
    };
  }

  const curRev = Number(existing.revision || 1);

  if (existing.deleted) {
    const delTime = parseSafeTime(existing.deletedAt || existing.updatedAt);
    if (delTime > 0 && (incomingTime === 0 || incomingTime <= delTime)) {
      return {
        accept: false,
        data: null,
        clientUpdatedAt: existing.clientUpdatedAt,
        nextRevision: curRev,
        errorCode: 'TOMBSTONE_CONFLICT',
        error: 'Deleted entity cannot be resurrected by an older or concurrent offline edit',
        conflictWinner: 'server',
      };
    }
    const nextRev = curRev + 1;
    return {
      accept: true,
      data: { ...sanitizedIncoming, revision: nextRev },
      clientUpdatedAt: incomingTsStr,
      nextRevision: nextRev,
      conflictWinner: 'client',
    };
  }

  const existingTime = parseSafeTime(
    existing.clientUpdatedAt ||
      existing.data?.updatedAt ||
      existing.data?.recordedAt ||
      existing.data?.createdAt ||
      existing.updatedAt
  );
  const existingData = existing.data || {};
  const isStaleBaseRev =
    typeof baseRevision === 'number' && Number.isFinite(baseRevision) && baseRevision > 0 && baseRevision < curRev;

  // Completed sessions cannot be silently reverted to scheduled by stale offline edits
  if (
    entityType === 'session' &&
    sanitizedIncoming?.status === 'completed' &&
    existingData?.status !== 'completed'
  ) {
    const nextRev = curRev + 1;
    const merged = sanitizeJsonValue({ ...existingData, ...sanitizedIncoming, status: 'completed', revision: nextRev });
    return {
      accept: true,
      data: merged,
      clientUpdatedAt: incomingTime > existingTime ? incomingTsStr : existing.clientUpdatedAt,
      nextRevision: nextRev,
      conflictWinner: 'merged',
    };
  }

  if (
    entityType === 'session' &&
    existingData?.status === 'completed' &&
    sanitizedIncoming?.status === 'scheduled'
  ) {
    const nextRev = curRev + 1;
    // Allow non-status field updates only if incoming is strictly newer, while preserving 'completed'
    if (existingTime > incomingTime || isStaleBaseRev) {
      return {
        accept: false,
        data: existingData,
        clientUpdatedAt: existing.clientUpdatedAt,
        nextRevision: curRev,
        errorCode: 'COMPLETED_SESSION_PROTECTED',
        error: 'Cannot revert a completed session back to scheduled',
        conflictWinner: 'server',
      };
    }
    const merged = sanitizeJsonValue({ ...existingData, ...sanitizedIncoming, status: 'completed', revision: nextRev });
    return {
      accept: true,
      data: merged,
      clientUpdatedAt: incomingTsStr || existing.clientUpdatedAt,
      nextRevision: nextRev,
      conflictWinner: 'merged',
    };
  }

  if (existingTime > incomingTime && incomingTime > 0) {
    return {
      accept: false,
      data: existingData,
      clientUpdatedAt: existing.clientUpdatedAt,
      nextRevision: curRev,
      errorCode: isStaleBaseRev ? 'STALE_REVISION_CONFLICT' : 'STALE_TIMESTAMP_CONFLICT',
      error: 'Newer revision already committed on cloud',
      conflictWinner: 'server',
    };
  }

  const nextRev = curRev + 1;
  const merged = sanitizeJsonValue({ ...existingData, ...sanitizedIncoming, revision: nextRev });
  return {
    accept: true,
    data: merged,
    clientUpdatedAt: incomingTsStr || existing.clientUpdatedAt,
    nextRevision: nextRev,
    conflictWinner: isStaleBaseRev ? 'merged' : 'client',
  };
}

function resolveDeleteConflict(
  existing: SyncDeltaRecord | undefined,
  deletedAtStr: string,
  resetAllBefore?: string | null
): {
  accept: boolean;
  deletedAt: string;
  nextRevision: number;
  errorCode?: string;
  error?: string;
} {
  const delTime = parseSafeTime(deletedAtStr) || Date.now();
  const resetTime = parseSafeTime(resetAllBefore);
  if (resetTime > 0 && delTime <= resetTime) {
    return {
      accept: false,
      deletedAt: deletedAtStr,
      nextRevision: existing?.revision || 1,
      errorCode: 'RESET_BARRIER_REJECTED',
      error: 'Delete timestamp precedes cloud reset barrier',
    };
  }
  if (!existing) {
    return { accept: true, deletedAt: deletedAtStr, nextRevision: 1 };
  }
  const curRev = Number(existing.revision || 1);
  if (existing.deleted) {
    const prevDel = parseSafeTime(existing.deletedAt || existing.updatedAt);
    if (prevDel >= delTime) {
      return {
        accept: false,
        deletedAt: existing.deletedAt || deletedAtStr,
        nextRevision: curRev,
      };
    }
    return { accept: true, deletedAt: deletedAtStr, nextRevision: curRev + 1 };
  }
  const existingTime = parseSafeTime(
    existing.clientUpdatedAt ||
      existing.data?.updatedAt ||
      existing.data?.recordedAt ||
      existing.data?.createdAt
  );
  if (existingTime > delTime) {
    return {
      accept: false,
      deletedAt: deletedAtStr,
      nextRevision: curRev,
      errorCode: 'STALE_DELETE_CONFLICT',
      error: 'Cloud record was modified more recently than this delete operation',
    };
  }
  return { accept: true, deletedAt: deletedAtStr, nextRevision: curRev + 1 };
}

function mergeTeacherProfiles(
  existingProfile: Record<string, any> | null | undefined,
  incomingProfile: Record<string, any> | null | undefined
): Record<string, any> | null {
  if (!incomingProfile && !existingProfile) return null;
  const base: Record<string, any> = { ...(existingProfile || {}) };
  if (incomingProfile && typeof incomingProfile === 'object') {
    for (const [k, v] of Object.entries(incomingProfile)) {
      if (v !== undefined && v !== null && v !== '') {
        base[k] = v;
      } else if (!(k in base)) {
        base[k] = v;
      }
    }
  }
  return sanitizeJsonValue(base);
}

// -----------------------------------------------------------------------------
// 1. Transactional Outbox Operations (/api/sync/ops) with D1 CAS Concurrency
// -----------------------------------------------------------------------------
export async function applySyncOperations(
  db: D1Database,
  teacherId: string,
  ops: IncomingSyncOperation[],
  sinceSeq = 0,
  cursorEpoch?: number
): Promise<{
  ackedOpIds: string[];
  rejectedOps: Array<{ opId: string; errorCode?: string; error: string }>;
  opResults: SyncOpResult[];
  serverSeq: number;
  headServerSeq: number;
  cursorEpoch: number;
  hasMore: boolean;
  deltaRecords: SyncDeltaRecord[];
  autoBackupDue?: boolean;
}> {
  if (!teacherId) {
    throw new AuthDomainError('Missing authenticated teacherId', 401, 'UNAUTHORIZED');
  }
  if (!Array.isArray(ops)) {
    throw new SyncDomainError('Invalid ops payload: expected an array', 400, 'INVALID_SYNC_OPS');
  }

  return withTeacherLock(teacherId, async () => {
    const now = new Date().toISOString();

    const parsedOps = ops.map((op) => {
      if (!op || !op.opId || !op.entityType || !op.entityId || !op.opType) {
        return { op, payload: null, valid: false, errorCode: 'MALFORMED_OP', error: 'Malformed operation fields' };
      }
      if (!SUPPORTED_ENTITY_TYPES.has(op.entityType)) {
        return {
          op,
          payload: null,
          valid: false,
          errorCode: 'UNSUPPORTED_ENTITY_TYPE',
          error: `Unsupported entityType: ${op.entityType}`,
        };
      }
      let payload = op.payload;
      if (payload === undefined && typeof op.payloadJson === 'string') {
        try {
          payload = JSON.parse(op.payloadJson);
        } catch {
          return { op, payload: null, valid: false, errorCode: 'MALFORMED_JSON', error: 'Malformed payloadJson' };
        }
      }
      const normalizedPayload = payload ?? {};
      const domainError = validateDomainOperation(op.entityType, op.opType, op.entityId, normalizedPayload);
      if (domainError) {
        return {
          op,
          payload: normalizedPayload,
          valid: false,
          errorCode: 'VALIDATION_ERROR',
          error: domainError,
        };
      }
      return { op, payload: normalizedPayload, valid: true };
    });

    const staticInvalidResults: SyncOpResult[] = [];
    for (const item of parsedOps) {
      if (!item.valid && item.op?.opId) {
        staticInvalidResults.push({
          opId: item.op.opId,
          entityType: item.op.entityType || 'unknown',
          entityId: item.op.entityId || 'unknown',
          status: 'validation_error',
          errorCode: item.errorCode || 'VALIDATION_ERROR',
          error: item.error || 'Invalid operation',
        });
      }
    }

    const validOps = parsedOps.filter((x) => x.valid);

    for (let attempt = 0; attempt < MAX_CAS_RETRIES; attempt++) {
      try {
        const meta = await getOrInitSyncMeta(db, teacherId);
        const safeSince = assertValidCursor(meta, sinceSeq, cursorEpoch);

        // 1. Lookup already-applied operations for this teacher cleanly by chunked IN clause
        const uniqueOpIds = Array.from(new Set(validOps.map((v) => v.op.opId)));
        const priorOpMap = new Map<
          string,
          { outcome_status: string; server_seq: number; resulting_revision: number; error_code: string | null; error_message: string | null }
        >();
        for (let i = 0; i < uniqueOpIds.length; i += 80) {
          const chunk = uniqueOpIds.slice(i, i + 80);
          const placeholders = chunk.map(() => '?').join(',');
          const res = await db
            .prepare(
              `SELECT op_id, outcome_status, server_seq, resulting_revision, error_code, error_message
               FROM sync_operations WHERE teacher_id = ? AND op_id IN (${placeholders})`
            )
            .bind(teacherId, ...chunk)
            .all<any>();
          for (const r of res.results || []) {
            priorOpMap.set(String(r.op_id), r);
          }
        }

        // 2. Targeted lookup of ONLY entities referenced by this batch (never full-table scan)
        const existingMap = new Map<string, SyncDeltaRecord>();
        const uniqueEntityIds = Array.from(
          new Set(
            validOps
              .filter((v) => !priorOpMap.has(v.op.opId) && v.op.entityType !== 'systemReset')
              .map((v) => v.op.entityId)
          )
        );
        for (let i = 0; i < uniqueEntityIds.length; i += 80) {
          const chunk = uniqueEntityIds.slice(i, i + 80);
          const placeholders = chunk.map(() => '?').join(',');
          const res = await db
            .prepare(
              `SELECT * FROM sync_change_log WHERE teacher_id = ? AND entity_id IN (${placeholders})`
            )
            .bind(teacherId, ...chunk)
            .all<SyncLogRow>();
          for (const row of res.results || []) {
            existingMap.set(`${row.entity_type}::${row.entity_id}`, rowToDeltaRecord(row));
          }
        }

        const ackedOpIds: string[] = [];
        const rejectedOps: Array<{ opId: string; errorCode?: string; error: string }> = [];
        const opResultsById = new Map<string, SyncOpResult>();

        for (const inv of staticInvalidResults) {
          rejectedOps.push({ opId: inv.opId, errorCode: inv.errorCode, error: inv.error || 'Validation error' });
          opResultsById.set(inv.opId, inv);
        }

        let seq = meta.serverSeq;
        let latestResetIso = meta.resetAllBefore;
        const batchStatements: D1PreparedStatement[] = [];
        let resetRequestedTs: string | null = null;
        let newOpsApplied = 0;
        const seenInBatch = new Set<string>();

        for (const { op, payload } of validOps) {
          if (seenInBatch.has(op.opId)) {
            const existingRes = opResultsById.get(op.opId);
            if (existingRes) continue;
          }
          seenInBatch.add(op.opId);

          const prior = priorOpMap.get(op.opId);
          if (prior) {
            if (prior.outcome_status === 'accepted') {
              ackedOpIds.push(op.opId);
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: 'already_applied',
                serverSeq: Number(prior.server_seq || 0),
                revision: Number(prior.resulting_revision || 1),
              });
            } else {
              rejectedOps.push({
                opId: op.opId,
                errorCode: prior.error_code || 'REJECTED',
                error: prior.error_message || 'Operation previously rejected',
              });
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: prior.outcome_status === 'validation_error' ? 'validation_error' : 'rejected',
                serverSeq: Number(prior.server_seq || 0),
                revision: Number(prior.resulting_revision || 0),
                errorCode: prior.error_code || 'REJECTED',
                error: prior.error_message || 'Operation previously rejected',
              });
            }
            continue;
          }

          newOpsApplied++;
          const clientTs =
            op.clientTs || payload?.updatedAt || payload?.recordedAt || payload?.createdAt || now;
          const recKey = `${op.entityType}::${op.entityId}`;

          if (op.opType === 'reset' || op.entityType === 'systemReset') {
            const resetIso = String(payload?.resetAllBefore || clientTs || now);
            if (!latestResetIso || parseSafeTime(resetIso) > parseSafeTime(latestResetIso)) {
              latestResetIso = resetIso;
              meta.resetAllBefore = resetIso;
            }
            resetRequestedTs = latestResetIso;
            seq++;
            batchStatements.push(
              db
                .prepare(
                  `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                   VALUES (?, ?, ?, ?, ?, 'accepted', ?, 1, NULL, NULL, ?, ?)`
                )
                .bind(teacherId, op.opId, op.entityType, op.entityId, op.opType, seq, clientTs, now)
            );
            ackedOpIds.push(op.opId);
            opResultsById.set(op.opId, {
              opId: op.opId,
              entityType: op.entityType,
              entityId: op.entityId,
              status: 'accepted',
              serverSeq: seq,
              revision: 1,
            });
            continue;
          }

          if (op.opType === 'profile' || op.entityType === 'teacherProfile') {
            const profKey = 'teacherProfile::profile';
            const mergedProfile = mergeTeacherProfiles(
              meta.teacherProfile,
              stripSensitiveFieldsFromRecord(payload)
            );
            meta.teacherProfile = mergedProfile;
            seq++;
            const nextRev = (existingMap.get(profKey)?.revision || 0) + 1;
            const nextRec: SyncDeltaRecord = {
              entityType: 'teacherProfile',
              entityId: 'profile',
              deleted: false,
              deletedAt: null,
              clientUpdatedAt: clientTs,
              updatedAt: now,
              serverSeq: seq,
              revision: nextRev,
              data: mergedProfile,
            };
            existingMap.set(profKey, nextRec);

            const profileJson = JSON.stringify(mergedProfile);
            batchStatements.push(
              db
                .prepare(
                  `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
                   VALUES (?, 'teacherProfile', 'profile', ?, ?, 0, NULL, ?, ?, ?)
                   ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
                     server_seq=excluded.server_seq, revision=excluded.revision, deleted=0, deleted_at=NULL,
                     client_updated_at=excluded.client_updated_at, updated_at=excluded.updated_at, data_json=excluded.data_json`
                )
                .bind(teacherId, seq, nextRev, clientTs, now, profileJson),
              db
                .prepare(
                  `INSERT INTO teacher_settings (teacher_id, teacher_profile_json, updated_at)
                   VALUES (?, ?, ?)
                   ON CONFLICT(teacher_id) DO UPDATE SET
                     teacher_profile_json=excluded.teacher_profile_json, updated_at=excluded.updated_at`
                )
                .bind(teacherId, profileJson, now),
              db
                .prepare(
                  `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                   VALUES (?, ?, 'teacherProfile', 'profile', ?, 'accepted', ?, ?, NULL, NULL, ?, ?)`
                )
                .bind(teacherId, op.opId, op.opType, seq, nextRev, clientTs, now)
            );
            ackedOpIds.push(op.opId);
            opResultsById.set(op.opId, {
              opId: op.opId,
              entityType: 'teacherProfile',
              entityId: 'profile',
              status: 'accepted',
              serverSeq: seq,
              revision: nextRev,
            });
            continue;
          }

          const existing = existingMap.get(recKey);
          if (op.opType === 'delete') {
            const delRes = resolveDeleteConflict(existing, clientTs, meta.resetAllBefore);
            if (delRes.accept) {
              seq++;
              existingMap.set(recKey, {
                entityType: op.entityType,
                entityId: op.entityId,
                deleted: true,
                deletedAt: delRes.deletedAt,
                clientUpdatedAt: delRes.deletedAt,
                updatedAt: now,
                serverSeq: seq,
                revision: delRes.nextRevision,
                data: null,
              });
              const domainDel = buildDomainDeleteStatement(
                db,
                teacherId,
                op.entityType,
                op.entityId,
                delRes.deletedAt,
                seq,
                delRes.nextRevision
              );
              if (domainDel) batchStatements.push(domainDel);
              batchStatements.push(
                db
                  .prepare(
                    `INSERT INTO tombstones (teacher_id, entity_type, entity_id, deleted_at, server_seq, revision)
                     VALUES (?, ?, ?, ?, ?, ?)
                     ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
                       deleted_at=excluded.deleted_at, server_seq=excluded.server_seq, revision=excluded.revision`
                  )
                  .bind(teacherId, op.entityType, op.entityId, delRes.deletedAt, seq, delRes.nextRevision),
                db
                  .prepare(
                    `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
                     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, NULL)
                     ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
                       server_seq=excluded.server_seq, revision=excluded.revision, deleted=1, deleted_at=excluded.deleted_at,
                       client_updated_at=excluded.client_updated_at, updated_at=excluded.updated_at, data_json=NULL`
                  )
                  .bind(
                    teacherId,
                    op.entityType,
                    op.entityId,
                    seq,
                    delRes.nextRevision,
                    delRes.deletedAt,
                    delRes.deletedAt,
                    now
                  ),
                db
                  .prepare(
                    `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                     VALUES (?, ?, ?, ?, ?, 'accepted', ?, ?, NULL, NULL, ?, ?)`
                  )
                  .bind(teacherId, op.opId, op.entityType, op.entityId, op.opType, seq, delRes.nextRevision, clientTs, now)
              );
              ackedOpIds.push(op.opId);
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: 'accepted',
                serverSeq: seq,
                revision: delRes.nextRevision,
              });
            } else if (delRes.errorCode) {
              // Genuine conflict rejection (server had newer edit or reset barrier)
              batchStatements.push(
                db
                  .prepare(
                    `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                     VALUES (?, ?, ?, ?, ?, 'rejected', ?, ?, ?, ?, ?, ?)`
                  )
                  .bind(
                    teacherId,
                    op.opId,
                    op.entityType,
                    op.entityId,
                    op.opType,
                    existing?.serverSeq || seq,
                    delRes.nextRevision,
                    delRes.errorCode,
                    delRes.error || 'Delete rejected',
                    clientTs,
                    now
                  )
              );
              rejectedOps.push({ opId: op.opId, errorCode: delRes.errorCode, error: delRes.error || 'Delete rejected' });
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: 'rejected',
                revision: delRes.nextRevision,
                errorCode: delRes.errorCode,
                error: delRes.error,
                conflictWinner: 'server',
              });
            } else {
              // Idempotent delete (already tombstoned cleanly) -> ack as accepted
              batchStatements.push(
                db
                  .prepare(
                    `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                     VALUES (?, ?, ?, ?, ?, 'accepted', ?, ?, NULL, NULL, ?, ?)`
                  )
                  .bind(teacherId, op.opId, op.entityType, op.entityId, op.opType, existing?.serverSeq || seq, delRes.nextRevision, clientTs, now)
              );
              ackedOpIds.push(op.opId);
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: 'accepted',
                serverSeq: existing?.serverSeq || seq,
                revision: delRes.nextRevision,
              });
            }
          } else {
            const cleanPayload = stripSensitiveFieldsFromRecord({
              ...payload,
              id: payload?.id || op.entityId,
              userId: teacherId,
            });
            const upsertRes = resolveUpsertConflict(
              op.entityType,
              existing,
              cleanPayload,
              clientTs,
              op.baseRevision,
              meta.resetAllBefore
            );

            if (upsertRes.accept) {
              seq++;
              existingMap.set(recKey, {
                entityType: op.entityType,
                entityId: op.entityId,
                deleted: false,
                deletedAt: null,
                clientUpdatedAt: upsertRes.clientUpdatedAt,
                updatedAt: now,
                serverSeq: seq,
                revision: upsertRes.nextRevision,
                data: upsertRes.data,
              });
              const domainStmt = buildDomainUpsertStatement(
                db,
                teacherId,
                op.entityType,
                op.entityId,
                upsertRes.data,
                upsertRes.clientUpdatedAt,
                now,
                seq,
                upsertRes.nextRevision
              );
              if (domainStmt) batchStatements.push(domainStmt);
              batchStatements.push(
                db
                  .prepare('DELETE FROM tombstones WHERE teacher_id = ? AND entity_type = ? AND entity_id = ?')
                  .bind(teacherId, op.entityType, op.entityId),
                db
                  .prepare(
                    `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
                     VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)
                     ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
                       server_seq=excluded.server_seq, revision=excluded.revision, deleted=0, deleted_at=NULL,
                       client_updated_at=excluded.client_updated_at, updated_at=excluded.updated_at, data_json=excluded.data_json`
                  )
                  .bind(
                    teacherId,
                    op.entityType,
                    op.entityId,
                    seq,
                    upsertRes.nextRevision,
                    upsertRes.clientUpdatedAt,
                    now,
                    JSON.stringify(upsertRes.data)
                  ),
                db
                  .prepare(
                    `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                     VALUES (?, ?, ?, ?, ?, 'accepted', ?, ?, NULL, NULL, ?, ?)`
                  )
                  .bind(teacherId, op.opId, op.entityType, op.entityId, op.opType, seq, upsertRes.nextRevision, clientTs, now)
              );
              ackedOpIds.push(op.opId);
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: 'accepted',
                serverSeq: seq,
                revision: upsertRes.nextRevision,
                conflictWinner: upsertRes.conflictWinner,
              });
            } else {
              // Server won conflict (e.g., tombstone protection or stale timestamp) -> record explicit outcome & notify client
              batchStatements.push(
                db
                  .prepare(
                    `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                     VALUES (?, ?, ?, ?, ?, 'rejected', ?, ?, ?, ?, ?, ?)`
                  )
                  .bind(
                    teacherId,
                    op.opId,
                    op.entityType,
                    op.entityId,
                    op.opType,
                    existing?.serverSeq || seq,
                    upsertRes.nextRevision,
                    upsertRes.errorCode || 'CONFLICT_REJECTED',
                    upsertRes.error || 'Conflict rejected by server authority',
                    clientTs,
                    now
                  )
              );
              rejectedOps.push({
                opId: op.opId,
                errorCode: upsertRes.errorCode || 'CONFLICT_REJECTED',
                error: upsertRes.error || 'Conflict rejected by server authority',
              });
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: 'rejected',
                serverSeq: existing?.serverSeq || seq,
                revision: upsertRes.nextRevision,
                errorCode: upsertRes.errorCode,
                error: upsertRes.error,
                conflictWinner: 'server',
              });
            }
          }
        }

        // 3. Multi-isolate CAS reservation BEFORE executing entity writes so partial/conflicting batches NEVER mutate D1
        if (batchStatements.length > 0) {
          const casRes = await db
            .prepare(
              `UPDATE sync_meta
               SET server_seq = ?, reset_all_before = ?, teacher_profile_json = ?, updated_at = ?
               WHERE teacher_id = ? AND server_seq = ? AND cursor_epoch = ?`
            )
            .bind(
              seq,
              meta.resetAllBefore,
              meta.teacherProfile ? JSON.stringify(meta.teacherProfile) : null,
              now,
              teacherId,
              meta.serverSeq,
              meta.cursorEpoch
            )
            .run();

          if (!casRes.meta || casRes.meta.changes !== 1) {
            // Another Worker isolate concurrently advanced server_seq or reset cursor_epoch; cleanly retry!
            continue;
          }

          // Now we hold exclusive ownership of [meta.serverSeq + 1 .. seq]; apply atomically
          await db.batch(batchStatements);
        }

        let currentEpoch = meta.cursorEpoch;
        if (resetRequestedTs) {
          const resetRes = await resetUserCloudDataInternal(db, teacherId, resetRequestedTs);
          seq = Math.max(seq, resetRes.serverSeq);
          currentEpoch = resetRes.cursorEpoch;
        }

        // Check post-sync auto backup counter if Drive is connected
        let autoBackupDue = false;
        if (newOpsApplied > 0) {
          try {
            await db
              .prepare(
                `UPDATE google_drive_connections
                 SET syncs_since_last_backup = syncs_since_last_backup + 1, updated_at = ?
                 WHERE teacher_id = ? AND status = 'connected' AND backup_every_n_syncs > 0`
              )
              .bind(now, teacherId)
              .run();
            const conn = await db
              .prepare(
                `SELECT backup_every_n_syncs, syncs_since_last_backup
                 FROM google_drive_connections
                 WHERE teacher_id = ? AND status = 'connected' LIMIT 1`
              )
              .bind(teacherId)
              .first<{ backup_every_n_syncs: number; syncs_since_last_backup: number }>();
            if (
              conn &&
              conn.backup_every_n_syncs > 0 &&
              conn.syncs_since_last_backup >= conn.backup_every_n_syncs
            ) {
              autoBackupDue = true;
            }
          } catch {}
        }

        const deltaRes = await db
          .prepare(
            `SELECT * FROM sync_change_log
             WHERE teacher_id = ? AND server_seq > ?
             ORDER BY server_seq ASC
             LIMIT 251`
          )
          .bind(teacherId, safeSince)
          .all<SyncLogRow>();

        const allDeltas = (deltaRes.results || []).map(rowToDeltaRecord);
        const hasMore = allDeltas.length > 250;
        const deltaRecords = hasMore ? allDeltas.slice(0, 250) : allDeltas;
        const topDeltaSeq =
          deltaRecords.length > 0 ? Number(deltaRecords[deltaRecords.length - 1].serverSeq || 0) : 0;
        const headServerSeq = Math.max(seq, topDeltaSeq);
        const returnedServerSeq =
          hasMore && topDeltaSeq > 0 ? topDeltaSeq : Math.max(headServerSeq, safeSince);

        const opResults: SyncOpResult[] = [];
        for (const item of parsedOps) {
          if (item.op?.opId && opResultsById.has(item.op.opId)) {
            opResults.push(opResultsById.get(item.op.opId)!);
          }
        }

        return {
          ackedOpIds: Array.from(new Set(ackedOpIds)),
          rejectedOps,
          opResults,
          serverSeq: returnedServerSeq,
          headServerSeq,
          cursorEpoch: currentEpoch,
          hasMore,
          deltaRecords,
          autoBackupDue,
        };
      } catch (err) {
        if (err instanceof SyncDomainError) throw err;
        classifyDbError(err, 'applySyncOperations');
      }
    }

    throw new SyncDomainError(
      'تعارض تزامن متزامن مؤقت؛ يرجى إعادة المحاولة.',
      409,
      'CAS_CONTENTION_RETRY',
      { retryable: true }
    );
  });
}

// -----------------------------------------------------------------------------
// 2. Paginated Delta Feed (/api/sync/delta)
// -----------------------------------------------------------------------------
export async function getSyncDeltaSince(
  db: D1Database,
  teacherId: string,
  sinceSeq = 0,
  limit = 250,
  cursorEpoch?: number
): Promise<{
  records: SyncDeltaRecord[];
  serverSeq: number;
  headServerSeq: number;
  cursorEpoch: number;
  earliestValidSeq: number;
  hasMore: boolean;
  resetAllBefore: string | null;
}> {
  if (!teacherId) {
    throw new AuthDomainError('Missing authenticated teacherId', 401, 'UNAUTHORIZED');
  }
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 250));

  try {
    const meta = await getOrInitSyncMeta(db, teacherId);
    const safeSince = assertValidCursor(meta, sinceSeq, cursorEpoch);

    const deltaRes = await db
      .prepare(
        `SELECT * FROM sync_change_log
         WHERE teacher_id = ? AND server_seq > ?
         ORDER BY server_seq ASC
         LIMIT ?`
      )
      .bind(teacherId, safeSince, safeLimit + 1)
      .all<SyncLogRow>();

    const docs = (deltaRes.results || []).map(rowToDeltaRecord);
    const hasMore = docs.length > safeLimit;
    const records = hasMore ? docs.slice(0, safeLimit) : docs;
    const topRecordSeq = records.length > 0 ? Number(records[records.length - 1].serverSeq || 0) : 0;
    const headServerSeq = Math.max(meta.serverSeq, topRecordSeq);
    const serverSeq =
      hasMore && topRecordSeq > 0 ? topRecordSeq : Math.max(headServerSeq, safeSince);

    return {
      records,
      serverSeq,
      headServerSeq,
      cursorEpoch: meta.cursorEpoch,
      earliestValidSeq: meta.earliestValidSeq,
      hasMore,
      resetAllBefore: meta.resetAllBefore,
    };
  } catch (err) {
    classifyDbError(err, 'getSyncDeltaSince');
  }
}

// -----------------------------------------------------------------------------
// 3. Controlled Cloud Reset (/api/sync/reset)
// -----------------------------------------------------------------------------
async function resetUserCloudDataInternal(
  db: D1Database,
  teacherId: string,
  resetTimestamp?: string
): Promise<{
  resetAllBefore: string;
  serverSeq: number;
  cursorEpoch: number;
  verifiedActiveStudents: number;
  verifiedActiveGroups: number;
  verifiedActiveSessions: number;
}> {
  const effectiveResetIso = resetTimestamp || new Date().toISOString();
  const resetTime = parseSafeTime(effectiveResetIso) || Date.now();
  const now = new Date().toISOString();
  const meta = await getOrInitSyncMeta(db, teacherId);

  const existingResetTime = parseSafeTime(meta.resetAllBefore);
  const chosenResetIso =
    existingResetTime > resetTime && meta.resetAllBefore ? meta.resetAllBefore : effectiveResetIso;
  const chosenResetTime = parseSafeTime(chosenResetIso);

  const changeRows = await db
    .prepare('SELECT * FROM sync_change_log WHERE teacher_id = ?')
    .bind(teacherId)
    .all<SyncLogRow>();

  let seq = meta.serverSeq;
  const stmts: D1PreparedStatement[] = [];

  for (const row of changeRows.results || []) {
    const rec = rowToDeltaRecord(row);
    if (rec.entityType === 'teacherProfile' || rec.entityType === 'systemReset') continue;
    if (rec.deleted || !rec.data) continue;

    const itemTime = parseSafeTime(
      rec.data.updatedAt || rec.data.recordedAt || rec.data.createdAt || rec.clientUpdatedAt
    );
    if (itemTime === 0 || itemTime <= chosenResetTime) {
      seq++;
      const nextRev = rec.revision + 1;
      const delStmt = buildDomainDeleteStatement(
        db,
        teacherId,
        rec.entityType,
        rec.entityId,
        chosenResetIso,
        seq,
        nextRev
      );
      if (delStmt) stmts.push(delStmt);
      stmts.push(
        db
          .prepare(
            `INSERT INTO tombstones (teacher_id, entity_type, entity_id, deleted_at, server_seq, revision)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
               deleted_at=excluded.deleted_at, server_seq=excluded.server_seq, revision=excluded.revision`
          )
          .bind(teacherId, rec.entityType, rec.entityId, chosenResetIso, seq, nextRev),
        db
          .prepare(
            `UPDATE sync_change_log
             SET deleted = 1, deleted_at = ?, client_updated_at = ?, updated_at = ?, server_seq = ?, revision = ?, data_json = NULL
             WHERE teacher_id = ? AND entity_type = ? AND entity_id = ?`
          )
          .bind(chosenResetIso, chosenResetIso, now, seq, nextRev, teacherId, rec.entityType, rec.entityId)
      );
    }
  }

  seq++;
  const nextEpoch = meta.cursorEpoch + 1;
  stmts.push(
    db
      .prepare(
        `UPDATE sync_meta
         SET server_seq = ?, cursor_epoch = ?, earliest_valid_seq = 0, reset_all_before = ?, updated_at = ?
         WHERE teacher_id = ?`
      )
      .bind(seq, nextEpoch, chosenResetIso, now, teacherId)
  );

  await db.batch(stmts);

  const [studentsCount, groupsCount, sessionsCount] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS cnt FROM students WHERE teacher_id = ? AND deleted = 0').bind(teacherId).first<{ cnt: number }>(),
    db.prepare('SELECT COUNT(*) AS cnt FROM groups WHERE teacher_id = ? AND deleted = 0').bind(teacherId).first<{ cnt: number }>(),
    db.prepare('SELECT COUNT(*) AS cnt FROM sessions WHERE teacher_id = ? AND deleted = 0').bind(teacherId).first<{ cnt: number }>(),
  ]);

  return {
    resetAllBefore: chosenResetIso,
    serverSeq: seq,
    cursorEpoch: nextEpoch,
    verifiedActiveStudents: Number(studentsCount?.cnt || 0),
    verifiedActiveGroups: Number(groupsCount?.cnt || 0),
    verifiedActiveSessions: Number(sessionsCount?.cnt || 0),
  };
}

export async function resetUserCloudData(
  db: D1Database,
  teacherId: string,
  resetTimestamp?: string
) {
  return withTeacherLock(teacherId, () => resetUserCloudDataInternal(db, teacherId, resetTimestamp));
}

// -----------------------------------------------------------------------------
// 4. Normalized D1 Snapshot Reader & Atomic Backup Restore (For Drive Backup)
// -----------------------------------------------------------------------------
async function loadNormalizedTeacherEntities(db: D1Database, teacherId: string) {
  const meta = await getOrInitSyncMeta(db, teacherId);
  const lists: Record<string, any[]> = {};

  for (const cfg of ENTITY_CONFIG) {
    const rows = await db
      .prepare(`SELECT data_json, revision FROM ${cfg.table} WHERE teacher_id = ? AND deleted = 0`)
      .bind(teacherId)
      .all<{ data_json: string; revision: number }>();
    const items: any[] = [];
    for (const r of rows.results || []) {
      try {
        const parsed = JSON.parse(r.data_json);
        items.push(stripSensitiveFieldsFromRecord({ ...parsed, revision: Number(r.revision || parsed.revision || 1) }));
      } catch {}
    }
    lists[cfg.field] = items;
  }

  const tombRows = await db
    .prepare('SELECT entity_type, entity_id, deleted_at FROM tombstones WHERE teacher_id = ?')
    .bind(teacherId)
    .all<{ entity_type: string; entity_id: string; deleted_at: string }>();

  const tombstones = (tombRows.results || []).map((t) => ({
    id: t.entity_id,
    entityType: t.entity_type,
    userId: teacherId,
    deletedAt: t.deleted_at,
  }));

  return {
    meta,
    lists,
    tombstones,
  };
}

export async function collectTeacherBackupSnapshot(
  db: D1Database,
  teacherId: string,
  options?: {
    schemaVersion?: string;
    appVersion?: string;
    extraSettings?: {
      notificationSettings?: Record<string, any> | null;
      appSettings?: Record<string, any> | null;
      teacherProfile?: Record<string, any> | null;
    };
  }
): Promise<TeacherBackupSnapshot> {
  const [teacher, normalized, settingsRow] = await Promise.all([
    db
      .prepare('SELECT id, email, name, subject, center_or_school FROM teachers WHERE id = ? LIMIT 1')
      .bind(teacherId)
      .first<{ id: string; email: string; name: string; subject: string; center_or_school: string }>(),
    loadNormalizedTeacherEntities(db, teacherId),
    db
      .prepare('SELECT * FROM teacher_settings WHERE teacher_id = ? LIMIT 1')
      .bind(teacherId)
      .first<{
        teacher_profile_json: string | null;
        notification_settings_json: string | null;
        app_settings_json: string | null;
      }>(),
  ]);

  const parseJsonSafe = (raw?: string | null) => {
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  const { lists, tombstones, meta } = normalized;
  const teacherProfile = stripSensitiveFieldsFromRecord(
    options?.extraSettings?.teacherProfile ||
      meta.teacherProfile ||
      parseJsonSafe(settingsRow?.teacher_profile_json)
  );
  const notificationSettings = stripSensitiveFieldsFromRecord(
    options?.extraSettings?.notificationSettings || parseJsonSafe(settingsRow?.notification_settings_json)
  );
  const appSettings = stripSensitiveFieldsFromRecord(
    options?.extraSettings?.appSettings || parseJsonSafe(settingsRow?.app_settings_json)
  );

  const counts: BackupRecordCounts = {
    students: lists.students.length,
    groups: lists.groups.length,
    enrollments: lists.enrollments.length,
    privateLessons: lists.privateLessons.length,
    sessions: lists.sessions.length,
    attendance: lists.attendance.length,
    payments: lists.payments.length,
    creditLogs: lists.creditLogs.length,
    behaviorLogs: lists.behaviorLogs.length,
    studentReminders: lists.studentReminders.length,
    homeworkTests: lists.homeworkTests.length,
    homeworkAssignments: lists.homeworkAssignments.length,
    homeworkQuestionResults: lists.homeworkQuestionResults.length,
    monthlyInvoices: lists.monthlyInvoices.length,
    tombstones: tombstones.length,
  };

  return {
    schemaVersion: options?.schemaVersion || '1.0',
    appCompatibilityVersion: options?.appVersion || '2.2.0',
    teacherId,
    teacherMeta: {
      name: teacher?.name || teacherProfile?.name || 'Teacher',
      email: teacher?.email || '',
      subject: teacher?.subject || teacherProfile?.subject || '',
      centerOrSchool: teacher?.center_or_school || teacherProfile?.centerOrSchool || '',
    },
    createdAt: new Date().toISOString(),
    recordCounts: counts,
    students: lists.students,
    groups: lists.groups,
    enrollments: lists.enrollments,
    privateLessons: lists.privateLessons,
    sessions: lists.sessions,
    attendance: lists.attendance,
    payments: lists.payments,
    creditLogs: lists.creditLogs,
    behaviorLogs: lists.behaviorLogs,
    studentReminders: lists.studentReminders,
    homeworkTests: lists.homeworkTests,
    homeworkAssignments: lists.homeworkAssignments,
    homeworkQuestionResults: lists.homeworkQuestionResults,
    monthlyInvoices: lists.monthlyInvoices,
    tombstones,
    teacherProfile,
    notificationSettings,
    appSettings,
    resetAllBefore: meta.resetAllBefore ?? null,
  };
}

export async function restoreTeacherBackupAtomically(
  db: D1Database,
  teacherId: string,
  snapshot: TeacherBackupSnapshot,
  conflictMode: ConflictResolutionMode
): Promise<{
  restoredCounts: BackupRecordCounts;
  serverSeq: number;
  cursorEpoch: number;
  dataPackage: any;
}> {
  if (!snapshot || typeof snapshot !== 'object') {
    throw new Error('Malformed decrypted backup snapshot');
  }

  return withTeacherLock(teacherId, async () => {
    const now = new Date().toISOString();
    const meta = await getOrInitSyncMeta(db, teacherId);
    let seq = meta.serverSeq;
    let cursorEpoch = meta.cursorEpoch;
    const stmts: D1PreparedStatement[] = [];

    if (conflictMode === 'replace_all') {
      cursorEpoch += 1;
      for (const cfg of ENTITY_CONFIG) {
        stmts.push(db.prepare(`DELETE FROM ${cfg.table} WHERE teacher_id = ?`).bind(teacherId));
      }
      stmts.push(
        db.prepare('DELETE FROM tombstones WHERE teacher_id = ?').bind(teacherId),
        db.prepare('DELETE FROM sync_change_log WHERE teacher_id = ?').bind(teacherId)
      );

      for (const t of snapshot.tombstones || []) {
        if (!t?.id || !t?.entityType) continue;
        seq++;
        const delAt = String(t.deletedAt || now);
        stmts.push(
          db
            .prepare(
              `INSERT INTO tombstones (teacher_id, entity_type, entity_id, deleted_at, server_seq, revision)
               VALUES (?, ?, ?, ?, ?, 1)`
            )
            .bind(teacherId, t.entityType, String(t.id), delAt, seq),
          db
            .prepare(
              `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
               VALUES (?, ?, ?, ?, 1, 1, ?, ?, ?, NULL)`
            )
            .bind(teacherId, t.entityType, String(t.id), seq, delAt, delAt, now)
        );
      }

      for (const cfg of ENTITY_CONFIG) {
        const list = Array.isArray((snapshot as any)[cfg.field]) ? (snapshot as any)[cfg.field] : [];
        for (const rawItem of list) {
          if (!rawItem?.id) continue;
          seq++;
          const rev = Math.max(1, Number(rawItem.revision || 1));
          const cleanItem = stripSensitiveFieldsFromRecord({
            ...rawItem,
            userId: teacherId,
            revision: rev,
          });
          const ts = String(cleanItem.updatedAt || cleanItem.recordedAt || cleanItem.createdAt || now);
          const domainStmt = buildDomainUpsertStatement(
            db,
            teacherId,
            cfg.entityType,
            String(cleanItem.id),
            cleanItem,
            ts,
            now,
            seq,
            rev
          );
          if (domainStmt) stmts.push(domainStmt);
          stmts.push(
            db
              .prepare(
                `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
                 VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)`
              )
              .bind(teacherId, cfg.entityType, String(cleanItem.id), seq, rev, ts, now, JSON.stringify(cleanItem))
          );
        }
      }

      const restoredProfile = snapshot.teacherProfile
        ? stripSensitiveFieldsFromRecord(snapshot.teacherProfile)
        : null;
      if (restoredProfile) {
        seq++;
        const profJson = JSON.stringify(restoredProfile);
        stmts.push(
          db
            .prepare(
              `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
               VALUES (?, 'teacherProfile', 'profile', ?, 1, 0, NULL, ?, ?, ?)`
            )
            .bind(teacherId, seq, now, now, profJson)
        );
      }

      stmts.push(
        db
          .prepare(
            `UPDATE sync_meta
             SET server_seq = ?, cursor_epoch = ?, earliest_valid_seq = 0, reset_all_before = ?, teacher_profile_json = ?, updated_at = ?
             WHERE teacher_id = ?`
          )
          .bind(
            seq,
            cursorEpoch,
            snapshot.resetAllBefore ?? null,
            restoredProfile ? JSON.stringify(restoredProfile) : null,
            now,
            teacherId
          ),
        db
          .prepare(
            `INSERT INTO teacher_settings (teacher_id, teacher_profile_json, notification_settings_json, app_settings_json, updated_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(teacher_id) DO UPDATE SET
               teacher_profile_json=excluded.teacher_profile_json,
               notification_settings_json=excluded.notification_settings_json,
               app_settings_json=excluded.app_settings_json,
               updated_at=excluded.updated_at`
          )
          .bind(
            teacherId,
            restoredProfile ? JSON.stringify(restoredProfile) : null,
            snapshot.notificationSettings ? JSON.stringify(snapshot.notificationSettings) : null,
            snapshot.appSettings ? JSON.stringify(snapshot.appSettings) : null,
            now
          )
      );

      await db.batch(stmts);
    } else {
      const currentRows = await db
        .prepare('SELECT * FROM sync_change_log WHERE teacher_id = ?')
        .bind(teacherId)
        .all<SyncLogRow>();
      const existingMap = new Map<string, SyncDeltaRecord>();
      for (const r of currentRows.results || []) {
        existingMap.set(`${r.entity_type}::${r.entity_id}`, rowToDeltaRecord(r));
      }

      for (const cfg of ENTITY_CONFIG) {
        const list = Array.isArray((snapshot as any)[cfg.field]) ? (snapshot as any)[cfg.field] : [];
        for (const rawItem of list) {
          if (!rawItem?.id) continue;
          const id = String(rawItem.id);
          const recKey = `${cfg.entityType}::${id}`;
          const existing = existingMap.get(recKey);
          const cleanItem = stripSensitiveFieldsFromRecord({
            ...rawItem,
            userId: teacherId,
          });
          const itemTs = String(
            cleanItem.updatedAt || cleanItem.recordedAt || cleanItem.createdAt || snapshot.createdAt || now
          );

          let shouldApply = false;
          let finalData = cleanItem;

          if (!existing || existing.deleted) {
            shouldApply = true;
          } else if (conflictMode === 'merge_prefer_backup') {
            shouldApply = true;
            if (
              cfg.entityType === 'session' &&
              existing.data?.status === 'completed' &&
              cleanItem.status === 'scheduled'
            ) {
              finalData = { ...cleanItem, status: 'completed' };
            }
          } else {
            const backupTime = parseSafeTime(itemTs);
            const cloudTime = parseSafeTime(
              existing.clientUpdatedAt || existing.data?.updatedAt || existing.updatedAt
            );
            if (backupTime > cloudTime) {
              shouldApply = true;
            }
          }

          if (shouldApply) {
            seq++;
            const rev = (existing?.revision || 0) + 1;
            finalData = { ...finalData, revision: rev };
            const domainStmt = buildDomainUpsertStatement(
              db,
              teacherId,
              cfg.entityType,
              id,
              finalData,
              itemTs,
              now,
              seq,
              rev
            );
            if (domainStmt) stmts.push(domainStmt);
            stmts.push(
              db
                .prepare('DELETE FROM tombstones WHERE teacher_id = ? AND entity_type = ? AND entity_id = ?')
                .bind(teacherId, cfg.entityType, id),
              db
                .prepare(
                  `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
                   VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)
                   ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
                     server_seq=excluded.server_seq, revision=excluded.revision, deleted=0, deleted_at=NULL,
                     client_updated_at=excluded.client_updated_at, updated_at=excluded.updated_at, data_json=excluded.data_json`
                )
                .bind(teacherId, cfg.entityType, id, seq, rev, itemTs, now, JSON.stringify(finalData))
            );
          }
        }
      }

      const mergedProfile =
        conflictMode === 'merge_prefer_backup'
          ? mergeTeacherProfiles(meta.teacherProfile, snapshot.teacherProfile)
          : mergeTeacherProfiles(snapshot.teacherProfile, meta.teacherProfile);

      if (mergedProfile) {
        seq++;
        const profJson = JSON.stringify(mergedProfile);
        stmts.push(
          db
            .prepare(
              `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
               VALUES (?, 'teacherProfile', 'profile', ?, 1, 0, NULL, ?, ?, ?)
               ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
                 server_seq=excluded.server_seq, revision=sync_change_log.revision + 1, deleted=0, deleted_at=NULL,
                 client_updated_at=excluded.client_updated_at, updated_at=excluded.updated_at, data_json=excluded.data_json`
            )
            .bind(teacherId, seq, now, now, profJson),
          db
            .prepare(`UPDATE sync_meta SET server_seq = ?, teacher_profile_json = ?, updated_at = ? WHERE teacher_id = ?`)
            .bind(seq, profJson, now, teacherId)
        );
      } else if (stmts.length > 0) {
        stmts.push(
          db.prepare('UPDATE sync_meta SET server_seq = ?, updated_at = ? WHERE teacher_id = ?').bind(seq, now, teacherId)
        );
      }

      if (stmts.length > 0) {
        await db.batch(stmts);
      }
    }

    const updatedSnap = await collectTeacherBackupSnapshot(db, teacherId);
    const updatedMeta = await getOrInitSyncMeta(db, teacherId);
    return {
      restoredCounts: updatedSnap.recordCounts,
      serverSeq: updatedMeta.serverSeq,
      cursorEpoch: updatedMeta.cursorEpoch,
      dataPackage: {
        version: '2.0',
        userId: teacherId,
        serverSeq: updatedMeta.serverSeq,
        cursorEpoch: updatedMeta.cursorEpoch,
        lastSyncTime: updatedMeta.updatedAt,
        students: updatedSnap.students,
        groups: updatedSnap.groups,
        enrollments: updatedSnap.enrollments,
        privateLessons: updatedSnap.privateLessons,
        sessions: updatedSnap.sessions,
        attendance: updatedSnap.attendance,
        payments: updatedSnap.payments,
        creditLogs: updatedSnap.creditLogs,
        behaviorLogs: updatedSnap.behaviorLogs,
        studentReminders: updatedSnap.studentReminders,
        homeworkTests: updatedSnap.homeworkTests,
        homeworkAssignments: updatedSnap.homeworkAssignments,
        homeworkQuestionResults: updatedSnap.homeworkQuestionResults,
        monthlyInvoices: updatedSnap.monthlyInvoices,
        teacherProfile: updatedSnap.teacherProfile,
        tombstones: updatedSnap.tombstones,
        resetAllBefore: updatedSnap.resetAllBefore || undefined,
      },
    };
  });
}
