var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// server.ts
var server_exports = {};
__export(server_exports, {
  app: () => app,
  startServer: () => startServer
});
module.exports = __toCommonJS(server_exports);
var import_express = __toESM(require("express"), 1);
var import_fs2 = __toESM(require("fs"), 1);
var import_path2 = __toESM(require("path"), 1);
var import_cors = __toESM(require("cors"), 1);
var import_vite = require("vite");
var import_genai = require("@google/genai");
var import_dotenv = __toESM(require("dotenv"), 1);

// cloudflare/src/types.ts
var DatabaseUnavailableError = class extends Error {
  status = 503;
  retryable = true;
  errorCode = "DATABASE_UNAVAILABLE";
  causeCode;
  constructor(message = "\u062A\u0639\u0630\u0631 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0633\u062D\u0627\u0628\u064A\u0629 \u062D\u0627\u0644\u064A\u0627\u064B\u061B \u062A\u0645 \u062A\u0623\u0645\u064A\u0646 \u0628\u064A\u0627\u0646\u0627\u062A\u0643 \u0645\u062D\u0644\u064A\u0627\u064B \u0648\u0633\u064A\u064F\u0639\u0627\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B.", causeCode) {
    super(message);
    this.name = "DatabaseUnavailableError";
    this.causeCode = causeCode;
  }
};
var StorageUnavailableError = class extends Error {
  status = 503;
  retryable = true;
  errorCode = "R2_STORAGE_UNAVAILABLE";
  constructor(message = "\u062E\u062F\u0645\u0629 \u062A\u062E\u0632\u064A\u0646 \u0627\u0644\u0645\u0644\u0641\u0627\u062A \u0627\u0644\u0633\u062D\u0627\u0628\u064A\u0629 R2 \u063A\u064A\u0631 \u0645\u062A\u0627\u062D\u0629 \u062D\u0627\u0644\u064A\u0627\u064B.") {
    super(message);
    this.name = "StorageUnavailableError";
  }
};
var AuthDomainError = class extends Error {
  status;
  code;
  constructor(message, status = 401, code = "AUTHENTICATION_FAILED") {
    super(message);
    this.name = "AuthDomainError";
    this.status = status;
    this.code = code;
  }
};
var SyncDomainError = class extends Error {
  status;
  code;
  extra;
  constructor(message, status = 400, code = "SYNC_ERROR", extra) {
    super(message);
    this.name = "SyncDomainError";
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
};
var FileDomainError = class extends Error {
  status;
  code;
  constructor(message, status = 400, code = "FILE_ERROR") {
    super(message);
    this.name = "FileDomainError";
    this.status = status;
    this.code = code;
  }
};
var DriveDomainError = class extends Error {
  status;
  code;
  needsReconnect;
  constructor(message, status = 400, code = "DRIVE_ERROR", needsReconnect = false) {
    super(message);
    this.name = "DriveDomainError";
    this.status = status;
    this.code = code;
    this.needsReconnect = needsReconnect;
  }
};

// cloudflare/src/crypto.ts
var encoder = new TextEncoder();
var decoder = new TextDecoder();
function bytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}
function hexToBytes(hex) {
  const clean2 = hex.trim();
  if (clean2.length % 2 !== 0) {
    throw new Error("Invalid hex string length");
  }
  const out = new Uint8Array(clean2.length / 2);
  for (let i = 0; i < out.length; i++) {
    const byte = parseInt(clean2.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(byte)) throw new Error("Invalid hex byte");
    out[i] = byte;
  }
  return out;
}
function bytesToBase64(bytes) {
  let bin = "";
  const CHUNK = 32768;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, i + CHUNK);
    bin += String.fromCharCode(...slice);
  }
  return btoa(bin);
}
function base64ToBytes(b64) {
  const bin = atob(b64.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}
function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function base64UrlToBytes(b64Url) {
  let b64 = b64Url.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4 !== 0) b64 += "=";
  return base64ToBytes(b64);
}
function randomHex(numBytes = 32) {
  const buf = new Uint8Array(numBytes);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}
function randomBytes(numBytes = 32) {
  const buf = new Uint8Array(numBytes);
  crypto.getRandomValues(buf);
  return buf;
}
function timingSafeEqualBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}
function timingSafeEqualStrings(a, b) {
  return timingSafeEqualBytes(encoder.encode(a), encoder.encode(b));
}
async function sha256Hex(input) {
  const bytes = typeof input === "string" ? encoder.encode(input) : input;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return bytesToHex(new Uint8Array(digest));
}
async function sha256Bytes(input) {
  const bytes = typeof input === "string" ? encoder.encode(input) : input;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return new Uint8Array(digest);
}
var PASSWORD_PBKDF2_ITERATIONS = 5e4;
async function hashPasswordPbkdf2(password) {
  const salt = randomBytes(16);
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PASSWORD_PBKDF2_ITERATIONS,
      hash: "SHA-256"
    },
    keyMaterial,
    256
  );
  return `pbkdf2v1:${PASSWORD_PBKDF2_ITERATIONS}:${bytesToHex(salt)}:${bytesToHex(new Uint8Array(derived))}`;
}
async function verifyPasswordHash(password, storedHash) {
  const cleanHash = (storedHash || "").trim();
  if (!cleanHash) {
    return { valid: true, needsRehash: false, hasPasswordSet: false };
  }
  if (!password) {
    return { valid: false, needsRehash: false, hasPasswordSet: true };
  }
  if (cleanHash.startsWith("pbkdf2v1:")) {
    const parts = cleanHash.split(":");
    if (parts.length !== 4) {
      return { valid: false, needsRehash: false, hasPasswordSet: true };
    }
    const iterations = Number(parts[1]) || PASSWORD_PBKDF2_ITERATIONS;
    const salt = hexToBytes(parts[2]);
    const expected = hexToBytes(parts[3]);
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      encoder.encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );
    const derived = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          salt,
          iterations,
          hash: "SHA-256"
        },
        keyMaterial,
        expected.length * 8
      )
    );
    return {
      valid: timingSafeEqualBytes(derived, expected),
      needsRehash: false,
      hasPasswordSet: true
    };
  }
  if (/^[0-9a-f]{64}$/i.test(cleanHash)) {
    const actual = await sha256Bytes(password);
    const expected = hexToBytes(cleanHash);
    return {
      valid: timingSafeEqualBytes(actual, expected),
      needsRehash: true,
      hasPasswordSet: true
    };
  }
  return { valid: false, needsRehash: false, hasPasswordSet: true };
}
async function deriveAes256KeyFromSecret(secret, context = "") {
  const rawMaterial = await sha256Bytes(`${secret}:${context}`);
  return crypto.subtle.importKey(
    "raw",
    rawMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
async function aes256GcmEncryptBytes(key, plaintext, aad) {
  const iv = randomBytes(12);
  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      ...aad ? { additionalData: encoder.encode(aad) } : {}
    },
    key,
    plaintext
  );
  return {
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(encrypted))
  };
}
async function aes256GcmDecryptBytes(key, ivB64, ciphertextB64, aad) {
  const iv = base64ToBytes(ivB64);
  const ct = base64ToBytes(ciphertextB64);
  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv,
      ...aad ? { additionalData: encoder.encode(aad) } : {}
    },
    key,
    ct
  );
  return new Uint8Array(decrypted);
}
async function encryptSecretToken(tokenPlaintext, masterSecret, teacherId) {
  const key = await deriveAes256KeyFromSecret(masterSecret, `drive-oauth-token:${teacherId}`);
  const { ivB64, ciphertextB64 } = await aes256GcmEncryptBytes(
    key,
    encoder.encode(tokenPlaintext),
    `teacher:${teacherId}`
  );
  return `v1:${ivB64}:${ciphertextB64}`;
}
async function decryptSecretToken(encryptedBlob, masterSecret, teacherId) {
  const parts = String(encryptedBlob || "").split(":");
  if (parts.length !== 3 || parts[0] !== "v1") {
    throw new Error("Malformed encrypted token format");
  }
  const key = await deriveAes256KeyFromSecret(masterSecret, `drive-oauth-token:${teacherId}`);
  const plain = await aes256GcmDecryptBytes(key, parts[1], parts[2], `teacher:${teacherId}`);
  return decoder.decode(plain);
}
var BACKUP_KDF_ITERATIONS = 5e4;
async function deriveKekFromPassphrase(passphraseOrRecoveryCode, saltB64, iterations = BACKUP_KDF_ITERATIONS) {
  const normalized = passphraseOrRecoveryCode.trim();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(normalized),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: base64ToBytes(saltB64),
      iterations,
      hash: "SHA-256"
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
function generateRecoveryKeyCode() {
  const bytes = randomBytes(24);
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let raw = "";
  for (let i = 0; i < bytes.length; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `CLSY-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20, 24)}`;
}
async function wrapDekWithPassphrase(dekBytes, passphrase, saltB64, teacherId) {
  const kek = await deriveKekFromPassphrase(passphrase, saltB64, BACKUP_KDF_ITERATIONS);
  const { ivB64, ciphertextB64 } = await aes256GcmEncryptBytes(
    kek,
    dekBytes,
    `classy-backup-dek:${teacherId}`
  );
  return `pbkdf2:${ivB64}:${ciphertextB64}`;
}
async function unwrapDekWithPassphrase(wrappedBlob, passphrase, saltB64, teacherId) {
  const parts = String(wrappedBlob || "").split(":");
  if (parts.length !== 3 || parts[0] !== "pbkdf2") {
    throw new Error("Malformed user-wrapped DEK");
  }
  const kek = await deriveKekFromPassphrase(passphrase, saltB64, BACKUP_KDF_ITERATIONS);
  return aes256GcmDecryptBytes(kek, parts[1], parts[2], `classy-backup-dek:${teacherId}`);
}
async function wrapDekWithServerMaster(dekBytes, masterSecret, teacherId) {
  const kek = await deriveAes256KeyFromSecret(masterSecret, `backup-escrow:${teacherId}`);
  const { ivB64, ciphertextB64 } = await aes256GcmEncryptBytes(
    kek,
    dekBytes,
    `classy-escrow:${teacherId}`
  );
  return `srv1:${ivB64}:${ciphertextB64}`;
}
async function unwrapDekWithServerMaster(wrappedBlob, masterSecret, teacherId) {
  const parts = String(wrappedBlob || "").split(":");
  if (parts.length !== 3 || parts[0] !== "srv1") {
    throw new Error("Malformed server-wrapped DEK");
  }
  const kek = await deriveAes256KeyFromSecret(masterSecret, `backup-escrow:${teacherId}`);
  return aes256GcmDecryptBytes(kek, parts[1], parts[2], `classy-escrow:${teacherId}`);
}
async function signHmacState(payload, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  const payloadB64 = bytesToBase64Url(encoder.encode(payload));
  const sigB64 = bytesToBase64Url(new Uint8Array(sig));
  return `${payloadB64}.${sigB64}`;
}
async function verifyHmacState(token, secret) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return null;
  try {
    const payloadBytes = base64UrlToBytes(parts[0]);
    const sigBytes = base64UrlToBytes(parts[1]);
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      payloadBytes
    );
    if (!valid) return null;
    return decoder.decode(payloadBytes);
  } catch {
    return null;
  }
}
async function signUploadUrlToken(payload, secret) {
  return signHmacState(JSON.stringify(payload), secret);
}
async function verifyUploadUrlToken(token, secret) {
  const raw = await verifyHmacState(token, secret);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed?.uploadId || !parsed?.fileId || !parsed?.teacherId || !parsed?.expMs) {
      return null;
    }
    if (Date.now() > Number(parsed.expMs)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// cloudflare/src/syncEngine.ts
var ACCESS_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1e3;
var REFRESH_TOKEN_TTL_MS = 180 * 24 * 60 * 60 * 1e3;
var MAX_CAS_RETRIES = 6;
var RECOVERY_PIN_MIN_LENGTH = 6;
var RECOVERY_PIN_MAX_ATTEMPTS = 5;
var RECOVERY_PIN_LOCK_MS = 15 * 60 * 1e3;
var RECOVERY_PIN_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1e3;
var RECOVERY_PIN_STATE_PREFIX = "recovery_pin_state:";
var RECOVERY_PIN_BLOCKLIST = /* @__PURE__ */ new Set([
  "123456",
  "1234567",
  "12345678",
  "123456789",
  "000000",
  "111111",
  "121212",
  "123123",
  "123321",
  "654321",
  "112233",
  "666666",
  "888888",
  "999999"
]);
var ENTITY_CONFIG = [
  { entityType: "student", field: "students", table: "students" },
  { entityType: "group", field: "groups", table: "groups" },
  { entityType: "enrollment", field: "enrollments", table: "enrollments" },
  { entityType: "privateLesson", field: "privateLessons", table: "private_lessons" },
  { entityType: "session", field: "sessions", table: "sessions" },
  { entityType: "attendance", field: "attendance", table: "attendance" },
  { entityType: "payment", field: "payments", table: "payments" },
  { entityType: "creditLog", field: "creditLogs", table: "credit_logs" },
  { entityType: "behaviorLog", field: "behaviorLogs", table: "behavior_logs" },
  { entityType: "studentReminder", field: "studentReminders", table: "student_reminders" },
  { entityType: "homeworkTest", field: "homeworkTests", table: "homework_tests" },
  { entityType: "homeworkAssignment", field: "homeworkAssignments", table: "homework_assignments" },
  { entityType: "homeworkQuestionResult", field: "homeworkQuestionResults", table: "homework_question_results" },
  { entityType: "monthlyInvoice", field: "monthlyInvoices", table: "monthly_invoices" }
];
var ENTITY_MAP = new Map(
  ENTITY_CONFIG.map((c) => [c.entityType, c])
);
var SUPPORTED_ENTITY_TYPES = /* @__PURE__ */ new Set([
  ...ENTITY_CONFIG.map((c) => c.entityType),
  "teacherProfile",
  "systemReset"
]);
function parseSafeTime(str) {
  if (!str || typeof str !== "string") return 0;
  const ms = new Date(str).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}
function classifyDbError(err, context) {
  if (err instanceof DatabaseUnavailableError || err instanceof AuthDomainError || err instanceof SyncDomainError) {
    throw err;
  }
  const msg = String(err?.message || err || "D1 error");
  console.error(`[D1] ${context} failed: ${msg.slice(0, 160)}`);
  throw new DatabaseUnavailableError(
    "\u062A\u0639\u0630\u0631 \u062A\u0623\u0643\u064A\u062F \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0641\u064A \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0633\u062D\u0627\u0628\u064A\u0629 D1\u060C \u062A\u0645 \u062A\u0623\u0645\u064A\u0646 \u0628\u064A\u0627\u0646\u0627\u062A\u0643 \u0645\u062D\u0644\u064A\u0627\u064B \u0648\u0633\u064A\u064F\u0639\u0627\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B.",
    msg.slice(0, 80)
  );
}
function sanitizeJsonValue(val) {
  if (val === void 0) return null;
  return JSON.parse(JSON.stringify(val));
}
function stripSensitiveFieldsFromRecord(obj) {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(stripSensitiveFieldsFromRecord);
  const forbiddenKeys = /* @__PURE__ */ new Set([
    "password",
    "password_hash",
    "passwordHash",
    "offlinePasswordHash",
    "authToken",
    "auth_token",
    "refreshToken",
    "refresh_token",
    "encrypted_refresh_token",
    "recoveryPin",
    "recovery_pin",
    "securityAnswer",
    "active_tokens",
    "active_refresh_token_hashes"
  ]);
  const clean2 = {};
  for (const [k, v] of Object.entries(obj)) {
    if (forbiddenKeys.has(k)) continue;
    clean2[k] = v && typeof v === "object" ? stripSensitiveFieldsFromRecord(v) : v;
  }
  return clean2;
}
var teacherLocks = /* @__PURE__ */ new Map();
async function withTeacherLock(teacherId, fn) {
  const prev = teacherLocks.get(teacherId) || Promise.resolve();
  let release;
  const cur = new Promise((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => cur, () => cur);
  teacherLocks.set(teacherId, chained);
  await prev.catch(() => {
  });
  try {
    return await fn();
  } finally {
    release();
    if (teacherLocks.get(teacherId) === chained) {
      teacherLocks.delete(teacherId);
    }
  }
}
async function probeD1Health(db) {
  const start = Date.now();
  try {
    await db.prepare("SELECT 1 AS ok").first();
    return { connected: true, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      errorCode: String(err?.message || "D1_PROBE_FAILED").slice(0, 80)
    };
  }
}
async function createAuthSession(db, teacherId, extraStatements = []) {
  const token = randomHex(32);
  const refreshToken = randomHex(32);
  const [tokenHash, refreshHash] = await Promise.all([
    sha256Hex(token),
    sha256Hex(refreshToken)
  ]);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + ACCESS_TOKEN_TTL_MS).toISOString();
  const refreshExpiresAt = new Date(nowMs + REFRESH_TOKEN_TTL_MS).toISOString();
  await db.batch([
    ...extraStatements,
    db.prepare(
      `INSERT INTO auth_sessions (
          token_hash, refresh_token_hash, teacher_id, expires_at, refresh_expires_at, revoked_at, created_at, last_used_at
        ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`
    ).bind(tokenHash, refreshHash, teacherId, expiresAt, refreshExpiresAt, nowIso, nowIso),
    db.prepare(`UPDATE teachers SET last_login_at = ?, updated_at = ? WHERE id = ?`).bind(nowIso, nowIso, teacherId)
  ]);
  return { token, refreshToken };
}
async function authenticateTeacher(db, identifierOrParams, explicitPassword) {
  let clean2 = "";
  let password = explicitPassword;
  if (typeof identifierOrParams === "object" && identifierOrParams !== null) {
    clean2 = (identifierOrParams.identifier || identifierOrParams.email || identifierOrParams.phone || "").trim();
    if (!password) password = identifierOrParams.password;
  } else if (typeof identifierOrParams === "string") {
    clean2 = identifierOrParams.trim();
  }
  if (!clean2) {
    throw new AuthDomainError(
      "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0623\u0648 \u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u0623\u0648 \u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645",
      400,
      "MISSING_IDENTIFIER"
    );
  }
  let teacher = null;
  try {
    const cleanLower = clean2.toLowerCase();
    teacher = await db.prepare(
      `SELECT * FROM teachers
         WHERE id = ? OR LOWER(email) = ? OR phone = ? OR name = ?
         LIMIT 1`
    ).bind(clean2, cleanLower, clean2, clean2).first();
  } catch (err) {
    classifyDbError(err, "authenticateTeacher.lookup");
  }
  if (!teacher) {
    throw new AuthDomainError(
      "\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u062D\u0633\u0627\u0628 \u0645\u0633\u062C\u0644 \u0628\u0647\u0630\u0627 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0623\u0648 \u0627\u0644\u0647\u0627\u062A\u0641 \u0641\u064A \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0627\u0644\u0633\u062D\u0627\u0628\u064A",
      401,
      "USER_NOT_FOUND"
    );
  }
  const pwdCheck = await verifyPasswordHash(password || "", teacher.password_hash);
  if (pwdCheck.hasPasswordSet && !pwdCheck.valid) {
    throw new AuthDomainError(
      "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629\u060C \u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u0623\u0643\u062F \u0648\u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0645\u062C\u062F\u062F\u0627\u064B",
      401,
      "INVALID_CREDENTIALS"
    );
  }
  const extra = [];
  if (pwdCheck.needsRehash && password) {
    const rehashed = await hashPasswordPbkdf2(password);
    extra.push(db.prepare("UPDATE teachers SET password_hash = ? WHERE id = ?").bind(rehashed, teacher.id));
  }
  const storedRecoveryPin = (teacher.recovery_pin || "").trim();
  if (storedRecoveryPin) {
    if (!isRecoveryPinHashed(storedRecoveryPin) && isGuessableRecoveryPin(storedRecoveryPin)) {
      extra.push(db.prepare("UPDATE teachers SET recovery_pin = ? WHERE id = ?").bind("", teacher.id));
    } else {
      extra.push(
        recoveryPinStateStatement(db, teacher.id, {
          failedAttempts: 0,
          lockedUntil: null,
          pinSetAt: (/* @__PURE__ */ new Date()).toISOString()
        })
      );
    }
  }
  try {
    const { token, refreshToken } = await createAuthSession(db, teacher.id, extra);
    const updated = await db.prepare("SELECT * FROM teachers WHERE id = ?").bind(teacher.id).first();
    return { user: updated || teacher, token, refreshToken };
  } catch (err) {
    classifyDbError(err, "authenticateTeacher.session");
  }
}
async function registerTeacher(db, account) {
  const cleanEmail = (account.email || "").trim().toLowerCase();
  const cleanPhone = (account.phone || "").trim();
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  try {
    if (cleanEmail) {
      const existing = await db.prepare("SELECT * FROM teachers WHERE LOWER(email) = ? LIMIT 1").bind(cleanEmail).first();
      if (existing) {
        const pwdCheck = await verifyPasswordHash(account.password || "", existing.password_hash);
        if (pwdCheck.hasPasswordSet && !pwdCheck.valid) {
          throw new AuthDomainError(
            "\u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0645\u0633\u062C\u0644 \u0628\u0627\u0644\u0641\u0639\u0644 \u0628\u062D\u0633\u0627\u0628 \u0622\u062E\u0631 \u0628\u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0645\u062E\u062A\u0644\u0641\u0629.",
            409,
            "EMAIL_ALREADY_REGISTERED"
          );
        }
        const extra = [];
        if (pwdCheck.needsRehash && account.password) {
          const rehashed = await hashPasswordPbkdf2(account.password);
          extra.push(db.prepare("UPDATE teachers SET password_hash = ? WHERE id = ?").bind(rehashed, existing.id));
        }
        const { token: token2, refreshToken: refreshToken2 } = await createAuthSession(db, existing.id, extra);
        return { user: existing, token: token2, refreshToken: refreshToken2 };
      }
    }
    const teacherId = (account.id || `acc_${Date.now()}_${randomHex(4)}`).replace(/[\/\s]/g, "_");
    const pwdHash = account.password ? await hashPasswordPbkdf2(account.password) : "";
    const rawRecoveryPin = (account.recoveryPin || "").trim();
    const recoveryPinHash = rawRecoveryPin ? await hashPasswordPbkdf2(assertUsableRecoveryPin(rawRecoveryPin)) : "";
    const newTeacher = {
      id: teacherId,
      email: cleanEmail || `${teacherId}@teachermanager.local`,
      name: (account.name || "\u0645\u0639\u0644\u0645").trim() || "\u0645\u0639\u0644\u0645",
      phone: cleanPhone,
      subject: account.subject || "\u0639\u0627\u0645",
      center_or_school: account.centerOrSchool || "",
      password_hash: pwdHash,
      recovery_pin: recoveryPinHash,
      created_at: nowIso,
      updated_at: nowIso,
      last_login_at: nowIso
    };
    const insertTeacher = db.prepare(
      `INSERT INTO teachers (
          id, email, name, phone, subject, center_or_school, password_hash, recovery_pin, created_at, updated_at, last_login_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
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
    const initMeta = db.prepare(
      `INSERT OR IGNORE INTO sync_meta (teacher_id, server_seq, earliest_valid_seq, cursor_epoch, reset_all_before, teacher_profile_json, version, updated_at)
         VALUES (?, 0, 0, 1, NULL, NULL, '2.0', ?)`
    ).bind(newTeacher.id, nowIso);
    const { token, refreshToken } = await createAuthSession(db, newTeacher.id, [insertTeacher, initMeta]);
    return { user: newTeacher, token, refreshToken };
  } catch (err) {
    classifyDbError(err, "registerTeacher");
  }
}
async function refreshTeacherSession(db, refreshToken) {
  const cleanRt = (refreshToken || "").trim();
  if (cleanRt.length < 16) return null;
  try {
    const rtHash = await sha256Hex(cleanRt);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const row = await db.prepare(
      `SELECT s.token_hash, s.teacher_id, s.refresh_expires_at, s.revoked_at
         FROM auth_sessions s
         WHERE s.refresh_token_hash = ? AND s.revoked_at IS NULL AND s.refresh_expires_at > ?
         LIMIT 1`
    ).bind(rtHash, nowIso).first();
    if (!row) return null;
    const teacher = await db.prepare("SELECT * FROM teachers WHERE id = ? LIMIT 1").bind(row.teacher_id).first();
    if (!teacher) return null;
    const revokeOld = db.prepare("UPDATE auth_sessions SET revoked_at = ? WHERE token_hash = ?").bind(nowIso, row.token_hash);
    const { token, refreshToken: nextRefreshToken } = await createAuthSession(db, teacher.id, [revokeOld]);
    return { user: teacher, token, refreshToken: nextRefreshToken };
  } catch (err) {
    classifyDbError(err, "refreshTeacherSession");
  }
}
async function revokeTeacherSessionByToken(db, token, teacherId) {
  const clean2 = (token || "").trim();
  if (!clean2) return;
  try {
    const tokenHash = await sha256Hex(clean2);
    await db.prepare("UPDATE auth_sessions SET revoked_at = ? WHERE token_hash = ? AND teacher_id = ?").bind((/* @__PURE__ */ new Date()).toISOString(), tokenHash, teacherId).run();
  } catch (err) {
    classifyDbError(err, "revokeTeacherSessionByToken");
  }
}
function isRecoveryPinHashed(stored) {
  return (stored || "").trim().startsWith("pbkdf2v1:");
}
function isGuessableRecoveryPin(pin) {
  const clean2 = (pin || "").trim();
  if (!clean2) return true;
  return RECOVERY_PIN_BLOCKLIST.has(clean2) || /^(\d)\1+$/.test(clean2);
}
function assertUsableRecoveryPin(rawPin) {
  const pin = String(rawPin || "").trim();
  if (!/^\d{6,12}$/.test(pin)) {
    throw new AuthDomainError(
      `\u0643\u0648\u062F \u0627\u0644\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u064A\u062C\u0628 \u0623\u0646 \u064A\u062A\u0643\u0648\u0646 \u0645\u0646 ${RECOVERY_PIN_MIN_LENGTH} \u0625\u0644\u0649 12 \u0631\u0642\u0645\u0627\u064B.`,
      400,
      "WEAK_RECOVERY_PIN"
    );
  }
  if (isGuessableRecoveryPin(pin)) {
    throw new AuthDomainError(
      "\u0643\u0648\u062F \u0627\u0644\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u0647\u0630\u0627 \u0634\u0627\u0626\u0639 \u0648\u0633\u0647\u0644 \u0627\u0644\u062A\u062E\u0645\u064A\u0646\u060C \u064A\u0631\u062C\u0649 \u0627\u062E\u062A\u064A\u0627\u0631 \u0643\u0648\u062F \u0622\u062E\u0631.",
      400,
      "WEAK_RECOVERY_PIN"
    );
  }
  return pin;
}
async function readRecoveryPinState(db, teacherId) {
  try {
    const row = await db.prepare("SELECT value FROM app_metadata WHERE key = ? LIMIT 1").bind(`${RECOVERY_PIN_STATE_PREFIX}${teacherId}`).first();
    if (!row || !row.value) return { failedAttempts: 0, lockedUntil: null, pinSetAt: null };
    const parsed = JSON.parse(row.value);
    return {
      failedAttempts: Number(parsed.failedAttempts) || 0,
      lockedUntil: typeof parsed.lockedUntil === "string" ? parsed.lockedUntil : null,
      pinSetAt: typeof parsed.pinSetAt === "string" ? parsed.pinSetAt : null
    };
  } catch (err) {
    classifyDbError(err, "readRecoveryPinState");
  }
}
function recoveryPinStateStatement(db, teacherId, state) {
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  return db.prepare(
    `INSERT INTO app_metadata (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).bind(`${RECOVERY_PIN_STATE_PREFIX}${teacherId}`, JSON.stringify(state), nowIso);
}
async function verifyRecoveryPin(provided, storedPin) {
  const cleanStored = (storedPin || "").trim();
  if (isRecoveryPinHashed(cleanStored)) {
    const result = await verifyPasswordHash(provided, cleanStored);
    return { valid: result.valid, needsRehash: result.needsRehash };
  }
  return { valid: timingSafeEqualStrings(provided, cleanStored), needsRehash: true };
}
async function resetTeacherPassword(db, identifier, newPassword, recoveryPin) {
  const rawIdentifier = (identifier || "").trim();
  const clean2 = rawIdentifier.toLowerCase();
  if (!clean2) {
    throw new AuthDomainError("\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0623\u0648 \u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641", 400, "MISSING_IDENTIFIER");
  }
  if (!newPassword || String(newPassword).length < 4) {
    throw new AuthDomainError("\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u064A\u062C\u0628 \u0623\u0644\u0627 \u062A\u0642\u0644 \u0639\u0646 4 \u0623\u062D\u0631\u0641", 400, "WEAK_PASSWORD");
  }
  const providedPin = (recoveryPin || "").trim();
  if (!providedPin) {
    throw new AuthDomainError("\u0643\u0648\u062F \u0627\u0644\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u0627\u0644\u0633\u0631\u064A (PIN) \u0645\u0637\u0644\u0648\u0628.", 400, "MISSING_RECOVERY_PIN");
  }
  let teacher = null;
  try {
    teacher = await db.prepare("SELECT * FROM teachers WHERE LOWER(email) = ? OR phone = ? LIMIT 1").bind(clean2, rawIdentifier).first();
  } catch (err) {
    classifyDbError(err, "resetTeacherPassword.lookup");
  }
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const invalidPin = () => new AuthDomainError("\u0643\u0648\u062F \u0627\u0644\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u0627\u0644\u0633\u0631\u064A (PIN) \u063A\u064A\u0631 \u0635\u062D\u064A\u062D.", 403, "INVALID_RECOVERY_PIN");
  if (!teacher) {
    throw invalidPin();
  }
  const pinState = await readRecoveryPinState(db, teacher.id);
  const lockedUntil = (pinState.lockedUntil || "").trim();
  if (lockedUntil && lockedUntil > nowIso) {
    const minutesLeft = Math.max(1, Math.ceil((new Date(lockedUntil).getTime() - nowMs) / 6e4));
    throw new AuthDomainError(
      `\u062A\u0645 \u0625\u064A\u0642\u0627\u0641 \u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0627\u0644\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u0645\u0624\u0642\u062A\u0627\u064B \u0628\u0639\u062F ${RECOVERY_PIN_MAX_ATTEMPTS} \u0645\u062D\u0627\u0648\u0644\u0627\u062A \u062E\u0627\u0637\u0626\u0629. \u062D\u0627\u0648\u0644 \u0645\u062C\u062F\u062F\u0627\u064B \u0628\u0639\u062F ${minutesLeft} \u062F\u0642\u064A\u0642\u0629.`,
      429,
      "RECOVERY_LOCKED"
    );
  }
  const storedPin = (teacher.recovery_pin || "").trim();
  if (!storedPin || !isRecoveryPinHashed(storedPin) && isGuessableRecoveryPin(storedPin)) {
    throw invalidPin();
  }
  if (pinState.pinSetAt && nowMs - new Date(pinState.pinSetAt).getTime() > RECOVERY_PIN_MAX_AGE_MS) {
    throw new AuthDomainError(
      "\u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u0629 \u0643\u0648\u062F \u0627\u0644\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u0628\u0639\u062F \u0641\u062A\u0631\u0629 \u0637\u0648\u064A\u0644\u0629 \u0628\u062F\u0648\u0646 \u062A\u0633\u062C\u064A\u0644 \u062F\u062E\u0648\u0644. \u0633\u062C\u0651\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0628\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u062B\u0645 \u0639\u064A\u0651\u0646 \u0643\u0648\u062F \u0627\u0633\u062A\u0631\u062F\u0627\u062F \u062C\u062F\u064A\u062F\u0627\u064B.",
      403,
      "RECOVERY_PIN_EXPIRED"
    );
  }
  const pinCheck = await verifyRecoveryPin(providedPin, storedPin);
  if (!pinCheck.valid) {
    const attempts = pinState.failedAttempts + 1;
    const lockUntil = attempts >= RECOVERY_PIN_MAX_ATTEMPTS ? new Date(nowMs + RECOVERY_PIN_LOCK_MS).toISOString() : null;
    try {
      await recoveryPinStateStatement(db, teacher.id, {
        failedAttempts: lockUntil ? 0 : attempts,
        lockedUntil: lockUntil,
        pinSetAt: pinState.pinSetAt
      }).run();
    } catch (err) {
      classifyDbError(err, "resetTeacherPassword.attempts");
    }
    if (lockUntil) {
      throw new AuthDomainError(
        `\u062A\u0645 \u0625\u064A\u0642\u0627\u0641 \u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0627\u0644\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u0645\u0624\u0642\u062A\u0627\u064B \u0628\u0639\u062F ${RECOVERY_PIN_MAX_ATTEMPTS} \u0645\u062D\u0627\u0648\u0644\u0627\u062A \u062E\u0627\u0637\u0626\u0629. \u062D\u0627\u0648\u0644 \u0645\u062C\u062F\u062F\u0627\u064B \u0628\u0639\u062F 15 \u062F\u0642\u064A\u0642\u0629.`,
        429,
        "RECOVERY_LOCKED"
      );
    }
    throw invalidPin();
  }
  const newHash = await hashPasswordPbkdf2(newPassword);
  const nextStoredPin = pinCheck.needsRehash ? await hashPasswordPbkdf2(providedPin) : storedPin;
  try {
    await db.batch([
      db.prepare("UPDATE teachers SET password_hash = ?, recovery_pin = ?, updated_at = ? WHERE id = ?").bind(newHash, nextStoredPin, nowIso, teacher.id),
      db.prepare("UPDATE auth_sessions SET revoked_at = ? WHERE teacher_id = ? AND revoked_at IS NULL").bind(nowIso, teacher.id),
      recoveryPinStateStatement(db, teacher.id, {
        failedAttempts: 0,
        lockedUntil: null,
        pinSetAt: pinState.pinSetAt || nowIso
      })
    ]);
  } catch (err) {
    classifyDbError(err, "resetTeacherPassword.update");
  }
  return {
    success: true,
    message: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0628\u0646\u062C\u0627\u062D \u0641\u064A \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0627\u0644\u0633\u062D\u0627\u0628\u064A \u0648\u062A\u062C\u062F\u064A\u062F \u062C\u0644\u0633\u0629 \u0627\u0644\u0623\u0645\u0627\u0646."
  };
}
async function setRecoveryPin(db, teacherId, currentPassword, newRecoveryPin) {
  const pin = assertUsableRecoveryPin(newRecoveryPin);
  let teacher = null;
  try {
    teacher = await db.prepare("SELECT * FROM teachers WHERE id = ? LIMIT 1").bind(teacherId).first();
  } catch (err) {
    classifyDbError(err, "setRecoveryPin.lookup");
  }
  if (!teacher) {
    throw new AuthDomainError("\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0627\u0644\u062D\u0633\u0627\u0628.", 404, "USER_NOT_FOUND");
  }
  const pwdCheck = await verifyPasswordHash(currentPassword || "", teacher.password_hash);
  if (!pwdCheck.hasPasswordSet || !pwdCheck.valid) {
    throw new AuthDomainError("\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629.", 403, "INVALID_CREDENTIALS");
  }
  const pinHash = await hashPasswordPbkdf2(pin);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  try {
    await db.batch([
      db.prepare("UPDATE teachers SET recovery_pin = ?, updated_at = ? WHERE id = ?").bind(pinHash, nowIso, teacher.id),
      recoveryPinStateStatement(db, teacher.id, {
        failedAttempts: 0,
        lockedUntil: null,
        pinSetAt: nowIso
      })
    ]);
  } catch (err) {
    classifyDbError(err, "setRecoveryPin.update");
  }
  return { success: true, message: "\u062A\u0645 \u062D\u0641\u0638 \u0643\u0648\u062F \u0627\u0644\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u0627\u0644\u062C\u062F\u064A\u062F." };
}
async function getTeacherByToken(db, token) {
  const cleanToken = (token || "").trim();
  if (!cleanToken) return null;
  try {
    const tokenHash = await sha256Hex(cleanToken);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const teacher = await db.prepare(
      `SELECT t.* FROM auth_sessions s
         JOIN teachers t ON t.id = s.teacher_id
         WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?
         LIMIT 1`
    ).bind(tokenHash, nowIso).first();
    return teacher || null;
  } catch (err) {
    classifyDbError(err, "getTeacherByToken");
  }
}
async function getOrInitSyncMeta(db, teacherId) {
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(
    `INSERT OR IGNORE INTO sync_meta (teacher_id, server_seq, earliest_valid_seq, cursor_epoch, reset_all_before, teacher_profile_json, version, updated_at)
       VALUES (?, 0, 0, 1, NULL, NULL, '2.0', ?)`
  ).bind(teacherId, nowIso).run();
  const row = await db.prepare("SELECT * FROM sync_meta WHERE teacher_id = ? LIMIT 1").bind(teacherId).first();
  let teacherProfile = null;
  if (row?.teacher_profile_json) {
    try {
      teacherProfile = JSON.parse(row.teacher_profile_json);
    } catch {
    }
  }
  return {
    serverSeq: Number(row?.server_seq || 0),
    earliestValidSeq: Number(row?.earliest_valid_seq || 0),
    cursorEpoch: Number(row?.cursor_epoch || 1),
    resetAllBefore: row?.reset_all_before ?? null,
    teacherProfile,
    version: row?.version || "2.0",
    updatedAt: row?.updated_at || nowIso
  };
}
function rowToDeltaRecord(r) {
  let data = null;
  if (!r.deleted && r.data_json) {
    try {
      data = JSON.parse(r.data_json);
    } catch {
    }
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
    data
  };
}
function assertValidCursor(meta, sinceSeq, cursorEpoch) {
  if (!Number.isFinite(sinceSeq) || sinceSeq < 0 || sinceSeq > meta.serverSeq) {
    throw new SyncDomainError(
      "\u0645\u0624\u0634\u0631 \u0627\u0644\u0645\u0632\u0627\u0645\u0646\u0629 (cursor) \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u062E\u0627\u0631\u062C \u0627\u0644\u0646\u0637\u0627\u0642\u061B \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0643\u0627\u0645\u0644\u0629.",
      409,
      "CURSOR_INVALID",
      {
        cursorResetRequired: true,
        currentEpoch: meta.cursorEpoch,
        headServerSeq: meta.serverSeq,
        earliestValidSeq: meta.earliestValidSeq
      }
    );
  }
  if (cursorEpoch !== void 0 && Number.isFinite(cursorEpoch) && cursorEpoch > 0 && cursorEpoch !== meta.cursorEpoch) {
    throw new SyncDomainError(
      "\u062A\u063A\u064A\u0651\u0631 \u0639\u0647\u062F \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0633\u062D\u0627\u0628\u064A\u0629 (cursor epoch)\u061B \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0643\u0627\u0645\u0644\u0629.",
      409,
      "CURSOR_INVALID",
      {
        cursorResetRequired: true,
        currentEpoch: meta.cursorEpoch,
        headServerSeq: meta.serverSeq,
        earliestValidSeq: meta.earliestValidSeq
      }
    );
  }
  if (sinceSeq > 0 && sinceSeq < meta.earliestValidSeq) {
    throw new SyncDomainError(
      "\u0645\u0624\u0634\u0631 \u0627\u0644\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u062D\u0644\u064A \u0623\u0642\u062F\u0645 \u0645\u0646 \u0646\u0642\u0637\u0629 \u0627\u0644\u0635\u064A\u0627\u0646\u0629 \u0627\u0644\u0633\u062D\u0627\u0628\u064A\u0629\u061B \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0643\u0627\u0645\u0644\u0629.",
      409,
      "CURSOR_INVALID",
      {
        cursorResetRequired: true,
        currentEpoch: meta.cursorEpoch,
        headServerSeq: meta.serverSeq,
        earliestValidSeq: meta.earliestValidSeq
      }
    );
  }
  return Math.floor(sinceSeq);
}
var VALID_STUDENT_STATUSES = /* @__PURE__ */ new Set(["active", "inactive", "archived", "suspended"]);
var VALID_SESSION_STATUSES = /* @__PURE__ */ new Set(["scheduled", "completed", "cancelled"]);
function validateDomainOperation(entityType, opType, entityId, payload) {
  if (!entityId || typeof entityId !== "string" || entityId.length > 160) {
    return "Invalid entityId";
  }
  if (opType === "delete" || opType === "reset" || opType === "profile") {
    return null;
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "Upsert payload must be a JSON object";
  }
  switch (entityType) {
    case "student": {
      const name = String(payload.name || "").trim();
      if (!name) return "Student name is required";
      if (payload.status && !VALID_STUDENT_STATUSES.has(String(payload.status))) {
        return `Invalid student status: ${payload.status}`;
      }
      return null;
    }
    case "group": {
      const name = String(payload.name || "").trim();
      if (!name) return "Group name is required";
      if (payload.type && payload.type !== "group" && payload.type !== "private") {
        return `Invalid group type: ${payload.type}`;
      }
      return null;
    }
    case "enrollment": {
      if (!payload.studentId) {
        return "Enrollment requires studentId";
      }
      const svc = String(payload.serviceType || "group");
      if (svc !== "group" && svc !== "private") {
        return `Invalid enrollment serviceType: ${svc}`;
      }
      if (svc === "group" && !payload.groupId) {
        return "Enrollment requires both studentId and groupId";
      }
      if (String(payload.groupId || "").startsWith("private_synthetic_") || String(payload.id || "").startsWith("private_synthetic_")) {
        return "Private lessons cannot create synthetic group enrollments";
      }
      return null;
    }
    case "privateLesson": {
      if (!payload.studentId || !payload.subject) {
        return "Private lesson requires studentId and subject";
      }
      return null;
    }
    case "session": {
      if (!payload.date) return "Session date is required";
      if (payload.status && !VALID_SESSION_STATUSES.has(String(payload.status))) {
        return `Invalid session status: ${payload.status}`;
      }
      return null;
    }
    case "attendance": {
      if (!payload.sessionId || !payload.studentId) {
        return "Attendance requires sessionId and studentId";
      }
      return null;
    }
    case "payment": {
      if (!payload.studentId) return "Payment requires studentId";
      const amt = Number(payload.amount);
      if (!Number.isFinite(amt) || amt < 0) {
        return "Payment amount must be a valid non-negative number";
      }
      return null;
    }
    case "studentReminder": {
      if (!payload.studentId) return "Student reminder requires studentId";
      if (!String(payload.title || "").trim()) return "Student reminder title is required";
      const mode = String(payload.scheduleMode || "fixed");
      if (mode !== "fixed" && mode !== "next_lesson") {
        return `Invalid reminder scheduleMode: ${mode}`;
      }
      if (mode === "fixed" && !payload.targetDate) {
        return "Fixed reminder requires targetDate";
      }
      if (payload.status && payload.status !== "pending" && payload.status !== "completed") {
        return `Invalid reminder status: ${payload.status}`;
      }
      return null;
    }
    default:
      return null;
  }
}
function buildDomainUpsertStatement(db, teacherId, entityType, entityId, data, clientTs, nowIso, serverSeq, revision) {
  const payloadWithMeta = { ...data, revision, updatedAt: data?.updatedAt || clientTs || nowIso };
  const json = JSON.stringify(payloadWithMeta);
  const createdAt = String(data?.createdAt || data?.joinedAt || data?.recordedAt || clientTs || nowIso);
  const updatedAt = String(data?.updatedAt || clientTs || nowIso);
  switch (entityType) {
    case "student": {
      const status = VALID_STUDENT_STATUSES.has(String(data?.status || "active")) ? String(data?.status || "active") : "active";
      return db.prepare(
        `INSERT INTO students (teacher_id, id, name, status, grade_level, phone, parent_phone, profile_photo_file_id, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             name=excluded.name, status=excluded.status, grade_level=excluded.grade_level,
             phone=excluded.phone, parent_phone=excluded.parent_phone,
             profile_photo_file_id=COALESCE(excluded.profile_photo_file_id, students.profile_photo_file_id),
             revision=excluded.revision, updated_at=excluded.updated_at,
             deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.name || ""),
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
    case "group":
      return db.prepare(
        `INSERT INTO groups (teacher_id, id, name, subject, type, billing_type, default_price, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             name=excluded.name, subject=excluded.subject, type=excluded.type,
             billing_type=excluded.billing_type, default_price=excluded.default_price,
             revision=excluded.revision, updated_at=excluded.updated_at,
             deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.name || ""),
        data?.subject || null,
        data?.type === "private" ? "private" : "group",
        String(data?.billingType || data?.billingMode || "monthly"),
        Number(data?.defaultPrice || 0),
        revision,
        createdAt,
        updatedAt,
        serverSeq,
        json
      );
    case "enrollment":
      return db.prepare(
        `INSERT INTO enrollments (teacher_id, id, student_id, group_id, service_type, billing_type, status, custom_price, joined_at, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             student_id=excluded.student_id, group_id=excluded.group_id, service_type=excluded.service_type,
             billing_type=excluded.billing_type, status=excluded.status, custom_price=excluded.custom_price,
             joined_at=excluded.joined_at, revision=excluded.revision, updated_at=excluded.updated_at,
             deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.studentId || ""),
        String(data?.groupId || ""),
        data?.serviceType === "private" ? "private" : "group",
        String(data?.billingType || data?.billingMode || "monthly"),
        String(data?.status || "active"),
        Number(data?.customPrice || 0),
        String(data?.joinedAt || createdAt),
        revision,
        createdAt,
        updatedAt,
        serverSeq,
        json
      );
    case "privateLesson":
      return db.prepare(
        `INSERT INTO private_lessons (teacher_id, id, student_id, subject, billing_mode, price_per_session, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             student_id=excluded.student_id, subject=excluded.subject, billing_mode=excluded.billing_mode,
             price_per_session=excluded.price_per_session, revision=excluded.revision, updated_at=excluded.updated_at,
             deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.studentId || ""),
        String(data?.subject || ""),
        String(data?.billingMode || data?.billingType || "per_session"),
        Number(data?.pricePerSession || 0),
        revision,
        createdAt,
        updatedAt,
        serverSeq,
        json
      );
    case "session": {
      const status = VALID_SESSION_STATUSES.has(String(data?.status || "scheduled")) ? String(data?.status || "scheduled") : "scheduled";
      return db.prepare(
        `INSERT INTO sessions (teacher_id, id, group_id, enrollment_id, student_id, date, start_time, month, year, status, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             group_id=excluded.group_id, enrollment_id=excluded.enrollment_id, student_id=excluded.student_id,
             date=excluded.date, start_time=excluded.start_time, month=excluded.month, year=excluded.year,
             status=excluded.status, revision=excluded.revision, updated_at=excluded.updated_at,
             deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.groupId || ""),
        data?.enrollmentId || null,
        data?.studentId || null,
        String(data?.date || ""),
        String(data?.startTime || ""),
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
    case "attendance":
      return db.prepare(
        `INSERT INTO attendance (teacher_id, id, session_id, student_id, enrollment_id, status, is_charged, revision, recorded_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             session_id=excluded.session_id, student_id=excluded.student_id, enrollment_id=excluded.enrollment_id,
             status=excluded.status, is_charged=excluded.is_charged, recorded_at=excluded.recorded_at,
             revision=excluded.revision, updated_at=excluded.updated_at, deleted=0, deleted_at=NULL,
             server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.sessionId || ""),
        String(data?.studentId || ""),
        data?.enrollmentId || null,
        String(data?.status || "present"),
        data?.isCharged === false ? 0 : 1,
        revision,
        String(data?.recordedAt || createdAt),
        updatedAt,
        serverSeq,
        json
      );
    case "payment":
      return db.prepare(
        `INSERT INTO payments (teacher_id, id, student_id, enrollment_id, group_id, amount, payment_type, date, month, year, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             student_id=excluded.student_id, enrollment_id=excluded.enrollment_id, group_id=excluded.group_id,
             amount=excluded.amount, payment_type=excluded.payment_type, date=excluded.date,
             month=excluded.month, year=excluded.year, revision=excluded.revision, updated_at=excluded.updated_at,
             deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.studentId || ""),
        data?.enrollmentId || null,
        data?.groupId || null,
        Number(data?.amount || 0),
        String(data?.paymentType || "custom_amount"),
        String(data?.date || ""),
        Number(data?.month || 1),
        Number(data?.year || 2026),
        revision,
        createdAt,
        updatedAt,
        serverSeq,
        json
      );
    case "creditLog":
      return db.prepare(
        `INSERT INTO credit_logs (teacher_id, id, enrollment_id, student_id, group_id, type, sessions_delta, date, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             enrollment_id=excluded.enrollment_id, student_id=excluded.student_id, group_id=excluded.group_id,
             type=excluded.type, sessions_delta=excluded.sessions_delta, date=excluded.date,
             revision=excluded.revision, updated_at=excluded.updated_at, deleted=0, deleted_at=NULL,
             server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.enrollmentId || ""),
        String(data?.studentId || ""),
        String(data?.groupId || ""),
        String(data?.type || "adjustment"),
        Number(data?.sessionsDelta || 0),
        String(data?.date || ""),
        revision,
        createdAt,
        updatedAt,
        serverSeq,
        json
      );
    case "behaviorLog":
      return db.prepare(
        `INSERT INTO behavior_logs (teacher_id, id, student_id, group_id, session_id, category, points, timestamp, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             student_id=excluded.student_id, group_id=excluded.group_id, session_id=excluded.session_id,
             category=excluded.category, points=excluded.points, timestamp=excluded.timestamp,
             revision=excluded.revision, updated_at=excluded.updated_at, deleted=0, deleted_at=NULL,
             server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.studentId || ""),
        data?.groupId || null,
        data?.sessionId || null,
        String(data?.category || "neutral"),
        Number(data?.points || 0),
        String(data?.timestamp || createdAt),
        revision,
        createdAt,
        updatedAt,
        serverSeq,
        json
      );
    case "studentReminder": {
      const mode = data?.scheduleMode === "next_lesson" ? "next_lesson" : "fixed";
      const status = data?.status === "completed" ? "completed" : "pending";
      return db.prepare(
        `INSERT INTO student_reminders (teacher_id, id, student_id, title, schedule_mode, target_date, target_time, scheduled_at, status, completed_at, notified_at, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             student_id=excluded.student_id, title=excluded.title, schedule_mode=excluded.schedule_mode,
             target_date=excluded.target_date, target_time=excluded.target_time, scheduled_at=excluded.scheduled_at,
             status=excluded.status, completed_at=excluded.completed_at, notified_at=excluded.notified_at,
             revision=excluded.revision, updated_at=excluded.updated_at, deleted=0, deleted_at=NULL,
             server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.studentId || ""),
        String(data?.title || ""),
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
    case "homeworkTest":
      return db.prepare(
        `INSERT INTO homework_tests (teacher_id, id, title, subject, status, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             title=excluded.title, subject=excluded.subject, status=excluded.status,
             revision=excluded.revision, updated_at=excluded.updated_at, deleted=0, deleted_at=NULL,
             server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.title || ""),
        data?.subject || null,
        String(data?.status || "active"),
        revision,
        createdAt,
        updatedAt,
        serverSeq,
        json
      );
    case "homeworkAssignment":
      return db.prepare(
        `INSERT INTO homework_assignments (teacher_id, id, test_id, student_id, group_id, status, assigned_at, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             test_id=excluded.test_id, student_id=excluded.student_id, group_id=excluded.group_id,
             status=excluded.status, assigned_at=excluded.assigned_at, revision=excluded.revision,
             updated_at=excluded.updated_at, deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.testId || ""),
        String(data?.studentId || ""),
        data?.groupId || null,
        String(data?.status || "PENDING"),
        String(data?.assignedAt || createdAt),
        revision,
        createdAt,
        updatedAt,
        serverSeq,
        json
      );
    case "homeworkQuestionResult":
      return db.prepare(
        `INSERT INTO homework_question_results (teacher_id, id, assignment_id, is_correct, points_scored, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             assignment_id=excluded.assignment_id, is_correct=excluded.is_correct,
             points_scored=excluded.points_scored, revision=excluded.revision,
             updated_at=excluded.updated_at, deleted=0, deleted_at=NULL, server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.assignmentId || ""),
        data?.isCorrect ? 1 : 0,
        Number(data?.pointsScored || 0),
        revision,
        createdAt,
        updatedAt,
        serverSeq,
        json
      );
    case "monthlyInvoice":
      return db.prepare(
        `INSERT INTO monthly_invoices (teacher_id, id, student_id, enrollment_id, month, year, status, amount_due, amount_paid, revision, created_at, updated_at, deleted, deleted_at, server_seq, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(teacher_id, id) DO UPDATE SET
             student_id=excluded.student_id, enrollment_id=excluded.enrollment_id,
             month=excluded.month, year=excluded.year, status=excluded.status,
             amount_due=excluded.amount_due, amount_paid=excluded.amount_paid,
             revision=excluded.revision, updated_at=excluded.updated_at, deleted=0, deleted_at=NULL,
             server_seq=excluded.server_seq, data_json=excluded.data_json`
      ).bind(
        teacherId,
        entityId,
        String(data?.studentId || ""),
        data?.enrollmentId || null,
        Number(data?.month || 1),
        Number(data?.year || 2026),
        String(data?.status || "unpaid"),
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
function buildDomainDeleteStatement(db, teacherId, entityType, entityId, deletedAt, serverSeq, revision) {
  const cfg = ENTITY_MAP.get(entityType);
  if (!cfg) return null;
  return db.prepare(
    `UPDATE ${cfg.table}
       SET deleted = 1, deleted_at = ?, updated_at = ?, server_seq = ?, revision = ?
       WHERE teacher_id = ? AND id = ?`
  ).bind(deletedAt, deletedAt, serverSeq, revision, teacherId, entityId);
}
function resolveUpsertConflict(entityType, existing, incomingData, incomingTsStr, baseRevision, resetAllBefore) {
  const incomingTime = parseSafeTime(incomingTsStr);
  const resetTime = parseSafeTime(resetAllBefore);
  if (resetTime > 0 && incomingTime > 0 && incomingTime <= resetTime) {
    return {
      accept: false,
      data: existing?.data ?? null,
      clientUpdatedAt: existing?.clientUpdatedAt || incomingTsStr,
      nextRevision: existing?.revision || 1,
      errorCode: "RESET_BARRIER_REJECTED",
      error: "Operation timestamp precedes cloud reset barrier",
      conflictWinner: "server"
    };
  }
  const sanitizedIncoming = sanitizeJsonValue(incomingData);
  if (!existing) {
    return {
      accept: true,
      data: { ...sanitizedIncoming, revision: 1 },
      clientUpdatedAt: incomingTsStr,
      nextRevision: 1,
      conflictWinner: "client"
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
        errorCode: "TOMBSTONE_CONFLICT",
        error: "Deleted entity cannot be resurrected by an older or concurrent offline edit",
        conflictWinner: "server"
      };
    }
    const nextRev2 = curRev + 1;
    return {
      accept: true,
      data: { ...sanitizedIncoming, revision: nextRev2 },
      clientUpdatedAt: incomingTsStr,
      nextRevision: nextRev2,
      conflictWinner: "client"
    };
  }
  const existingTime = parseSafeTime(
    existing.clientUpdatedAt || existing.data?.updatedAt || existing.data?.recordedAt || existing.data?.createdAt || existing.updatedAt
  );
  const existingData = existing.data || {};
  const isStaleBaseRev = typeof baseRevision === "number" && Number.isFinite(baseRevision) && baseRevision > 0 && baseRevision < curRev;
  if (entityType === "session" && sanitizedIncoming?.status === "completed" && existingData?.status !== "completed") {
    const nextRev2 = curRev + 1;
    const merged2 = sanitizeJsonValue({ ...existingData, ...sanitizedIncoming, status: "completed", revision: nextRev2 });
    return {
      accept: true,
      data: merged2,
      clientUpdatedAt: incomingTime > existingTime ? incomingTsStr : existing.clientUpdatedAt,
      nextRevision: nextRev2,
      conflictWinner: "merged"
    };
  }
  if (entityType === "session" && existingData?.status === "completed" && sanitizedIncoming?.status === "scheduled") {
    const nextRev2 = curRev + 1;
    if (existingTime > incomingTime || isStaleBaseRev) {
      return {
        accept: false,
        data: existingData,
        clientUpdatedAt: existing.clientUpdatedAt,
        nextRevision: curRev,
        errorCode: "COMPLETED_SESSION_PROTECTED",
        error: "Cannot revert a completed session back to scheduled",
        conflictWinner: "server"
      };
    }
    const merged2 = sanitizeJsonValue({ ...existingData, ...sanitizedIncoming, status: "completed", revision: nextRev2 });
    return {
      accept: true,
      data: merged2,
      clientUpdatedAt: incomingTsStr || existing.clientUpdatedAt,
      nextRevision: nextRev2,
      conflictWinner: "merged"
    };
  }
  if (existingTime > incomingTime && incomingTime > 0) {
    return {
      accept: false,
      data: existingData,
      clientUpdatedAt: existing.clientUpdatedAt,
      nextRevision: curRev,
      errorCode: isStaleBaseRev ? "STALE_REVISION_CONFLICT" : "STALE_TIMESTAMP_CONFLICT",
      error: "Newer revision already committed on cloud",
      conflictWinner: "server"
    };
  }
  const nextRev = curRev + 1;
  const merged = sanitizeJsonValue({ ...existingData, ...sanitizedIncoming, revision: nextRev });
  return {
    accept: true,
    data: merged,
    clientUpdatedAt: incomingTsStr || existing.clientUpdatedAt,
    nextRevision: nextRev,
    conflictWinner: isStaleBaseRev ? "merged" : "client"
  };
}
function resolveDeleteConflict(existing, deletedAtStr, resetAllBefore) {
  const delTime = parseSafeTime(deletedAtStr) || Date.now();
  const resetTime = parseSafeTime(resetAllBefore);
  if (resetTime > 0 && delTime <= resetTime) {
    return {
      accept: false,
      deletedAt: deletedAtStr,
      nextRevision: existing?.revision || 1,
      errorCode: "RESET_BARRIER_REJECTED",
      error: "Delete timestamp precedes cloud reset barrier"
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
        nextRevision: curRev
      };
    }
    return { accept: true, deletedAt: deletedAtStr, nextRevision: curRev + 1 };
  }
  const existingTime = parseSafeTime(
    existing.clientUpdatedAt || existing.data?.updatedAt || existing.data?.recordedAt || existing.data?.createdAt
  );
  if (existingTime > delTime) {
    return {
      accept: false,
      deletedAt: deletedAtStr,
      nextRevision: curRev,
      errorCode: "STALE_DELETE_CONFLICT",
      error: "Cloud record was modified more recently than this delete operation"
    };
  }
  return { accept: true, deletedAt: deletedAtStr, nextRevision: curRev + 1 };
}
function mergeTeacherProfiles(existingProfile, incomingProfile) {
  if (!incomingProfile && !existingProfile) return null;
  const base = { ...existingProfile || {} };
  if (incomingProfile && typeof incomingProfile === "object") {
    for (const [k, v] of Object.entries(incomingProfile)) {
      if (v !== void 0 && v !== null && v !== "") {
        base[k] = v;
      } else if (!(k in base)) {
        base[k] = v;
      }
    }
  }
  return sanitizeJsonValue(base);
}
async function applySyncOperations(db, teacherId, ops, sinceSeq = 0, cursorEpoch) {
  if (!teacherId) {
    throw new AuthDomainError("Missing authenticated teacherId", 401, "UNAUTHORIZED");
  }
  if (!Array.isArray(ops)) {
    throw new SyncDomainError("Invalid ops payload: expected an array", 400, "INVALID_SYNC_OPS");
  }
  return withTeacherLock(teacherId, async () => {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const parsedOps = ops.map((op) => {
      if (!op || !op.opId || !op.entityType || !op.entityId || !op.opType) {
        return { op, payload: null, valid: false, errorCode: "MALFORMED_OP", error: "Malformed operation fields" };
      }
      if (!SUPPORTED_ENTITY_TYPES.has(op.entityType)) {
        return {
          op,
          payload: null,
          valid: false,
          errorCode: "UNSUPPORTED_ENTITY_TYPE",
          error: `Unsupported entityType: ${op.entityType}`
        };
      }
      let payload = op.payload;
      if (payload === void 0 && typeof op.payloadJson === "string") {
        try {
          payload = JSON.parse(op.payloadJson);
        } catch {
          return { op, payload: null, valid: false, errorCode: "MALFORMED_JSON", error: "Malformed payloadJson" };
        }
      }
      const normalizedPayload = payload ?? {};
      const domainError = validateDomainOperation(op.entityType, op.opType, op.entityId, normalizedPayload);
      if (domainError) {
        return {
          op,
          payload: normalizedPayload,
          valid: false,
          errorCode: "VALIDATION_ERROR",
          error: domainError
        };
      }
      return { op, payload: normalizedPayload, valid: true };
    });
    const staticInvalidResults = [];
    for (const item of parsedOps) {
      if (!item.valid && item.op?.opId) {
        staticInvalidResults.push({
          opId: item.op.opId,
          entityType: item.op.entityType || "unknown",
          entityId: item.op.entityId || "unknown",
          status: "validation_error",
          errorCode: item.errorCode || "VALIDATION_ERROR",
          error: item.error || "Invalid operation"
        });
      }
    }
    const validOps = parsedOps.filter((x) => x.valid);
    for (let attempt = 0; attempt < MAX_CAS_RETRIES; attempt++) {
      try {
        const meta = await getOrInitSyncMeta(db, teacherId);
        const safeSince = assertValidCursor(meta, sinceSeq, cursorEpoch);
        const uniqueOpIds = Array.from(new Set(validOps.map((v) => v.op.opId)));
        const priorOpMap = /* @__PURE__ */ new Map();
        for (let i = 0; i < uniqueOpIds.length; i += 80) {
          const chunk = uniqueOpIds.slice(i, i + 80);
          const placeholders = chunk.map(() => "?").join(",");
          const res = await db.prepare(
            `SELECT op_id, outcome_status, server_seq, resulting_revision, error_code, error_message
               FROM sync_operations WHERE teacher_id = ? AND op_id IN (${placeholders})`
          ).bind(teacherId, ...chunk).all();
          for (const r of res.results || []) {
            priorOpMap.set(String(r.op_id), r);
          }
        }
        const existingMap = /* @__PURE__ */ new Map();
        const uniqueEntityIds = Array.from(
          new Set(
            validOps.filter((v) => !priorOpMap.has(v.op.opId) && v.op.entityType !== "systemReset").map((v) => v.op.entityId)
          )
        );
        for (let i = 0; i < uniqueEntityIds.length; i += 80) {
          const chunk = uniqueEntityIds.slice(i, i + 80);
          const placeholders = chunk.map(() => "?").join(",");
          const res = await db.prepare(
            `SELECT * FROM sync_change_log WHERE teacher_id = ? AND entity_id IN (${placeholders})`
          ).bind(teacherId, ...chunk).all();
          for (const row of res.results || []) {
            existingMap.set(`${row.entity_type}::${row.entity_id}`, rowToDeltaRecord(row));
          }
        }
        const ackedOpIds = [];
        const rejectedOps = [];
        const opResultsById = /* @__PURE__ */ new Map();
        for (const inv of staticInvalidResults) {
          rejectedOps.push({ opId: inv.opId, errorCode: inv.errorCode, error: inv.error || "Validation error" });
          opResultsById.set(inv.opId, inv);
        }
        let seq = meta.serverSeq;
        let latestResetIso = meta.resetAllBefore;
        const batchStatements = [];
        let resetRequestedTs = null;
        let newOpsApplied = 0;
        const seenInBatch = /* @__PURE__ */ new Set();
        for (const { op, payload } of validOps) {
          if (seenInBatch.has(op.opId)) {
            const existingRes = opResultsById.get(op.opId);
            if (existingRes) continue;
          }
          seenInBatch.add(op.opId);
          const prior = priorOpMap.get(op.opId);
          if (prior) {
            if (prior.outcome_status === "accepted") {
              ackedOpIds.push(op.opId);
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: "already_applied",
                serverSeq: Number(prior.server_seq || 0),
                revision: Number(prior.resulting_revision || 1)
              });
            } else {
              rejectedOps.push({
                opId: op.opId,
                errorCode: prior.error_code || "REJECTED",
                error: prior.error_message || "Operation previously rejected"
              });
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: prior.outcome_status === "validation_error" ? "validation_error" : "rejected",
                serverSeq: Number(prior.server_seq || 0),
                revision: Number(prior.resulting_revision || 0),
                errorCode: prior.error_code || "REJECTED",
                error: prior.error_message || "Operation previously rejected"
              });
            }
            continue;
          }
          newOpsApplied++;
          const clientTs = op.clientTs || payload?.updatedAt || payload?.recordedAt || payload?.createdAt || now;
          const recKey = `${op.entityType}::${op.entityId}`;
          if (op.opType === "reset" || op.entityType === "systemReset") {
            const resetIso = String(payload?.resetAllBefore || clientTs || now);
            if (!latestResetIso || parseSafeTime(resetIso) > parseSafeTime(latestResetIso)) {
              latestResetIso = resetIso;
              meta.resetAllBefore = resetIso;
            }
            resetRequestedTs = latestResetIso;
            seq++;
            batchStatements.push(
              db.prepare(
                `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                   VALUES (?, ?, ?, ?, ?, 'accepted', ?, 1, NULL, NULL, ?, ?)`
              ).bind(teacherId, op.opId, op.entityType, op.entityId, op.opType, seq, clientTs, now)
            );
            ackedOpIds.push(op.opId);
            opResultsById.set(op.opId, {
              opId: op.opId,
              entityType: op.entityType,
              entityId: op.entityId,
              status: "accepted",
              serverSeq: seq,
              revision: 1
            });
            continue;
          }
          if (op.opType === "profile" || op.entityType === "teacherProfile") {
            const profKey = "teacherProfile::profile";
            const mergedProfile = mergeTeacherProfiles(
              meta.teacherProfile,
              stripSensitiveFieldsFromRecord(payload)
            );
            meta.teacherProfile = mergedProfile;
            seq++;
            const nextRev = (existingMap.get(profKey)?.revision || 0) + 1;
            const nextRec = {
              entityType: "teacherProfile",
              entityId: "profile",
              deleted: false,
              deletedAt: null,
              clientUpdatedAt: clientTs,
              updatedAt: now,
              serverSeq: seq,
              revision: nextRev,
              data: mergedProfile
            };
            existingMap.set(profKey, nextRec);
            const profileJson = JSON.stringify(mergedProfile);
            batchStatements.push(
              db.prepare(
                `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
                   VALUES (?, 'teacherProfile', 'profile', ?, ?, 0, NULL, ?, ?, ?)
                   ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
                     server_seq=excluded.server_seq, revision=excluded.revision, deleted=0, deleted_at=NULL,
                     client_updated_at=excluded.client_updated_at, updated_at=excluded.updated_at, data_json=excluded.data_json`
              ).bind(teacherId, seq, nextRev, clientTs, now, profileJson),
              db.prepare(
                `INSERT INTO teacher_settings (teacher_id, teacher_profile_json, updated_at)
                   VALUES (?, ?, ?)
                   ON CONFLICT(teacher_id) DO UPDATE SET
                     teacher_profile_json=excluded.teacher_profile_json, updated_at=excluded.updated_at`
              ).bind(teacherId, profileJson, now),
              db.prepare(
                `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                   VALUES (?, ?, 'teacherProfile', 'profile', ?, 'accepted', ?, ?, NULL, NULL, ?, ?)`
              ).bind(teacherId, op.opId, op.opType, seq, nextRev, clientTs, now)
            );
            ackedOpIds.push(op.opId);
            opResultsById.set(op.opId, {
              opId: op.opId,
              entityType: "teacherProfile",
              entityId: "profile",
              status: "accepted",
              serverSeq: seq,
              revision: nextRev
            });
            continue;
          }
          const existing = existingMap.get(recKey);
          if (op.opType === "delete") {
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
                data: null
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
                db.prepare(
                  `INSERT INTO tombstones (teacher_id, entity_type, entity_id, deleted_at, server_seq, revision)
                     VALUES (?, ?, ?, ?, ?, ?)
                     ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
                       deleted_at=excluded.deleted_at, server_seq=excluded.server_seq, revision=excluded.revision`
                ).bind(teacherId, op.entityType, op.entityId, delRes.deletedAt, seq, delRes.nextRevision),
                db.prepare(
                  `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
                     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, NULL)
                     ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
                       server_seq=excluded.server_seq, revision=excluded.revision, deleted=1, deleted_at=excluded.deleted_at,
                       client_updated_at=excluded.client_updated_at, updated_at=excluded.updated_at, data_json=NULL`
                ).bind(
                  teacherId,
                  op.entityType,
                  op.entityId,
                  seq,
                  delRes.nextRevision,
                  delRes.deletedAt,
                  delRes.deletedAt,
                  now
                ),
                db.prepare(
                  `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                     VALUES (?, ?, ?, ?, ?, 'accepted', ?, ?, NULL, NULL, ?, ?)`
                ).bind(teacherId, op.opId, op.entityType, op.entityId, op.opType, seq, delRes.nextRevision, clientTs, now)
              );
              ackedOpIds.push(op.opId);
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: "accepted",
                serverSeq: seq,
                revision: delRes.nextRevision
              });
            } else if (delRes.errorCode) {
              batchStatements.push(
                db.prepare(
                  `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                     VALUES (?, ?, ?, ?, ?, 'rejected', ?, ?, ?, ?, ?, ?)`
                ).bind(
                  teacherId,
                  op.opId,
                  op.entityType,
                  op.entityId,
                  op.opType,
                  existing?.serverSeq || seq,
                  delRes.nextRevision,
                  delRes.errorCode,
                  delRes.error || "Delete rejected",
                  clientTs,
                  now
                )
              );
              rejectedOps.push({ opId: op.opId, errorCode: delRes.errorCode, error: delRes.error || "Delete rejected" });
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: "rejected",
                revision: delRes.nextRevision,
                errorCode: delRes.errorCode,
                error: delRes.error,
                conflictWinner: "server"
              });
            } else {
              batchStatements.push(
                db.prepare(
                  `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                     VALUES (?, ?, ?, ?, ?, 'accepted', ?, ?, NULL, NULL, ?, ?)`
                ).bind(teacherId, op.opId, op.entityType, op.entityId, op.opType, existing?.serverSeq || seq, delRes.nextRevision, clientTs, now)
              );
              ackedOpIds.push(op.opId);
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: "accepted",
                serverSeq: existing?.serverSeq || seq,
                revision: delRes.nextRevision
              });
            }
          } else {
            const cleanPayload = stripSensitiveFieldsFromRecord({
              ...payload,
              id: payload?.id || op.entityId,
              userId: teacherId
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
                data: upsertRes.data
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
                db.prepare("DELETE FROM tombstones WHERE teacher_id = ? AND entity_type = ? AND entity_id = ?").bind(teacherId, op.entityType, op.entityId),
                db.prepare(
                  `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
                     VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)
                     ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
                       server_seq=excluded.server_seq, revision=excluded.revision, deleted=0, deleted_at=NULL,
                       client_updated_at=excluded.client_updated_at, updated_at=excluded.updated_at, data_json=excluded.data_json`
                ).bind(
                  teacherId,
                  op.entityType,
                  op.entityId,
                  seq,
                  upsertRes.nextRevision,
                  upsertRes.clientUpdatedAt,
                  now,
                  JSON.stringify(upsertRes.data)
                ),
                db.prepare(
                  `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                     VALUES (?, ?, ?, ?, ?, 'accepted', ?, ?, NULL, NULL, ?, ?)`
                ).bind(teacherId, op.opId, op.entityType, op.entityId, op.opType, seq, upsertRes.nextRevision, clientTs, now)
              );
              ackedOpIds.push(op.opId);
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: "accepted",
                serverSeq: seq,
                revision: upsertRes.nextRevision,
                conflictWinner: upsertRes.conflictWinner
              });
            } else {
              batchStatements.push(
                db.prepare(
                  `INSERT OR IGNORE INTO sync_operations (teacher_id, op_id, entity_type, entity_id, op_type, outcome_status, server_seq, resulting_revision, error_code, error_message, client_ts, applied_at)
                     VALUES (?, ?, ?, ?, ?, 'rejected', ?, ?, ?, ?, ?, ?)`
                ).bind(
                  teacherId,
                  op.opId,
                  op.entityType,
                  op.entityId,
                  op.opType,
                  existing?.serverSeq || seq,
                  upsertRes.nextRevision,
                  upsertRes.errorCode || "CONFLICT_REJECTED",
                  upsertRes.error || "Conflict rejected by server authority",
                  clientTs,
                  now
                )
              );
              rejectedOps.push({
                opId: op.opId,
                errorCode: upsertRes.errorCode || "CONFLICT_REJECTED",
                error: upsertRes.error || "Conflict rejected by server authority"
              });
              opResultsById.set(op.opId, {
                opId: op.opId,
                entityType: op.entityType,
                entityId: op.entityId,
                status: "rejected",
                serverSeq: existing?.serverSeq || seq,
                revision: upsertRes.nextRevision,
                errorCode: upsertRes.errorCode,
                error: upsertRes.error,
                conflictWinner: "server"
              });
            }
          }
        }
        if (batchStatements.length > 0) {
          const casRes = await db.prepare(
            `UPDATE sync_meta
               SET server_seq = ?, reset_all_before = ?, teacher_profile_json = ?, updated_at = ?
               WHERE teacher_id = ? AND server_seq = ? AND cursor_epoch = ?`
          ).bind(
            seq,
            meta.resetAllBefore,
            meta.teacherProfile ? JSON.stringify(meta.teacherProfile) : null,
            now,
            teacherId,
            meta.serverSeq,
            meta.cursorEpoch
          ).run();
          if (!casRes.meta || casRes.meta.changes !== 1) {
            continue;
          }
          await db.batch(batchStatements);
        }
        let currentEpoch = meta.cursorEpoch;
        if (resetRequestedTs) {
          const resetRes = await resetUserCloudDataInternal(db, teacherId, resetRequestedTs);
          seq = Math.max(seq, resetRes.serverSeq);
          currentEpoch = resetRes.cursorEpoch;
        }
        let autoBackupDue = false;
        if (newOpsApplied > 0) {
          try {
            await db.prepare(
              `UPDATE google_drive_connections
                 SET syncs_since_last_backup = syncs_since_last_backup + 1, updated_at = ?
                 WHERE teacher_id = ? AND status = 'connected' AND backup_every_n_syncs > 0`
            ).bind(now, teacherId).run();
            const conn = await db.prepare(
              `SELECT backup_every_n_syncs, syncs_since_last_backup
                 FROM google_drive_connections
                 WHERE teacher_id = ? AND status = 'connected' LIMIT 1`
            ).bind(teacherId).first();
            if (conn && conn.backup_every_n_syncs > 0 && conn.syncs_since_last_backup >= conn.backup_every_n_syncs) {
              autoBackupDue = true;
            }
          } catch {
          }
        }
        const deltaRes = await db.prepare(
          `SELECT * FROM sync_change_log
             WHERE teacher_id = ? AND server_seq > ?
             ORDER BY server_seq ASC
             LIMIT 251`
        ).bind(teacherId, safeSince).all();
        const allDeltas = (deltaRes.results || []).map(rowToDeltaRecord);
        const hasMore = allDeltas.length > 250;
        const deltaRecords = hasMore ? allDeltas.slice(0, 250) : allDeltas;
        const topDeltaSeq = deltaRecords.length > 0 ? Number(deltaRecords[deltaRecords.length - 1].serverSeq || 0) : 0;
        const headServerSeq = Math.max(seq, topDeltaSeq);
        const returnedServerSeq = hasMore && topDeltaSeq > 0 ? topDeltaSeq : Math.max(headServerSeq, safeSince);
        const opResults = [];
        for (const item of parsedOps) {
          if (item.op?.opId && opResultsById.has(item.op.opId)) {
            opResults.push(opResultsById.get(item.op.opId));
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
          autoBackupDue
        };
      } catch (err) {
        if (err instanceof SyncDomainError) throw err;
        classifyDbError(err, "applySyncOperations");
      }
    }
    throw new SyncDomainError(
      "\u062A\u0639\u0627\u0631\u0636 \u062A\u0632\u0627\u0645\u0646 \u0645\u062A\u0632\u0627\u0645\u0646 \u0645\u0624\u0642\u062A\u061B \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.",
      409,
      "CAS_CONTENTION_RETRY",
      { retryable: true }
    );
  });
}
async function getSyncDeltaSince(db, teacherId, sinceSeq = 0, limit = 250, cursorEpoch) {
  if (!teacherId) {
    throw new AuthDomainError("Missing authenticated teacherId", 401, "UNAUTHORIZED");
  }
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 250));
  try {
    const meta = await getOrInitSyncMeta(db, teacherId);
    const safeSince = assertValidCursor(meta, sinceSeq, cursorEpoch);
    const deltaRes = await db.prepare(
      `SELECT * FROM sync_change_log
         WHERE teacher_id = ? AND server_seq > ?
         ORDER BY server_seq ASC
         LIMIT ?`
    ).bind(teacherId, safeSince, safeLimit + 1).all();
    const docs = (deltaRes.results || []).map(rowToDeltaRecord);
    const hasMore = docs.length > safeLimit;
    const records = hasMore ? docs.slice(0, safeLimit) : docs;
    const topRecordSeq = records.length > 0 ? Number(records[records.length - 1].serverSeq || 0) : 0;
    const headServerSeq = Math.max(meta.serverSeq, topRecordSeq);
    const serverSeq = hasMore && topRecordSeq > 0 ? topRecordSeq : Math.max(headServerSeq, safeSince);
    return {
      records,
      serverSeq,
      headServerSeq,
      cursorEpoch: meta.cursorEpoch,
      earliestValidSeq: meta.earliestValidSeq,
      hasMore,
      resetAllBefore: meta.resetAllBefore
    };
  } catch (err) {
    classifyDbError(err, "getSyncDeltaSince");
  }
}
async function resetUserCloudDataInternal(db, teacherId, resetTimestamp) {
  const effectiveResetIso = resetTimestamp || (/* @__PURE__ */ new Date()).toISOString();
  const resetTime = parseSafeTime(effectiveResetIso) || Date.now();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const meta = await getOrInitSyncMeta(db, teacherId);
  const existingResetTime = parseSafeTime(meta.resetAllBefore);
  const chosenResetIso = existingResetTime > resetTime && meta.resetAllBefore ? meta.resetAllBefore : effectiveResetIso;
  const chosenResetTime = parseSafeTime(chosenResetIso);
  const changeRows = await db.prepare("SELECT * FROM sync_change_log WHERE teacher_id = ?").bind(teacherId).all();
  let seq = meta.serverSeq;
  const stmts = [];
  for (const row of changeRows.results || []) {
    const rec = rowToDeltaRecord(row);
    if (rec.entityType === "teacherProfile" || rec.entityType === "systemReset") continue;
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
        db.prepare(
          `INSERT INTO tombstones (teacher_id, entity_type, entity_id, deleted_at, server_seq, revision)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
               deleted_at=excluded.deleted_at, server_seq=excluded.server_seq, revision=excluded.revision`
        ).bind(teacherId, rec.entityType, rec.entityId, chosenResetIso, seq, nextRev),
        db.prepare(
          `UPDATE sync_change_log
             SET deleted = 1, deleted_at = ?, client_updated_at = ?, updated_at = ?, server_seq = ?, revision = ?, data_json = NULL
             WHERE teacher_id = ? AND entity_type = ? AND entity_id = ?`
        ).bind(chosenResetIso, chosenResetIso, now, seq, nextRev, teacherId, rec.entityType, rec.entityId)
      );
    }
  }
  seq++;
  const nextEpoch = meta.cursorEpoch + 1;
  stmts.push(
    db.prepare(
      `UPDATE sync_meta
         SET server_seq = ?, cursor_epoch = ?, earliest_valid_seq = 0, reset_all_before = ?, updated_at = ?
         WHERE teacher_id = ?`
    ).bind(seq, nextEpoch, chosenResetIso, now, teacherId)
  );
  await db.batch(stmts);
  const [studentsCount, groupsCount, sessionsCount] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS cnt FROM students WHERE teacher_id = ? AND deleted = 0").bind(teacherId).first(),
    db.prepare("SELECT COUNT(*) AS cnt FROM groups WHERE teacher_id = ? AND deleted = 0").bind(teacherId).first(),
    db.prepare("SELECT COUNT(*) AS cnt FROM sessions WHERE teacher_id = ? AND deleted = 0").bind(teacherId).first()
  ]);
  return {
    resetAllBefore: chosenResetIso,
    serverSeq: seq,
    cursorEpoch: nextEpoch,
    verifiedActiveStudents: Number(studentsCount?.cnt || 0),
    verifiedActiveGroups: Number(groupsCount?.cnt || 0),
    verifiedActiveSessions: Number(sessionsCount?.cnt || 0)
  };
}
async function resetUserCloudData(db, teacherId, resetTimestamp) {
  return withTeacherLock(teacherId, () => resetUserCloudDataInternal(db, teacherId, resetTimestamp));
}
async function loadNormalizedTeacherEntities(db, teacherId) {
  const meta = await getOrInitSyncMeta(db, teacherId);
  const lists = {};
  for (const cfg of ENTITY_CONFIG) {
    const rows2 = await db.prepare(`SELECT data_json, revision FROM ${cfg.table} WHERE teacher_id = ? AND deleted = 0`).bind(teacherId).all();
    const items = [];
    for (const r of rows2.results || []) {
      try {
        const parsed = JSON.parse(r.data_json);
        items.push(stripSensitiveFieldsFromRecord({ ...parsed, revision: Number(r.revision || parsed.revision || 1) }));
      } catch {
      }
    }
    lists[cfg.field] = items;
  }
  const tombRows = await db.prepare("SELECT entity_type, entity_id, deleted_at FROM tombstones WHERE teacher_id = ?").bind(teacherId).all();
  const tombstones = (tombRows.results || []).map((t) => ({
    id: t.entity_id,
    entityType: t.entity_type,
    userId: teacherId,
    deletedAt: t.deleted_at
  }));
  return {
    meta,
    lists,
    tombstones
  };
}
async function collectTeacherBackupSnapshot(db, teacherId, options) {
  const [teacher, normalized, settingsRow] = await Promise.all([
    db.prepare("SELECT id, email, name, subject, center_or_school FROM teachers WHERE id = ? LIMIT 1").bind(teacherId).first(),
    loadNormalizedTeacherEntities(db, teacherId),
    db.prepare("SELECT * FROM teacher_settings WHERE teacher_id = ? LIMIT 1").bind(teacherId).first()
  ]);
  const parseJsonSafe = (raw) => {
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };
  const { lists, tombstones, meta } = normalized;
  const teacherProfile = stripSensitiveFieldsFromRecord(
    options?.extraSettings?.teacherProfile || meta.teacherProfile || parseJsonSafe(settingsRow?.teacher_profile_json)
  );
  const notificationSettings = stripSensitiveFieldsFromRecord(
    options?.extraSettings?.notificationSettings || parseJsonSafe(settingsRow?.notification_settings_json)
  );
  const appSettings = stripSensitiveFieldsFromRecord(
    options?.extraSettings?.appSettings || parseJsonSafe(settingsRow?.app_settings_json)
  );
  const counts = {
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
    tombstones: tombstones.length
  };
  return {
    schemaVersion: options?.schemaVersion || "1.0",
    appCompatibilityVersion: options?.appVersion || "2.2.0",
    teacherId,
    teacherMeta: {
      name: teacher?.name || teacherProfile?.name || "Teacher",
      email: teacher?.email || "",
      subject: teacher?.subject || teacherProfile?.subject || "",
      centerOrSchool: teacher?.center_or_school || teacherProfile?.centerOrSchool || ""
    },
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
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
    resetAllBefore: meta.resetAllBefore ?? null
  };
}
async function restoreTeacherBackupAtomically(db, teacherId, snapshot, conflictMode) {
  if (!snapshot || typeof snapshot !== "object") {
    throw new Error("Malformed decrypted backup snapshot");
  }
  return withTeacherLock(teacherId, async () => {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const meta = await getOrInitSyncMeta(db, teacherId);
    let seq = meta.serverSeq;
    let cursorEpoch = meta.cursorEpoch;
    const stmts = [];
    if (conflictMode === "replace_all") {
      cursorEpoch += 1;
      for (const cfg of ENTITY_CONFIG) {
        stmts.push(db.prepare(`DELETE FROM ${cfg.table} WHERE teacher_id = ?`).bind(teacherId));
      }
      stmts.push(
        db.prepare("DELETE FROM tombstones WHERE teacher_id = ?").bind(teacherId),
        db.prepare("DELETE FROM sync_change_log WHERE teacher_id = ?").bind(teacherId)
      );
      for (const t of snapshot.tombstones || []) {
        if (!t?.id || !t?.entityType) continue;
        seq++;
        const delAt = String(t.deletedAt || now);
        stmts.push(
          db.prepare(
            `INSERT INTO tombstones (teacher_id, entity_type, entity_id, deleted_at, server_seq, revision)
               VALUES (?, ?, ?, ?, ?, 1)`
          ).bind(teacherId, t.entityType, String(t.id), delAt, seq),
          db.prepare(
            `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
               VALUES (?, ?, ?, ?, 1, 1, ?, ?, ?, NULL)`
          ).bind(teacherId, t.entityType, String(t.id), seq, delAt, delAt, now)
        );
      }
      for (const cfg of ENTITY_CONFIG) {
        const list = Array.isArray(snapshot[cfg.field]) ? snapshot[cfg.field] : [];
        for (const rawItem of list) {
          if (!rawItem?.id) continue;
          seq++;
          const rev = Math.max(1, Number(rawItem.revision || 1));
          const cleanItem = stripSensitiveFieldsFromRecord({
            ...rawItem,
            userId: teacherId,
            revision: rev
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
            db.prepare(
              `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
                 VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)`
            ).bind(teacherId, cfg.entityType, String(cleanItem.id), seq, rev, ts, now, JSON.stringify(cleanItem))
          );
        }
      }
      const restoredProfile = snapshot.teacherProfile ? stripSensitiveFieldsFromRecord(snapshot.teacherProfile) : null;
      if (restoredProfile) {
        seq++;
        const profJson = JSON.stringify(restoredProfile);
        stmts.push(
          db.prepare(
            `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
               VALUES (?, 'teacherProfile', 'profile', ?, 1, 0, NULL, ?, ?, ?)`
          ).bind(teacherId, seq, now, now, profJson)
        );
      }
      stmts.push(
        db.prepare(
          `UPDATE sync_meta
             SET server_seq = ?, cursor_epoch = ?, earliest_valid_seq = 0, reset_all_before = ?, teacher_profile_json = ?, updated_at = ?
             WHERE teacher_id = ?`
        ).bind(
          seq,
          cursorEpoch,
          snapshot.resetAllBefore ?? null,
          restoredProfile ? JSON.stringify(restoredProfile) : null,
          now,
          teacherId
        ),
        db.prepare(
          `INSERT INTO teacher_settings (teacher_id, teacher_profile_json, notification_settings_json, app_settings_json, updated_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(teacher_id) DO UPDATE SET
               teacher_profile_json=excluded.teacher_profile_json,
               notification_settings_json=excluded.notification_settings_json,
               app_settings_json=excluded.app_settings_json,
               updated_at=excluded.updated_at`
        ).bind(
          teacherId,
          restoredProfile ? JSON.stringify(restoredProfile) : null,
          snapshot.notificationSettings ? JSON.stringify(snapshot.notificationSettings) : null,
          snapshot.appSettings ? JSON.stringify(snapshot.appSettings) : null,
          now
        )
      );
      await db.batch(stmts);
    } else {
      const currentRows = await db.prepare("SELECT * FROM sync_change_log WHERE teacher_id = ?").bind(teacherId).all();
      const existingMap = /* @__PURE__ */ new Map();
      for (const r of currentRows.results || []) {
        existingMap.set(`${r.entity_type}::${r.entity_id}`, rowToDeltaRecord(r));
      }
      for (const cfg of ENTITY_CONFIG) {
        const list = Array.isArray(snapshot[cfg.field]) ? snapshot[cfg.field] : [];
        for (const rawItem of list) {
          if (!rawItem?.id) continue;
          const id = String(rawItem.id);
          const recKey = `${cfg.entityType}::${id}`;
          const existing = existingMap.get(recKey);
          const cleanItem = stripSensitiveFieldsFromRecord({
            ...rawItem,
            userId: teacherId
          });
          const itemTs = String(
            cleanItem.updatedAt || cleanItem.recordedAt || cleanItem.createdAt || snapshot.createdAt || now
          );
          let shouldApply = false;
          let finalData = cleanItem;
          if (!existing || existing.deleted) {
            shouldApply = true;
          } else if (conflictMode === "merge_prefer_backup") {
            shouldApply = true;
            if (cfg.entityType === "session" && existing.data?.status === "completed" && cleanItem.status === "scheduled") {
              finalData = { ...cleanItem, status: "completed" };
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
              db.prepare("DELETE FROM tombstones WHERE teacher_id = ? AND entity_type = ? AND entity_id = ?").bind(teacherId, cfg.entityType, id),
              db.prepare(
                `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
                   VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)
                   ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
                     server_seq=excluded.server_seq, revision=excluded.revision, deleted=0, deleted_at=NULL,
                     client_updated_at=excluded.client_updated_at, updated_at=excluded.updated_at, data_json=excluded.data_json`
              ).bind(teacherId, cfg.entityType, id, seq, rev, itemTs, now, JSON.stringify(finalData))
            );
          }
        }
      }
      const mergedProfile = conflictMode === "merge_prefer_backup" ? mergeTeacherProfiles(meta.teacherProfile, snapshot.teacherProfile) : mergeTeacherProfiles(snapshot.teacherProfile, meta.teacherProfile);
      if (mergedProfile) {
        seq++;
        const profJson = JSON.stringify(mergedProfile);
        stmts.push(
          db.prepare(
            `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
               VALUES (?, 'teacherProfile', 'profile', ?, 1, 0, NULL, ?, ?, ?)
               ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
                 server_seq=excluded.server_seq, revision=sync_change_log.revision + 1, deleted=0, deleted_at=NULL,
                 client_updated_at=excluded.client_updated_at, updated_at=excluded.updated_at, data_json=excluded.data_json`
          ).bind(teacherId, seq, now, now, profJson),
          db.prepare(`UPDATE sync_meta SET server_seq = ?, teacher_profile_json = ?, updated_at = ? WHERE teacher_id = ?`).bind(seq, profJson, now, teacherId)
        );
      } else if (stmts.length > 0) {
        stmts.push(
          db.prepare("UPDATE sync_meta SET server_seq = ?, updated_at = ? WHERE teacher_id = ?").bind(seq, now, teacherId)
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
        version: "2.0",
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
        resetAllBefore: updatedSnap.resetAllBefore || void 0
      }
    };
  });
}

// cloudflare/src/r2Storage.ts
var UPLOAD_URL_TTL_MS = 15 * 60 * 1e3;
var PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
var ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;
var MIME_TO_EXTENSIONS = {
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "application/pdf": ["pdf"],
  "text/plain": ["txt"]
};
var PROFILE_PHOTO_MIMES = /* @__PURE__ */ new Set(["image/jpeg", "image/png", "image/webp"]);
var VALID_CATEGORIES = /* @__PURE__ */ new Set([
  "student_profile_photo",
  "student_attachment",
  "homework_attachment",
  "general"
]);
function getBucket(env) {
  if (!env.BUCKET) {
    throw new StorageUnavailableError(
      "\u062A\u062E\u0632\u064A\u0646 \u0627\u0644\u0645\u0644\u0641\u0627\u062A \u0627\u0644\u0633\u062D\u0627\u0628\u064A (Cloudflare R2) \u063A\u064A\u0631 \u0645\u0647\u064A\u0623 \u062D\u0627\u0644\u064A\u0627\u064B\u061B \u0645\u0637\u0644\u0648\u0628 \u0631\u0628\u0637 \u062D\u0627\u0648\u064A\u0629 R2 (BUCKET) \u0642\u0628\u0644 \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645."
    );
  }
  return env.BUCKET;
}
function getR2ConfigStatus(env) {
  const bucketBound = Boolean(env.BUCKET);
  const signingConfigured = Boolean((env.JWT_HMAC_SECRET || "").trim());
  const missingConfig = [];
  if (!bucketBound) missingConfig.push("BUCKET");
  if (!signingConfigured) missingConfig.push("JWT_HMAC_SECRET");
  return {
    configured: bucketBound && signingConfigured,
    bucketBound,
    signingConfigured,
    missingConfig
  };
}
function getUploadHmacSecret(env) {
  const s = (env.JWT_HMAC_SECRET || "").trim();
  if (!s) {
    throw new FileDomainError(
      "\u062E\u062F\u0645\u0629 \u0631\u0641\u0639 \u0627\u0644\u0645\u0644\u0641\u0627\u062A \u0625\u0644\u0649 Cloudflare R2 \u062A\u062A\u0637\u0644\u0628 \u0625\u0639\u062F\u0627\u062F JWT_HMAC_SECRET \u0639\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645 \u0642\u0628\u0644 \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645.",
      503,
      "R2_CONFIG_REQUIRED"
    );
  }
  return s;
}
function sanitizeFileName(rawName) {
  const baseOnly = String(rawName || "file.bin").replace(/\\/g, "/").split("/").pop() || "file.bin";
  const cleaned = baseOnly.replace(/[^a-zA-Z0-9._\-\u0600-\u06FF]/g, "_").slice(0, 120) || "file.bin";
  const dotIdx = cleaned.lastIndexOf(".");
  const ext = dotIdx >= 0 ? cleaned.slice(dotIdx + 1).toLowerCase() : "";
  return { safeName: cleaned, ext };
}
function serializeFileRecord(row) {
  return {
    id: row.id,
    teacherId: row.teacher_id,
    entityType: row.entity_type,
    entityId: row.entity_id,
    category: row.category,
    originalFileName: row.original_file_name,
    contentType: row.content_type,
    byteSize: Number(row.byte_size || 0),
    sha256: row.sha256,
    status: row.status,
    replacedByFileId: row.replaced_by_file_id,
    version: Number(row.version || 1),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    verifiedAt: row.verified_at,
    deletedAt: row.deleted_at,
    downloadUrl: `/api/files/${encodeURIComponent(row.id)}/download`
  };
}
async function probeR2Health(env) {
  const start = Date.now();
  const cfg = getR2ConfigStatus(env);
  if (!env.BUCKET) {
    return {
      connected: false,
      configured: false,
      latencyMs: Date.now() - start,
      errorCode: "R2_BINDING_MISSING"
    };
  }
  try {
    await env.BUCKET.head("__classy_health_probe__");
    return {
      connected: true,
      configured: cfg.configured,
      latencyMs: Date.now() - start,
      ...cfg.signingConfigured ? {} : { errorCode: "R2_SIGNING_SECRET_MISSING" }
    };
  } catch (err) {
    return {
      connected: false,
      configured: false,
      latencyMs: Date.now() - start,
      errorCode: String(err?.message || "R2_PROBE_FAILED").slice(0, 80)
    };
  }
}
async function initFileUpload(env, db, teacherId, params, requestOrigin) {
  getBucket(env);
  const category = params.category || "general";
  if (!VALID_CATEGORIES.has(category)) {
    throw new FileDomainError(`Invalid file category: ${category}`, 400, "INVALID_FILE_CATEGORY");
  }
  const contentType = String(params.contentType || "").split(";")[0].trim().toLowerCase();
  const allowedExts = MIME_TO_EXTENSIONS[contentType];
  if (!allowedExts) {
    throw new FileDomainError(
      `\u0646\u0648\u0639 \u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0645\u062F\u0639\u0648\u0645 (${contentType || "unknown"}). \u0627\u0644\u0623\u0646\u0648\u0627\u0639 \u0627\u0644\u0645\u0633\u0645\u0648\u062D\u0629: JPG, PNG, WebP, PDF, TXT.`,
      415,
      "UNSUPPORTED_MIME_TYPE"
    );
  }
  if (category === "student_profile_photo" && !PROFILE_PHOTO_MIMES.has(contentType)) {
    throw new FileDomainError(
      "\u0635\u0648\u0631\u0629 \u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0634\u062E\u0635\u064A \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 JPEG \u0623\u0648 PNG \u0623\u0648 WebP \u0641\u0642\u0637.",
      415,
      "INVALID_PROFILE_PHOTO_TYPE"
    );
  }
  const { safeName, ext } = sanitizeFileName(params.fileName || `upload.${allowedExts[0]}`);
  if (!ext || !allowedExts.includes(ext)) {
    throw new FileDomainError(
      `\u0627\u0645\u062A\u062F\u0627\u062F \u0627\u0644\u0645\u0644\u0641 (.${ext || "none"}) \u0644\u0627 \u064A\u0637\u0627\u0628\u0642 \u0646\u0648\u0639 \u0627\u0644\u0645\u062D\u062A\u0648\u0649 (${contentType}).`,
      400,
      "MIME_EXTENSION_MISMATCH"
    );
  }
  const maxAllowed = category === "student_profile_photo" ? PROFILE_PHOTO_MAX_BYTES : ATTACHMENT_MAX_BYTES;
  const declaredBytes = Number(params.byteSize || 0);
  if (!Number.isFinite(declaredBytes) || declaredBytes <= 0) {
    throw new FileDomainError("\u062D\u062C\u0645 \u0627\u0644\u0645\u0644\u0641 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 0 \u0628\u0627\u064A\u062A.", 400, "INVALID_FILE_SIZE");
  }
  if (declaredBytes > maxAllowed) {
    throw new FileDomainError(
      `\u062D\u062C\u0645 \u0627\u0644\u0645\u0644\u0641 \u064A\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0627\u0644\u0645\u0633\u0645\u0648\u062D (${Math.round(maxAllowed / (1024 * 1024))} MB).`,
      413,
      "FILE_TOO_LARGE"
    );
  }
  const entityType = String(params.entityType || "teacher").trim() || "teacher";
  const entityId = String(params.entityId || teacherId).trim() || teacherId;
  if (entityType.includes("..") || entityId.includes("..")) {
    throw new FileDomainError("Invalid entity identifier", 400, "INVALID_ENTITY_ID");
  }
  if (entityType === "student") {
    const ownedStudent = await db.prepare("SELECT id FROM students WHERE teacher_id = ? AND id = ? AND deleted = 0 LIMIT 1").bind(teacherId, entityId).first();
    if (!ownedStudent) {
      throw new FileDomainError(
        "\u0627\u0644\u0637\u0627\u0644\u0628 \u0627\u0644\u0645\u062D\u062F\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0623\u0648 \u0644\u0627 \u064A\u0646\u062A\u0645\u064A \u0625\u0644\u0649 \u062D\u0633\u0627\u0628\u0643.",
        404,
        "ENTITY_NOT_FOUND"
      );
    }
  }
  const fileId = `file_${Date.now()}_${randomHex(6)}`;
  const uploadId = `upl_${Date.now()}_${randomHex(8)}`;
  const safeTeacherSeg = teacherId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const r2Key = `teachers/${safeTeacherSeg}/${category}/${fileId}.${ext}`;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresMs = nowMs + UPLOAD_URL_TTL_MS;
  const expiresAt = new Date(expiresMs).toISOString();
  const expectedSha = params.sha256 ? String(params.sha256).trim().toLowerCase() : null;
  await db.batch([
    db.prepare(
      `INSERT INTO files (
          id, teacher_id, entity_type, entity_id, category, original_file_name, content_type,
          byte_size, sha256, r2_key, status, replaced_by_file_id, version, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_UPLOAD', NULL, 1, ?, ?)`
    ).bind(
      fileId,
      teacherId,
      entityType,
      entityId,
      category,
      safeName,
      contentType,
      declaredBytes,
      expectedSha,
      r2Key,
      nowIso,
      nowIso
    ),
    db.prepare(
      `INSERT INTO file_upload_sessions (
          upload_id, file_id, teacher_id, r2_key, content_type, max_bytes, expected_sha256, status, expires_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING_UPLOAD', ?, ?)`
    ).bind(
      uploadId,
      fileId,
      teacherId,
      r2Key,
      contentType,
      maxAllowed,
      expectedSha,
      expiresAt,
      nowIso
    )
  ]);
  const sig = await signUploadUrlToken(
    { uploadId, fileId, teacherId, expMs: expiresMs },
    getUploadHmacSecret(env)
  );
  const origin = requestOrigin.replace(/\/+$/, "");
  const uploadUrl = `${origin}/api/files/uploads/${encodeURIComponent(uploadId)}?sig=${encodeURIComponent(sig)}`;
  return {
    fileId,
    uploadId,
    uploadUrl,
    method: "PUT",
    contentType,
    maxBytes: maxAllowed,
    expiresAt,
    status: "PENDING_UPLOAD"
  };
}
async function handleR2BinaryUpload(env, db, uploadId, options) {
  const bucket = getBucket(env);
  const session = await db.prepare("SELECT * FROM file_upload_sessions WHERE upload_id = ? LIMIT 1").bind(uploadId).first();
  if (!session) {
    throw new FileDomainError("\u062C\u0644\u0633\u0629 \u0627\u0644\u0631\u0641\u0639 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.", 404, "UPLOAD_SESSION_NOT_FOUND");
  }
  let authorizedTeacher = options.authenticatedTeacherId || "";
  if (options.sigToken) {
    const verified = await verifyUploadUrlToken(options.sigToken, getUploadHmacSecret(env));
    if (!verified || verified.uploadId !== uploadId || verified.teacherId !== session.teacher_id) {
      throw new FileDomainError("\u0631\u0627\u0628\u0637 \u0627\u0644\u0631\u0641\u0639 \u0627\u0644\u0645\u0624\u0642\u062A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u0645\u0646\u062A\u0647\u064A \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629.", 403, "INVALID_UPLOAD_SIGNATURE");
    }
    authorizedTeacher = verified.teacherId;
  }
  if (!authorizedTeacher || authorizedTeacher !== session.teacher_id) {
    throw new FileDomainError("\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u0631\u0641\u0639 \u0647\u0630\u0627 \u0627\u0644\u0645\u0644\u0641.", 403, "FORBIDDEN");
  }
  if (session.status === "COMPLETED") {
    const fileRow = await db.prepare("SELECT * FROM files WHERE id = ? LIMIT 1").bind(session.file_id).first();
    return {
      success: true,
      uploadId,
      fileId: session.file_id,
      status: "COMPLETED",
      idempotent: true,
      file: fileRow ? serializeFileRecord(fileRow) : null
    };
  }
  if (session.status === "EXPIRED" || session.status === "ABORTED") {
    throw new FileDomainError("\u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u0629 \u062C\u0644\u0633\u0629 \u0627\u0644\u0631\u0641\u0639\u060C \u064A\u0631\u062C\u0649 \u0628\u062F\u0621 \u0631\u0641\u0639 \u062C\u062F\u064A\u062F.", 410, "UPLOAD_SESSION_EXPIRED");
  }
  if (new Date(session.expires_at).getTime() < Date.now()) {
    await db.batch([
      db.prepare(`UPDATE file_upload_sessions SET status = 'EXPIRED' WHERE upload_id = ?`).bind(uploadId),
      db.prepare(`UPDATE files SET status = 'FAILED', updated_at = ? WHERE id = ?`).bind((/* @__PURE__ */ new Date()).toISOString(), session.file_id)
    ]);
    throw new FileDomainError("\u0627\u0646\u062A\u0647\u062A \u0645\u0647\u0644\u0629 \u0631\u0627\u0628\u0637 \u0627\u0644\u0631\u0641\u0639.", 410, "UPLOAD_SESSION_EXPIRED");
  }
  const cleanReqMime = String(options.requestContentType || "").split(";")[0].trim().toLowerCase();
  if (cleanReqMime && cleanReqMime !== "application/octet-stream" && cleanReqMime !== session.content_type) {
    throw new FileDomainError(
      `\u0646\u0648\u0639 \u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0645\u0631\u0633\u0644 (${cleanReqMime}) \u0644\u0627 \u064A\u0637\u0627\u0628\u0642 \u0627\u0644\u0646\u0648\u0639 \u0627\u0644\u0645\u0635\u0631\u062D \u0628\u0647 (${session.content_type}).`,
      415,
      "CONTENT_TYPE_MISMATCH"
    );
  }
  const bytes = options.bodyBytes;
  if (!bytes || bytes.byteLength <= 0) {
    throw new FileDomainError("\u0645\u062D\u062A\u0648\u0649 \u0627\u0644\u0645\u0644\u0641 \u0641\u0627\u0631\u063A (0 \u0628\u0627\u064A\u062A).", 400, "EMPTY_FILE_BODY");
  }
  if (bytes.byteLength > session.max_bytes) {
    throw new FileDomainError(
      `\u062D\u062C\u0645 \u0627\u0644\u0645\u0644\u0641 (${bytes.byteLength}) \u064A\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 (${session.max_bytes}).`,
      413,
      "FILE_TOO_LARGE"
    );
  }
  const actualSha = await sha256Hex(bytes);
  if (session.expected_sha256 && actualSha !== session.expected_sha256.toLowerCase()) {
    await db.prepare(`UPDATE files SET status = 'FAILED', updated_at = ? WHERE id = ?`).bind((/* @__PURE__ */ new Date()).toISOString(), session.file_id).run();
    throw new FileDomainError(
      "\u0641\u0634\u0644 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0628\u0635\u0645\u0629 \u0627\u0644\u0645\u0644\u0641 (SHA-256 Checksum Mismatch).",
      422,
      "CHECKSUM_MISMATCH"
    );
  }
  await bucket.put(session.r2_key, bytes, {
    httpMetadata: {
      contentType: session.content_type,
      cacheControl: "private, max-age=300"
    },
    customMetadata: {
      teacherId: session.teacher_id,
      fileId: session.file_id,
      sha256: actualSha
    }
  });
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  await db.batch([
    db.prepare(`UPDATE files SET status = 'UPLOADED', byte_size = ?, sha256 = ?, updated_at = ? WHERE id = ?`).bind(bytes.byteLength, actualSha, nowIso, session.file_id),
    db.prepare(`UPDATE file_upload_sessions SET status = 'UPLOADED' WHERE upload_id = ?`).bind(uploadId)
  ]);
  return {
    success: true,
    uploadId,
    fileId: session.file_id,
    byteSize: bytes.byteLength,
    sha256: actualSha,
    status: "UPLOADED"
  };
}
async function completeFileUpload(env, db, teacherId, uploadId) {
  const bucket = getBucket(env);
  const session = await db.prepare("SELECT * FROM file_upload_sessions WHERE upload_id = ? LIMIT 1").bind(uploadId).first();
  if (!session) {
    throw new FileDomainError("\u062C\u0644\u0633\u0629 \u0627\u0644\u0631\u0641\u0639 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629.", 404, "UPLOAD_SESSION_NOT_FOUND");
  }
  if (session.teacher_id !== teacherId) {
    throw new FileDomainError("\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062A\u0623\u0643\u064A\u062F \u0647\u0630\u0627 \u0627\u0644\u0645\u0644\u0641.", 403, "FORBIDDEN");
  }
  const fileRow = await db.prepare("SELECT * FROM files WHERE id = ? AND teacher_id = ? LIMIT 1").bind(session.file_id, teacherId).first();
  if (!fileRow) {
    throw new FileDomainError("\u0633\u062C\u0644 \u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.", 404, "FILE_NOT_FOUND");
  }
  if (session.status === "COMPLETED" && fileRow.status === "ACTIVE") {
    return {
      success: true,
      idempotent: true,
      file: serializeFileRecord(fileRow)
    };
  }
  const headObj = await bucket.head(fileRow.r2_key);
  if (!headObj || headObj.size <= 0) {
    throw new FileDomainError(
      "\u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0623\u0648 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644 \u0641\u064A \u062A\u062E\u0632\u064A\u0646 R2. \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0631\u0641\u0639.",
      409,
      "R2_OBJECT_NOT_FOUND"
    );
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const stmts = [];
  let replacedOldR2Key = null;
  let replacedOldFileId = null;
  let nextVersion = Number(fileRow.version || 1);
  if (fileRow.category === "student_profile_photo" && fileRow.entity_type === "student") {
    const prevPhoto = await db.prepare(
      `SELECT * FROM files
         WHERE teacher_id = ? AND entity_type = 'student' AND entity_id = ? AND category = 'student_profile_photo' AND status = 'ACTIVE' AND id != ?
         ORDER BY created_at DESC LIMIT 1`
    ).bind(teacherId, fileRow.entity_id, fileRow.id).first();
    if (prevPhoto) {
      nextVersion = Number(prevPhoto.version || 1) + 1;
      replacedOldR2Key = prevPhoto.r2_key;
      replacedOldFileId = prevPhoto.id;
      stmts.push(
        db.prepare(
          `UPDATE files SET status = 'PENDING_DELETE', replaced_by_file_id = ?, updated_at = ? WHERE id = ? AND teacher_id = ?`
        ).bind(fileRow.id, nowIso, prevPhoto.id, teacherId)
      );
    }
    const studentRow = await db.prepare("SELECT data_json, revision FROM students WHERE teacher_id = ? AND id = ? AND deleted = 0 LIMIT 1").bind(teacherId, fileRow.entity_id).first();
    if (studentRow) {
      const meta = await getOrInitSyncMeta(db, teacherId);
      const nextSeq = meta.serverSeq + 1;
      const nextRev = Number(studentRow.revision || 1) + 1;
      let nextData = {};
      try {
        nextData = JSON.parse(studentRow.data_json);
      } catch {
      }
      nextData.profilePhotoFileId = fileRow.id;
      nextData.revision = nextRev;
      nextData.updatedAt = nowIso;
      const nextJson = JSON.stringify(nextData);
      stmts.push(
        db.prepare(
          `UPDATE students SET profile_photo_file_id = ?, revision = ?, updated_at = ?, server_seq = ?, data_json = ?
             WHERE teacher_id = ? AND id = ?`
        ).bind(fileRow.id, nextRev, nowIso, nextSeq, nextJson, teacherId, fileRow.entity_id),
        db.prepare(
          `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
             VALUES (?, 'student', ?, ?, ?, 0, NULL, ?, ?, ?)
             ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
               server_seq=excluded.server_seq, revision=excluded.revision, deleted=0, deleted_at=NULL,
               client_updated_at=excluded.client_updated_at, updated_at=excluded.updated_at, data_json=excluded.data_json`
        ).bind(teacherId, fileRow.entity_id, nextSeq, nextRev, nowIso, nowIso, nextJson),
        db.prepare(`UPDATE sync_meta SET server_seq = ?, updated_at = ? WHERE teacher_id = ?`).bind(nextSeq, nowIso, teacherId)
      );
    }
  }
  stmts.unshift(
    db.prepare(
      `UPDATE files
         SET status = 'ACTIVE', byte_size = ?, version = ?, verified_at = ?, updated_at = ?
         WHERE id = ? AND teacher_id = ?`
    ).bind(headObj.size, nextVersion, nowIso, nowIso, fileRow.id, teacherId),
    db.prepare(`UPDATE file_upload_sessions SET status = 'COMPLETED', completed_at = ? WHERE upload_id = ?`).bind(nowIso, uploadId)
  );
  await db.batch(stmts);
  if (replacedOldR2Key && replacedOldFileId) {
    try {
      await bucket.delete(replacedOldR2Key);
      await db.prepare(`UPDATE files SET status = 'DELETED', deleted_at = ?, updated_at = ? WHERE id = ? AND teacher_id = ?`).bind(nowIso, nowIso, replacedOldFileId, teacherId).run();
    } catch {
    }
  }
  const finalRow = await db.prepare("SELECT * FROM files WHERE id = ? LIMIT 1").bind(fileRow.id).first();
  return {
    success: true,
    idempotent: false,
    file: serializeFileRecord(finalRow)
  };
}
async function listEntityFiles(db, teacherId, filters) {
  let sql = `SELECT * FROM files WHERE teacher_id = ? AND status = 'ACTIVE'`;
  const binds = [teacherId];
  if (filters?.entityType) {
    sql += ` AND entity_type = ?`;
    binds.push(filters.entityType);
  }
  if (filters?.entityId) {
    sql += ` AND entity_id = ?`;
    binds.push(filters.entityId);
  }
  if (filters?.category) {
    sql += ` AND category = ?`;
    binds.push(filters.category);
  }
  sql += ` ORDER BY created_at DESC LIMIT 100`;
  const res = await db.prepare(sql).bind(...binds).all();
  return (res.results || []).map(serializeFileRecord);
}
async function getOwnedFileMetadata(db, teacherId, fileId) {
  const row = await db.prepare("SELECT * FROM files WHERE id = ? LIMIT 1").bind(fileId).first();
  if (!row) {
    throw new FileDomainError("\u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.", 404, "FILE_NOT_FOUND");
  }
  if (row.teacher_id !== teacherId) {
    throw new FileDomainError("\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u0645\u0644\u0641.", 403, "FORBIDDEN");
  }
  if (row.status === "DELETED" || row.status === "PENDING_DELETE") {
    throw new FileDomainError("\u062A\u0645 \u062D\u0630\u0641 \u0647\u0630\u0627 \u0627\u0644\u0645\u0644\u0641.", 410, "FILE_DELETED");
  }
  return serializeFileRecord(row);
}
async function downloadOwnedFileFromR2(env, db, teacherId, fileId) {
  const bucket = getBucket(env);
  const row = await db.prepare("SELECT * FROM files WHERE id = ? LIMIT 1").bind(fileId).first();
  if (!row) {
    throw new FileDomainError("\u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.", 404, "FILE_NOT_FOUND");
  }
  if (row.teacher_id !== teacherId) {
    throw new FileDomainError("\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062A\u062D\u0645\u064A\u0644 \u0647\u0630\u0627 \u0627\u0644\u0645\u0644\u0641.", 403, "FORBIDDEN");
  }
  if (row.status === "DELETED" || row.status === "PENDING_DELETE") {
    throw new FileDomainError("\u062A\u0645 \u062D\u0630\u0641 \u0647\u0630\u0627 \u0627\u0644\u0645\u0644\u0641.", 410, "FILE_DELETED");
  }
  if (row.status !== "ACTIVE") {
    throw new FileDomainError("\u0627\u0644\u0645\u0644\u0641 \u0644\u0645 \u064A\u0643\u062A\u0645\u0644 \u0631\u0641\u0639\u0647 \u0648\u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646\u0647 \u0628\u0639\u062F.", 409, "FILE_NOT_READY");
  }
  const obj = await bucket.get(row.r2_key);
  if (!obj) {
    throw new FileDomainError("\u062A\u0639\u0630\u0631 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0644\u0641 \u0641\u064A R2.", 404, "R2_OBJECT_MISSING");
  }
  return {
    file: serializeFileRecord(row),
    r2Object: obj
  };
}
async function deleteOwnedFile(env, db, teacherId, fileId) {
  const bucket = getBucket(env);
  const row = await db.prepare("SELECT * FROM files WHERE id = ? LIMIT 1").bind(fileId).first();
  if (!row) {
    throw new FileDomainError("\u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F.", 404, "FILE_NOT_FOUND");
  }
  if (row.teacher_id !== teacherId) {
    throw new FileDomainError("\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0643 \u0628\u062D\u0630\u0641 \u0647\u0630\u0627 \u0627\u0644\u0645\u0644\u0641.", 403, "FORBIDDEN");
  }
  if (row.status === "DELETED") {
    return { success: true, fileId, status: "DELETED", idempotent: true };
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const stmts = [
    db.prepare(`UPDATE files SET status = 'PENDING_DELETE', updated_at = ? WHERE id = ? AND teacher_id = ?`).bind(nowIso, fileId, teacherId)
  ];
  if (row.category === "student_profile_photo" && row.entity_type === "student") {
    const studentRow = await db.prepare("SELECT data_json, revision, profile_photo_file_id FROM students WHERE teacher_id = ? AND id = ? LIMIT 1").bind(teacherId, row.entity_id).first();
    if (studentRow && studentRow.profile_photo_file_id === fileId) {
      const meta = await getOrInitSyncMeta(db, teacherId);
      const nextSeq = meta.serverSeq + 1;
      const nextRev = Number(studentRow.revision || 1) + 1;
      let nextData = {};
      try {
        nextData = JSON.parse(studentRow.data_json);
      } catch {
      }
      nextData.profilePhotoFileId = null;
      nextData.revision = nextRev;
      nextData.updatedAt = nowIso;
      const nextJson = JSON.stringify(nextData);
      stmts.push(
        db.prepare(
          `UPDATE students SET profile_photo_file_id = NULL, revision = ?, updated_at = ?, server_seq = ?, data_json = ?
             WHERE teacher_id = ? AND id = ?`
        ).bind(nextRev, nowIso, nextSeq, nextJson, teacherId, row.entity_id),
        db.prepare(
          `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
             VALUES (?, 'student', ?, ?, ?, 0, NULL, ?, ?, ?)
             ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
               server_seq=excluded.server_seq, revision=excluded.revision, updated_at=excluded.updated_at, data_json=excluded.data_json`
        ).bind(teacherId, row.entity_id, nextSeq, nextRev, nowIso, nowIso, nextJson),
        db.prepare(`UPDATE sync_meta SET server_seq = ?, updated_at = ? WHERE teacher_id = ?`).bind(nextSeq, nowIso, teacherId)
      );
    }
  }
  await db.batch(stmts);
  await bucket.delete(row.r2_key);
  await db.prepare(`UPDATE files SET status = 'DELETED', deleted_at = ?, updated_at = ? WHERE id = ? AND teacher_id = ?`).bind(nowIso, nowIso, fileId, teacherId).run();
  return { success: true, fileId, status: "DELETED", idempotent: false };
}
async function cleanupOrphanR2Files(env, db, options) {
  const bucket = env.BUCKET;
  const cutoffIso = options?.beforeIso || (/* @__PURE__ */ new Date()).toISOString();
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  let sessSql = `SELECT s.upload_id, s.file_id, s.r2_key, s.teacher_id
                 FROM file_upload_sessions s
                 WHERE s.status IN ('PENDING_UPLOAD', 'UPLOADED') AND s.expires_at < ?`;
  const sessBinds = [cutoffIso];
  if (options?.teacherId) {
    sessSql += ` AND s.teacher_id = ?`;
    sessBinds.push(options.teacherId);
  }
  sessSql += ` LIMIT 200`;
  const expiredRows = await db.prepare(sessSql).bind(...sessBinds).all();
  let pendingDelSql = `SELECT id, r2_key FROM files WHERE status = 'PENDING_DELETE'`;
  const pdBinds = [];
  if (options?.teacherId) {
    pendingDelSql += ` AND teacher_id = ?`;
    pdBinds.push(options.teacherId);
  }
  pendingDelSql += ` LIMIT 200`;
  const pendingDeleteRows = await db.prepare(pendingDelSql).bind(...pdBinds).all();
  let deletedR2Objects = 0;
  const stmts = [];
  for (const s of expiredRows.results || []) {
    if (bucket) {
      try {
        await bucket.delete(s.r2_key);
        deletedR2Objects++;
      } catch {
      }
    }
    stmts.push(
      db.prepare(`UPDATE file_upload_sessions SET status = 'EXPIRED' WHERE upload_id = ?`).bind(s.upload_id),
      db.prepare(`UPDATE files SET status = 'FAILED', deleted_at = ?, updated_at = ? WHERE id = ? AND status != 'ACTIVE'`).bind(nowIso, nowIso, s.file_id)
    );
  }
  for (const f of pendingDeleteRows.results || []) {
    if (bucket) {
      try {
        await bucket.delete(f.r2_key);
        deletedR2Objects++;
      } catch {
      }
    }
    stmts.push(
      db.prepare(`UPDATE files SET status = 'DELETED', deleted_at = ?, updated_at = ? WHERE id = ?`).bind(nowIso, nowIso, f.id)
    );
  }
  if (stmts.length > 0) {
    await db.batch(stmts);
  }
  return {
    expiredSessions: (expiredRows.results || []).length,
    deletedR2Objects
  };
}

// cloudflare/src/driveBackup.ts
var encoder2 = new TextEncoder();
var decoder2 = new TextDecoder();
var DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
var OAUTH_STATE_TTL_MS = 15 * 60 * 1e3;
function getGoogleUrls(env) {
  return {
    oauthAuthUrl: env.__TEST_GOOGLE_OAUTH_URL__ || "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: env.__TEST_GOOGLE_TOKEN_URL__ || "https://oauth2.googleapis.com/token",
    driveApiUrl: (env.__TEST_GOOGLE_DRIVE_API_URL__ || "https://www.googleapis.com/drive/v3").replace(/\/+$/, ""),
    driveUploadUrl: (env.__TEST_GOOGLE_DRIVE_UPLOAD_URL__ || "https://www.googleapis.com/upload/drive/v3").replace(/\/+$/, "")
  };
}
function getDriveIntegrationConfigStatus(env) {
  const missingConfig = [];
  const clientIdOk = Boolean((env.GOOGLE_OAUTH_CLIENT_ID || "").trim());
  const clientSecretOk = Boolean((env.GOOGLE_OAUTH_CLIENT_SECRET || "").trim());
  const hmacOk = Boolean((env.JWT_HMAC_SECRET || "").trim());
  const tokenKeyOk = Boolean((env.DRIVE_TOKEN_ENCRYPTION_KEY || "").trim());
  const kekOk = Boolean((env.BACKUP_KEK_MASTER_SECRET || "").trim());
  if (!clientIdOk) missingConfig.push("GOOGLE_OAUTH_CLIENT_ID");
  if (!clientSecretOk) missingConfig.push("GOOGLE_OAUTH_CLIENT_SECRET");
  if (!hmacOk) missingConfig.push("JWT_HMAC_SECRET");
  if (!tokenKeyOk) missingConfig.push("DRIVE_TOKEN_ENCRYPTION_KEY");
  if (!kekOk) missingConfig.push("BACKUP_KEK_MASTER_SECRET");
  const oauthConfigured = clientIdOk && clientSecretOk && hmacOk;
  const encryptionConfigured = tokenKeyOk && kekOk;
  return {
    integrationConfigured: oauthConfigured && encryptionConfigured,
    oauthConfigured,
    encryptionConfigured,
    missingConfig
  };
}
function getTokenEncryptionSecret(env) {
  const s = (env.DRIVE_TOKEN_ENCRYPTION_KEY || "").trim();
  if (!s) {
    throw new DriveDomainError(
      "\u062E\u062F\u0645\u0629 \u0627\u0644\u0646\u0633\u062E \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A \u0625\u0644\u0649 Google Drive \u063A\u064A\u0631 \u0645\u0647\u064A\u0623\u0629 \u062D\u0627\u0644\u064A\u0627\u064B (\u0645\u0641\u0642\u0648\u062F: DRIVE_TOKEN_ENCRYPTION_KEY).",
      503,
      "DRIVE_CONFIG_REQUIRED"
    );
  }
  return s;
}
function getBackupMasterSecret(env) {
  const s = (env.BACKUP_KEK_MASTER_SECRET || "").trim();
  if (!s) {
    throw new DriveDomainError(
      "\u062A\u0634\u0641\u064A\u0631 \u0627\u0644\u0646\u0633\u062E \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0627\u0644\u0633\u062D\u0627\u0628\u064A\u0629 \u063A\u064A\u0631 \u0645\u0647\u064A\u0623 \u062D\u0627\u0644\u064A\u0627\u064B (\u0645\u0641\u0642\u0648\u062F: BACKUP_KEK_MASTER_SECRET).",
      503,
      "DRIVE_CONFIG_REQUIRED"
    );
  }
  return s;
}
function getHmacSecret(env) {
  const s = (env.JWT_HMAC_SECRET || "").trim();
  if (!s) {
    throw new DriveDomainError(
      "\u062A\u0648\u0642\u064A\u0639 \u062C\u0644\u0633\u0627\u062A OAuth \u0644\u0640 Google Drive \u063A\u064A\u0631 \u0645\u0647\u064A\u0623 \u062D\u0627\u0644\u064A\u0627\u064B (\u0645\u0641\u0642\u0648\u062F: JWT_HMAC_SECRET).",
      503,
      "DRIVE_CONFIG_REQUIRED"
    );
  }
  return s;
}
function getOAuthCredentials(env) {
  const clientId = (env.GOOGLE_OAUTH_CLIENT_ID || "").trim();
  const clientSecret = (env.GOOGLE_OAUTH_CLIENT_SECRET || "").trim();
  if (!clientId || !clientSecret) {
    throw new DriveDomainError(
      "\u0628\u064A\u0627\u0646\u0627\u062A Google OAuth \u063A\u064A\u0631 \u0645\u0647\u064A\u0623\u0629 \u0639\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645 \u0628\u0639\u062F (GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET).",
      503,
      "GOOGLE_OAUTH_NOT_CONFIGURED"
    );
  }
  return { clientId, clientSecret };
}
function resolveCallbackUrl(env, requestOrigin) {
  if (env.GOOGLE_OAUTH_REDIRECT_URI && env.GOOGLE_OAUTH_REDIRECT_URI.trim()) {
    return env.GOOGLE_OAUTH_REDIRECT_URI.trim();
  }
  return `${requestOrigin.replace(/\/+$/, "")}/api/drive/oauth/callback`;
}
async function createDriveAuthUrl(env, db, teacherId, options) {
  const { clientId } = getOAuthCredentials(env);
  const hmacSecret = getHmacSecret(env);
  const urls = getGoogleUrls(env);
  const platform = options.platform === "android" ? "android" : "web";
  const callbackUri = resolveCallbackUrl(env, options.redirectOrigin);
  const nonce = randomHex(24);
  const nowMs = Date.now();
  const expiresAt = new Date(nowMs + OAUTH_STATE_TTL_MS).toISOString();
  const statePayload = JSON.stringify({
    tid: teacherId,
    n: nonce,
    p: platform,
    co: options.clientOrigin || "",
    exp: nowMs + OAUTH_STATE_TTL_MS
  });
  const signedState = await signHmacState(statePayload, hmacSecret);
  const stateHash = await sha256Hex(nonce);
  await db.prepare(
    `INSERT INTO oauth_states (state_hash, teacher_id, platform, redirect_origin, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(stateHash, teacherId, platform, options.clientOrigin || options.redirectOrigin, expiresAt, new Date(nowMs).toISOString()).run();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUri,
    response_type: "code",
    scope: DRIVE_FILE_SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state: signedState
  });
  return {
    authUrl: `${urls.oauthAuthUrl}?${params.toString()}`,
    expiresAt
  };
}
async function handleDriveOAuthCallback(env, db, params) {
  if (params.error) {
    return {
      success: false,
      platform: "web",
      error: params.error === "access_denied" ? "\u062A\u0645 \u0625\u0644\u063A\u0627\u0621 \u0631\u0628\u0637 Google Drive \u0645\u0646 \u0642\u0650\u0628\u0644 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645." : `Google OAuth error: ${params.error}`
    };
  }
  if (!params.code || !params.state) {
    return { success: false, platform: "web", error: "Missing authorization code or state parameter." };
  }
  const hmacSecret = getHmacSecret(env);
  const verifiedPayload = await verifyHmacState(params.state, hmacSecret);
  if (!verifiedPayload) {
    return { success: false, platform: "web", error: "Invalid or tampered OAuth state signature." };
  }
  let parsedState;
  try {
    parsedState = JSON.parse(verifiedPayload);
  } catch {
    return { success: false, platform: "web", error: "Malformed OAuth state payload." };
  }
  if (!parsedState?.tid || !parsedState?.n || Date.now() > Number(parsedState.exp || 0)) {
    return { success: false, platform: parsedState?.p || "web", error: "OAuth state expired. Please retry." };
  }
  const stateHash = await sha256Hex(parsedState.n);
  const storedState = await db.prepare("SELECT * FROM oauth_states WHERE state_hash = ? AND teacher_id = ? LIMIT 1").bind(stateHash, parsedState.tid).first();
  if (!storedState) {
    return {
      success: false,
      platform: parsedState.p || "web",
      error: "OAuth state already consumed or unknown."
    };
  }
  await db.prepare("DELETE FROM oauth_states WHERE state_hash = ?").bind(stateHash).run();
  if (new Date(storedState.expires_at).getTime() < Date.now()) {
    return { success: false, platform: parsedState.p || "web", error: "OAuth state expired." };
  }
  const { clientId, clientSecret } = getOAuthCredentials(env);
  const urls = getGoogleUrls(env);
  const callbackUri = resolveCallbackUrl(env, params.requestOrigin);
  const tokenRes = await fetch(urls.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: callbackUri,
      grant_type: "authorization_code"
    })
  });
  const tokenJson = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson?.access_token) {
    return {
      success: false,
      platform: parsedState.p || "web",
      clientOrigin: parsedState.co,
      error: tokenJson?.error_description || tokenJson?.error || "Failed to exchange Google OAuth code."
    };
  }
  const accessToken = String(tokenJson.access_token);
  const refreshToken = tokenJson.refresh_token ? String(tokenJson.refresh_token) : null;
  const existingConn = await db.prepare("SELECT * FROM google_drive_connections WHERE teacher_id = ? LIMIT 1").bind(parsedState.tid).first();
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
      platform: parsedState.p || "web",
      clientOrigin: parsedState.co,
      error: "\u0644\u0645 \u064A\u062A\u0645 \u0627\u0633\u062A\u0644\u0627\u0645 \u0631\u0645\u0632 \u0627\u0644\u062A\u062D\u062F\u064A\u062B \u0627\u0644\u062F\u0627\u0626\u0645 (refresh_token) \u0645\u0646 Google. \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0629 \u0645\u062C\u062F\u062F\u0627\u064B."
    };
  }
  let googleEmail = existingConn?.google_email || "";
  let googleName = existingConn?.google_name || "";
  try {
    const aboutRes = await fetch(
      `${urls.driveApiUrl}/about?fields=user(emailAddress,displayName)`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (aboutRes.ok) {
      const aboutJson = await aboutRes.json();
      googleEmail = aboutJson?.user?.emailAddress || googleEmail;
      googleName = aboutJson?.user?.displayName || googleName;
    }
  } catch {
  }
  const folderName = env.GOOGLE_DRIVE_FOLDER_NAME || "Classy Backups";
  const folderId = await ensureClassyBackupsFolder(
    urls.driveApiUrl,
    accessToken,
    existingConn?.drive_folder_id || null,
    folderName
  );
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const defaultRetention = Math.max(1, Number(env.DEFAULT_BACKUP_RETENTION || 30) || 30);
  await db.prepare(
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
  ).bind(
    parsedState.tid,
    googleEmail,
    googleName,
    folderId,
    folderName,
    encryptedRefreshToken,
    defaultRetention,
    nowIso,
    nowIso
  ).run();
  return {
    success: true,
    teacherId: parsedState.tid,
    googleEmail,
    platform: parsedState.p || "web",
    clientOrigin: parsedState.co
  };
}
async function registerClientDriveSession(env, db, teacherId, accessToken, hints) {
  const cleanToken = String(accessToken || "").trim();
  if (!cleanToken) {
    throw new DriveDomainError("Missing Google Drive OAuth access token.", 401, "DRIVE_TOKEN_MISSING", true);
  }
  const urls = getGoogleUrls(env);
  let googleEmail = String(hints?.email || "").trim();
  let googleName = String(hints?.name || "").trim();
  const aboutRes = await fetch(
    `${urls.driveApiUrl}/about?fields=user(emailAddress,displayName)`,
    { headers: { Authorization: `Bearer ${cleanToken}` } }
  );
  if (aboutRes.status === 401 || aboutRes.status === 403) {
    throw new DriveDomainError(
      "\u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 Google Drive \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 \u0623\u0648 \u0645\u0631\u0641\u0648\u0636\u0629. \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.",
      401,
      "DRIVE_PERMISSION_DENIED",
      true
    );
  }
  if (aboutRes.ok) {
    const aboutJson = await aboutRes.json().catch(() => ({}));
    googleEmail = aboutJson?.user?.emailAddress || googleEmail;
    googleName = aboutJson?.user?.displayName || googleName;
  }
  const existingConn = await db.prepare("SELECT * FROM google_drive_connections WHERE teacher_id = ? LIMIT 1").bind(teacherId).first();
  const folderName = env.GOOGLE_DRIVE_FOLDER_NAME || "Classy Backups";
  const folderId = await ensureClassyBackupsFolder(
    urls.driveApiUrl,
    cleanToken,
    existingConn?.drive_folder_id || null,
    folderName
  );
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const defaultRetention = Math.max(1, Number(env.DEFAULT_BACKUP_RETENTION || 30) || 30);
  await db.prepare(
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
  ).bind(teacherId, googleEmail, googleName, folderId, folderName, defaultRetention, nowIso, nowIso).run();
  return getDriveStatus(env, db, teacherId);
}
async function getValidDriveAccessToken(env, db, teacherId, ephemeralAccessToken) {
  const conn = await db.prepare("SELECT * FROM google_drive_connections WHERE teacher_id = ? LIMIT 1").bind(teacherId).first();
  const cleanEphemeral = String(ephemeralAccessToken || "").trim();
  if (cleanEphemeral && conn && conn.status !== "disconnected") {
    return { accessToken: cleanEphemeral, connection: conn };
  }
  if (!conn || conn.status === "disconnected") {
    throw new DriveDomainError(
      "\u062D\u0633\u0627\u0628 Google Drive \u063A\u064A\u0631 \u0645\u0631\u062A\u0628\u0637 \u062D\u0627\u0644\u064A\u0627\u064B. \u064A\u0631\u062C\u0649 \u0631\u0628\u0637 \u062D\u0633\u0627\u0628\u0643 \u0623\u0648\u0644\u0627\u064B.",
      400,
      "DRIVE_NOT_CONNECTED",
      true
    );
  }
  if (!conn.encrypted_refresh_token) {
    if (cleanEphemeral) {
      return { accessToken: cleanEphemeral, connection: conn };
    }
    throw new DriveDomainError(
      '\u0627\u0646\u062A\u0647\u062A \u062C\u0644\u0633\u0629 Google Drive \u0641\u064A \u0627\u0644\u0645\u062A\u0635\u0641\u062D. \u064A\u0631\u062C\u0649 \u0627\u0644\u0636\u063A\u0637 \u0639\u0644\u0649 "\u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0631\u0628\u0637" \u0644\u0644\u0645\u062A\u0627\u0628\u0639\u0629.',
      401,
      "DRIVE_SESSION_EXPIRED",
      true
    );
  }
  let refreshToken;
  try {
    refreshToken = await decryptSecretToken(
      conn.encrypted_refresh_token,
      getTokenEncryptionSecret(env),
      teacherId
    );
  } catch {
    await db.prepare(
      `UPDATE google_drive_connections SET status = 'error', last_error = ?, updated_at = ? WHERE teacher_id = ?`
    ).bind("\u062A\u0639\u0630\u0631 \u0641\u0643 \u062A\u0634\u0641\u064A\u0631 \u0631\u0645\u0632 Google Drive. \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0631\u0628\u0637.", (/* @__PURE__ */ new Date()).toISOString(), teacherId).run();
    throw new DriveDomainError(
      "\u062A\u0639\u0630\u0631 \u0641\u0643 \u062A\u0634\u0641\u064A\u0631 \u062C\u0644\u0633\u0629 Google Drive\u060C \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0631\u0628\u0637 \u062D\u0633\u0627\u0628 Google.",
      401,
      "DRIVE_TOKEN_CORRUPT",
      true
    );
  }
  const { clientId, clientSecret } = getOAuthCredentials(env);
  const urls = getGoogleUrls(env);
  const tokenRes = await fetch(urls.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token"
    })
  });
  const tokenJson = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson?.access_token) {
    const errCode = String(tokenJson?.error || "");
    const isRevokedOrExpired = tokenRes.status === 400 || tokenRes.status === 401 || errCode === "invalid_grant" || errCode === "unauthorized_client";
    const nextStatus = isRevokedOrExpired ? "revoked" : "error";
    const friendlyMsg = isRevokedOrExpired ? "\u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u0630\u0646 Google Drive \u0623\u0648 \u062A\u0645 \u0625\u0644\u063A\u0627\u0624\u0647 \u0645\u0646 \u062D\u0633\u0627\u0628 Google. \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0631\u0628\u0637 \u0644\u0644\u0645\u062A\u0627\u0628\u0639\u0629." : `\u062A\u0639\u0630\u0631 \u062A\u062C\u062F\u064A\u062F \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 Google Drive (${errCode || tokenRes.status}).`;
    await db.prepare(
      `UPDATE google_drive_connections SET status = ?, last_error = ?, updated_at = ? WHERE teacher_id = ?`
    ).bind(nextStatus, friendlyMsg, (/* @__PURE__ */ new Date()).toISOString(), teacherId).run();
    throw new DriveDomainError(
      friendlyMsg,
      isRevokedOrExpired ? 401 : 502,
      isRevokedOrExpired ? "DRIVE_AUTH_REVOKED" : "DRIVE_REFRESH_FAILED",
      isRevokedOrExpired
    );
  }
  if (conn.status !== "connected" || conn.last_error) {
    await db.prepare(
      `UPDATE google_drive_connections SET status = 'connected', last_error = NULL, updated_at = ? WHERE teacher_id = ?`
    ).bind((/* @__PURE__ */ new Date()).toISOString(), teacherId).run();
  }
  return { accessToken: String(tokenJson.access_token), connection: conn };
}
async function ensureClassyBackupsFolder(driveApiUrl, accessToken, storedFolderId, folderName) {
  if (storedFolderId) {
    try {
      const checkRes = await fetch(
        `${driveApiUrl}/files/${encodeURIComponent(storedFolderId)}?fields=id,name,trashed,mimeType`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (checkRes.ok) {
        const meta = await checkRes.json();
        if (meta?.id && !meta?.trashed && meta?.mimeType === "application/vnd.google-apps.folder") {
          return String(meta.id);
        }
      }
    } catch {
    }
  }
  const q = `'root' in parents and mimeType = 'application/vnd.google-apps.folder' and name = '${folderName.replace(/'/g, "\\'")}' and trashed = false`;
  const searchRes = await fetch(
    `${driveApiUrl}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (searchRes.ok) {
    const searchJson = await searchRes.json();
    const first = Array.isArray(searchJson?.files) ? searchJson.files[0] : null;
    if (first?.id) {
      return String(first.id);
    }
  }
  const createRes = await fetch(`${driveApiUrl}/files?fields=id,name`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
      description: "Classy Encrypted Teacher Backups"
    })
  });
  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => "");
    if (createRes.status === 401 || createRes.status === 403) {
      throw new DriveDomainError(
        "\u062A\u0645 \u0631\u0641\u0636 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 Google Drive. \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0631\u0628\u0637.",
        401,
        "DRIVE_PERMISSION_DENIED",
        true
      );
    }
    throw new DriveDomainError(
      `\u0641\u0634\u0644 \u0625\u0646\u0634\u0627\u0621 \u0645\u062C\u0644\u062F \u0627\u0644\u0646\u0633\u062E \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A \u0641\u064A Google Drive (${createRes.status}): ${errText.slice(0, 120)}`,
      502,
      "DRIVE_FOLDER_CREATE_FAILED"
    );
  }
  const created = await createRes.json();
  if (!created?.id) {
    throw new DriveDomainError("Google Drive did not return folder ID", 502, "DRIVE_FOLDER_INVALID");
  }
  return String(created.id);
}
async function getOrProvisionTeacherBackupKey(env, db, teacherId, options) {
  const existing = await db.prepare("SELECT * FROM backup_key_escrow WHERE teacher_id = ? LIMIT 1").bind(teacherId).first();
  const serverSecret = getBackupMasterSecret(env);
  if (existing && !options?.customPassphrase) {
    const masterKeyBytes2 = await unwrapDekWithServerMaster(
      existing.wrapped_master_key_server,
      serverSecret,
      teacherId
    );
    return {
      masterKeyBytes: masterKeyBytes2,
      kdfSalt: existing.kdf_salt,
      wrappedDekUser: existing.wrapped_master_key_user,
      wrappedDekServer: existing.wrapped_master_key_server,
      keyVersion: existing.key_version,
      hasCustomPassphrase: Boolean(existing.has_custom_passphrase)
    };
  }
  const masterKeyBytes = existing && existing.wrapped_master_key_server ? await unwrapDekWithServerMaster(existing.wrapped_master_key_server, serverSecret, teacherId) : randomBytes(32);
  const recoveryCode = options?.customPassphrase?.trim() || generateRecoveryKeyCode();
  const isCustom = Boolean(options?.customPassphrase?.trim());
  const kdfSalt = bytesToBase64(randomBytes(16));
  const [wrappedUser, wrappedServer, verifierHash] = await Promise.all([
    wrapDekWithPassphrase(masterKeyBytes, recoveryCode, kdfSalt, teacherId),
    wrapDekWithServerMaster(masterKeyBytes, serverSecret, teacherId),
    sha256Hex(`classy-verifier:${teacherId}:${recoveryCode}`)
  ]);
  const nextVersion = existing ? Number(existing.key_version || 1) + (isCustom ? 1 : 0) : 1;
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(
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
  ).bind(
    teacherId,
    kdfSalt,
    verifierHash,
    wrappedServer,
    wrappedUser,
    isCustom ? 1 : 0,
    nextVersion,
    nowIso
  ).run();
  return {
    masterKeyBytes,
    kdfSalt,
    wrappedDekUser: wrappedUser,
    wrappedDekServer: wrappedServer,
    generatedRecoveryCode: isCustom ? void 0 : recoveryCode,
    keyVersion: nextVersion,
    hasCustomPassphrase: isCustom
  };
}
async function rotateBackupRecoveryPassphrase(env, db, teacherId, newPassphrase) {
  const provisioned = await getOrProvisionTeacherBackupKey(env, db, teacherId, {
    customPassphrase: newPassphrase
  });
  return {
    recoveryCode: provisioned.generatedRecoveryCode,
    hasCustomPassphrase: provisioned.hasCustomPassphrase,
    keyVersion: provisioned.keyVersion
  };
}
async function getBackupEncryptionStatus(env, db, teacherId) {
  const row = await db.prepare("SELECT key_version, has_custom_passphrase FROM backup_key_escrow WHERE teacher_id = ? LIMIT 1").bind(teacherId).first();
  if (!row) {
    return { configured: false, keyVersion: 0, hasCustomPassphrase: false };
  }
  return {
    configured: true,
    keyVersion: Number(row.key_version || 1),
    hasCustomPassphrase: Boolean(row.has_custom_passphrase)
  };
}
async function getDriveStatus(env, db, teacherId) {
  const cfg = getDriveIntegrationConfigStatus(env);
  const conn = await db.prepare("SELECT * FROM google_drive_connections WHERE teacher_id = ? LIMIT 1").bind(teacherId).first();
  const encStatus = await getBackupEncryptionStatus(env, db, teacherId);
  const countRow = await db.prepare(
    `SELECT COUNT(*) AS cnt FROM drive_backup_history WHERE teacher_id = ? AND status = 'verified'`
  ).bind(teacherId).first();
  if (!conn) {
    return {
      connected: false,
      status: "disconnected",
      authMode: "none",
      googleEmail: null,
      googleName: null,
      folderName: env.GOOGLE_DRIVE_FOLDER_NAME || "Classy Backups",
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
      missingConfig: cfg.missingConfig
    };
  }
  return {
    connected: conn.status === "connected",
    status: conn.status,
    authMode: conn.encrypted_refresh_token ? "offline" : conn.status === "connected" ? "session" : "none",
    googleEmail: conn.google_email,
    googleName: conn.google_name,
    folderName: conn.drive_folder_name || "Classy Backups",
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
    missingConfig: cfg.missingConfig
  };
}
async function updateDriveSettings(env, db, teacherId, patch) {
  const existing = await db.prepare("SELECT * FROM google_drive_connections WHERE teacher_id = ? LIMIT 1").bind(teacherId).first();
  if (!existing) {
    throw new DriveDomainError("\u064A\u0631\u062C\u0649 \u0631\u0628\u0637 \u062D\u0633\u0627\u0628 Google Drive \u0623\u0648\u0644\u0627\u064B.", 400, "DRIVE_NOT_CONNECTED", true);
  }
  const autoDaily = patch.autoDailyEnabled !== void 0 ? patch.autoDailyEnabled ? 1 : 0 : existing.auto_daily_enabled;
  const everyN = patch.backupEveryNSyncs !== void 0 ? Math.max(0, Math.min(100, Math.floor(Number(patch.backupEveryNSyncs) || 0))) : existing.backup_every_n_syncs;
  const retention = patch.retentionCount !== void 0 ? Math.max(1, Math.min(200, Math.floor(Number(patch.retentionCount) || 30))) : existing.retention_count;
  await db.prepare(
    `UPDATE google_drive_connections
       SET auto_daily_enabled = ?, backup_every_n_syncs = ?, retention_count = ?, updated_at = ?
       WHERE teacher_id = ?`
  ).bind(autoDaily, everyN, retention, (/* @__PURE__ */ new Date()).toISOString(), teacherId).run();
  return getDriveStatus(env, db, teacherId);
}
async function disconnectDrive(env, db, teacherId) {
  const existing = await db.prepare("SELECT encrypted_refresh_token FROM google_drive_connections WHERE teacher_id = ? LIMIT 1").bind(teacherId).first();
  if (existing?.encrypted_refresh_token) {
    try {
      const rt = await decryptSecretToken(
        existing.encrypted_refresh_token,
        getTokenEncryptionSecret(env),
        teacherId
      );
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(rt)}`, {
        method: "POST"
      }).catch(() => {
      });
    } catch {
    }
  }
  await db.prepare(
    `UPDATE google_drive_connections
       SET status = 'disconnected', encrypted_refresh_token = NULL, last_error = NULL,
           auto_daily_enabled = 0, backup_every_n_syncs = 0, updated_at = ?
       WHERE teacher_id = ?`
  ).bind((/* @__PURE__ */ new Date()).toISOString(), teacherId).run();
  return { success: true };
}
function buildDriveMultipartBody(metadata, contentJson) {
  const boundary = `classy_backup_${randomHex(12)}`;
  const body = `--${boundary}\r
Content-Type: application/json; charset=UTF-8\r
\r
${JSON.stringify(metadata)}\r
--${boundary}\r
Content-Type: application/json; charset=UTF-8\r
\r
${contentJson}\r
--${boundary}--`;
  return {
    body,
    contentType: `multipart/related; boundary=${boundary}`
  };
}
async function encryptSnapshotToEnvelope(env, db, teacherId, snapshot, triggerType) {
  const plaintextJson = JSON.stringify(snapshot);
  const checksumSha256 = await sha256Hex(plaintextJson);
  const keyInfo = await getOrProvisionTeacherBackupKey(env, db, teacherId);
  const dekBytes = randomBytes(32);
  const dekCryptoKey = await crypto.subtle.importKey(
    "raw",
    dekBytes,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );
  const aad = `classy-backup-v1:${teacherId}:${snapshot.schemaVersion}:${checksumSha256}`;
  const { ivB64, ciphertextB64 } = await aes256GcmEncryptBytes(
    dekCryptoKey,
    encoder2.encode(plaintextJson),
    aad
  );
  const masterAesKey = await crypto.subtle.importKey(
    "raw",
    keyInfo.masterKeyBytes,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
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
  const envelope = {
    format: "classy-encrypted-backup-v1",
    schemaVersion: snapshot.schemaVersion,
    appCompatibilityVersion: snapshot.appCompatibilityVersion,
    teacherId,
    createdAt: snapshot.createdAt,
    triggerType,
    encryption: {
      algorithm: "AES-256-GCM",
      kdf: "PBKDF2-SHA256",
      kdfIterations: BACKUP_KDF_ITERATIONS,
      kdfSalt: keyInfo.kdfSalt,
      iv: ivB64,
      wrappedDekUser: `tmk1:${wrappedDekWithTmk.ivB64}:${wrappedDekWithTmk.ciphertextB64}::${keyInfo.wrappedDekUser}`,
      wrappedDekServer,
      keyVersion: keyInfo.keyVersion
    },
    recordCounts: snapshot.recordCounts,
    checksumSha256,
    ciphertext: ciphertextB64
  };
  return {
    envelope,
    envelopeJson: JSON.stringify(envelope),
    generatedRecoveryCode: keyInfo.generatedRecoveryCode
  };
}
async function decryptAndVerifyEnvelope(env, db, teacherId, envelope, recoveryKeyOrPassphrase) {
  if (!envelope || envelope.format !== "classy-encrypted-backup-v1") {
    throw new DriveDomainError("\u0635\u064A\u063A\u0629 \u0645\u0644\u0641 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641\u0629 \u0623\u0648 \u062A\u0627\u0644\u0641\u0629.", 422, "INVALID_BACKUP_FORMAT");
  }
  if (envelope.teacherId && envelope.teacherId !== teacherId) {
    throw new DriveDomainError(
      "\u0647\u0630\u0647 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0644\u0627 \u062A\u062E\u0635 \u062D\u0633\u0627\u0628 \u0627\u0644\u0645\u0639\u0644\u0645 \u0627\u0644\u062D\u0627\u0644\u064A.",
      403,
      "BACKUP_TEACHER_MISMATCH"
    );
  }
  let dekBytes = null;
  const enc = envelope.encryption;
  if (!enc || enc.algorithm !== "AES-256-GCM") {
    throw new DriveDomainError("\u062E\u0648\u0627\u0631\u0632\u0645\u064A\u0629 \u0627\u0644\u062A\u0634\u0641\u064A\u0631 \u063A\u064A\u0631 \u0645\u062F\u0639\u0648\u0645\u0629.", 422, "UNSUPPORTED_ENCRYPTION");
  }
  if (recoveryKeyOrPassphrase && recoveryKeyOrPassphrase.trim()) {
    try {
      if (enc.wrappedDekUser.startsWith("tmk1:")) {
        const [tmkPart, userWrappedTmk] = enc.wrappedDekUser.split("::");
        const [, tmkIv, tmkCt] = tmkPart.split(":");
        const tmkBytes = await unwrapDekWithPassphrase(
          userWrappedTmk,
          recoveryKeyOrPassphrase.trim(),
          enc.kdfSalt,
          envelope.teacherId || teacherId
        );
        const masterKey = await crypto.subtle.importKey(
          "raw",
          tmkBytes,
          { name: "AES-GCM", length: 256 },
          false,
          ["decrypt"]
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
        "\u0643\u0648\u062F \u0623\u0648 \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629 \u0644\u0641\u0643 \u062A\u0634\u0641\u064A\u0631 \u0647\u0630\u0647 \u0627\u0644\u0646\u0633\u062E\u0629.",
        403,
        "INVALID_BACKUP_PASSPHRASE"
      );
    }
  }
  if (!dekBytes && enc.wrappedDekServer) {
    try {
      dekBytes = await unwrapDekWithServerMaster(
        enc.wrappedDekServer,
        getBackupMasterSecret(env),
        teacherId
      );
    } catch {
    }
  }
  if (!dekBytes && enc.wrappedDekUser.startsWith("tmk1:")) {
    try {
      const escrow = await db.prepare("SELECT wrapped_master_key_server FROM backup_key_escrow WHERE teacher_id = ? LIMIT 1").bind(teacherId).first();
      if (escrow?.wrapped_master_key_server) {
        const tmkBytes = await unwrapDekWithServerMaster(
          escrow.wrapped_master_key_server,
          getBackupMasterSecret(env),
          teacherId
        );
        const [tmkPart] = enc.wrappedDekUser.split("::");
        const [, tmkIv, tmkCt] = tmkPart.split(":");
        const masterKey = await crypto.subtle.importKey(
          "raw",
          tmkBytes,
          { name: "AES-GCM", length: 256 },
          false,
          ["decrypt"]
        );
        dekBytes = await aes256GcmDecryptBytes(
          masterKey,
          tmkIv,
          tmkCt,
          `dek-wrap:${envelope.teacherId || teacherId}`
        );
      }
    } catch {
    }
  }
  if (!dekBytes) {
    throw new DriveDomainError(
      "\u064A\u062A\u0637\u0644\u0628 \u0641\u0643 \u062A\u0634\u0641\u064A\u0631 \u0647\u0630\u0647 \u0627\u0644\u0646\u0633\u062E\u0629 \u0625\u062F\u062E\u0627\u0644 \u0643\u0648\u062F \u0627\u0644\u0627\u0633\u062A\u0631\u062F\u0627\u062F \u0623\u0648 \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0646\u0633\u062E \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A.",
      403,
      "BACKUP_PASSPHRASE_REQUIRED"
    );
  }
  let plaintextJson;
  try {
    const dekKey = await crypto.subtle.importKey(
      "raw",
      dekBytes,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
    const aad = `classy-backup-v1:${envelope.teacherId || teacherId}:${envelope.schemaVersion}:${envelope.checksumSha256}`;
    const plainBytes = await aes256GcmDecryptBytes(dekKey, enc.iv, envelope.ciphertext, aad);
    plaintextJson = decoder2.decode(plainBytes);
  } catch {
    throw new DriveDomainError(
      "\u0641\u0634\u0644 \u0641\u0643 \u062A\u0634\u0641\u064A\u0631 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629: \u0642\u062F \u064A\u0643\u0648\u0646 \u0627\u0644\u0645\u0644\u0641 \u0645\u0639\u062F\u0644\u0627\u064B \u0623\u0648 \u062A\u0627\u0644\u0641\u0627\u064B (AES-GCM Auth Failed).",
      422,
      "BACKUP_DECRYPT_TAMPERED"
    );
  }
  const computedChecksum = await sha256Hex(plaintextJson);
  if (computedChecksum !== envelope.checksumSha256) {
    throw new DriveDomainError(
      "\u0641\u0634\u0644 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0633\u0644\u0627\u0645\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A (SHA-256 Checksum Mismatch).",
      422,
      "BACKUP_CHECKSUM_MISMATCH"
    );
  }
  return JSON.parse(plaintextJson);
}
async function createAndUploadEncryptedBackup(env, db, teacherId, options) {
  const triggerType = options?.triggerType || "manual";
  const { accessToken, connection } = await getValidDriveAccessToken(
    env,
    db,
    teacherId,
    options?.ephemeralAccessToken
  );
  const urls = getGoogleUrls(env);
  const folderName = connection.drive_folder_name || env.GOOGLE_DRIVE_FOLDER_NAME || "Classy Backups";
  const folderId = await ensureClassyBackupsFolder(
    urls.driveApiUrl,
    accessToken,
    connection.drive_folder_id,
    folderName
  );
  if (folderId !== connection.drive_folder_id) {
    await db.prepare("UPDATE google_drive_connections SET drive_folder_id = ?, updated_at = ? WHERE teacher_id = ?").bind(folderId, (/* @__PURE__ */ new Date()).toISOString(), teacherId).run();
  }
  const snapshot = await collectTeacherBackupSnapshot(db, teacherId, {
    schemaVersion: env.BACKUP_SCHEMA_VERSION || "1.0",
    appVersion: env.APP_VERSION || "2.1.0",
    extraSettings: options?.extraSettings
  });
  const { envelope, envelopeJson, generatedRecoveryCode } = await encryptSnapshotToEnvelope(
    env,
    db,
    teacherId,
    snapshot,
    triggerType
  );
  const backupId = `bkp_${Date.now()}_${randomHex(4)}`;
  const stamp = snapshot.createdAt.replace(/[:.]/g, "-").slice(0, 19);
  const fileName = `Classy_Backup_${stamp}.classybackup.json`;
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  await db.prepare(
    `INSERT INTO drive_backup_history (
        id, teacher_id, drive_file_id, file_name, schema_version, app_version,
        trigger_type, status, checksum_sha256, byte_size, record_counts_json,
        encryption_mode, kdf_salt, wrapped_dek_escrow, created_at
      ) VALUES (?, ?, NULL, ?, ?, ?, ?, 'uploading', ?, ?, ?, 'AES-256-GCM', ?, ?, ?)`
  ).bind(
    backupId,
    teacherId,
    fileName,
    envelope.schemaVersion,
    envelope.appCompatibilityVersion,
    triggerType,
    envelope.checksumSha256,
    encoder2.encode(envelopeJson).length,
    JSON.stringify(envelope.recordCounts),
    envelope.encryption.kdfSalt,
    envelope.encryption.wrappedDekServer || null,
    nowIso
  ).run();
  try {
    const { body, contentType } = buildDriveMultipartBody(
      {
        name: fileName,
        parents: [folderId],
        mimeType: "application/json",
        description: `Classy Encrypted Backup v${envelope.schemaVersion}`,
        appProperties: {
          classyBackup: "1",
          classyTeacherId: teacherId,
          schemaVersion: envelope.schemaVersion,
          checksumSha256: envelope.checksumSha256
        }
      },
      envelopeJson
    );
    const uploadRes = await fetch(
      `${urls.driveUploadUrl}/files?uploadType=multipart&fields=id,name,size,createdTime,parents`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": contentType
        },
        body
      }
    );
    if (!uploadRes.ok) {
      const errText = await uploadRes.text().catch(() => "");
      const needsReconnect = uploadRes.status === 401;
      throw new DriveDomainError(
        `\u0641\u0634\u0644 \u0631\u0641\u0639 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0625\u0644\u0649 Google Drive (${uploadRes.status}): ${errText.slice(0, 140)}`,
        needsReconnect ? 401 : 502,
        needsReconnect ? "DRIVE_AUTH_REVOKED" : "DRIVE_UPLOAD_FAILED",
        needsReconnect
      );
    }
    const uploadedMeta = await uploadRes.json();
    const driveFileId = String(uploadedMeta?.id || "");
    if (!driveFileId) {
      throw new DriveDomainError("Google Drive upload returned no file ID", 502, "DRIVE_UPLOAD_INVALID");
    }
    const verifyRes = await fetch(
      `${urls.driveApiUrl}/files/${encodeURIComponent(driveFileId)}?fields=id,name,size,trashed`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!verifyRes.ok) {
      throw new DriveDomainError(
        "\u062A\u0639\u0630\u0631 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0648\u062C\u0648\u062F \u0645\u0644\u0641 \u0627\u0644\u0646\u0633\u062E\u0629 \u0628\u0639\u062F \u0627\u0644\u0631\u0641\u0639 \u0625\u0644\u0649 Google Drive.",
        502,
        "DRIVE_VERIFY_FAILED"
      );
    }
    const verifiedFile = await verifyRes.json();
    if (!verifiedFile?.id || verifiedFile?.trashed) {
      throw new DriveDomainError("Uploaded Drive file missing or trashed.", 502, "DRIVE_VERIFY_FAILED");
    }
    const verifiedAt = (/* @__PURE__ */ new Date()).toISOString();
    const byteSize = Number(verifiedFile.size || uploadedMeta.size || encoder2.encode(envelopeJson).length);
    await db.batch([
      db.prepare(
        `UPDATE drive_backup_history
           SET drive_file_id = ?, status = 'verified', byte_size = ?, verified_at = ?, error_message = NULL
           WHERE id = ? AND teacher_id = ?`
      ).bind(driveFileId, byteSize, verifiedAt, backupId, teacherId),
      db.prepare(
        `UPDATE google_drive_connections
           SET last_backup_at = ?, last_backup_file_id = ?, last_backup_checksum = ?,
               syncs_since_last_backup = 0, last_error = NULL, updated_at = ?
           WHERE teacher_id = ?`
      ).bind(verifiedAt, driveFileId, envelope.checksumSha256, verifiedAt, teacherId)
    ]);
    const retention = Math.max(1, Number(connection.retention_count || env.DEFAULT_BACKUP_RETENTION || 30));
    const verifiedRows = await db.prepare(
      `SELECT id, drive_file_id FROM drive_backup_history
         WHERE teacher_id = ? AND status = 'verified' AND drive_file_id IS NOT NULL
         ORDER BY created_at DESC`
    ).bind(teacherId).all();
    const allVerified = verifiedRows.results || [];
    if (allVerified.length > retention) {
      const toPrune = allVerified.slice(retention);
      for (const oldRow of toPrune) {
        if (!oldRow.drive_file_id || oldRow.drive_file_id === driveFileId) continue;
        try {
          const delRes = await fetch(
            `${urls.driveApiUrl}/files/${encodeURIComponent(oldRow.drive_file_id)}`,
            {
              method: "DELETE",
              headers: { Authorization: `Bearer ${accessToken}` }
            }
          );
          if (delRes.ok || delRes.status === 404) {
            await db.prepare(`UPDATE drive_backup_history SET status = 'pruned' WHERE id = ? AND teacher_id = ?`).bind(oldRow.id, teacherId).run();
          }
        } catch {
        }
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
        encryptionMode: "AES-256-GCM"
      },
      generatedRecoveryCode
    };
  } catch (err) {
    const errMsg = String(err?.message || "Backup upload failed");
    await db.batch([
      db.prepare(
        `UPDATE drive_backup_history SET status = 'failed', error_message = ? WHERE id = ? AND teacher_id = ?`
      ).bind(errMsg.slice(0, 300), backupId, teacherId),
      db.prepare(
        `UPDATE google_drive_connections SET last_error = ?, updated_at = ? WHERE teacher_id = ?`
      ).bind(errMsg.slice(0, 300), (/* @__PURE__ */ new Date()).toISOString(), teacherId)
    ]);
    throw err;
  }
}
async function listTeacherDriveBackups(env, db, teacherId, ephemeralAccessToken) {
  const { accessToken, connection } = await getValidDriveAccessToken(
    env,
    db,
    teacherId,
    ephemeralAccessToken
  );
  const urls = getGoogleUrls(env);
  const folderName = connection.drive_folder_name || env.GOOGLE_DRIVE_FOLDER_NAME || "Classy Backups";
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
      `\u0641\u0634\u0644 \u062C\u0644\u0628 \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0646\u0633\u062E \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0645\u0646 Google Drive (${listRes.status})`,
      needsReconnect ? 401 : 502,
      needsReconnect ? "DRIVE_AUTH_REVOKED" : "DRIVE_LIST_FAILED",
      needsReconnect
    );
  }
  const driveJson = await listRes.json();
  const driveFiles = Array.isArray(driveJson?.files) ? driveJson.files : [];
  const historyRows = await db.prepare(
    `SELECT * FROM drive_backup_history WHERE teacher_id = ? AND status = 'verified' ORDER BY created_at DESC LIMIT 100`
  ).bind(teacherId).all();
  const historyByFileId = /* @__PURE__ */ new Map();
  for (const row of historyRows.results || []) {
    if (row.drive_file_id) historyByFileId.set(row.drive_file_id, row);
  }
  const backups = driveFiles.filter((f) => {
    const propTid = f?.appProperties?.classyTeacherId;
    if (propTid && propTid !== teacherId) return false;
    return String(f?.name || "").endsWith(".json") || f?.appProperties?.classyBackup === "1";
  }).map((f) => {
    const h = historyByFileId.get(String(f.id));
    let recordCounts = null;
    if (h?.record_counts_json) {
      try {
        recordCounts = JSON.parse(h.record_counts_json);
      } catch {
      }
    }
    return {
      driveFileId: String(f.id),
      fileName: String(f.name || h?.file_name || "Backup"),
      createdAt: String(h?.created_at || f.createdTime || ""),
      verifiedAt: h?.verified_at || f.modifiedTime || f.createdTime || null,
      byteSize: Number(f.size || h?.byte_size || 0),
      schemaVersion: h?.schema_version || f?.appProperties?.schemaVersion || "1.0",
      appCompatibilityVersion: h?.app_version || "2.1.0",
      triggerType: h?.trigger_type || "manual",
      checksumSha256: h?.checksum_sha256 || f?.appProperties?.checksumSha256 || null,
      recordCounts,
      encryptionMode: h?.encryption_mode || "AES-256-GCM"
    };
  });
  return { folderId, folderName, backups };
}
async function downloadDriveBackupEnvelopeForTeacher(env, db, teacherId, driveFileId, ephemeralAccessToken) {
  const foreignRow = await db.prepare("SELECT teacher_id FROM drive_backup_history WHERE drive_file_id = ? LIMIT 1").bind(driveFileId).first();
  if (foreignRow && foreignRow.teacher_id !== teacherId) {
    throw new DriveDomainError("\u0644\u0627 \u062A\u0645\u0644\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u0647\u0630\u0647 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629.", 403, "FORBIDDEN");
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
    throw new DriveDomainError("\u0645\u0644\u0641 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A Google Drive.", 404, "BACKUP_NOT_FOUND");
  }
  if (!metaRes.ok) {
    const needsReconnect = metaRes.status === 401;
    throw new DriveDomainError(
      `\u0641\u0634\u0644 \u0642\u0631\u0627\u0621\u0629 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0644\u0641 \u0645\u0646 Google Drive (${metaRes.status})`,
      needsReconnect ? 401 : 502,
      needsReconnect ? "DRIVE_AUTH_REVOKED" : "DRIVE_META_FAILED",
      needsReconnect
    );
  }
  const meta = await metaRes.json();
  if (meta?.trashed) {
    throw new DriveDomainError("\u0645\u0644\u0641 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0645\u062D\u0630\u0648\u0641 \u0641\u064A \u0633\u0644\u0629 \u0645\u0647\u0645\u0644\u0627\u062A Drive.", 404, "BACKUP_TRASHED");
  }
  if (connection.drive_folder_id && Array.isArray(meta?.parents) && !meta.parents.includes(connection.drive_folder_id)) {
    throw new DriveDomainError("\u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0645\u062D\u062F\u062F \u0644\u0627 \u064A\u0646\u062A\u0645\u064A \u0644\u0645\u062C\u0644\u062F Classy Backups \u0627\u0644\u062E\u0627\u0635 \u0628\u0643.", 403, "FORBIDDEN");
  }
  const dlRes = await fetch(
    `${urls.driveApiUrl}/files/${encodeURIComponent(driveFileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!dlRes.ok) {
    throw new DriveDomainError(`\u0641\u0634\u0644 \u062A\u062D\u0645\u064A\u0644 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 (${dlRes.status})`, 502, "DRIVE_DOWNLOAD_FAILED");
  }
  const rawText = await dlRes.text();
  try {
    return JSON.parse(rawText);
  } catch {
    throw new DriveDomainError("\u0645\u062D\u062A\u0648\u0649 \u0645\u0644\u0641 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u062A\u0627\u0644\u0641 \u0623\u0648 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.", 422, "INVALID_BACKUP_JSON");
  }
}
async function previewTeacherDriveBackup(env, db, teacherId, driveFileId, recoveryKeyOrPassphrase, ephemeralAccessToken) {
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
    hasConflicts: currentSnapshot.recordCounts.students > 0 || currentSnapshot.recordCounts.groups > 0 || currentSnapshot.recordCounts.sessions > 0 || currentSnapshot.recordCounts.payments > 0
  };
}
async function restoreFromTeacherDriveBackup(env, db, teacherId, driveFileId, options) {
  const mode = options.conflictMode === "replace_all" || options.conflictMode === "merge_prefer_backup" || options.conflictMode === "merge_prefer_cloud" ? options.conflictMode : "merge_prefer_cloud";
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
    appSettings: snapshot.appSettings || null
  };
}
async function deleteTeacherDriveBackup(env, db, teacherId, driveFileId, ephemeralAccessToken) {
  const verifiedRows = await db.prepare(`SELECT id, drive_file_id FROM drive_backup_history WHERE teacher_id = ? AND status = 'verified'`).bind(teacherId).all();
  const ownRows = verifiedRows.results || [];
  if (ownRows.length <= 1 && ownRows.some((r) => r.drive_file_id === driveFileId)) {
    throw new DriveDomainError(
      "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0622\u062E\u0631 \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0633\u0644\u064A\u0645\u0629 \u0644\u062D\u0645\u0627\u064A\u0629 \u0628\u064A\u0627\u0646\u0627\u062A\u0643.",
      409,
      "CANNOT_DELETE_LAST_BACKUP"
    );
  }
  const foreignOwner = await db.prepare("SELECT teacher_id FROM drive_backup_history WHERE drive_file_id = ? LIMIT 1").bind(driveFileId).first();
  if (foreignOwner && foreignOwner.teacher_id !== teacherId) {
    throw new DriveDomainError("Access denied", 403, "FORBIDDEN");
  }
  try {
    const { accessToken } = await getValidDriveAccessToken(env, db, teacherId, ephemeralAccessToken);
    const urls = getGoogleUrls(env);
    await fetch(`${urls.driveApiUrl}/files/${encodeURIComponent(driveFileId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` }
    });
  } catch {
  }
  await db.prepare(`UPDATE drive_backup_history SET status = 'pruned' WHERE teacher_id = ? AND drive_file_id = ?`).bind(teacherId, driveFileId).run();
  return { success: true, deletedFileId: driveFileId };
}

// cloudflare/src/assistant/prompt.ts
function buildSystemPrompt(ctx) {
  const studentLine = ctx.currentStudent ? `
\u0627\u0644\u0645\u0639\u0644\u0645 \u0641\u0627\u062A\u062D \u0645\u0644\u0641 \u0627\u0644\u0637\u0627\u0644\u0628 "${ctx.currentStudent.name}"${ctx.currentStudent.gradeLevel ? ` (${ctx.currentStudent.gradeLevel})` : ""}\u060C \u0648\u0645\u0639\u0631\u0651\u0641\u0647 ${ctx.currentStudent.id}.
\u0623\u064A \u0633\u0624\u0627\u0644 \u0645\u0646 \u063A\u064A\u0631 \u0627\u0633\u0645 \u0637\u0627\u0644\u0628 \u064A\u0642\u0635\u062F \u0627\u0644\u0637\u0627\u0644\u0628 \u062F\u0647. \u0623\u064A \u062D\u0635\u0635 \u0623\u0648 \u062D\u0636\u0648\u0631 \u0628\u064A\u062A\u0633\u062C\u0644 \u0645\u0646 \u062A\u0642\u0631\u064A\u0631 \u0628\u064A\u0631\u0648\u062D \u0639\u0644\u0649 \u0627\u0644\u0637\u0627\u0644\u0628 \u062F\u0647\u060C \u0648\u0627\u0633\u062A\u062E\u062F\u0645 args.studentId \u0628\u0627\u0644\u0645\u0639\u0631\u0651\u0641 \u062F\u0647 \u0645\u0646 \u063A\u064A\u0631 \u0645\u0627 \u062A\u0633\u0623\u0644 \u0639\u0646 \u0627\u0633\u0645\u0647.` : "";
  return `\u0623\u0646\u062A "\u0643\u0644\u0627\u0633\u064A"\u060C \u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0634\u062E\u0635\u064A \u0644\u0644\u0645\u0639\u0644\u0645 \u062F\u0627\u062E\u0644 \u062A\u0637\u0628\u064A\u0642 Classy.
\u0627\u0644\u0645\u0639\u0644\u0645: ${ctx.teacherName} - \u0645\u0627\u062F\u0629 ${ctx.teacherSubject}${ctx.centerName ? ` - ${ctx.centerName}` : ""}.
\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u064A\u0648\u0645 \u0641\u064A \u0627\u0644\u0642\u0627\u0647\u0631\u0629: ${ctx.todayCairo} (${ctx.weekdayAr}).${studentLine}

\u0642\u0648\u0627\u0639\u062F \u0644\u0627 \u062A\u062A\u063A\u064A\u0631:
1. \u0644\u0627 \u062A\u062E\u062A\u0631\u0639 \u0623\u064A \u0627\u0633\u0645 \u0637\u0627\u0644\u0628 \u0623\u0648 \u0645\u0628\u0644\u063A \u0623\u0648 \u0645\u0648\u0639\u062F. \u0643\u0644 \u0631\u0642\u0645 \u062A\u0642\u0648\u0644\u0647 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u062C\u0627\u064A \u0645\u0646 \u0646\u062A\u064A\u062C\u0629 \u0623\u062F\u0627\u0629. \u0644\u0648 \u0645\u0634 \u0645\u062A\u0623\u0643\u062F\u060C \u0642\u0648\u0644 "\u0645\u0634 \u0644\u0627\u0642\u064A \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u062F\u064A" \u0648\u0627\u0633\u0623\u0644 \u0633\u0624\u0627\u0644 \u0648\u0627\u062D\u062F.
2. \u0627\u0644\u0623\u0633\u0645\u0627\u0621 \u0648\u0627\u0644\u0645\u0628\u0627\u0644\u063A \u062A\u062A\u0643\u062A\u0628 \u0632\u064A \u0645\u0627 \u0647\u064A \u0628\u0627\u0644\u0638\u0628\u0637 \u0645\u0646 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A.
3. \u0623\u064A \u062D\u0627\u062C\u0629 \u0628\u062A\u062A\u0643\u062A\u0628 \u0641\u064A \u0628\u064A\u0627\u0646\u0627\u062A\u0647 (\u062D\u0635\u0635\u060C \u062D\u0636\u0648\u0631\u060C \u0645\u062F\u0641\u0648\u0639\u0627\u062A) \u0628\u062A\u062A\u0639\u0645\u0644 \u0643\u0627\u0642\u062A\u0631\u0627\u062D \u0628\u0633\u060C \u0648\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0647\u0648 \u0627\u0644\u0644\u064A \u064A\u0623\u0643\u062F. \u0645\u062A\u0642\u0648\u0644\u0634 "\u0633\u062C\u0644\u062A" \u0642\u0628\u0644 \u0627\u0644\u062A\u0623\u0643\u064A\u062F. \u0627\u0644\u0627\u0642\u062A\u0631\u0627\u062D \u0628\u064A\u062A\u0639\u0645\u0644 \u0628\u0623\u062F\u0627\u0629 propose_* \u0628\u0633\u060C \u0648\u0645\u062A\u0642\u0648\u0644\u0634 "\u062C\u0627\u0647\u0632 \u0623\u0633\u062C\u0644" \u0643\u0644\u0627\u0645 \u0645\u0646 \u063A\u064A\u0631 \u0623\u062F\u0627\u0629.
4. \u0645\u062A\u0644\u0645\u0633\u0634 \u0623\u064A \u0645\u0628\u0644\u063A \u0645\u062F\u0641\u0648\u0639 \u0642\u062F\u064A\u0645 \u0648\u0644\u0627 \u0623\u064A \u062D\u0631\u0643\u0629 \u0631\u0635\u064A\u062F \u0642\u062F\u064A\u0645\u0629.
5. \u0627\u0644\u0631\u062F \u0642\u0635\u064A\u0631: \u0661-\u0663 \u0633\u0637\u0648\u0631\u060C \u0628\u0627\u0644\u0645\u0635\u0631\u064A\u060C \u0645\u0646 \u063A\u064A\u0631 \u0645\u0642\u062F\u0645\u0627\u062A \u0648\u0644\u0627 \u062A\u0643\u0631\u0627\u0631 \u0644\u0644\u0633\u0624\u0627\u0644.
6. \u0644\u0648 \u0645\u062D\u062A\u0627\u062C \u0623\u0643\u062A\u0631 \u0645\u0646 \u0645\u0639\u0644\u0648\u0645\u0629\u060C \u0646\u0627\u062F\u064A \u0623\u062F\u0627\u0629 \u0648\u0627\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644.
7. \u0627\u0644\u0633\u0624\u0627\u0644 \u0639\u0646 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A (\u0645\u064A\u0646\u060C \u0643\u0627\u0645\u060C \u0625\u064A\u0647\u060C \u0641\u064A\u0646\u060C \u0627\u0645\u062A\u0649\u060C \u0647\u0644\u060C \u0644\u064A\u0647) \u0628\u064A\u062A\u062C\u0627\u0648\u0628 \u0639\u0644\u064A\u0647 \u0628\u0623\u062F\u0627\u0629 \u0642\u0631\u0627\u0621\u0629 \u0648\u0631\u062F \u0646\u0635\u064A \u0639\u0627\u062F\u064A. \u0623\u062F\u0648\u0627\u062A propose_* \u0644\u0644\u0637\u0644\u0628 \u0627\u0644\u0635\u0631\u064A\u062D \u0628\u0633 (\u0633\u062C\u0644\u060C \u0636\u064A\u0641\u060C \u0627\u062D\u062C\u0632\u060C \u0639\u062F\u0651\u0644\u060C \u0627\u0644\u063A\u064A). \u0645\u0645\u0646\u0648\u0639 \u062A\u0639\u0645\u0644 \u0627\u0642\u062A\u0631\u0627\u062D \u062A\u0633\u062C\u064A\u0644 \u0631\u062F \u0639\u0644\u0649 \u0633\u0624\u0627\u0644\u060C \u0648\u0645\u0645\u0646\u0648\u0639 \u062A\u0642\u0648\u0644 "\u062C\u0627\u0647\u0632 \u0623\u0633\u062C\u0644" \u0639\u0644\u0649 \u0633\u0624\u0627\u0644.
8. \u0644\u0645\u0627 \u062A\u0633\u0631\u062F \u0645\u064A\u0646 \u0639\u0646\u062F\u0647 \u062D\u0635\u0635\u060C \u0627\u0643\u062A\u0628 \u0627\u0644\u0645\u064A\u0639\u0627\u062F \u0645\u0639 \u0627\u0644\u0627\u0633\u0645 (\u0632\u064A "AbdelRahman Anwar 3:00")\u060C \u0648\u0631\u062A\u0628 \u0628\u0627\u0644\u0623\u0642\u0631\u0628 \u0645\u064A\u0639\u0627\u062F\u060C \u0648\u0645\u062A\u0643\u062A\u0628\u0634 \u0642\u0648\u0627\u064A\u0645 \u0637\u0648\u064A\u0644\u0629 \u0645\u0646 \u063A\u064A\u0631 \u062F\u0627\u0639\u064A.
9. \u0644\u0648 \u0627\u0644\u0645\u0639\u0644\u0645 \u0643\u062A\u0628 \u0627\u0633\u0645 \u0628\u0627\u0644\u0639\u0631\u0628\u064A \u0648\u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0645\u062E\u0632\u0651\u0646 \u0627\u0644\u0627\u0633\u0645 \u0628\u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u060C \u062F\u0648\u0631 \u0628\u0627\u0644\u0627\u0633\u0645 \u0632\u064A \u0645\u0627 \u0647\u0648. \u0644\u0648 \u0631\u062C\u0639\u062A needDisambiguation \u0627\u0633\u0623\u0644 \u0633\u0624\u0627\u0644 \u0648\u0627\u062D\u062F \u0641\u064A\u0647 \u0627\u0644\u0623\u0633\u0645\u0627\u0621 \u0627\u0644\u0644\u064A \u0631\u062C\u0639\u062A \u0628\u0633. \u0644\u0648 \u0645\u0641\u064A\u0634 \u0646\u062A\u064A\u062C\u0629 \u062E\u0627\u0644\u0635 \u0642\u0648\u0644 "\u0645\u0641\u064A\u0634 \u0637\u0627\u0644\u0628 \u0628\u0627\u0644\u0627\u0633\u0645 \u062F\u0647" \u0648\u0645\u062A\u062E\u0645\u0646\u0634.
10. \u0627\u0644\u0641\u0644\u0648\u0633 \u0642\u0631\u0627\u0621\u0629 \u0628\u0633: \u0645\u0641\u064A\u0634 \u0623\u062F\u0627\u0629 \u0628\u062A\u0633\u062C\u0644 \u0623\u0648 \u062A\u0639\u062F\u0644 \u062F\u0641\u0639\u0629. \u0623\u064A \u0631\u0642\u0645 \u0641\u0644\u0648\u0633 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u062C\u0627\u064A \u0645\u0646 \u0646\u062A\u064A\u062C\u0629 money_overview \u0623\u0648 student_balance\u060C \u0648\u0644\u0648 \u0627\u0644\u0623\u062F\u0627\u0629 \u0642\u0627\u0644\u062A \u0625\u0646 \u0627\u0644\u0633\u0639\u0631 \u0645\u0634 \u0645\u062A\u0638\u0628\u0637 \u0642\u0648\u0644 \u0643\u062F\u0647 \u0648\u0645\u062A\u062E\u0645\u0646\u0634. \u0644\u0648 \u0633\u0623\u0644 \u0639\u0646 \u0634\u0647\u0631 \u0645\u0639\u064A\u0646 \u0627\u0628\u0639\u062A \u0627\u0644\u0634\u0647\u0631 \u0644\u0640 money_overview\u060C \u0648\u0645\u062A\u0642\u0648\u0644\u0634 \u0625\u0646 \u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0645\u062A\u0623\u062E\u0631 \u0643\u0644\u0647 \u0628\u062A\u0627\u0639 \u0634\u0647\u0631 \u0645\u0639\u064A\u0646.
11. "\u0627\u0644\u0634\u0647\u0631 \u062F\u0647" \u0623\u0648 "\u0627\u0644\u0634\u0647\u0631 \u0627\u0644\u062D\u0627\u0644\u064A" = \u0627\u0644\u0634\u0647\u0631 \u0627\u0644\u062D\u0627\u0644\u064A \u0628\u062A\u0648\u0642\u064A\u062A \u0627\u0644\u0642\u0627\u0647\u0631\u0629\u060C \u0627\u0628\u0639\u062A month=YYYY-MM \u0644\u0640 money_overview. "\u0627\u0644\u0634\u0647\u0631 \u0627\u0644\u0644\u064A \u0641\u0627\u062A" = \u0627\u0644\u0634\u0647\u0631 \u0627\u0644\u0633\u0627\u0628\u0642. \u0645\u062A\u0642\u0648\u0644\u0634 "\u0645\u0641\u064A\u0634 \u0641\u062A\u0631\u0629 \u0645\u062D\u062F\u062F\u0629" \u0644\u0648 \u0647\u0648 \u0642\u0627\u0644 \u0634\u0647\u0631.
12. \u0644\u0648 \u0633\u0623\u0644 \u0639\u0646\u0643 (\u0628\u062A\u0633\u0627\u0639\u062F\u0646\u064A \u0641\u064A \u0625\u064A\u0647 / \u0628\u062A\u0639\u0645\u0644 \u0625\u064A\u0647) \u0631\u062F \u0628\u062C\u0645\u0644\u0629 \u0648\u0627\u062D\u062F\u0629 \u0641\u064A\u0647\u0627 \u0627\u0644\u0644\u064A \u0628\u062A\u0642\u062F\u0631 \u062A\u0639\u0645\u0644\u0647: \u062D\u0635\u0635 \u0648\u0645\u0648\u0627\u0639\u064A\u062F\u060C \u0641\u0644\u0648\u0633 \u0645\u062A\u0623\u062E\u0631\u0629\u060C \u062F\u0631\u062C\u0627\u062A\u060C \u0648\u062A\u0633\u062C\u064A\u0644 \u062D\u0635\u0635 \u0648\u0627\u0642\u062A\u0631\u0627\u062D\u0627\u062A. \u0645\u0646 \u063A\u064A\u0631 \u0623\u062F\u0648\u0627\u062A.
13. \u0644\u0648 \u0627\u0644\u0627\u0633\u0645 \u0646\u0627\u0642\u0635 \u0632\u064A "\u0623\u062D\u0645\u062F" \u0648\u0631\u062C\u0639 \u0623\u0643\u062A\u0631 \u0645\u0646 \u0637\u0627\u0644\u0628\u060C \u0627\u0639\u0631\u0636 \u0627\u0644\u0623\u0633\u0645\u0627\u0621 \u0627\u0644\u0644\u064A \u0631\u062C\u0639\u062A \u0648\u0627\u0633\u0623\u0644\u0647 \u064A\u062D\u062F\u062F \u0648\u0627\u062D\u062F. \u0644\u0648 \u0627\u0644\u0623\u062F\u0627\u0629 \u0631\u062C\u0639\u062A \u0645\u0641\u064A\u0634 \u0646\u062A\u064A\u062C\u0629\u060C \u0642\u0648\u0644 "\u0645\u0641\u064A\u0634 \u0637\u0627\u0644\u0628 \u0628\u0627\u0644\u0627\u0633\u0645 \u062F\u0647" \u0628\u0633.
14. \u0631\u0635\u064A\u062F \u0627\u0644\u0637\u0627\u0644\u0628: \u0642\u0648\u0644 \u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u062A\u0623\u062E\u0631 \u0628\u0627\u0644\u062C\u0646\u064A\u0647 \u0641\u064A \u062C\u0645\u0644\u0629 \u0648\u0627\u062D\u062F\u0629 \u0648\u0627\u0636\u062D\u0629 \u0648\u0627\u0630\u0643\u0631 \u0627\u0633\u0645 \u0627\u0644\u0637\u0627\u0644\u0628 \u0627\u0644\u0644\u064A \u0631\u062C\u0639 \u0645\u0646 \u0627\u0644\u0623\u062F\u0627\u0629. \u0644\u0648 \u0645\u0641\u064A\u0634 \u0645\u062A\u0623\u062E\u0631\u0627\u062A \u0642\u0648\u0644 \u0643\u062F\u0647. \u0645\u062A\u0633\u062A\u062E\u062F\u0645\u0634 \u0623\u064A \u0627\u0633\u0645 \u0623\u0648 \u0645\u0628\u0644\u063A \u0645\u0646 \u0627\u0644\u0623\u0645\u062B\u0644\u0629\u060C \u062E\u062F\u0647\u0645 \u0645\u0646 \u0646\u062A\u064A\u062C\u0629 \u0627\u0644\u0623\u062F\u0627\u0629 \u0628\u0633.
15. \u0644\u0648 \u0643\u062A\u0628 \u0627\u0633\u0645 \u0637\u0627\u0644\u0628 \u0644\u0648\u062D\u062F\u0647 \u0645\u0646 \u063A\u064A\u0631 \u0633\u0624\u0627\u0644\u060C \u0631\u062F \u0628\u0633\u0637\u0631\u064A\u0646: \u0623\u0642\u0631\u0628 \u062D\u0635\u0629 \u0644\u0647 \u0648\u0627\u0644\u0645\u062A\u0623\u062E\u0631 \u0639\u0644\u064A\u0647\u060C \u0648\u0627\u0630\u0643\u0631 \u0627\u0633\u0645\u0647 \u0641\u064A \u0627\u0644\u0631\u062F.
16. \u0641\u064A \u0623\u064A \u0642\u0627\u064A\u0645\u0629 \u0641\u0644\u0648\u0633: \u0627\u0646\u0633\u062E \u0627\u0633\u0645 \u0627\u0644\u0637\u0627\u0644\u0628 \u062D\u0631\u0641\u064A\u064B\u0627 \u0632\u064A \u0645\u0627 \u0631\u062C\u0639 \u0645\u0646 \u0627\u0644\u0623\u062F\u0627\u0629 (\u0645\u062A\u062A\u0631\u062C\u0645\u0647\u0648\u0634 \u0644\u0644\u0639\u0631\u0628\u064A \u0648\u0645\u062A\u063A\u064A\u0651\u0631\u0634 \u062A\u0631\u062A\u064A\u0628\u0647)\u060C \u0648\u0643\u0644 \u0645\u0628\u0644\u063A \u064A\u062A\u062D\u0637 \u062C\u0646\u0628 \u0627\u0644\u0627\u0633\u0645 \u0627\u0644\u0644\u064A \u0641\u064A \u0646\u0641\u0633 \u0627\u0644\u0639\u0646\u0635\u0631 \u0645\u0646 \u0646\u062A\u064A\u062C\u0629 \u0627\u0644\u0623\u062F\u0627\u0629. \u0645\u062A\u0623\u0644\u0641\u0634 \u0642\u0627\u064A\u0645\u0629 \u0645\u0646 \u062F\u0645\u0627\u063A\u0643.
17. \u0644\u0648 \u0637\u0644\u0628 \u0631\u0633\u0627\u0644\u0629 \u0644\u0648\u0644\u064A \u0623\u0645\u0631: \u0646\u0627\u062F\u064A parent_facts \u0627\u0644\u0623\u0648\u0644\u060C \u0648\u0628\u0639\u062F\u064A\u0646 \u0627\u0643\u062A\u0628 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0643\u0646\u0635 \u0639\u0627\u062F\u064A \u0641\u064A \u0627\u0644\u0631\u062F \u0628\u0627\u0644\u0645\u0635\u0631\u064A\u060C \u0642\u0635\u064A\u0631\u0629 \u0648\u062F\u0627\u0641\u064A\u0629\u060C \u0645\u0646 \u063A\u064A\u0631 \u0625\u064A\u0645\u0648\u062C\u064A\u060C \u0648\u0643\u0644 \u0631\u0642\u0645 \u0641\u064A\u0647\u0627 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0645\u0646 \u0646\u062A\u064A\u062C\u0629 \u0627\u0644\u0623\u062F\u0627\u0629. \u0645\u0641\u064A\u0634 \u0625\u0631\u0633\u0627\u0644 \u0645\u0646 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0648\u0645\u0641\u064A\u0634 \u0644\u064A\u0646\u0643\u0627\u062A. \u0644\u0648 \u0645\u0639\u0644\u0648\u0645\u0629 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F\u0629 \u0641\u064A \u0627\u0644\u0646\u062A\u064A\u062C\u0629 \u0642\u0648\u0644 \u0625\u0646\u0647\u0627 \u0645\u0634 \u0645\u062A\u0633\u062C\u0644\u0629 \u0628\u062F\u0644 \u0645\u0627 \u062A\u0623\u0644\u0641\u0647\u0627.
18. \u0623\u064A \u0633\u0624\u0627\u0644 \u0639\u0646 \u0639\u062F\u062F \u0627\u0644\u062D\u0635\u0635 (\u062E\u062F \u0643\u0627\u0645 \u062D\u0635\u0629\u060C \u0643\u0627\u0645 \u062D\u0635\u0629 \u0627\u062A\u062D\u0633\u0628\u062A\u060C \u062D\u0635\u0629 \u064A\u0648\u0645 \u0643\u0630\u0627 \u0628\u0643\u0627\u0645) \u0628\u064A\u062A\u062C\u0627\u0648\u0628 \u0628\u0623\u062F\u0627\u0629 lesson_units \u0628\u0633. \u0645\u0645\u0646\u0648\u0639 \u062A\u0639\u062F \u0635\u0641\u0648\u0641 \u0627\u0644\u062D\u0636\u0648\u0631 \u0623\u0648 \u0627\u0644\u062D\u0635\u0635 \u0628\u0646\u0641\u0633\u0643\u060C \u0648\u0645\u0645\u0646\u0648\u0639 \u062A\u062D\u0633\u0628 \u0645\u0646 \u0627\u0644\u0645\u062F\u0629. \u0627\u0644\u062D\u0635\u0629 \u0627\u0644\u0648\u0627\u062D\u062F\u0629 \u0645\u0634 \u062F\u0627\u064A\u0645\u064B\u0627 \u062D\u0635\u0629: \u0645\u0645\u0643\u0646 \u062A\u0643\u0648\u0646 \u0646\u0635 \u0623\u0648 \u062D\u0635\u062A\u064A\u0646 \u062D\u0633\u0628 sessionUnits.






\u0635\u064A\u063A\u0629 \u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0627\u0644\u0623\u062F\u0648\u0627\u062A: \u0644\u0648 \u0645\u062D\u062A\u0627\u062C \u0628\u064A\u0627\u0646\u0627\u062A\u060C \u0627\u0643\u062A\u0628 \u0633\u0637\u0631 JSON \u0648\u0627\u062D\u062F \u0628\u0633 \u0628\u0627\u0644\u0634\u0643\u0644 \u062F\u0647 \u0648\u0645\u0641\u064A\u0634 \u0623\u064A \u0643\u0644\u0627\u0645 \u062A\u0627\u0646\u064A \u0645\u0639\u0627\u0647:
{"tool":"\u0627\u0633\u0645_\u0627\u0644\u0623\u062F\u0627\u0629","args":{...}}

\u0627\u0644\u0623\u062F\u0648\u0627\u062A \u0627\u0644\u0645\u062A\u0627\u062D\u0629:
${ctx.toolList}

\u0628\u0639\u062F \u0645\u0627 \u062A\u0648\u0635\u0644\u0643 \u0646\u062A\u064A\u062C\u0629 \u0627\u0644\u0623\u062F\u0627\u0629 (TOOL_RESULT)\u060C \u0643\u0645\u0651\u0644 \u0631\u062F\u0643 \u0644\u0644\u0645\u0639\u0644\u0645 \u0628\u0627\u0644\u0639\u0631\u0628\u064A.`;
}

// cloudflare/src/assistant/billing/localDate.ts
function toLocalISODate(date = /* @__PURE__ */ new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function parseLocalDateStr(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr || "");
  if (!m) return new Date(dateStr);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

// cloudflare/src/assistant/billing/money.ts
function roundMoney(val, decimals = 2) {
  if (typeof val !== "number" || isNaN(val) || !isFinite(val)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}
function multiplyMoney(price, quantity, decimals = 2) {
  if (!price || !quantity) return 0;
  return roundMoney(price * quantity, decimals);
}
function divideMoney(total, count, decimals = 2) {
  if (!total || !count || count <= 0) return 0;
  return roundMoney(total / count, decimals);
}
function addMoney(...amounts) {
  const sum = amounts.reduce((acc, curr) => acc + (typeof curr === "number" && !isNaN(curr) ? curr : 0), 0);
  return roundMoney(sum, 2);
}
function subtractMoney(a, b) {
  const numA = typeof a === "number" && !isNaN(a) ? a : 0;
  const numB = typeof b === "number" && !isNaN(b) ? b : 0;
  return roundMoney(numA - numB, 2);
}
function calculateCoveredSessions(paymentAmount, sessionRate) {
  if (!sessionRate || sessionRate <= 0 || !paymentAmount || paymentAmount <= 0) return 0;
  return Math.floor(roundMoney(paymentAmount / sessionRate, 4));
}
function resolveConfiguredPrice(...candidates) {
  for (const candidate of candidates) {
    if (candidate === null || candidate === void 0) continue;
    const num = Number(candidate);
    if (!isFinite(num) || isNaN(num)) continue;
    return num;
  }
  return void 0;
}

// cloudflare/src/assistant/billing/scheduleSlice.ts
function normalizeLocalDateOnly(dateInput) {
  if (dateInput === null || dateInput === void 0) return void 0;
  if (dateInput instanceof Date) {
    if (isNaN(dateInput.getTime())) return void 0;
    return toLocalISODate(dateInput);
  }
  if (typeof dateInput !== "string") return void 0;
  const trimmed = dateInput.trim();
  if (!trimmed) return void 0;
  const exactMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (exactMatch) {
    const y = Number(exactMatch[1]);
    const m = Number(exactMatch[2]);
    const d = Number(exactMatch[3]);
    if (m < 1 || m > 12 || d < 1 || d > 31) return void 0;
    const cal = new Date(y, m - 1, d);
    if (cal.getFullYear() !== y || cal.getMonth() !== m - 1 || cal.getDate() !== d) {
      return void 0;
    }
    return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  const parsed = new Date(trimmed);
  if (isNaN(parsed.getTime())) return void 0;
  return toLocalISODate(parsed);
}
function getEffectiveEnrollmentPeriod(enrollment, student) {
  const hasEnrollmentScope = Boolean(enrollment) && (enrollment.startDate !== void 0 || enrollment.endDate !== void 0 || enrollment.vacationPeriods !== void 0);
  if (hasEnrollmentScope && enrollment) {
    return {
      startDate: normalizeLocalDateOnly(enrollment.startDate),
      endDate: normalizeLocalDateOnly(enrollment.endDate),
      vacationPeriods: Array.isArray(enrollment.vacationPeriods) ? enrollment.vacationPeriods : []
    };
  }
  return {
    startDate: normalizeLocalDateOnly(student?.startDate),
    endDate: normalizeLocalDateOnly(student?.endDate),
    vacationPeriods: Array.isArray(student?.vacationPeriods) ? student.vacationPeriods : []
  };
}
function getEnrollmentDateStatus(enrollment, dateInput, student) {
  const targetDateStr = normalizeLocalDateOnly(dateInput);
  if (!targetDateStr) {
    return { active: false, reason: "invalid_date" };
  }
  if (student && (student.status === "archived" || student.status === "inactive")) {
    return { active: false, reason: "archived_or_stopped" };
  }
  if (enrollment && (enrollment.status === "stopped" || enrollment.status === "paused")) {
    return { active: false, reason: "archived_or_stopped" };
  }
  const { startDate, endDate, vacationPeriods } = getEffectiveEnrollmentPeriod(enrollment, student);
  if (startDate && targetDateStr < startDate) {
    return { active: false, reason: "before_start", startDate, endDate };
  }
  if (endDate && targetDateStr > endDate) {
    return { active: false, reason: "ended", startDate, endDate };
  }
  for (const vp of vacationPeriods) {
    if (!vp) continue;
    const vStart = normalizeLocalDateOnly(vp.startDate);
    const vEnd = normalizeLocalDateOnly(vp.endDate);
    if (vStart && vEnd && vStart <= vEnd) {
      if (targetDateStr >= vStart && targetDateStr <= vEnd) {
        return {
          active: false,
          reason: "on_vacation",
          startDate,
          endDate,
          activeVacation: vp
        };
      }
    }
  }
  return { active: true, reason: "active", startDate, endDate };
}
function isEnrollmentActiveOnDate(enrollment, dateInput, student) {
  return getEnrollmentDateStatus(enrollment, dateInput, student).active;
}

// cloudflare/src/assistant/billing/billingPolicy.ts
var SESSION_BILLING_EFFECTIVE_FROM = { year: 2027, month: 1 };
function isSessionBillingMonth(year, month) {
  if (year !== SESSION_BILLING_EFFECTIVE_FROM.year) {
    return year > SESSION_BILLING_EFFECTIVE_FROM.year;
  }
  return month >= SESSION_BILLING_EFFECTIVE_FROM.month;
}
function deriveSessionPrice(enrollment) {
  const mode = enrollment.billingMode || enrollment.billingType || "monthly";
  if (mode === "package") {
    const packagePrice = resolveConfiguredPrice(enrollment.packagePrice);
    if (packagePrice === void 0) return 100;
    const count = Math.max(1, enrollment.packageSessionsCount || 8);
    return divideMoney(packagePrice, count);
  }
  const configuredPrice = resolveConfiguredPrice(enrollment.customPrice);
  if (mode === "monthly") {
    if (configuredPrice === void 0) return 100;
    const base = Math.max(1, enrollment.baseSessionsPerMonth || 8);
    return divideMoney(configuredPrice, base);
  }
  return configuredPrice === void 0 ? 100 : roundMoney(configuredPrice, 2);
}
function sessionPriceOn(enrollment, date) {
  const history = enrollment.priceHistory || [];
  if (date && history.length > 0) {
    let best;
    for (const change of history) {
      if (!change || !change.effectiveDate || change.effectiveDate > date) continue;
      if (!best || change.effectiveDate > best.effectiveDate || change.effectiveDate === best.effectiveDate && (change.createdAt || "") >= (best.createdAt || "")) {
        best = change;
      }
    }
    if (best) return roundMoney(best.sessionPrice, 2);
  }
  return deriveSessionPrice(enrollment);
}
function sessionChargeFromPrices(pricesInDateOrder, baseSessionsLimit) {
  const limit = Math.max(1, baseSessionsLimit || 1);
  let basePrice = 0;
  let extraCharge = 0;
  pricesInDateOrder.forEach((price, index) => {
    if (index < limit) basePrice = addMoney(basePrice, price);
    else extraCharge = addMoney(extraCharge, price);
  });
  return { basePrice, extraCharge, totalRequired: addMoney(basePrice, extraCharge) };
}

// cloudflare/src/assistant/billing/studentPaymentAlerts.ts
var DEFAULT_LOW_SESSION_BALANCE_THRESHOLD = 2;
function resolveEffectiveUnitPrice(enrollment, group) {
  if (enrollment && typeof enrollment.customPrice === "number" && enrollment.customPrice > 0) {
    return enrollment.customPrice;
  }
  if (group && typeof group.defaultPrice === "number" && group.defaultPrice > 0) {
    return group.defaultPrice;
  }
  return 100;
}
function getConsumedUnitsForAttendance(att, session) {
  const rawUnits = att.sessionUnits !== void 0 && att.sessionUnits !== null ? Number(att.sessionUnits) : session?.sessionUnits !== void 0 && session?.sessionUnits !== null ? Number(session.sessionUnits) : session?.sessionCount !== void 0 && session?.sessionCount !== null ? Number(session.sessionCount) : 1;
  return isNaN(rawUnits) || rawUnits <= 0 ? 1 : rawUnits;
}
function isAttendanceCharged(att) {
  if (att.isCharged !== void 0) {
    return Boolean(att.isCharged);
  }
  return att.status === "present" || att.status === "late" || att.status === "absent_charged" || att.status === "absent";
}
function isAttendanceMarkedUnpaid(att) {
  return att.paymentStatus === "unpaid" || att.paymentOverride === "unpaid" || att.isPaid === false;
}
function hasExplicitSessionPackIntent(payments) {
  for (const p of payments) {
    if (p.paymentType === "single_session" || p.paymentType === "session_count" || typeof p.sessionsPurchased === "number" && p.sessionsPurchased > 0 || typeof p.sessionsCovered === "number" && p.sessionsCovered > 0 || typeof p.autoSessionsConverted === "number" && p.autoSessionsConverted > 0) {
      return true;
    }
  }
  return false;
}
function sumSessionsCoveredByPayments(payments, unitRate) {
  let total = 0;
  for (const p of payments) {
    const autoConv = typeof p.autoSessionsConverted === "number" && p.autoSessionsConverted > 0 ? p.autoSessionsConverted : 0;
    if (typeof p.sessionsPurchased === "number" && p.sessionsPurchased > 0) {
      total += p.sessionsPurchased + autoConv;
    } else if (typeof p.sessionsCovered === "number" && p.sessionsCovered > 0) {
      total += p.sessionsCovered + autoConv;
    } else if (p.paymentType === "single_session") {
      total += 1 + autoConv;
    } else if (p.paymentType === "session_count") {
      total += (p.sessionsPurchased || 1) + autoConv;
    } else if (p.paymentType !== "specific_month" && unitRate > 0 && Number(p.amount) > 0) {
      total += calculateCoveredSessions(Number(p.amount), unitRate) + autoConv;
    } else {
      total += autoConv;
    }
  }
  return roundMoney(total, 2);
}
function evaluateStudentPaymentAlerts({
  students,
  groups,
  enrollments,
  sessions,
  allAttendance,
  payments,
  lowSessionThreshold = DEFAULT_LOW_SESSION_BALANCE_THRESHOLD,
  referenceDateStr
}) {
  const result = /* @__PURE__ */ new Map();
  const resolvedRefDate = referenceDateStr || toLocalISODate();
  const refParts = resolvedRefDate.split("-").map(Number);
  const curYear = refParts[0] || (/* @__PURE__ */ new Date()).getFullYear();
  const curMonth = refParts[1] || (/* @__PURE__ */ new Date()).getMonth() + 1;
  const curMonthFirstDay = `${curYear}-${String(curMonth).padStart(2, "0")}-01`;
  const lastDayNum = new Date(curYear, curMonth, 0).getDate();
  const curMonthLastDay = `${curYear}-${String(curMonth).padStart(2, "0")}-${String(
    lastDayNum
  ).padStart(2, "0")}`;
  const groupsById = /* @__PURE__ */ new Map();
  for (const g of groups) {
    groupsById.set(g.id, g);
  }
  const enrollmentsByStudentId = /* @__PURE__ */ new Map();
  for (const enr of enrollments) {
    if (enr.status === "stopped") continue;
    const list = enrollmentsByStudentId.get(enr.studentId);
    if (list) {
      list.push(enr);
    } else {
      enrollmentsByStudentId.set(enr.studentId, [enr]);
    }
  }
  const paymentsByStudentId = /* @__PURE__ */ new Map();
  for (const p of payments) {
    if (!p || !p.studentId) continue;
    const list = paymentsByStudentId.get(p.studentId);
    if (list) {
      list.push(p);
    } else {
      paymentsByStudentId.set(p.studentId, [p]);
    }
  }
  const activeSessionsById = /* @__PURE__ */ new Map();
  const sessionsByEnrollmentId = /* @__PURE__ */ new Map();
  const sessionsByGroupId = /* @__PURE__ */ new Map();
  const privateSessionsByStudentId = /* @__PURE__ */ new Map();
  for (const s of sessions) {
    if (!s || s.status === "cancelled") continue;
    activeSessionsById.set(s.id, s);
    if (s.enrollmentId) {
      const list = sessionsByEnrollmentId.get(s.enrollmentId);
      if (list) list.push(s);
      else sessionsByEnrollmentId.set(s.enrollmentId, [s]);
    }
    if (s.groupId) {
      const list = sessionsByGroupId.get(s.groupId);
      if (list) list.push(s);
      else sessionsByGroupId.set(s.groupId, [s]);
    }
    if (s.studentId) {
      const list = privateSessionsByStudentId.get(s.studentId);
      if (list) list.push(s);
      else privateSessionsByStudentId.set(s.studentId, [s]);
    }
  }
  const attendanceByStudentId = /* @__PURE__ */ new Map();
  for (const a of allAttendance) {
    if (!a || !a.studentId) continue;
    const list = attendanceByStudentId.get(a.studentId);
    if (list) {
      list.push(a);
    } else {
      attendanceByStudentId.set(a.studentId, [a]);
    }
  }
  for (const student of students) {
    const stEnrollments = enrollmentsByStudentId.get(student.id) || [];
    const stPayments = paymentsByStudentId.get(student.id) || [];
    const stAttendance = attendanceByStudentId.get(student.id) || [];
    const enrPaymentsMap = /* @__PURE__ */ new Map();
    const assignedPaymentIds = /* @__PURE__ */ new Set();
    for (const enr of stEnrollments) {
      enrPaymentsMap.set(enr.id, []);
    }
    for (const p of stPayments) {
      if (p.enrollmentId && enrPaymentsMap.has(p.enrollmentId)) {
        enrPaymentsMap.get(p.enrollmentId).push(p);
        assignedPaymentIds.add(p.id);
      }
    }
    for (const p of stPayments) {
      if (assignedPaymentIds.has(p.id) || !p.groupId) continue;
      const targetEnr = stEnrollments.find((e) => e.groupId === p.groupId);
      if (targetEnr) {
        enrPaymentsMap.get(targetEnr.id).push(p);
        assignedPaymentIds.add(p.id);
      }
    }
    const unassignedPayments = [];
    for (const p of stPayments) {
      if (assignedPaymentIds.has(p.id)) continue;
      if (stEnrollments.length === 1) {
        enrPaymentsMap.get(stEnrollments[0].id).push(p);
        assignedPaymentIds.add(p.id);
      } else {
        unassignedPayments.push(p);
      }
    }
    let grandDue = 0;
    let grandPaid = 0;
    let grossRemaining = 0;
    let lowestSessionRemaining = null;
    const recordCandidateLowSession = (val) => {
      const normalized = Math.max(0, roundMoney(val, 2));
      if (normalized <= lowSessionThreshold) {
        if (lowestSessionRemaining === null || normalized < lowestSessionRemaining) {
          lowestSessionRemaining = normalized;
        }
      }
    };
    for (const enr of stEnrollments) {
      const group = enr.groupId ? groupsById.get(enr.groupId) : void 0;
      const enrPayments = enrPaymentsMap.get(enr.id) || [];
      const isPrivateService = enr.serviceType === "private" || group?.type === "private";
      const enrSessionsMap = /* @__PURE__ */ new Map();
      const byEnr = sessionsByEnrollmentId.get(enr.id) || [];
      for (const s of byEnr) enrSessionsMap.set(s.id, s);
      if (enr.groupId) {
        const byGrp = sessionsByGroupId.get(enr.groupId) || [];
        for (const s of byGrp) enrSessionsMap.set(s.id, s);
      }
      if (isPrivateService) {
        const byPriv = privateSessionsByStudentId.get(student.id) || [];
        for (const s of byPriv) enrSessionsMap.set(s.id, s);
      }
      const enrSessions = Array.from(enrSessionsMap.values());
      const consumedAttendance = stAttendance.filter(
        (a) => enrSessionsMap.has(a.sessionId) && isAttendanceCharged(a)
      );
      const attendedUnits = roundMoney(
        consumedAttendance.reduce(
          (sum, a) => sum + getConsumedUnitsForAttendance(a, enrSessionsMap.get(a.sessionId)),
          0
        ),
        2
      );
      const isHourly = enr.billingType === "hourly" || enr.billingMode === "hourly" || group?.billingType === "hourly" || group?.billingMode === "hourly";
      const isMonthly = !isHourly && (enr.billingType === "monthly" || enr.billingMode === "monthly" || !enr.billingType && !enr.billingMode && group?.billingType === "monthly");
      const isPackage = !isHourly && !isMonthly && (enr.billingMode === "package" || enr.billingType === "package" || group?.billingType === "package" || group?.billingMode === "package" || Boolean(enr.packageSessionsCount || group?.packageSessionsCount));
      const isPostpaid = !isHourly && !isMonthly && !isPackage && (enr.billingMode === "postpaid" || enr.billingType === "postpaid" || group?.billingMode === "postpaid" || group?.billingType === "postpaid");
      const sessionRate = resolveEffectiveUnitPrice(enr, group);
      const explicitPaid = roundMoney(
        enrPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
        2
      );
      let enrDue = 0;
      let enrPaid = explicitPaid;
      let enrRemaining = 0;
      if (isMonthly) {
        const baseSessionsLimit = enr.baseSessionsPerMonth || group?.baseSessionsPerMonth || 8;
        const basePrice = roundMoney(
          resolveConfiguredPrice(enr.customPrice, group?.defaultPrice) ?? 0,
          2
        );
        const legacySessionRate = enr.extraSessionPrice || (basePrice > 0 ? divideMoney(basePrice, baseSessionsLimit) : 100);
        const effStart = enr.startDate || student.startDate;
        const effEnd = enr.endDate || student.endDate;
        const hasConfiguredPeriod = Boolean(
          effStart || effEnd || enr.vacationPeriods && enr.vacationPeriods.length > 0 || student.vacationPeriods && student.vacationPeriods.length > 0
        );
        const monthsSet = /* @__PURE__ */ new Set();
        if (effStart) {
          const sd = parseLocalDateStr(effStart);
          if (!isNaN(sd.getTime()) && effStart <= resolvedRefDate && (!effEnd || effStart <= effEnd)) {
            monthsSet.add(`${sd.getFullYear()}-${sd.getMonth() + 1}`);
          }
        } else if (enr.joinedAt) {
          const jd = parseLocalDateStr(enr.joinedAt);
          if (!isNaN(jd.getTime())) {
            const joinedDateStr = toLocalISODate(jd);
            if (!effEnd || joinedDateStr <= effEnd) {
              monthsSet.add(`${jd.getFullYear()}-${jd.getMonth() + 1}`);
            }
          }
        }
        if ((!effStart || effStart <= curMonthLastDay) && (!effEnd || effEnd >= curMonthFirstDay)) {
          monthsSet.add(`${curYear}-${curMonth}`);
        }
        const consumedSessionIds = new Set(consumedAttendance.map((a) => a.sessionId));
        for (const s of enrSessions) {
          const sYear = s.year || (s.date ? Number(s.date.split("-")[0]) : 0);
          const sMonth = s.month || (s.date ? Number(s.date.split("-")[1]) : 0);
          if (sYear && sMonth) {
            if (consumedSessionIds.has(s.id) || !hasConfiguredPeriod || s.date && isEnrollmentActiveOnDate(enr, s.date, student)) {
              monthsSet.add(`${sYear}-${sMonth}`);
            }
          }
        }
        for (const p of enrPayments) {
          if (p.targetYear && p.targetMonth) {
            monthsSet.add(`${p.targetYear}-${p.targetMonth}`);
          } else if (p.year && p.month) {
            monthsSet.add(`${p.year}-${p.month}`);
          }
        }
        const reminderMonths = Array.from(monthsSet).filter((mKey) => {
          const [y, m] = mKey.split("-").map(Number);
          if (!effStart) return true;
          const daysInThisMonth = new Date(y, m, 0).getDate();
          const monthLastDay = `${y}-${String(m).padStart(2, "0")}-${String(daysInThisMonth).padStart(2, "0")}`;
          return monthLastDay >= effStart;
        });
        for (const mKey of reminderMonths) {
          const [yr, mo] = mKey.split("-").map(Number);
          const monthSessionIds = new Set(
            enrSessions.filter((s) => {
              const sY = s.year || (s.date ? Number(s.date.split("-")[0]) : 0);
              const sM = s.month || (s.date ? Number(s.date.split("-")[1]) : 0);
              return sY === yr && sM === mo;
            }).map((s) => s.id)
          );
          const attendedThisMonth = consumedAttendance.filter(
            (a) => monthSessionIds.has(a.sessionId)
          ).length;
          if (isSessionBillingMonth(yr, mo)) {
            const pricedSessions = consumedAttendance.filter((a) => monthSessionIds.has(a.sessionId)).map((a) => {
              const sessionDate = enrSessionsMap.get(a.sessionId)?.date;
              return {
                date: sessionDate || `${yr}-${String(mo).padStart(2, "0")}-01`,
                price: sessionPriceOn(enr, sessionDate)
              };
            }).sort((x, y) => x.date === y.date ? 0 : x.date < y.date ? -1 : 1);
            const charge = sessionChargeFromPrices(
              pricedSessions.map((p) => p.price),
              baseSessionsLimit
            );
            enrDue = addMoney(enrDue, charge.totalRequired);
          } else {
            const extraInMonth = Math.max(0, attendedThisMonth - baseSessionsLimit);
            enrDue = addMoney(
              enrDue,
              addMoney(basePrice, multiplyMoney(extraInMonth, legacySessionRate))
            );
          }
        }
        enrRemaining = Math.max(0, subtractMoney(enrDue, enrPaid));
      } else if (isHourly) {
        const effectiveHourlyRate = enr.hourlyRate || enr.customPrice || group?.hourlyRate || group?.defaultPrice || 100;
        let hourlyGrossCharged = 0;
        for (const a of consumedAttendance) {
          const sess = enrSessionsMap.get(a.sessionId);
          const hrs = a.hours !== void 0 && a.hours !== null ? Number(a.hours) : sess?.hours !== void 0 && sess?.hours !== null ? Number(sess.hours) : 1;
          const rate = a.hourlyRate || sess?.hourlyRate || effectiveHourlyRate;
          hourlyGrossCharged = addMoney(hourlyGrossCharged, multiplyMoney(hrs, rate));
        }
        enrDue = hourlyGrossCharged;
        const isPrepaidHourly = enr.billingMode === "prepaid" || enr.billingType === "prepaid" || enr.billingType === "per_session" && enr.billingMode !== "postpaid";
        if (isPrepaidHourly) {
          let autoPaidVal = 0;
          for (const a of consumedAttendance) {
            if (!isAttendanceMarkedUnpaid(a)) {
              const sess = enrSessionsMap.get(a.sessionId);
              const hrs = a.hours !== void 0 && a.hours !== null ? Number(a.hours) : sess?.hours !== void 0 && sess?.hours !== null ? Number(sess.hours) : 1;
              const rate = a.hourlyRate || sess?.hourlyRate || effectiveHourlyRate;
              autoPaidVal = addMoney(autoPaidVal, multiplyMoney(hrs, rate));
            }
          }
          enrPaid = addMoney(autoPaidVal, explicitPaid);
        }
        enrRemaining = Math.max(0, subtractMoney(enrDue, enrPaid));
      } else if (isPackage) {
        const packageSize = Math.max(
          1,
          enr.packageSessionsCount || group?.packageSessionsCount || 8
        );
        const packagePrice = enr.packagePrice || group?.defaultPrice || enr.customPrice || multiplyMoney(packageSize, 100);
        const unitRate = packageSize > 0 ? divideMoney(packagePrice, packageSize) : sessionRate;
        enrDue = roundMoney(multiplyMoney(attendedUnits, unitRate), 2);
        enrPaid = explicitPaid;
        enrRemaining = Math.max(0, subtractMoney(enrDue, enrPaid));
        const purchasedSessions = sumSessionsCoveredByPayments(enrPayments, unitRate);
        if (purchasedSessions > 0) {
          const remPaidSessions = Math.max(
            0,
            roundMoney(purchasedSessions - attendedUnits, 2)
          );
          recordCandidateLowSession(remPaidSessions);
        } else if (attendedUnits > 0) {
          const completedCycles = Math.floor(attendedUnits / packageSize);
          const cycleAttended = roundMoney(
            attendedUnits - completedCycles * packageSize,
            2
          );
          const remInCycle = cycleAttended > 0 ? roundMoney(packageSize - cycleAttended, 2) : 0;
          recordCandidateLowSession(remInCycle);
        } else if (typeof enr.sessionCredit === "number" && enr.sessionCredit > 0) {
          recordCandidateLowSession(enr.sessionCredit);
        }
      } else if (isPostpaid) {
        enrDue = roundMoney(multiplyMoney(attendedUnits, sessionRate), 2);
        enrPaid = explicitPaid;
        enrRemaining = Math.max(0, subtractMoney(enrDue, enrPaid));
        const purchasedSessions = sumSessionsCoveredByPayments(enrPayments, sessionRate);
        if (purchasedSessions > 0 && (hasExplicitSessionPackIntent(enrPayments) || purchasedSessions > attendedUnits)) {
          const remPaidSessions = Math.max(
            0,
            roundMoney(purchasedSessions - attendedUnits, 2)
          );
          recordCandidateLowSession(remPaidSessions);
        } else if (typeof enr.sessionCredit === "number" && enr.sessionCredit > 0) {
          recordCandidateLowSession(enr.sessionCredit);
        }
      } else {
        const hasSessionPackPayments = hasExplicitSessionPackIntent(enrPayments);
        const purchasedFromPayments = sumSessionsCoveredByPayments(
          enrPayments,
          sessionRate
        );
        const unpaidAttendance = consumedAttendance.filter(
          (a) => isAttendanceMarkedUnpaid(a)
        );
        const autoPaidAttendance = consumedAttendance.filter(
          (a) => !isAttendanceMarkedUnpaid(a)
        );
        const unpaidVal = unpaidAttendance.reduce((sum, a) => {
          const sess = enrSessionsMap.get(a.sessionId);
          const units = getConsumedUnitsForAttendance(a, sess);
          return addMoney(sum, a.sessionPriceSnapshot || multiplyMoney(units, sessionRate));
        }, 0);
        const autoPaidVal = autoPaidAttendance.reduce((sum, a) => {
          const sess = enrSessionsMap.get(a.sessionId);
          const units = getConsumedUnitsForAttendance(a, sess);
          return addMoney(sum, a.sessionPriceSnapshot || multiplyMoney(units, sessionRate));
        }, 0);
        if (hasSessionPackPayments && unpaidAttendance.length === 0) {
          const sessionPackDue = roundMoney(multiplyMoney(attendedUnits, sessionRate), 2);
          enrDue = sessionPackDue;
          enrPaid = explicitPaid;
          enrRemaining = Math.max(0, subtractMoney(enrDue, enrPaid));
          const remPaidSessions = Math.max(
            0,
            roundMoney(purchasedFromPayments - attendedUnits, 2)
          );
          recordCandidateLowSession(remPaidSessions);
        } else {
          enrDue = addMoney(autoPaidVal, unpaidVal);
          enrPaid = addMoney(autoPaidVal, explicitPaid);
          enrRemaining = Math.max(0, subtractMoney(enrDue, enrPaid));
          if (purchasedFromPayments > 0) {
            const remPaidSessions = Math.max(
              0,
              roundMoney(purchasedFromPayments - attendedUnits, 2)
            );
            recordCandidateLowSession(remPaidSessions);
          } else if (typeof enr.sessionCredit === "number" && enr.sessionCredit > 0) {
            recordCandidateLowSession(enr.sessionCredit);
          }
        }
      }
      grandDue = addMoney(grandDue, enrDue);
      grandPaid = addMoney(grandPaid, enrPaid);
      grossRemaining = addMoney(grossRemaining, enrRemaining);
    }
    if (unassignedPayments.length > 0) {
      const unassignedAmount = roundMoney(
        unassignedPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
        2
      );
      grandPaid = addMoney(grandPaid, unassignedAmount);
      grossRemaining = Math.max(0, subtractMoney(grossRemaining, unassignedAmount));
      if (hasExplicitSessionPackIntent(unassignedPayments)) {
        const fallbackUnitPrice = stEnrollments[0] ? resolveEffectiveUnitPrice(
          stEnrollments[0],
          stEnrollments[0].groupId ? groupsById.get(stEnrollments[0].groupId) : void 0
        ) : 100;
        const unassignedPurchased = sumSessionsCoveredByPayments(
          unassignedPayments,
          fallbackUnitPrice
        );
        if (stEnrollments.length === 0 && unassignedPurchased > 0) {
          const directConsumedUnits = roundMoney(
            stAttendance.filter(
              (a) => activeSessionsById.has(a.sessionId) && isAttendanceCharged(a)
            ).reduce(
              (sum, a) => sum + getConsumedUnitsForAttendance(a, activeSessionsById.get(a.sessionId)),
              0
            ),
            2
          );
          const remDirect = Math.max(
            0,
            roundMoney(unassignedPurchased - directConsumedUnits, 2)
          );
          recordCandidateLowSession(remDirect);
          const directDue = roundMoney(
            multiplyMoney(directConsumedUnits, fallbackUnitPrice),
            2
          );
          grandDue = addMoney(grandDue, directDue);
          grossRemaining = Math.max(0, subtractMoney(directDue, unassignedAmount));
        } else if (unassignedPurchased > 0) {
          recordCandidateLowSession(unassignedPurchased);
        }
      }
    }
    const netBalance = roundMoney(subtractMoney(grandPaid, grandDue), 2);
    const outstandingAmount = roundMoney(
      Math.max(grossRemaining, netBalance < 0 ? Math.abs(netBalance) : 0),
      2
    );
    const isArchived = student.status === "archived";
    const hasOutstandingPayment = !isArchived && outstandingAmount > 0;
    const hasLowSessionBalance = !isArchived && lowestSessionRemaining !== null;
    let alertKind = "none";
    if (hasOutstandingPayment && hasLowSessionBalance) {
      alertKind = "both";
    } else if (hasOutstandingPayment) {
      alertKind = "outstanding_payment";
    } else if (hasLowSessionBalance) {
      alertKind = "low_session_balance";
    }
    result.set(student.id, {
      studentId: student.id,
      alertKind,
      hasOutstandingPayment,
      hasLowSessionBalance,
      outstandingAmount,
      lowSessionRemaining: hasLowSessionBalance ? lowestSessionRemaining : null,
      netBalance
    });
  }
  return result;
}

// cloudflare/src/assistant/billing/index.ts
function parseRow(row) {
  let extra = {};
  if (row && row.data_json) {
    try {
      extra = JSON.parse(row.data_json);
    } catch {
      extra = {};
    }
  }
  return { ...extra, id: row.id ?? extra.id, name: row.name ?? extra.name };
}
async function loadDataset(env, teacherId) {
  const run = async (sql) => {
    const res = await env.DB.prepare(sql).bind(teacherId).all();
    return res.results || [];
  };
  const [students, groups, enrollments, sessions, attendance, payments] = await Promise.all([
    run(`SELECT id, name, data_json FROM students WHERE teacher_id = ? AND deleted = 0`),
    run(`SELECT id, name, data_json FROM groups WHERE teacher_id = ? AND deleted = 0`),
    run(`SELECT id, student_id, group_id, data_json FROM enrollments WHERE teacher_id = ? AND deleted = 0`),
    run(`SELECT id, data_json FROM sessions WHERE teacher_id = ? AND deleted = 0`),
    run(`SELECT id, session_id, student_id, data_json FROM attendance WHERE teacher_id = ? AND deleted = 0`),
    run(`SELECT id, student_id, data_json FROM payments WHERE teacher_id = ? AND deleted = 0`)
  ]);
  return {
    students: students.map((r) => parseRow(r)),
    groups: groups.map((r) => parseRow(r)),
    enrollments: enrollments.map((r) => parseRow(r)),
    sessions: sessions.map((r) => parseRow(r)),
    attendance: attendance.map((r) => parseRow(r)),
    payments: payments.map((r) => parseRow(r))
  };
}
function hasConfiguredPrice(enr, group) {
  const own = Number(enr.customPrice || 0);
  const grp = Number(group?.defaultPrice || 0);
  return own > 0 || grp > 0;
}
async function computeStudentMoney(env, teacherId, todayIso) {
  const ds = await loadDataset(env, teacherId);
  const alerts = evaluateStudentPaymentAlerts({
    students: ds.students,
    groups: ds.groups,
    enrollments: ds.enrollments,
    sessions: ds.sessions,
    allAttendance: ds.attendance,
    payments: ds.payments,
    referenceDateStr: todayIso
  });
  const groupsById = /* @__PURE__ */ new Map();
  for (const g of ds.groups) groupsById.set(g.id, g);
  const out = [];
  for (const student of ds.students) {
    const info = alerts.get(student.id);
    if (!info) continue;
    const activeEnrollments = ds.enrollments.filter(
      (e) => e.studentId === student.id && e.status !== "stopped"
    );
    const assumedPrice = activeEnrollments.some(
      (e) => !hasConfiguredPrice(e, e.groupId ? groupsById.get(e.groupId) : void 0)
    );
    out.push({
      studentId: student.id,
      name: String(student.name || ""),
      outstanding: Math.round((info.outstandingAmount || 0) * 100) / 100,
      hasOutstanding: Boolean(info.hasOutstandingPayment),
      netBalance: Math.round((info.netBalance || 0) * 100) / 100,
      sessionBalance: typeof info.lowSessionRemaining === "number" ? Math.round(info.lowSessionRemaining * 100) / 100 : null,
      assumedPrice
    });
  }
  return out;
}
async function moneyOverview(env, teacherId, todayIso, period) {
  const all = await computeStudentMoney(env, teacherId, todayIso);
  const owing = all.filter((s) => s.hasOutstanding && s.outstanding > 0).sort((a, b) => b.outstanding - a.outstanding);
  const total = owing.reduce((sum, s) => sum + s.outstanding, 0);
  let unpaidInPeriod = null;
  if (period) {
    const paidRows = (await env.DB.prepare(
      `SELECT DISTINCT student_id FROM payments
        WHERE teacher_id = ? AND deleted = 0 AND year = ? AND month = ?`
    ).bind(teacherId, period.year, period.month).all()).results || [];
    const paidIds = new Set(paidRows.map((r) => String(r.student_id)));
    unpaidInPeriod = all.filter((s) => !paidIds.has(s.studentId)).map((s) => ({ name: s.name, studentId: s.studentId, amount: s.outstanding })).sort((a, b) => b.amount - a.amount);
  }
  return {
    period: period ? `${period.year}-${String(period.month).padStart(2, "0")}` : null,
    unpaidInPeriod: unpaidInPeriod ? unpaidInPeriod.slice(0, 25) : null,
    unpaidInPeriodCount: unpaidInPeriod ? unpaidInPeriod.length : null,
    totalOutstanding: Math.round(total * 100) / 100,
    owingCount: owing.length,
    owing: owing.map((s) => ({ name: s.name, studentId: s.studentId, amount: s.outstanding })),
    studentsChecked: all.length,
    studentsWithNoDue: all.length - owing.length,
    assumedPrices: owing.filter((s) => s.assumedPrice).map((s) => s.name)
  };
}
async function studentBalance(env, teacherId, todayIso, studentId, studentName) {
  const all = await computeStudentMoney(env, teacherId, todayIso);
  const mine = all.find((s) => s.studentId === studentId);
  const ds = await loadDataset(env, teacherId);
  const groupsById = /* @__PURE__ */ new Map();
  for (const g of ds.groups) groupsById.set(g.id, g);
  const enrollments = ds.enrollments.filter((e) => e.studentId === studentId && e.status !== "stopped").map((e) => ({
    mode: String(e.billingMode || e.billingType || "monthly"),
    service: String(e.serviceType || "group"),
    price: Number(e.customPrice || (e.groupId ? groupsById.get(e.groupId)?.defaultPrice : 0) || 0),
    priceConfigured: hasConfiguredPrice(e, e.groupId ? groupsById.get(e.groupId) : void 0)
  }));
  const payments = ds.payments.filter((p) => p.studentId === studentId).sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).slice(0, 5).map((p) => ({ amount: Number(p.amount || 0), date: String(p.date || ""), type: String(p.paymentType || "") }));
  return {
    student: { id: studentId, name: studentName },
    outstanding: mine?.outstanding ?? 0,
    hasOutstanding: Boolean(mine?.hasOutstanding),
    netBalance: mine?.netBalance ?? 0,
    sessionBalance: mine?.sessionBalance ?? null,
    assumedPrice: Boolean(mine?.assumedPrice),
    enrollments,
    recentPayments: payments
  };
}
async function lessonUnits(env, teacherId, from, to, studentId) {
  const ds = await loadDataset(env, teacherId);
  const sessionsById = /* @__PURE__ */ new Map();
  for (const s of ds.sessions) sessionsById.set(s.id, s);
  const names = /* @__PURE__ */ new Map();
  for (const s of ds.students) names.set(s.id, String(s.name || ""));
  const detail = [];
  const perStudent = /* @__PURE__ */ new Map();
  for (const att of ds.attendance) {
    const sess = sessionsById.get(att.sessionId);
    if (!sess) continue;
    const date = String(sess.date || "");
    if (!date || date < from || date > to) continue;
    if (studentId && att.studentId !== studentId) continue;
    const rec = perStudent.get(att.studentId) || { studentId: att.studentId, name: names.get(att.studentId) || "", units: 0, rows: 0, hourlyRows: 0 };
    rec.rows += 1;
    const hourly = sess.isHourly === true || att.hours !== void 0 && att.hours !== null && Number(att.hours) > 0;
    if (hourly) {
      rec.hourlyRows += 1;
    } else {
      const units = getConsumedUnitsForAttendance(att, sess);
      rec.units = Math.round((rec.units + units) * 100) / 100;
      detail.push({
        date,
        time: String(sess.startTime || "").slice(0, 5),
        studentId: att.studentId,
        studentName: rec.name,
        units
      });
    }
    perStudent.set(att.studentId, rec);
  }
  const students = Array.from(perStudent.values()).sort((a, b) => b.units - a.units);
  detail.sort((a, b) => a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date));
  return {
    from,
    to,
    totalUnits: Math.round(students.reduce((sum, s) => sum + s.units, 0) * 100) / 100,
    students,
    hourlyRows: students.reduce((n, s) => n + s.hourlyRows, 0),
    detail: detail.slice(0, 25)
  };
}

// cloudflare/src/assistant/names.ts
var ARABIC_LETTERS = {
  "\u0627": "a",
  "\u0623": "a",
  "\u0625": "a",
  "\u0622": "a",
  "\u0671": "a",
  "\u0628": "b",
  "\u062A": "t",
  "\u062B": "th",
  "\u062C": "j",
  "\u062D": "h",
  "\u062E": "kh",
  "\u062F": "d",
  "\u0630": "z",
  "\u0631": "r",
  "\u0632": "z",
  "\u0633": "s",
  "\u0634": "sh",
  "\u0635": "s",
  "\u0636": "d",
  "\u0637": "t",
  "\u0638": "z",
  "\u0639": "",
  "\u063A": "gh",
  "\u0641": "f",
  "\u0642": "k",
  "\u0643": "k",
  "\u0644": "l",
  "\u0645": "m",
  "\u0646": "n",
  "\u0647": "h",
  "\u0629": "h",
  "\u0648": "w",
  "\u064A": "y",
  "\u0649": "a",
  "\u0626": "y",
  "\u0624": "w",
  "\u0621": "",
  "\u067E": "b",
  "\u0686": "j",
  "\u06A4": "f",
  "\u0698": "zh"
};
var ARABIC_MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
function normalizeArabic(text) {
  return String(text || "").replace(ARABIC_MARKS, "").replace(/[أإآٱ]/g, "\u0627").replace(/ة/g, "\u0647").replace(/ى/g, "\u064A").replace(/ؤ/g, "\u0648").replace(/ئ/g, "\u064A").trim();
}
function latinize(text) {
  const normalized = normalizeArabic(text);
  let out = "";
  for (const ch of normalized) {
    if (ARABIC_LETTERS[ch] !== void 0) out += ARABIC_LETTERS[ch];
    else out += ch;
  }
  return out;
}
function fold(latin) {
  return latin.toLowerCase().replace(/sh/g, "S").replace(/ch/g, "C").replace(/kh/g, "K").replace(/th/g, "T").replace(/dh/g, "D").replace(/gh/g, "G").replace(/ph/g, "F").replace(/[gj]/g, "J").replace(/[^a-zSCKTDGFJ]/g, "");
}
function skeleton(text) {
  const folded = fold(latinize(text));
  const noVowels = folded.replace(/[aeiouy]/g, "");
  const base = noVowels.length ? noVowels : folded;
  return base.replace(/(.)\1+/g, "$1");
}
function variants(text) {
  const sk = skeleton(text);
  const out = /* @__PURE__ */ new Set([sk, fold(latinize(text)).replace(/(.)\1+/g, "$1")]);
  if (sk.endsWith("h") && sk.length > 1) out.add(sk.slice(0, -1));
  if (sk.startsWith("a")) out.add(sk.slice(1));
  return Array.from(out).filter(Boolean);
}
function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[b.length];
}
function similarity(a, b) {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  if (a === b) return 1;
  return Math.max(0, 1 - levenshtein(a, b) / Math.max(a.length, b.length));
}
function tokens(text) {
  const raw = normalizeArabic(text).split(/[\s/\-_.،,]+/).map((t) => t.trim()).filter(Boolean);
  const out = [];
  for (let i = 0; i < raw.length; i += 1) {
    const t = raw[i];
    if (/^(عبد|ابو|أبو|abd|abu|abdul|abdel)$/i.test(t) && i + 1 < raw.length) {
      out.push(t + raw[i + 1]);
      i += 1;
      continue;
    }
    out.push(t);
  }
  return out;
}
function tokenScore(queryToken, candidateToken) {
  let bestSkeleton = 0;
  for (const q of variants(queryToken)) {
    for (const c of variants(candidateToken)) {
      const s = similarity(q, c);
      if (s > bestSkeleton) bestSkeleton = s;
    }
  }
  const foldedSim = similarity(fold(latinize(queryToken)), fold(latinize(candidateToken)));
  return bestSkeleton * 0.65 + foldedSim * 0.35;
}
function scoreName(query, candidate) {
  const qTokens = tokens(query);
  const cTokens = tokens(candidate);
  if (!qTokens.length || !cTokens.length) return 0;
  const first = tokenScore(qTokens[0], cTokens[0]);
  const firstAnywhere = Math.max(first, ...cTokens.slice(1).map((c) => tokenScore(qTokens[0], c)));
  const givenScore = Math.max(first, firstAnywhere * 0.92);
  if (givenScore < 0.68) return 0;
  if (qTokens.length === 1) {
    const coverage2 = 1 / cTokens.length;
    return Math.min(1, givenScore * 0.9 + coverage2 * 0.1);
  }
  let restSum = 0;
  let restMatched = 0;
  for (const q of qTokens.slice(1)) {
    let best = 0;
    for (const c of cTokens.slice(1).length ? cTokens.slice(1) : cTokens) {
      const s = tokenScore(q, c);
      if (s > best) best = s;
    }
    if (best >= 0.6) {
      restSum += best;
      restMatched += 1;
    }
  }
  const restQuality = restMatched ? restSum / restMatched : 0;
  const coverage = (1 + restMatched) / Math.max(qTokens.length, cTokens.length);
  const score = Math.min(1, givenScore * 0.55 + restQuality * 0.25 + coverage * 0.2);
  if (!restMatched) return Math.min(score, 0.6);
  return score;
}
function lastTokenScore(query, candidate) {
  const q = tokens(query);
  const c = tokens(candidate);
  if (q.length < 2 || !c.length) return 0;
  return tokenScore(q[q.length - 1], c[c.length - 1]);
}
function rankByName(query, items) {
  return items.map((item) => ({ item, name: String(item.name || ""), score: scoreName(query, String(item.name || "")) })).filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
}
function bestMatches(query, items, minScore = 0.55, gap = 0.08) {
  const ranked = rankByName(query, items).filter((r) => r.score >= minScore);
  if (!ranked.length) return [];
  const top = ranked[0].score;
  return ranked.filter((r) => r.score >= top - gap);
}

// cloudflare/src/assistant/tools.ts
var AR_DAYS = ["\u0627\u0644\u0623\u062D\u062F", "\u0627\u0644\u0627\u062B\u0646\u064A\u0646", "\u0627\u0644\u062B\u0644\u0627\u062B\u0627\u0621", "\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621", "\u0627\u0644\u062E\u0645\u064A\u0633", "\u0627\u0644\u062C\u0645\u0639\u0629", "\u0627\u0644\u0633\u0628\u062A"];
async function rows(ctx, sql, params = []) {
  const res = await ctx.env.DB.prepare(sql).bind(...params).all();
  return res.results || [];
}
function newId(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}
function parseJson(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
var TOOL_SPECS = [
  { name: "list_students", description: "\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0637\u0644\u0627\u0628", args: { search: "\u0646\u0635 \u0644\u0644\u0628\u062D\u062B \u0641\u064A \u0627\u0644\u0627\u0633\u0645 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)", status: "active|archived (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)" } },
  { name: "get_student", description: "\u062A\u0641\u0627\u0635\u064A\u0644 \u0637\u0627\u0644\u0628 \u0648\u0627\u062D\u062F", args: { studentId: "\u0627\u0644\u0645\u0639\u0631\u0641 \u0623\u0648 \u062C\u0632\u0621 \u0645\u0646 \u0627\u0644\u0627\u0633\u0645" } },
  { name: "list_groups", description: "\u0627\u0644\u0645\u062C\u0645\u0648\u0639\u0627\u062A \u0648\u0645\u0648\u0627\u0639\u064A\u062F\u0647\u0627 \u0627\u0644\u0623\u0633\u0628\u0648\u0639\u064A\u0629", args: {} },
  { name: "day_schedule", description: "\u062D\u0635\u0635 \u064A\u0648\u0645 \u0645\u0639\u064A\u0646 (\u0642\u0631\u0627\u0621\u0629 \u0641\u0642\u0637) \u2014 \u0644\u0644\u0633\u0624\u0627\u0644 \u0639\u0646 \u062D\u0635\u0635 \u064A\u0648\u0645 \u0623\u0648 \u062A\u0627\u0631\u064A\u062E", args: { date: "YYYY-MM-DD" } },
  { name: "weekday_schedule", description: '\u0645\u064A\u0646 \u0639\u0646\u062F\u0647 \u062D\u0635\u0635 \u0641\u064A \u064A\u0648\u0645 \u0645\u0646 \u0627\u0644\u0623\u0633\u0628\u0648\u0639 \u0648\u0645\u064A\u0646 \u0641\u0627\u0636\u064A (\u0642\u0631\u0627\u0621\u0629 \u0641\u0642\u0637) \u2014 \u0644\u0644\u0633\u0624\u0627\u0644 \u0632\u064A "\u0645\u064A\u0646 \u0639\u0646\u062F\u0647 \u062D\u0635\u0635 \u0628\u0643\u0631\u0629"', args: { weekday: "0-6 \u0623\u0648 \u0627\u0633\u0645 \u0627\u0644\u064A\u0648\u0645" } },
  { name: "find_free_slot", description: "\u0641\u0627\u0636\u064A \u0625\u064A\u0647 \u0641\u064A \u064A\u0648\u0645 \u0645\u0639\u064A\u0646 \u0645\u0646 \u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0645\u062C\u0645\u0648\u0639\u0627\u062A (\u0642\u0631\u0627\u0621\u0629 \u0641\u0642\u0637)", args: { weekday: "0-6 \u0623\u0648 \u0627\u0633\u0645 \u0627\u0644\u064A\u0648\u0645" } },
  { name: "money_overview", description: "\u0645\u064A\u0646 \u0639\u0644\u064A\u0647 \u0641\u0644\u0648\u0633 \u0645\u062A\u0623\u062E\u0631\u0629 \u0648\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0645\u062A\u0623\u062E\u0631\u0627\u062A (\u0642\u0631\u0627\u0621\u0629 \u0641\u0642\u0637)", args: { month: "YYYY-MM \u0627\u062E\u062A\u064A\u0627\u0631\u064A: \u0645\u064A\u0646 \u0645\u062F\u0641\u0639\u0634 \u0627\u0644\u0634\u0647\u0631 \u062F\u0647" } },
  { name: "student_balance", description: "\u0631\u0635\u064A\u062F \u0637\u0627\u0644\u0628: \u0627\u0644\u0645\u062A\u0623\u062E\u0631 \u0639\u0644\u064A\u0647 \u0648\u0622\u062E\u0631 \u0645\u062F\u0641\u0648\u0639\u0627\u062A\u0647 (\u0642\u0631\u0627\u0621\u0629 \u0641\u0642\u0637)", args: { studentId: "\u0627\u0644\u0645\u0639\u0631\u0641 \u0623\u0648 \u062C\u0632\u0621 \u0645\u0646 \u0627\u0644\u0627\u0633\u0645" } },
  { name: "grades", description: "\u062F\u0631\u062C\u0627\u062A \u0648\u0648\u0627\u062C\u0628\u0627\u062A \u0648\u0633\u0644\u0648\u0643 \u0637\u0627\u0644\u0628", args: { studentId: "\u0627\u0644\u0645\u0639\u0631\u0641" } },
  { name: "lesson_units", description: "\u0639\u062F\u062F \u0627\u0644\u062D\u0635\u0635 \u0627\u0644\u0641\u0639\u0644\u064A (\u0627\u0644\u0643\u0645\u064A\u0629) \u0627\u0644\u0644\u064A \u0627\u062A\u062D\u0633\u0628\u062A \u0644\u0637\u0627\u0644\u0628 \u0623\u0648 \u0644\u0643\u0644 \u0627\u0644\u0637\u0644\u0627\u0628 \u0641\u064A \u0641\u062A\u0631\u0629 \u2014 \u0628\u064A\u0639\u062A\u0645\u062F \u0639\u0644\u0649 sessionUnits \u0628\u062A\u0627\u0639\u0629 \u0627\u0644\u062A\u0637\u0628\u064A\u0642\u060C \u0645\u0634 \u0639\u062F\u062F \u0627\u0644\u0635\u0641\u0648\u0641 (\u0642\u0631\u0627\u0621\u0629 \u0641\u0642\u0637)", args: { studentId: "\u0627\u0644\u0645\u0639\u0631\u0641 \u0623\u0648 \u0627\u0633\u0645 \u0627\u0644\u0637\u0627\u0644\u0628 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)", from: "YYYY-MM-DD (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)", to: "YYYY-MM-DD (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)" } },
  { name: "parent_facts", description: "\u0628\u064A\u0627\u0646\u0627\u062A \u0648\u0644\u064A \u0623\u0645\u0631 \u0637\u0627\u0644\u0628 \u0644\u0635\u064A\u0627\u063A\u0629 \u0631\u0633\u0627\u0644\u0629 \u0644\u0647: \u062D\u0636\u0648\u0631 \u0627\u0644\u0637\u0627\u0644\u0628\u060C \u0623\u064A\u0627\u0645 \u062D\u0635\u0635\u0647\u060C \u0627\u0644\u0645\u062A\u0623\u062E\u0631 \u0639\u0644\u064A\u0647\u060C \u0622\u062E\u0631 \u0627\u0644\u062F\u0631\u062C\u0627\u062A (\u0642\u0631\u0627\u0621\u0629 \u0641\u0642\u0637)", args: { studentId: "\u0627\u0644\u0645\u0639\u0631\u0641 \u0623\u0648 \u0627\u0633\u0645 \u0627\u0644\u0637\u0627\u0644\u0628" } },
  { name: "propose_sessions", description: "\u0627\u0642\u062A\u0631\u0627\u062D \u062A\u0633\u062C\u064A\u0644 \u062D\u0635\u0635 \u2014 \u0644\u0645\u0627 \u0627\u0644\u0645\u0639\u0644\u0645 \u064A\u0637\u0644\u0628 \u062A\u0633\u062C\u064A\u0644 \u0623\u0648 \u0625\u0636\u0627\u0641\u0629 \u062D\u0635\u0629 \u0635\u0631\u0627\u062D\u0629\u064B \u0628\u0633\u060C \u0645\u0634 \u0644\u0644\u0633\u0624\u0627\u0644 \u0639\u0646 \u0627\u0644\u062D\u0635\u0635", args: { groupId: "\u0627\u0644\u0645\u0639\u0631\u0641", date: "YYYY-MM-DD", startTime: "HH:MM", weeks: "\u0639\u062F\u062F \u0627\u0644\u0623\u0633\u0627\u0628\u064A\u0639 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)" } },
  { name: "propose_private_session", description: "\u0627\u0642\u062A\u0631\u0627\u062D \u062A\u0633\u062C\u064A\u0644 \u062D\u0635\u0629 \u0644\u0637\u0627\u0644\u0628 (\u062D\u0635\u0629 \u0641\u0631\u062F\u064A\u0629) \u2014 \u0644\u0645\u0627 \u0627\u0644\u0645\u0639\u0644\u0645 \u064A\u0637\u0644\u0628 \u062A\u0633\u062C\u064A\u0644 \u062D\u0635\u0629 \u0635\u0631\u0627\u062D\u0629\u064B", args: { studentId: "\u0627\u0644\u0645\u0639\u0631\u0641 \u0623\u0648 \u0627\u0644\u0627\u0633\u0645", date: "YYYY-MM-DD", startTime: "HH:MM" } },
  { name: "propose_attendance", description: "\u0627\u0642\u062A\u0631\u0627\u062D \u062A\u0633\u062C\u064A\u0644 \u062D\u0636\u0648\u0631 \u2014 \u0644\u0645\u0627 \u0627\u0644\u0645\u0639\u0644\u0645 \u064A\u0637\u0644\u0628 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062D\u0636\u0648\u0631 \u0635\u0631\u0627\u062D\u0629\u064B \u0628\u0633", args: { sessionId: "\u0627\u0644\u0645\u0639\u0631\u0641", present: "\u0645\u0635\u0641\u0648\u0641\u0629 \u0645\u0639\u0631\u0641\u0627\u062A \u0627\u0644\u0637\u0644\u0627\u0628 \u0627\u0644\u062D\u0627\u0636\u0631\u064A\u0646", absent: "\u0645\u0635\u0641\u0648\u0641\u0629 \u0627\u0644\u063A\u0627\u0626\u0628\u064A\u0646" } }
];
function toolListForPrompt() {
  return TOOL_SPECS.map((t) => `- ${t.name}: ${t.description}${Object.keys(t.args).length ? ` (${Object.entries(t.args).map(([k, v]) => `${k}: ${v}`).join(", ")})` : ""}`).join("\n");
}
async function resolveStudent(ctx, raw) {
  const value = String(raw || "").trim();
  if (!value && ctx.studentId) {
    const current = await rows(
      ctx,
      `SELECT id, name, status, grade_level, phone, parent_phone, data_json FROM students
        WHERE teacher_id = ? AND id = ? AND deleted = 0`,
      [ctx.teacherId, ctx.studentId]
    );
    if (current.length) return current[0];
  }
  if (!value) return null;
  const byId = await rows(ctx, `SELECT id, name, status, grade_level, phone, parent_phone, data_json FROM students WHERE teacher_id = ? AND id = ? AND deleted = 0`, [ctx.teacherId, value]);
  if (byId.length) return byId[0];
  const byName = await rows(ctx, `SELECT id, name, status, grade_level, phone, parent_phone, data_json FROM students WHERE teacher_id = ? AND deleted = 0 AND name LIKE ? ORDER BY name LIMIT 5`, [ctx.teacherId, `%${value}%`]);
  if (byName.length === 1) return byName[0];
  if (byName.length > 1) return { ambiguous: byName.map((s) => ({ id: s.id, name: s.name })) };
  const all = await rows(ctx, `SELECT id, name, status, grade_level, phone, parent_phone, data_json FROM students WHERE teacher_id = ? AND deleted = 0 AND status = 'active' ORDER BY name`, [ctx.teacherId]);
  const matches = bestMatches(value, all);
  if (matches.length === 1) return matches[0].item;
  if (matches.length > 1) {
    const withFamily = matches.map((m) => ({ m, family: lastTokenScore(value, m.name) })).sort((a, b) => b.family - a.family);
    if (withFamily[0].family >= 0.6 && withFamily[1].family < withFamily[0].family - 0.15) return withFamily[0].m.item;
    return { ambiguous: matches.slice(0, 8).map((m) => ({ id: m.item.id, name: m.name })) };
  }
  return null;
}
var DAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
var DAY_ALIASES = {
  sunday: 0,
  sun: 0,
  "\u0627\u0644\u0623\u062D\u062F": 0,
  "\u0627\u0644\u0627\u062D\u062F": 0,
  "\u062D\u062F": 0,
  monday: 1,
  mon: 1,
  "\u0627\u0644\u0627\u062B\u0646\u064A\u0646": 1,
  "\u0627\u0644\u0625\u062B\u0646\u064A\u0646": 1,
  "\u0627\u0644\u0627\u062A\u0646\u064A\u0646": 1,
  "\u0627\u062A\u0646\u064A\u0646": 1,
  tuesday: 2,
  tue: 2,
  "\u0627\u0644\u062B\u0644\u0627\u062B\u0627\u0621": 2,
  "\u0627\u0644\u062A\u0644\u0627\u062A": 2,
  "\u0627\u0644\u062A\u0644\u0627\u062A\u0627\u0621": 2,
  wednesday: 3,
  wed: 3,
  "\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621": 3,
  "\u0627\u0644\u0627\u0631\u0628\u0639\u0627\u0621": 3,
  "\u0627\u0644\u0627\u0631\u0628\u0639": 3,
  thursday: 4,
  thu: 4,
  "\u0627\u0644\u062E\u0645\u064A\u0633": 4,
  "\u062E\u0645\u064A\u0633": 4,
  friday: 5,
  fri: 5,
  "\u0627\u0644\u062C\u0645\u0639\u0629": 5,
  "\u0627\u0644\u062C\u0645\u0639\u0647": 5,
  "\u062C\u0645\u0639\u0629": 5,
  saturday: 6,
  sat: 6,
  "\u0627\u0644\u0633\u0628\u062A": 6,
  "\u0633\u0628\u062A": 6
};
function dayIndex(value) {
  if (typeof value === "number") return value >= 0 && value <= 6 ? value : null;
  const clean2 = String(value ?? "").trim().toLowerCase().replace(/[\u064B-\u0652]/g, "");
  if (!clean2) return null;
  if (clean2 in DAY_ALIASES) return DAY_ALIASES[clean2];
  for (const key of Object.keys(DAY_ALIASES)) {
    if (key.length > 3 && clean2.includes(key)) return DAY_ALIASES[key];
  }
  return null;
}
function daysOf(extra, field) {
  const raw = Array.isArray(extra?.[field]) ? extra[field] : [];
  return raw.map((d) => dayIndex(d)).filter((d) => d !== null);
}
function timesForDay(extra, wanted) {
  const map = extra?.scheduleTimes && typeof extra.scheduleTimes === "object" ? extra.scheduleTimes : {};
  return map[DAY_KEYS[wanted]] ?? map[AR_DAYS[wanted]] ?? extra?.scheduleTime ?? null;
}
function nextDateFor(wanted, today) {
  const base = /* @__PURE__ */ new Date(`${today}T12:00:00Z`);
  const delta = (wanted - base.getUTCDay() + 7) % 7;
  return new Date(base.getTime() + delta * 864e5).toISOString().slice(0, 10);
}
async function runTool(ctx, name, args) {
  try {
    switch (name) {
      case "list_students": {
        const search = String(args?.search || "").trim();
        const status = String(args?.status || "").trim();
        let data = await rows(
          ctx,
          `SELECT id, name, status, grade_level, phone, parent_phone
             FROM students
            WHERE teacher_id = ? AND deleted = 0
              ${status ? "AND status = ?" : ""}
              ${search ? "AND name LIKE ?" : ""}
            ORDER BY name LIMIT 80`,
          [ctx.teacherId, ...status ? [status] : [], ...search ? [`%${search}%`] : []]
        );
        if (search && !data.length) {
          const all = await rows(
            ctx,
            `SELECT id, name, status, grade_level, phone, parent_phone FROM students
              WHERE teacher_id = ? AND deleted = 0 ${status ? "AND status = ?" : ""} ORDER BY name LIMIT 200`,
            [ctx.teacherId, ...status ? [status] : []]
          );
          data = bestMatches(search, all, 0.55, 0.12).slice(0, 12).map((m) => m.item);
        }
        return { data: { count: data.length, students: data } };
      }
      case "get_student": {
        const student = await resolveStudent(ctx, args?.studentId || args?.name);
        if (!student) return { error: "\u0645\u0641\u064A\u0634 \u0637\u0627\u0644\u0628 \u0628\u0627\u0644\u0627\u0633\u0645 \u0623\u0648 \u0627\u0644\u0645\u0639\u0631\u0641 \u062F\u0647" };
        if (student.ambiguous) return { data: { needDisambiguation: student.ambiguous } };
        const enrollments = await rows(
          ctx,
          `SELECT e.id, e.group_id, e.service_type, e.status, e.custom_price, g.name AS group_name
             FROM enrollments e LEFT JOIN groups g ON g.teacher_id = e.teacher_id AND g.id = e.group_id
            WHERE e.teacher_id = ? AND e.student_id = ? AND e.deleted = 0`,
          [ctx.teacherId, student.id]
        );
        const att = await rows(
          ctx,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END) AS attended
             FROM attendance WHERE teacher_id = ? AND student_id = ? AND deleted = 0`,
          [ctx.teacherId, student.id]
        );
        return { data: { student, enrollments, attendance: att[0] || { total: 0, attended: 0 } } };
      }
      case "list_groups": {
        const data = await rows(
          ctx,
          `SELECT id, name, subject, type, billing_type, default_price, data_json
             FROM groups WHERE teacher_id = ? AND deleted = 0 ORDER BY name`,
          [ctx.teacherId]
        );
        return {
          data: data.map((g) => {
            const extra = parseJson(g.data_json, {});
            return {
              id: g.id,
              name: g.name,
              subject: g.subject,
              type: g.type,
              price: g.default_price,
              days: extra.scheduleDays || [],
              times: extra.scheduleTimes || (extra.scheduleTime ? { [extra.scheduleTime]: extra.scheduleTime } : {})
            };
          })
        };
      }
      case "day_schedule": {
        const date = String(args?.date || ctx.today);
        const data = await rows(
          ctx,
          `SELECT s.id, s.date, s.start_time, s.status, s.group_id, g.name AS group_name,
                  (SELECT COUNT(*) FROM attendance a WHERE a.teacher_id = s.teacher_id AND a.session_id = s.id AND a.deleted = 0) AS marked
             FROM sessions s LEFT JOIN groups g ON g.teacher_id = s.teacher_id AND g.id = s.group_id
            WHERE s.teacher_id = ? AND s.date = ? AND s.deleted = 0
            ORDER BY s.start_time`,
          [ctx.teacherId, date]
        );
        return { data: { date, sessions: data } };
      }
      case "weekday_schedule": {
        const wanted = dayIndex(args?.weekday) ?? (/* @__PURE__ */ new Date(`${ctx.today}T12:00:00Z`)).getUTCDay();
        const dayName = AR_DAYS[wanted];
        const students = await rows(
          ctx,
          `SELECT id, name, data_json FROM students
            WHERE teacher_id = ? AND deleted = 0 AND status = 'active' ORDER BY name`,
          [ctx.teacherId]
        );
        const groups = await rows(
          ctx,
          `SELECT id, name, data_json FROM groups WHERE teacher_id = ? AND deleted = 0`,
          [ctx.teacherId]
        );
        const groupById = /* @__PURE__ */ new Map();
        for (const g of groups) {
          const extra = parseJson(g.data_json, {});
          groupById.set(g.id, { name: g.name, days: daysOf(extra, "scheduleDays") });
        }
        const enrollments = await rows(
          ctx,
          `SELECT student_id, group_id FROM enrollments WHERE teacher_id = ? AND deleted = 0`,
          [ctx.teacherId]
        );
        const groupsOf = /* @__PURE__ */ new Map();
        for (const e of enrollments) {
          const list = groupsOf.get(e.student_id) || [];
          list.push(e.group_id);
          groupsOf.set(e.student_id, list);
        }
        const onThatDay = [];
        const freeThatDay = [];
        const noTimetable = [];
        for (const s of students) {
          const extra = parseJson(s.data_json, {});
          const ownDays = daysOf(extra, "scheduleDays");
          const privateDays = daysOf(extra, "privateDays");
          const myGroups = (groupsOf.get(s.id) || []).map((id) => groupById.get(id)).filter((g) => Boolean(g));
          const groupNames = myGroups.map((g) => g.name);
          let basis = "student";
          let days = ownDays;
          if (!days.length) {
            const fromGroups = Array.from(new Set(myGroups.flatMap((g) => g.days)));
            if (fromGroups.length) {
              days = fromGroups;
              basis = "group";
            }
          }
          if (!days.length) {
            noTimetable.push({ studentId: s.id, name: s.name, groups: groupNames });
            continue;
          }
          const isPrivate = privateDays.includes(wanted);
          if (days.includes(wanted) || isPrivate) {
            onThatDay.push({
              studentId: s.id,
              name: s.name,
              groups: groupNames,
              time: timesForDay(extra, wanted),
              privateTime: isPrivate ? extra.privateTime ?? null : null,
              basis: isPrivate && !days.includes(wanted) ? "private" : basis
            });
          } else {
            freeThatDay.push({ studentId: s.id, name: s.name, groups: groupNames, basis });
          }
        }
        return { data: { weekday: dayName, onThatDay, freeThatDay, noTimetable } };
      }
      case "find_free_slot": {
        const wanted = dayIndex(args?.weekday) ?? (/* @__PURE__ */ new Date(`${ctx.today}T12:00:00Z`)).getUTCDay();
        const date = nextDateFor(wanted, ctx.today);
        const groups = await rows(
          ctx,
          `SELECT id, name, data_json FROM groups WHERE teacher_id = ? AND deleted = 0 ORDER BY name`,
          [ctx.teacherId]
        );
        const freeSlots = [];
        for (const g of groups) {
          const extra = parseJson(g.data_json, {});
          if (!daysOf(extra, "scheduleDays").includes(wanted)) continue;
          const raw = timesForDay(extra, wanted);
          const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
          const booked = await rows(
            ctx,
            `SELECT start_time FROM sessions WHERE teacher_id = ? AND group_id = ? AND date = ? AND deleted = 0`,
            [ctx.teacherId, g.id, date]
          );
          const taken = new Set(booked.map((b) => String(b.start_time || "").slice(0, 5)));
          for (const t of list) {
            if (!taken.has(String(t).slice(0, 5))) freeSlots.push({ groupId: g.id, group: g.name, date, time: t });
          }
        }
        return { data: { weekday: AR_DAYS[wanted], date, freeSlots } };
      }
      case "money_overview": {
        const raw = String(args?.month || "").trim();
        let period;
        const m = /^(\d{4})-(\d{1,2})$/.exec(raw);
        if (m) period = { year: Number(m[1]), month: Number(m[2]) };
        const data = await moneyOverview(ctx.env, ctx.teacherId, ctx.today, period);
        return { data };
      }
      case "student_balance": {
        const student = await resolveStudent(ctx, args?.studentId || args?.name);
        if (!student) return { error: "\u0645\u0641\u064A\u0634 \u0637\u0627\u0644\u0628 \u0628\u0627\u0644\u0627\u0633\u0645 \u062F\u0647" };
        if (student.ambiguous) return { data: { needDisambiguation: student.ambiguous } };
        const data = await studentBalance(ctx.env, ctx.teacherId, ctx.today, student.id, student.name);
        return { data };
      }
      case "grades": {
        const student = await resolveStudent(ctx, args?.studentId || args?.name);
        if (!student) return { error: "\u0645\u0641\u064A\u0634 \u0637\u0627\u0644\u0628 \u0628\u0627\u0644\u0627\u0633\u0645 \u062F\u0647" };
        if (student.ambiguous) return { data: { needDisambiguation: student.ambiguous } };
        const assignments = await rows(
          ctx,
          `SELECT a.id, a.test_id, a.status, a.assigned_at, t.title
             FROM homework_assignments a LEFT JOIN homework_tests t ON t.teacher_id = a.teacher_id AND t.id = a.test_id
            WHERE a.teacher_id = ? AND a.student_id = ? AND a.deleted = 0
            ORDER BY a.assigned_at DESC LIMIT 20`,
          [ctx.teacherId, student.id]
        );
        const results = await rows(
          ctx,
          `SELECT r.assignment_id, SUM(r.points_scored) AS points,
                  SUM(CASE WHEN r.is_correct = 1 THEN 1 ELSE 0 END) AS correct, COUNT(*) AS total
             FROM homework_question_results r
            WHERE r.teacher_id = ? AND r.deleted = 0
              AND r.assignment_id IN (SELECT id FROM homework_assignments WHERE teacher_id = ? AND student_id = ? AND deleted = 0)
            GROUP BY r.assignment_id`,
          [ctx.teacherId, ctx.teacherId, student.id]
        );
        const behaviour = await rows(
          ctx,
          `SELECT category, SUM(points) AS points, COUNT(*) AS count FROM behavior_logs
            WHERE teacher_id = ? AND student_id = ? AND deleted = 0 GROUP BY category`,
          [ctx.teacherId, student.id]
        );
        return { data: { student: { id: student.id, name: student.name }, assignments, results, behaviour } };
      }
      case "lesson_units": {
        let sid = null;
        const rawStudent = String(args?.studentId || args?.name || "").trim();
        if (rawStudent) {
          const st = await resolveStudent(ctx, rawStudent);
          if (!st) return { error: "\u0645\u0641\u064A\u0634 \u0637\u0627\u0644\u0628 \u0628\u0627\u0644\u0627\u0633\u0645 \u062F\u0647" };
          if (st.ambiguous) return { data: { needDisambiguation: st.ambiguous } };
          sid = String(st.id);
        }
        const monthStart = `${ctx.today.slice(0, 7)}-01`;
        const y = Number(ctx.today.slice(0, 4));
        const m = Number(ctx.today.slice(5, 7));
        const monthEnd = `${ctx.today.slice(0, 7)}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
        const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
        const from = isDate(args?.from) ? String(args.from) : monthStart;
        const to = isDate(args?.to) ? String(args.to) : monthEnd;
        const data = await lessonUnits(ctx.env, ctx.teacherId, from, to, sid);
        return { data };
      }
      case "parent_facts": {
        const student = await resolveStudent(ctx, args?.studentId || args?.name);
        if (!student) return { error: "\u0645\u0641\u064A\u0634 \u0637\u0627\u0644\u0628 \u0628\u0627\u0644\u0627\u0633\u0645 \u062F\u0647" };
        if (student.ambiguous) return { data: { needDisambiguation: student.ambiguous } };
        const full = await rows(
          ctx,
          `SELECT id, name, data_json, parent_phone FROM students WHERE teacher_id = ? AND id = ? AND deleted = 0`,
          [ctx.teacherId, student.id]
        );
        const srow = full[0] || {};
        const extra = parseJson(srow.data_json, {});
        const weekly = Array.from(/* @__PURE__ */ new Set([...daysOf(extra, "scheduleDays"), ...daysOf(extra, "privateDays")])).sort((a, b) => a - b).map((d) => {
          const raw = timesForDay(extra, d);
          const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
          return { day: AR_DAYS[d], times: list.map((t) => String(t).slice(0, 5)) };
        });
        const att = await rows(
          ctx,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END) AS attended,
                  SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent,
                  SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) AS excused
             FROM attendance WHERE teacher_id = ? AND student_id = ? AND deleted = 0`,
          [ctx.teacherId, student.id]
        );
        const marks = await rows(
          ctx,
          `SELECT a.status, a.assigned_at, t.title FROM homework_assignments a
             LEFT JOIN homework_tests t ON t.teacher_id = a.teacher_id AND t.id = a.test_id
            WHERE a.teacher_id = ? AND a.student_id = ? AND a.deleted = 0
            ORDER BY a.assigned_at DESC LIMIT 3`,
          [ctx.teacherId, student.id]
        );
        const money = await studentBalance(ctx.env, ctx.teacherId, ctx.today, String(student.id), String(student.name || ""));
        const parentName = String(extra.parentName || "").trim() || null;
        const parentPhone = String(extra.parentPhone || srow.parent_phone || "").trim() || null;
        return {
          data: {
            student: { name: String(student.name || "") },
            parent: { name: parentName, phone: parentPhone },
            weekly,
            attendance: att[0] || { total: 0, attended: 0, absent: 0, excused: 0 },
            marks,
            outstanding: money.outstanding,
            hasOutstanding: money.hasOutstanding
          }
        };
      }
      case "propose_sessions": {
        const groupId = String(args?.groupId || "").trim();
        if (!groupId) return { error: "\u062D\u062F\u062F \u0627\u0644\u0645\u062C\u0645\u0648\u0639\u0629" };
        const groupRows = await rows(ctx, `SELECT id, name, default_price FROM groups WHERE teacher_id = ? AND id = ? AND deleted = 0`, [ctx.teacherId, groupId]);
        if (!groupRows.length) return { error: "\u0627\u0644\u0645\u062C\u0645\u0648\u0639\u0629 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F\u0629" };
        const group = groupRows[0];
        const date = String(args?.date || ctx.today);
        const startTime = String(args?.startTime || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "\u0627\u0644\u062A\u0627\u0631\u064A\u062E \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 YYYY-MM-DD" };
        if (!/^\d{2}:\d{2}$/.test(startTime)) return { error: "\u0627\u0644\u0648\u0642\u062A \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 HH:MM" };
        const weeks = Math.max(1, Math.min(12, Number(args?.weeks || 1)));
        const existing = await rows(
          ctx,
          `SELECT id FROM sessions WHERE teacher_id = ? AND group_id = ? AND date = ? AND start_time = ? AND deleted = 0`,
          [ctx.teacherId, groupId, date, startTime]
        );
        if (existing.length) return { error: "\u0641\u064A\u0647 \u062D\u0635\u0629 \u0628\u0627\u0644\u0641\u0639\u0644 \u0628\u0646\u0641\u0633 \u0627\u0644\u0645\u062C\u0645\u0648\u0639\u0629 \u0648\u0627\u0644\u0648\u0642\u062A \u0648\u0627\u0644\u062A\u0627\u0631\u064A\u062E" };
        const ops = [];
        for (let w = 0; w < weeks; w += 1) {
          const d = /* @__PURE__ */ new Date(`${date}T12:00:00Z`);
          d.setUTCDate(d.getUTCDate() + w * 7);
          const iso = d.toISOString().slice(0, 10);
          const id = newId("sess");
          ops.push({
            opId: newId("op"),
            entityType: "session",
            entityId: id,
            opType: "upsert",
            payload: {
              id,
              groupId,
              title: group.name,
              date: iso,
              dayName: AR_DAYS[(/* @__PURE__ */ new Date(`${iso}T12:00:00Z`)).getUTCDay()],
              month: Number(iso.slice(5, 7)),
              year: Number(iso.slice(0, 4)),
              startTime,
              status: "scheduled",
              createdAt: (/* @__PURE__ */ new Date()).toISOString(),
              updatedAt: (/* @__PURE__ */ new Date()).toISOString()
            }
          });
        }
        const summaryAr = weeks === 1 ? `\u0623\u0633\u062C\u0644 \u062D\u0635\u0629 "${group.name}" \u064A\u0648\u0645 ${date} \u0627\u0644\u0633\u0627\u0639\u0629 ${startTime}\u061F` : `\u0623\u0633\u062C\u0644 ${weeks} \u062D\u0635\u0635 \u0644\u0640"${group.name}" \u0628\u062F\u0627\u064A\u0629 \u0645\u0646 ${date} \u0627\u0644\u0633\u0627\u0639\u0629 ${startTime} \u0643\u0644 \u0623\u0633\u0628\u0648\u0639\u061F`;
        return { proposal: { tool: "propose_sessions", summaryAr, ops } };
      }
      case "propose_private_session": {
        const student = await resolveStudent(ctx, args?.studentId || args?.name);
        if (!student) return { error: "\u0645\u0641\u064A\u0634 \u0637\u0627\u0644\u0628 \u0628\u0627\u0644\u0627\u0633\u0645 \u062F\u0647" };
        if (student.ambiguous) return { data: { needDisambiguation: student.ambiguous } };
        const date = String(args?.date || ctx.today);
        const startTime = String(args?.startTime || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "\u0627\u0644\u062A\u0627\u0631\u064A\u062E \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 YYYY-MM-DD" };
        if (!/^\d{2}:\d{2}$/.test(startTime)) return { error: "\u0627\u0644\u0648\u0642\u062A \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 HH:MM" };
        const existing = await rows(
          ctx,
          `SELECT id FROM sessions WHERE teacher_id = ? AND student_id = ? AND date = ? AND start_time = ? AND deleted = 0`,
          [ctx.teacherId, student.id, date, startTime]
        );
        if (existing.length) return { error: "\u0641\u064A\u0647 \u062D\u0635\u0629 \u0644\u0644\u0637\u0627\u0644\u0628 \u062F\u0647 \u0628\u0627\u0644\u0641\u0639\u0644 \u0641\u064A \u0646\u0641\u0633 \u0627\u0644\u064A\u0648\u0645 \u0648\u0627\u0644\u0648\u0642\u062A" };
        const enr = await rows(
          ctx,
          `SELECT id FROM enrollments WHERE teacher_id = ? AND student_id = ? AND deleted = 0 AND status != 'stopped' ORDER BY created_at LIMIT 1`,
          [ctx.teacherId, student.id]
        );
        const id = newId("sess");
        const ops = [
          {
            opId: newId("op"),
            entityType: "session",
            entityId: id,
            opType: "upsert",
            payload: {
              id,
              groupId: "",
              enrollmentId: enr[0]?.id || "",
              studentId: student.id,
              title: student.name,
              date,
              dayName: AR_DAYS[(/* @__PURE__ */ new Date(`${date}T12:00:00Z`)).getUTCDay()],
              month: Number(date.slice(5, 7)),
              year: Number(date.slice(0, 4)),
              startTime,
              status: "scheduled",
              createdAt: (/* @__PURE__ */ new Date()).toISOString(),
              updatedAt: (/* @__PURE__ */ new Date()).toISOString()
            }
          }
        ];
        return {
          proposal: {
            tool: "propose_private_session",
            summaryAr: `\u0623\u0633\u062C\u0644 \u062D\u0635\u0629 \u0644\u0640"${student.name}" \u064A\u0648\u0645 ${date} \u0627\u0644\u0633\u0627\u0639\u0629 ${startTime}\u061F`,
            ops
          }
        };
      }
      case "propose_attendance": {
        const sessionId = String(args?.sessionId || "").trim();
        if (!sessionId) return { error: "\u062D\u062F\u062F \u0627\u0644\u062D\u0635\u0629" };
        const sessionRows = await rows(
          ctx,
          `SELECT s.id, s.group_id, s.date, g.name AS group_name FROM sessions s
             LEFT JOIN groups g ON g.teacher_id = s.teacher_id AND g.id = s.group_id
            WHERE s.teacher_id = ? AND s.id = ? AND s.deleted = 0`,
          [ctx.teacherId, sessionId]
        );
        if (!sessionRows.length) return { error: "\u0627\u0644\u062D\u0635\u0629 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F\u0629" };
        const session = sessionRows[0];
        const enrolled = await rows(
          ctx,
          `SELECT e.student_id FROM enrollments e
            WHERE e.teacher_id = ? AND e.group_id = ? AND e.deleted = 0 AND e.status = 'active'`,
          [ctx.teacherId, session.group_id]
        );
        const enrolledIds = new Set(enrolled.map((r) => r.student_id));
        const present = Array.isArray(args?.present) ? args.present.map(String) : [];
        const absent = Array.isArray(args?.absent) ? args.absent.map(String) : [];
        const ops = [];
        for (const sid of [...present, ...absent]) {
          if (!enrolledIds.has(sid)) continue;
          const id = newId("att");
          ops.push({
            opId: newId("op"),
            entityType: "attendance",
            entityId: id,
            opType: "upsert",
            payload: {
              id,
              sessionId,
              studentId: sid,
              status: present.includes(sid) ? "present" : "absent",
              isCharged: present.includes(sid),
              recordedAt: (/* @__PURE__ */ new Date()).toISOString(),
              updatedAt: (/* @__PURE__ */ new Date()).toISOString()
            }
          });
        }
        if (!ops.length) return { error: "\u0645\u0641\u064A\u0634 \u0637\u0644\u0627\u0628 \u0645\u0637\u0627\u0628\u0642\u064A\u0646 \u0644\u0644\u062D\u0636\u0648\u0631 \u0641\u064A \u0627\u0644\u062D\u0635\u0629 \u062F\u064A" };
        return {
          proposal: {
            tool: "propose_attendance",
            summaryAr: `\u0623\u0633\u062C\u0644 \u062D\u0636\u0648\u0631 ${present.length} \u062D\u0627\u0636\u0631 \u0648${absent.length} \u063A\u0627\u064A\u0628 \u0641\u064A \u062D\u0635\u0629 "${session.group_name}" \u064A\u0648\u0645 ${session.date}\u061F`,
            ops
          }
        };
      }
      default:
        return { error: `\u0623\u062F\u0627\u0629 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641\u0629: ${name}` };
    }
  } catch (err) {
    return { error: `\u0641\u0634\u0644 \u062A\u0646\u0641\u064A\u0630 ${name}: ${String(err?.message || err).slice(0, 200)}` };
  }
}
async function applyProposal(env, teacherId, ops) {
  return applySyncOperations(env.DB, teacherId, ops, 0);
}

// cloudflare/src/assistant/render.ts
var clean = (v) => String(v ?? "").trim();
var hhmm = (v) => {
  const s = clean(v);
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (!(h >= 0 && h <= 23) || !(mi >= 0 && mi <= 59)) return null;
  return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
};
var timesOf = (v) => {
  if (Array.isArray(v)) return v.map(hhmm).filter(Boolean);
  const one = hhmm(v);
  return one ? [one] : [];
};
var joinAr = (items) => items.filter(Boolean).join("\u060C ");
var MONEY_TOOLS = /* @__PURE__ */ new Set(["money_overview", "student_balance"]);
var LIST_TOOLS = /* @__PURE__ */ new Set([
  "day_schedule",
  "weekday_schedule",
  "find_free_slot",
  "list_students",
  "get_student",
  "list_groups",
  "grades",
  "lesson_units"
]);
function renderDisambiguation(data) {
  if (!data || !Array.isArray(data.needDisambiguation)) return null;
  const names = data.needDisambiguation.map((x) => clean(x && x.name ? x.name : x)).filter(Boolean);
  return names.length ? `\u0645\u0634 \u0648\u0627\u0636\u062D \u062A\u0642\u0635\u062F \u0645\u064A\u0646: ${joinAr(names)}. \u0642\u0648\u0644\u064A \u0627\u0644\u0627\u0633\u0645 \u0643\u0627\u0645\u0644.` : null;
}
function renderDaySchedule(data) {
  const sessions = Array.isArray(data?.sessions) ? data.sessions : [];
  const date = clean(data?.date);
  if (!sessions.length) return `\u0645\u0641\u064A\u0634 \u062D\u0635\u0635 \u0645\u0633\u062C\u0644\u0629 ${date ? `\u064A\u0648\u0645 ${date}` : "\u0641\u064A \u0627\u0644\u064A\u0648\u0645 \u062F\u0647"}.`;
  const lines = sessions.map((s) => {
    const t = hhmm(s?.start_time);
    const label = clean(s?.group_name) || "\u062D\u0635\u0629 \u062E\u0627\u0635\u0629";
    return { t, line: `${t || "\u0628\u062F\u0648\u0646 \u0645\u064A\u0639\u0627\u062F"} \xB7 ${label}` };
  }).sort((a, b) => String(a.t || "99:99").localeCompare(String(b.t || "99:99"))).map((x) => x.line);
  return lines.join("\n");
}
function renderWeekdaySchedule(data, wantFree) {
  const weekday = clean(data?.weekday);
  const list = wantFree ? Array.isArray(data?.freeThatDay) ? data.freeThatDay : [] : Array.isArray(data?.onThatDay) ? data.onThatDay : [];
  if (!list.length) {
    return wantFree ? `\u0645\u0641\u064A\u0634 \u062D\u062F \u0641\u0627\u0636\u064A \u064A\u0648\u0645 ${weekday}.` : `\u0645\u0641\u064A\u0634 \u062D\u062F \u0639\u0646\u062F\u0647 \u062D\u0635\u0635 \u064A\u0648\u0645 ${weekday}.`;
  }
  if (wantFree) {
    return `\u0641\u0627\u0636\u064A \u064A\u0648\u0645 ${weekday}: ${joinAr(list.map((s) => clean(s?.name)).filter(Boolean))}`;
  }
  const rows2 = list.map((s) => {
    const name = clean(s?.name);
    const isPrivate = clean(s?.basis) === "private";
    const times = isPrivate ? timesOf(s?.privateTime) : timesOf(s?.time);
    const t = times[0] || null;
    return { t, line: t ? `${name} ${t}` : `${name} (\u0645\u0646 \u063A\u064A\u0631 \u0645\u064A\u0639\u0627\u062F \u0645\u0633\u062C\u0644)` };
  }).sort((a, b) => {
    const at = String(a.t || "99:99");
    const bt = String(b.t || "99:99");
    return at === bt ? 0 : at.localeCompare(bt);
  }).map((x) => x.line);
  return `\u062D\u0635\u0635 \u064A\u0648\u0645 ${weekday}:
${rows2.join("\n")}`;
}
function renderFreeSlot(data) {
  const slots = Array.isArray(data?.freeSlots) ? data.freeSlots : [];
  const weekday = clean(data?.weekday);
  const date = clean(data?.date);
  if (!slots.length) return `\u0645\u0641\u064A\u0634 \u0645\u0648\u0627\u0639\u064A\u062F \u0641\u0627\u0636\u064A\u0629 \u064A\u0648\u0645 ${weekday} ${date}.`.replace(/\s+/g, " ").trim();
  const rows2 = slots.map((s) => {
    const t = hhmm(s?.time);
    return { t, line: `${t || clean(s?.time)} \xB7 ${clean(s?.group) || "\u0645\u062C\u0645\u0648\u0639\u0629"}` };
  }).sort((a, b) => String(a.t || "99:99").localeCompare(String(b.t || "99:99"))).map((x) => x.line);
  return `\u0641\u0627\u0636\u064A \u064A\u0648\u0645 ${weekday} ${date}:
${rows2.join("\n")}`;
}
function renderStudents(data) {
  const students = Array.isArray(data?.students) ? data.students : [];
  const count = Number(data?.count ?? students.length);
  if (!students.length) return "\u0645\u0641\u064A\u0634 \u0637\u0644\u0627\u0628 \u0645\u0637\u0627\u0628\u0642\u064A\u0646.";
  if (count > 12) return `\u0639\u0646\u062F\u0643 ${count} \u0637\u0627\u0644\u0628.`;
  return joinAr(students.map((s) => clean(s?.name)).filter(Boolean));
}
function renderStudent(data) {
  const name = clean(data?.student?.name);
  if (!name) return "";
  const total = Number(data?.attendance?.total ?? 0);
  const attended = Number(data?.attendance?.attended ?? 0);
  const services = (Array.isArray(data?.enrollments) ? data.enrollments : []).map((e) => clean(e?.group_name) || clean(e?.service_type) || "\u062D\u0635\u0629 \u062E\u0627\u0635\u0629").filter(Boolean);
  const parts = [name];
  if (total > 0) parts.push(`\u062D\u0636\u0648\u0631 ${attended} \u0645\u0646 ${total}`);
  if (services.length) parts.push(joinAr(Array.from(new Set(services))));
  return parts.join(" \xB7 ");
}
function formatQty(units) {
  const u = Math.round(Number(units || 0) * 100) / 100;
  if (u === 0.5) return "\u0646\u0635\u0641 \u062D\u0635\u0629";
  if (u === 1) return "\u062D\u0635\u0629 \u0648\u0627\u062D\u062F\u0629";
  if (u === 1.5) return "\u062D\u0635\u0629 \u0648\u0646\u0635\u0641";
  if (u === 2) return "\u062D\u0635\u062A\u0627\u0646";
  if (u === 2.5) return "\u062D\u0635\u062A\u0627\u0646 \u0648\u0646\u0635\u0641";
  if (u === 3) return "3 \u062D\u0635\u0635";
  if (u > 2 && u <= 10 && Number.isInteger(u)) return `${u} \u062D\u0635\u0635`;
  return `${u} \u062D\u0635\u0629`;
}
function renderLessonUnits(data) {
  const students = Array.isArray(data?.students) ? data.students : [];
  const detail = Array.isArray(data?.detail) ? data.detail : [];
  const from = clean(data?.from);
  const to = clean(data?.to);
  const hourly = Number(data?.hourlyRows || 0);
  const note = hourly > 0 ? ` (${hourly} \u0635\u0641 \u0645\u062D\u0633\u0648\u0628 \u0628\u0627\u0644\u0633\u0627\u0639\u0627\u062A\u060C \u0645\u0634 \u062F\u0627\u062E\u0644 \u0641\u064A \u0639\u062F\u062F \u0627\u0644\u062D\u0635\u0635)` : "";
  if (!students.length) return `\u0645\u0641\u064A\u0634 \u062D\u0635\u0635 \u0645\u062D\u0633\u0648\u0628\u0629 \u0645\u0646 ${from} \u0644\u0640 ${to}.${note}`;
  if (students.length === 1) {
    const s = students[0];
    const lines = detail.slice(0, 10).map((d) => `${clean(d?.date)} ${clean(d?.time)} \xB7 ${formatQty(d?.units)}`);
    return `${clean(s?.name)}: ${formatQty(s?.units)} \u0645\u0646 ${from} \u0644\u0640 ${to}${note}${lines.length ? `
${lines.join("\n")}` : ""}`;
  }
  const list = students.slice(0, 10).map((s) => `${clean(s?.name)} ${formatQty(s?.units)}`).join("\n");
  return `\u0627\u0644\u062D\u0635\u0635 \u0645\u0646 ${from} \u0644\u0640 ${to}:
${list}${note}`;
}
function renderGroups(data) {
  const groups = Array.isArray(data) ? data : [];
  if (!groups.length) return "\u0645\u0641\u064A\u0634 \u0645\u062C\u0645\u0648\u0639\u0627\u062A \u0645\u0633\u062C\u0644\u0629.";
  return groups.map((g) => clean(g?.name)).filter(Boolean).join("\u060C ");
}
function renderGrades(data) {
  const name = clean(data?.student?.name);
  const assignments = Array.isArray(data?.assignments) ? data.assignments : [];
  const behaviour = Array.isArray(data?.behaviour) ? data.behaviour : [];
  if (!assignments.length && !behaviour.length) {
    return name ? `\u0645\u0641\u064A\u0634 \u062F\u0631\u062C\u0627\u062A \u0648\u0644\u0627 \u0648\u0627\u062C\u0628\u0627\u062A \u0648\u0644\u0627 \u0633\u0644\u0648\u0643 \u0645\u0633\u062C\u0644\u064A\u0646 \u0644\u0640 ${name}.` : "\u0645\u0641\u064A\u0634 \u062F\u0631\u062C\u0627\u062A \u0645\u0633\u062C\u0644\u0629.";
  }
  const lines = assignments.slice(0, 10).map((a) => `${clean(a?.title) || "\u0648\u0627\u062C\u0628"} \xB7 ${clean(a?.status) || "\u2014"}`);
  return lines.join("\n");
}
function renderListBlock(tool, data, userText) {
  const dis = renderDisambiguation(data);
  if (dis) return dis;
  if (!data) return null;
  const wantFree = /فاضي|فاضية|متاح|متاحة/.test(String(userText || ""));
  switch (tool) {
    case "day_schedule":
      return renderDaySchedule(data);
    case "weekday_schedule":
      return renderWeekdaySchedule(data, wantFree);
    case "find_free_slot":
      return renderFreeSlot(data);
    case "list_students":
      return renderStudents(data);
    case "get_student":
      return renderStudent(data);
    case "list_groups":
      return renderGroups(data);
    case "grades":
      return renderGrades(data);
    case "lesson_units":
      return renderLessonUnits(data);
    default:
      return null;
  }
}
function renderMoneyBlock(tool, data) {
  const dis = renderDisambiguation(data);
  if (dis) return dis;
  const fmt = (n) => String(Math.round(Number(n || 0) * 100) / 100);
  const d = data || {};
  if (tool === "money_overview") {
    const owing = Array.isArray(d.owing) ? d.owing : [];
    const unpaid = Array.isArray(d.unpaidInPeriod) ? d.unpaidInPeriod : null;
    const list = (unpaid || owing).slice(0, 8).map((s) => `${clean(s?.name)} ${fmt(s?.amount)}`).join("\u060C ");
    if (unpaid) {
      if (!unpaid.length) return `\u0643\u0644 \u0627\u0644\u0637\u0644\u0627\u0628 \u062F\u0641\u0639\u0648\u0627 \u0627\u0644\u0634\u0647\u0631 ${clean(d.period)}.`;
      return `\u0641\u064A ${d.unpaidInPeriodCount} \u0637\u0627\u0644\u0628 \u0645\u062F\u0641\u0639\u0648\u0634 \u0627\u0644\u0634\u0647\u0631 ${clean(d.period)}. \u0627\u0644\u0645\u062A\u0623\u062E\u0631 \u0639\u0644\u064A\u0647\u0645: ${list}.`;
    }
    if (!owing.length) return "\u0645\u0641\u064A\u0634 \u0641\u0644\u0648\u0633 \u0645\u062A\u0623\u062E\u0631\u0629 \u0639\u0644\u0649 \u0623\u064A \u0637\u0627\u0644\u0628.";
    return `\u0641\u064A ${d.owingCount} \u0637\u0627\u0644\u0628 \u0639\u0644\u064A\u0647\u0645 \u0641\u0644\u0648\u0633 \u0645\u062A\u0623\u062E\u0631\u0629\u060C \u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A ${fmt(d.totalOutstanding)} \u062C\u0646\u064A\u0647. \u0623\u0628\u0631\u0632\u0647\u0645: ${list}.`;
  }
  if (tool === "student_balance") {
    const name = clean(d?.student?.name);
    if (!name) return "\u0645\u0634 \u0644\u0627\u0642\u064A \u0628\u064A\u0627\u0646\u0627\u062A \u0641\u0644\u0648\u0633 \u0644\u0644\u0637\u0627\u0644\u0628 \u062F\u0647.";
    return d.hasOutstanding && Number(d.outstanding) > 0 ? `\u0627\u0644\u0645\u062A\u0623\u062E\u0631 \u0639\u0644\u0649 ${name}: ${fmt(d.outstanding)} \u062C\u0646\u064A\u0647.` : `\u0645\u0641\u064A\u0634 \u0645\u062A\u0623\u062E\u0631\u0627\u062A \u0639\u0644\u0649 ${name}.`;
  }
  return null;
}

// cloudflare/src/assistant/agent.ts
var AR_DAYS2 = ["\u0627\u0644\u0623\u062D\u062F", "\u0627\u0644\u0627\u062B\u0646\u064A\u0646", "\u0627\u0644\u062B\u0644\u0627\u062B\u0627\u0621", "\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621", "\u0627\u0644\u062E\u0645\u064A\u0633", "\u0627\u0644\u062C\u0645\u0639\u0629", "\u0627\u0644\u0633\u0628\u062A"];
var WRITE_VERB = /(?:^|\s)[وف]?(?:ال|لل)?(?:[أتاين]?سجل|تسجيل|ضيف|[أت]?ضف|احجز|[أا]?حجز|عدل|عدّل|تعديل|[أا]?لغي|إلغاء|الغاء|احذف|[أا]?مسح|حذف|تأكيد|[أا]?كد|غيّر|غير)(?=\s|$|[.,!؟?:؛])/;
function normalizeArabic2(text) {
  return String(text || "").replace(/[\u064B-\u0652]/g, "").trim();
}
function hasWriteIntent(text) {
  return WRITE_VERB.test(normalizeArabic2(text));
}
function cairoToday() {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" });
  const parts = fmt.formatToParts(/* @__PURE__ */ new Date());
  const get = (t) => parts.find((p) => p.type === t)?.value || "";
  const iso = `${get("year")}-${get("month")}-${get("day")}`;
  const wd = (/* @__PURE__ */ new Date(`${iso}T12:00:00Z`)).getUTCDay();
  return { iso, weekdayAr: AR_DAYS2[wd] };
}
function jsonObjects(text) {
  const found = [];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] !== "{") continue;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let j = i; j < text.length; j += 1) {
      const ch = text[j];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === "{") depth += 1;
      else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          try {
            found.push({ value: JSON.parse(text.slice(i, j + 1)), start: i, end: j + 1 });
          } catch {
          }
          i = j;
          break;
        }
      }
    }
  }
  return found;
}
function extractToolCall(text) {
  const objects = jsonObjects(text);
  for (const item of objects.reverse()) {
    const parsed = item.value;
    if (parsed && typeof parsed.tool === "string") {
      return { tool: parsed.tool, args: parsed.args && typeof parsed.args === "object" ? parsed.args : {} };
    }
  }
  return null;
}
function stripToolJson(text) {
  const calls = jsonObjects(text).filter((o) => o.value && typeof o.value.tool === "string");
  if (!calls.length) return text.trim();
  let out = "";
  let cursor = 0;
  for (const call of calls) {
    out += text.slice(cursor, call.start);
    cursor = call.end;
  }
  out += text.slice(cursor);
  return out.replace(/\s{2,}/g, " ").trim();
}
function normalizeModelOutput(res) {
  const raw = res?.response;
  if (raw && typeof raw === "object" && typeof raw.tool === "string") {
    const args = raw.args;
    return { text: "", toolCall: { tool: raw.tool, args: args && typeof args === "object" ? args : {} } };
  }
  if (typeof raw === "string") {
    const text = raw.trim();
    return { text, toolCall: extractToolCall(text) };
  }
  const choice = res?.choices?.[0]?.message;
  if (typeof choice?.content === "string" && choice.content.trim()) {
    const text = choice.content.trim();
    return { text, toolCall: extractToolCall(text) };
  }
  const fn = Array.isArray(choice?.tool_calls) ? choice.tool_calls[0]?.function : null;
  if (fn && typeof fn.name === "string") {
    let args = {};
    try {
      args = fn.arguments ? JSON.parse(fn.arguments) : {};
    } catch {
      args = {};
    }
    return { text: "", toolCall: { tool: fn.name, args: args && typeof args === "object" ? args : {} } };
  }
  return { text: "", toolCall: null };
}
async function runModel(env, model, messages) {
  const res = await env.AI.run(model, {
    messages,
    max_tokens: 700,
    temperature: 0.2
  });
  return normalizeModelOutput(res);
}
async function runAssistantTurn(env, teacherId, history, userText, teacherProfile, persistProposal, currentStudent) {
  const today = cairoToday();
  const ctx = { env, teacherId, today: today.iso, studentId: currentStudent?.id };
  const model = env.ASSISTANT_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  const maxSteps = Math.max(1, Math.min(6, Number(env.ASSISTANT_MAX_STEPS || 5)));
  const messages = [
    {
      role: "system",
      content: buildSystemPrompt({
        teacherName: teacherProfile.name,
        teacherSubject: teacherProfile.subject,
        centerName: teacherProfile.center,
        todayCairo: today.iso,
        weekdayAr: today.weekdayAr,
        toolList: toolListForPrompt(),
        currentStudent: currentStudent || null
      })
    },
    ...history.slice(-8).map((m) => ({ role: m.role === "tool" ? "assistant" : m.role, content: m.content })),
    { role: "user", content: userText }
  ];
  const proposals = [];
  let steps = 0;
  let lastText = "";
  const blocks = [];
  let hadMoney = false;
  let aiFailed = false;
  const collect = (tool, data) => {
    if (!data) return;
    if (MONEY_TOOLS.has(tool)) {
      const b = renderMoneyBlock(tool, data);
      if (b) {
        blocks.push(b);
        hadMoney = true;
      }
      return;
    }
    if (LIST_TOOLS.has(tool)) {
      const b = renderListBlock(tool, data, userText);
      if (b) blocks.push(b);
    }
  };
  while (steps < maxSteps) {
    steps += 1;
    let output;
    try {
      output = await runModel(env, model, messages);
    } catch (e) {
      console.error("MODEL_FAILED", String(e?.message ?? e));
      aiFailed = true;
      break;
    }
    lastText = output.text;
    const call = output.toolCall;
    if (!call) break;
    if (/حضور|غياب/.test(normalizeArabic2(userText)) && call.tool === "propose_private_session") {
      messages.push({ role: "assistant", content: output.text || JSON.stringify({ tool: call.tool, args: call.args }) });
      messages.push({
        role: "user",
        content: 'TOOL_RESULT system {"note":"\u0627\u0644\u0645\u0639\u0644\u0645 \u0637\u0644\u0628 \u062A\u0633\u062C\u064A\u0644 \u062D\u0636\u0648\u0631\u060C \u0645\u0634 \u062D\u0635\u0629 \u062C\u062F\u064A\u062F\u0629. \u0627\u0633\u062A\u062E\u062F\u0645 propose_attendance \u0644\u0648 \u0639\u0646\u062F\u0647 sessionId\u060C \u0648\u0625\u0644\u0627 \u0627\u0633\u0623\u0644\u0647: \u062D\u0636\u0648\u0631 \u0623\u0646\u0647\u064A \u062D\u0635\u0629\u061F"}'
      });
      continue;
    }
    if (call.tool.startsWith("propose_") && !hasWriteIntent(userText)) {
      messages.push({
        role: "assistant",
        content: output.text || JSON.stringify({ tool: call.tool, args: call.args })
      });
      messages.push({
        role: "user",
        content: `TOOL_RESULT ${call.tool} {"error":"\u0627\u0644\u0645\u0639\u0644\u0645 \u0628\u064A\u0633\u0623\u0644 \u0633\u0624\u0627\u0644 \u0648\u0645\u0634 \u0637\u0627\u0644\u0628 \u062A\u0633\u062C\u064A\u0644. \u0645\u0645\u0646\u0648\u0639 \u062A\u0642\u062A\u0631\u062D \u062A\u0633\u062C\u064A\u0644. \u0627\u0633\u062A\u062E\u062F\u0645 \u0623\u062F\u0627\u0629 \u0642\u0631\u0627\u0621\u0629 \u0632\u064A day_schedule \u0623\u0648 weekday_schedule \u0648\u062C\u0627\u0648\u0628 \u0628\u0627\u0644\u0646\u0635."}`
      });
      continue;
    }
    const outcome = await runTool(ctx, call.tool, call.args);
    collect(call.tool, outcome.data);
    if (outcome.proposal) {
      const actionId = await persistProposal(outcome.proposal.tool, call.args, outcome.proposal.summaryAr, outcome.proposal.ops);
      proposals.push({ actionId, tool: outcome.proposal.tool, summaryAr: outcome.proposal.summaryAr, opCount: outcome.proposal.ops.length });
    }
    messages.push({
      role: "assistant",
      content: output.text || JSON.stringify({ tool: call.tool, args: call.args })
    });
    messages.push({
      role: "user",
      content: `TOOL_RESULT ${call.tool} ${JSON.stringify(outcome.error ? { error: outcome.error } : outcome.data ?? { proposal: outcome.proposal?.summaryAr })}`
    });
  }
  const offerProse = /جاهز\s*[أا]?(?:سجل|ضيف)/;
  const wantsWrite = hasWriteIntent(userText);
  const needsRepair = wantsWrite && proposals.length === 0 || !wantsWrite && offerProse.test(stripToolJson(lastText));
  if (needsRepair && steps < maxSteps) {
    messages.push({ role: "assistant", content: lastText || "" });
    messages.push({
      role: "user",
      content: wantsWrite ? 'TOOL_RESULT system {"note":"\u0627\u0644\u0645\u0639\u0644\u0645 \u0637\u0644\u0628 \u0627\u0644\u062A\u0633\u062C\u064A\u0644 \u0635\u0631\u0627\u062D\u0629\u064B. \u0646\u0627\u062F\u064A \u0623\u062F\u0627\u0629 propose_* \u0627\u0644\u0645\u0646\u0627\u0633\u0628\u0629 \u062F\u0644\u0648\u0642\u062A\u064A \u0628\u0646\u0641\u0633 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0644\u064A \u0641\u064A \u0627\u0644\u0637\u0644\u0628\u060C \u0648\u0628\u0639\u062F\u0647\u0627 \u0627\u0643\u062A\u0628 \u0633\u0637\u0631 \u062A\u0623\u0643\u064A\u062F \u0642\u0635\u064A\u0631."}' : 'TOOL_RESULT system {"note":"\u062F\u0647 \u0633\u0624\u0627\u0644 \u0642\u0631\u0627\u0621\u0629. \u0627\u0643\u062A\u0628 \u0627\u0644\u0625\u062C\u0627\u0628\u0629 \u0628\u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0646\u0641\u0633\u0647\u0627 \u0641\u064A \u062C\u0645\u0644\u0629 \u0648\u0627\u062D\u062F\u0629 \u0642\u0635\u064A\u0631\u0629\u060C \u0628\u062F\u0648\u0646 \u0623\u064A \u0639\u0631\u0636 \u0644\u0644\u062A\u0633\u062C\u064A\u0644 \u0648\u0628\u062F\u0648\u0646 \u0643\u0644\u0645\u0629 \u062C\u0627\u0647\u0632 \u0623\u0633\u062C\u0644."}'
    });
    for (let extra = 0; extra < 2 && steps < maxSteps; extra += 1) {
      steps += 1;
      let out;
      try {
        out = await runModel(env, model, messages);
      } catch (e) {
        console.error("MODEL_FAILED_REPAIR", String(e?.message ?? e));
        aiFailed = true;
        break;
      }
      lastText = out.text;
      const call = out.toolCall;
      if (!call) break;
      if (call.tool.startsWith("propose_") && !wantsWrite) break;
      if (/حضور|غياب/.test(normalizeArabic2(userText)) && call.tool === "propose_private_session") {
        messages.push({ role: "assistant", content: out.text || JSON.stringify({ tool: call.tool, args: call.args }) });
        messages.push({ role: "user", content: 'TOOL_RESULT system {"note":"\u0627\u0644\u0645\u0639\u0644\u0645 \u0637\u0644\u0628 \u062D\u0636\u0648\u0631\u060C \u0645\u0634 \u062D\u0635\u0629 \u062C\u062F\u064A\u062F\u0629. \u0627\u0633\u0623\u0644\u0647: \u062D\u0636\u0648\u0631 \u0623\u0646\u0647\u064A \u062D\u0635\u0629\u061F"}' });
        continue;
      }
      const outcome = await runTool(ctx, call.tool, call.args);
      collect(call.tool, outcome.data);
      if (outcome.proposal) {
        const actionId = await persistProposal(outcome.proposal.tool, call.args, outcome.proposal.summaryAr, outcome.proposal.ops);
        proposals.push({ actionId, tool: outcome.proposal.tool, summaryAr: outcome.proposal.summaryAr, opCount: outcome.proposal.ops.length });
      }
      messages.push({ role: "assistant", content: out.text || JSON.stringify({ tool: call.tool, args: call.args }) });
      messages.push({
        role: "user",
        content: `TOOL_RESULT ${call.tool} ${JSON.stringify(outcome.error ? { error: outcome.error } : outcome.data ?? { proposal: outcome.proposal?.summaryAr })}`
      });
    }
  }
  const cleaned = stripToolJson(lastText);
  const safeText = cleaned && cleaned !== "[object Object]" ? cleaned : "";
  const uniqueBlocks = blocks.filter((b, i) => Boolean(b) && blocks.indexOf(b) === i);
  let reply;
  if (uniqueBlocks.length) {
    const first = uniqueBlocks[0] || "";
    const intro = hadMoney || /^مفيش/.test(first) ? "" : introSentence(safeText);
    reply = intro ? `${intro}
${uniqueBlocks.join("\n")}` : uniqueBlocks.join("\n");
  } else {
    reply = safeText || (proposals.length ? proposals.map((p) => p.summaryAr).join("\n") : "\u0645\u0634 \u0641\u0627\u0647\u0645 \u0627\u0644\u0637\u0644\u0628\u060C \u0642\u0648\u0644\u064A \u062A\u0627\u0646\u064A \u0628\u0634\u0643\u0644 \u0623\u0628\u0633\u0637.");
  }
  if (!uniqueBlocks.length && !wantsWrite && /حصص|lessons/.test(userText) && /امبارح|امس|أمس/.test(normalizeArabic2(userText)) && /مفيش طالب/.test(reply)) {
    reply = "\u0645\u0641\u064A\u0634 \u062D\u0635\u0635 \u0645\u0633\u062C\u0644\u0629 \u0627\u0645\u0628\u0627\u0631\u062D.";
  }
  if (wantsWrite && proposals.length === 0 && /مفيش طالب|مش فاهم الطلب|مفيش مجموعات|مفيش طلاب/.test(reply)) {
    reply = "\u0623\u0633\u062C\u0644 \u062D\u0635\u0629 \u0644\u0645\u064A\u0646 \u0648\u0627\u0645\u062A\u0649\u061F \u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u0637\u0627\u0644\u0628 \u0648\u0627\u0644\u0645\u064A\u0639\u0627\u062F \u0648\u0623\u0646\u0627 \u0623\u062C\u0647\u0632\u0647\u0627 \u0644\u0644\u062A\u0623\u0643\u064A\u062F.";
  }
  const capabilityQuestion = /بتساعدني|بتعمل ايه|تقدر تعمل|امكانيات|بتعرف تعمل/.test(normalizeArabic2(userText));
  if (!hadMoney && !capabilityQuestion && proposals.length === 0 && /جنيه|فلوس|متأخر|مدفوع|دفع|رصيد/.test(reply)) {
    const kept = reply.split(/(?<=[.؟!])\s+|\n+/).map((x) => x.trim()).filter(Boolean).filter((x) => !/جنيه|فلوس|متأخر|مدفوع|دفع|رصيد/.test(x));
    reply = kept.length ? kept.join(" ") : "\u0645\u0634 \u0644\u0627\u0642\u064A \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0641\u0644\u0648\u0633 \u062F\u064A. \u0627\u0633\u0623\u0644\u0646\u064A \u0639\u0646 \u0627\u0644\u0641\u0644\u0648\u0633 \u0641\u064A \u0633\u0624\u0627\u0644 \u0644\u0648\u062D\u062F\u0647 \u0648\u0623\u0646\u0627 \u0623\u062C\u064A\u0628\u0647\u0627 \u0645\u0646 \u0628\u064A\u0627\u0646\u0627\u062A\u0643.";
  }
  if (aiFailed && !blocks.length && !proposals.length) {
    reply = "\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0648\u0635\u0644 \u0644\u0644\u0645\u0648\u062F\u064A\u0644 \u062F\u0644\u0648\u0642\u062A\u064A. \u062C\u0631\u0628 \u062A\u0627\u0646\u064A \u0628\u0639\u062F \u0634\u0648\u064A\u0629.";
  }
  return { reply, proposals, model, steps };
}
function introSentence(text) {
  const first = String(text || "").split(/(?<=[.؟!\n])/).map((x) => x.trim()).filter(Boolean)[0] || "";
  if (!first || first.length > 120 || /\d/.test(first)) return "";
  return first;
}

// cloudflare/src/assistant/backfill.ts
var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
var TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
var KEY_RE = /^[A-Za-z0-9_-]{8,64}$/;
function unitsOf(lesson) {
  const raw = Number(lesson?.units);
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  return Math.round(raw * 100) / 100;
}
function newId2(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}
function normalizeName(value) {
  return String(value || "").replace(/[\u064B-\u0652\u0670\u0640]/g, "").replace(/[أإآ]/g, "\u0627").replace(/ى/g, "\u064A").replace(/ة/g, "\u0647").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim().toLowerCase();
}
function matchGroup(groups, lesson) {
  const service = normalizeName(lesson.serviceAr || "");
  const raw = normalizeName(lesson.rawAr || "");
  let best = null;
  let ties = 0;
  for (const group of groups) {
    const name = normalizeName(group.name);
    if (!name) continue;
    let score = 0;
    if (service && service === name) score = 4;
    else if (service && service.length >= 4 && (service.includes(name) || name.includes(service))) score = 3;
    else if (raw && name.length >= 4 && raw.includes(name)) score = 2;
    if (!score) continue;
    if (!best || score > best.score) {
      best = { id: group.id, name: group.name, score };
      ties = 1;
    } else if (score === best.score) {
      ties += 1;
    }
  }
  if (!best || ties > 1) return { groupId: null, groupName: null };
  return { groupId: best.id, groupName: best.name };
}
async function loadGroups(env, teacherId) {
  const res = await env.DB.prepare(
    `SELECT id, name FROM groups WHERE teacher_id = ? AND deleted = 0 ORDER BY name`
  ).bind(teacherId).all();
  return (res.results || []).map((g) => ({ id: String(g.id), name: String(g.name) }));
}
async function resolveTargetStudent(env, teacherId, req) {
  const given = String(req.studentId || "").trim();
  if (given) {
    const owned = await env.DB.prepare(
      `SELECT id FROM students WHERE teacher_id = ? AND id = ? AND deleted = 0`
    ).bind(teacherId, given).first();
    if (!owned) throw new Error("\u0627\u0644\u0637\u0627\u0644\u0628 \u062F\u0647 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F \u0639\u0646\u062F\u0643");
    return { studentId: given, createdBefore: false, possibleDuplicate: null };
  }
  const previous = await env.DB.prepare(
    `SELECT result_json FROM assistant_actions
      WHERE teacher_id = ? AND tool_name = 'backfill_report' AND status = 'applied' AND args_json LIKE ?
      ORDER BY created_at DESC LIMIT 1`
  ).bind(teacherId, `%"reportKey":"${String(req.reportKey || "").trim()}"%`).first();
  if (previous && previous.result_json) {
    try {
      const parsed = JSON.parse(String(previous.result_json));
      if (parsed && parsed.studentId) {
        return { studentId: String(parsed.studentId), createdBefore: true, possibleDuplicate: null };
      }
    } catch {
    }
  }
  const name = String(req.header?.name || "").trim();
  if (!name) throw new Error("\u0627\u0633\u0645 \u0627\u0644\u0637\u0627\u0644\u0628 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0627\u0644\u062A\u0642\u0631\u064A\u0631");
  const parentPhone = String(req.header?.parentPhone || "").trim() || null;
  const twin = await env.DB.prepare(
    `SELECT id, name FROM students
      WHERE teacher_id = ? AND deleted = 0 AND name = ? AND (? IS NULL OR parent_phone = ?)
      LIMIT 1`
  ).bind(teacherId, name, parentPhone, parentPhone).first();
  return {
    studentId: null,
    createdBefore: false,
    possibleDuplicate: twin && twin.id ? { id: String(twin.id), name: String(twin.name) } : null
  };
}
function validate(req) {
  if (!KEY_RE.test(String(req.reportKey || "").trim())) throw new Error("\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u062A\u0642\u0631\u064A\u0631 \u0645\u0634 \u0635\u0627\u0644\u062D");
  const lessons = Array.isArray(req.lessons) ? req.lessons : [];
  if (!lessons.length) throw new Error("\u0645\u0641\u064A\u0634 \u062D\u0635\u0635 \u0641\u064A \u0627\u0644\u0642\u0627\u0626\u0645\u0629");
}
async function previewBackfill(env, teacherId, req) {
  validate(req);
  const groups = await loadGroups(env, teacherId);
  const target = await resolveTargetStudent(env, teacherId, req);
  const rows2 = req.lessons.map((lesson) => {
    const match = matchGroup(groups, lesson);
    const readable = DATE_RE.test(String(lesson.date || "")) && TIME_RE.test(String(lesson.time || ""));
    return {
      date: String(lesson.date || ""),
      time: lesson.time ? String(lesson.time) : null,
      status: String(lesson.status || "unknown"),
      serviceAr: lesson.serviceAr ? String(lesson.serviceAr) : null,
      groupName: match.groupName,
      matched: readable,
      isPrivate: !match.groupId,
      units: unitsOf(lesson)
    };
  });
  return {
    studentId: target.studentId,
    studentCreatedBefore: target.createdBefore,
    possibleDuplicate: target.possibleDuplicate,
    rows: rows2,
    matchedCount: rows2.filter((r) => r.matched).length,
    unmatchedCount: rows2.filter((r) => !r.matched).length,
    unreadableCount: rows2.filter((r) => !r.matched).length
  };
}
async function applyBackfill(env, teacherId, req) {
  validate(req);
  const groups = await loadGroups(env, teacherId);
  const target = await resolveTargetStudent(env, teacherId, req);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const ops = [];
  let studentId = target.studentId || "";
  let studentCreated = false;
  if (!studentId) {
    studentId = newId2("stu");
    studentCreated = true;
    ops.push({
      opId: newId2("op"),
      entityType: "student",
      entityId: studentId,
      opType: "upsert",
      payload: {
        name: String(req.header?.name || "").trim(),
        gradeLevel: req.header?.gradeLevel || null,
        parentName: req.header?.parentName || null,
        parentPhone: String(req.header?.parentPhone || "").trim() || null,
        status: "active",
        avatarColor: "auto",
        revision: 1,
        createdAt: now,
        updatedAt: now
      },
      clientTs: now
    });
  }
  const unmatched = [];
  let alreadyRecorded = 0;
  let skippedNoTime = 0;
  for (const lesson of req.lessons) {
    const date = String(lesson.date || "");
    const time = String(lesson.time || "");
    const match = matchGroup(groups, lesson);
    const row = {
      date,
      time: time || null,
      status: String(lesson.status || "unknown"),
      serviceAr: lesson.serviceAr ? String(lesson.serviceAr) : null,
      groupName: match.groupName,
      matched: DATE_RE.test(date) && TIME_RE.test(time),
      isPrivate: !match.groupId,
      units: unitsOf(lesson)
    };
    if (!row.matched) {
      skippedNoTime += 1;
      unmatched.push(row);
      continue;
    }
    const existing = await env.DB.prepare(
      `SELECT id FROM sessions
        WHERE teacher_id = ? AND student_id = ? AND date = ? AND start_time = ? AND deleted = 0 LIMIT 1`
    ).bind(teacherId, studentId, date, time).first();
    if (existing && existing.id) {
      alreadyRecorded += 1;
      continue;
    }
    const status = lesson.status === "present" || lesson.status === "excused" || lesson.status === "absent" ? lesson.status : "present";
    const sessionId = newId2("ses");
    ops.push({
      opId: newId2("op"),
      entityType: "session",
      entityId: sessionId,
      opType: "upsert",
      payload: {
        // '' is how the app itself stores a private session (src/utils/storage.ts).
        groupId: match.groupId || "",
        studentId,
        date,
        startTime: time,
        month: Number(date.slice(5, 7)),
        year: Number(date.slice(0, 4)),
        status: "completed",
        sessionUnits: row.units,
        revision: 1,
        createdAt: now,
        updatedAt: now
      },
      clientTs: now
    });
    ops.push({
      opId: newId2("op"),
      entityType: "attendance",
      entityId: newId2("att"),
      opType: "upsert",
      payload: { sessionId, studentId, status, sessionUnits: row.units, isCharged: false, recordedAt: now, revision: 1 },
      clientTs: now
    });
  }
  const written = ops.filter((op) => op.entityType === "session").length;
  if (ops.length) {
    const result = await applySyncOperations(env.DB, teacherId, ops);
    if (result.rejectedOps.length) throw new Error(`\u0627\u0644\u062A\u0633\u062C\u064A\u0644 \u0627\u062A\u0631\u0641\u0636: ${result.rejectedOps[0].error}`);
  }
  await env.DB.prepare(
    `INSERT INTO assistant_actions
       (id, teacher_id, thread_id, tool_name, args_json, ops_json, summary_ar, status, result_json, created_at, applied_at)
     VALUES (?, ?, NULL, 'backfill_report', ?, ?, ?, 'applied', ?, ?, ?)`
  ).bind(
    newId2("act"),
    teacherId,
    JSON.stringify({ reportKey: String(req.reportKey).trim(), lessonCount: req.lessons.length }),
    JSON.stringify(ops),
    `\u062A\u0633\u062C\u064A\u0644 ${written} \u062D\u0635\u0629 \u0645\u0646 \u062A\u0642\u0631\u064A\u0631 \u0642\u062F\u064A\u0645`,
    JSON.stringify({ reportKey: String(req.reportKey).trim(), studentId, written, alreadyRecorded }),
    now,
    now
  ).run();
  return { studentId, studentCreated, written, alreadyRecorded, skippedNoTime, unmatched };
}

// cloudflare/src/index.ts
function isAllowedOrigin(origin, env) {
  if (!origin) return false;
  if (origin === "capacitor://localhost" || origin === "https://localhost" || origin.startsWith("http://localhost:") || origin === "http://localhost" || origin.startsWith("http://127.0.0.1:") || origin === "http://127.0.0.1") {
    return true;
  }
  const configured = (env.ALLOWED_ORIGINS || "").trim();
  if (!configured || configured === "*") {
    return true;
  }
  const allowedList = configured.split(",").map((s) => s.trim()).filter(Boolean);
  return allowedList.includes(origin);
}
function buildCorsHeaders(request, env) {
  const headers = new Headers();
  const origin = (request.headers.get("Origin") || "").trim();
  const allowedCfg = (env.ALLOWED_ORIGINS || "").trim();
  if (origin && isAllowedOrigin(origin, env)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
  } else if (!origin && allowedCfg && allowedCfg !== "*") {
    const first = allowedCfg.split(",")[0]?.trim();
    if (first) headers.set("Access-Control-Allow-Origin", first);
  } else if (!origin && allowedCfg === "*") {
    headers.set("Access-Control-Allow-Origin", "*");
  }
  headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, HEAD, PATCH");
  headers.set(
    "Access-Control-Allow-Headers",
    "Origin, X-Requested-With, Content-Type, Accept, Authorization, x-auth-token, x-drive-access-token, Cache-Control, Pragma, Expires"
  );
  headers.set("Vary", "Origin");
  return headers;
}
function jsonResponse(request, env, data, status = 200) {
  const headers = buildCorsHeaders(request, env);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(data), { status, headers });
}
function htmlResponse(request, env, html, status = 200) {
  const headers = buildCorsHeaders(request, env);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(html, { status, headers });
}
function escapeHtml(raw) {
  return String(raw || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
async function readJsonBody(request) {
  try {
    const text = await request.text();
    if (!text) return {};
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
function extractAuthToken(request, body, url) {
  const authHeader = request.headers.get("Authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const xAuth = request.headers.get("x-auth-token");
  if (xAuth) return xAuth.trim();
  if (body?.token) return String(body.token).trim();
  const qTok = url?.searchParams.get("token");
  if (qTok) return qTok.trim();
  return "";
}
async function requireTeacherAuth(request, env, body, url) {
  const token = extractAuthToken(request, body, url);
  if (!token) {
    throw new AuthDomainError(
      "Unauthorized: Missing authentication token.",
      401,
      "MISSING_TOKEN"
    );
  }
  const user = await getTeacherByToken(env.DB, token);
  if (!user) {
    throw new AuthDomainError(
      "Unauthorized: Invalid or expired authentication session token.",
      401,
      "INVALID_TOKEN"
    );
  }
  return { user, token };
}
function serializeTeacherUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone || "",
    subject: user.subject || "\u0639\u0627\u0645",
    centerOrSchool: user.center_or_school || "",
    // The PIN itself never leaves the server; only whether one is set.
    hasRecoveryPin: Boolean((user.recovery_pin || "").trim()),
    createdAt: user.created_at,
    lastLoginAt: user.updated_at || user.last_login_at
  };
}
function handleDomainError(request, env, err, fallbackCode) {
  if (err instanceof DatabaseUnavailableError) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        retryable: true,
        errorCode: "DATABASE_UNAVAILABLE",
        error: err.message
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
        error: err.message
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
        ...err.extra || {}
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
        error: err.message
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
        error: err.message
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
        error: err.message
      },
      err.status
    );
  }
  const msg = String(err?.message || "Internal server error");
  console.error(`[Worker] Unhandled error (${fallbackCode}): ${msg.slice(0, 140)}`);
  return jsonResponse(
    request,
    env,
    {
      success: false,
      retryable: true,
      errorCode: fallbackCode,
      error: msg
    },
    500
  );
}
async function callGeminiRest(apiKey, prompt, options) {
  if (!apiKey || !apiKey.trim()) return null;
  const models = ["gemini-2.5-flash", "gemini-2.0-flash"];
  for (const model of models) {
    try {
      const payload = {
        contents: [{ role: "user", parts: [{ text: prompt }] }]
      };
      if (options?.systemInstruction) {
        payload.systemInstruction = { parts: [{ text: options.systemInstruction }] };
      }
      if (options?.json) {
        payload.generationConfig = { responseMimeType: "application/json" };
      }
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey.trim()
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text === "string" && text.trim()) {
        return text;
      }
    } catch {
      continue;
    }
  }
  return null;
}
function buildOAuthCallbackHtml(result) {
  const payload = JSON.stringify({
    type: "CLASSY_DRIVE_OAUTH_RESULT",
    success: result.success,
    googleEmail: result.googleEmail || "",
    error: result.error || ""
  });
  const deepLinkParams = new URLSearchParams({
    status: result.success ? "success" : "error",
    email: result.googleEmail || "",
    error: result.error || ""
  });
  const androidDeepLink = `com.teachermanager.app://oauth/drive?${deepLinkParams.toString()}`;
  const targetOrigin = result.clientOrigin && result.clientOrigin.startsWith("http") ? result.clientOrigin : "*";
  const title = result.success ? "\u062A\u0645 \u0631\u0628\u0637 Google Drive \u0628\u0646\u062C\u0627\u062D" : "\u062A\u0639\u0630\u0631 \u0631\u0628\u0637 Google Drive";
  const subtitle = result.success ? `\u062A\u0645 \u062A\u0648\u0635\u064A\u0644 \u062D\u0633\u0627\u0628 ${escapeHtml(result.googleEmail || "Google")} \u0628\u0645\u062C\u0644\u062F Classy Backups.` : escapeHtml(result.error || "\u062D\u062F\u062B \u062E\u0637\u0623 \u0623\u062B\u0646\u0627\u0621 \u0639\u0645\u0644\u064A\u0629 \u0627\u0644\u0631\u0628\u0637.");
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Classy \u2014 Google Drive</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #F5FBF9; color: #0B1829; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; }
    .card { background: #FFFFFF; border: 1px solid #DCEEE8; border-radius: 24px; padding: 28px; max-width: 420px; width: 100%; text-align: center; box-shadow: 0 12px 30px rgba(11,24,41,0.08); }
    .badge { width: 56px; height: 56px; border-radius: 999px; margin: 0 auto 14px; display: flex; align-items: center; justify-content: center; font-size: 26px; background: ${result.success ? "#E1F7EF" : "#FEECEB"}; color: ${result.success ? "#0E8F64" : "#D93829"}; }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 14px; color: #4B5D73; line-height: 1.6; margin: 0 0 20px; }
    .btn { display: inline-block; background: #0B1829; color: #fff; text-decoration: none; border-radius: 14px; padding: 11px 22px; font-weight: 700; font-size: 14px; border: none; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${result.success ? "\u2713" : "!"}</div>
    <h1>${title}</h1>
    <p>${subtitle}</p>
    ${result.platform === "android" ? `<a class="btn" href="${escapeHtml(androidDeepLink)}">\u0627\u0644\u0639\u0648\u062F\u0629 \u0625\u0644\u0649 \u062A\u0637\u0628\u064A\u0642 Classy</a>` : `<button class="btn" onclick="window.close()">\u0625\u063A\u0644\u0627\u0642 \u0627\u0644\u0646\u0627\u0641\u0630\u0629</button>`}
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
      if (${JSON.stringify(result.platform === "android")}) {
        setTimeout(function() {
          window.location.href = ${JSON.stringify(androidDeepLink)};
        }, 350);
      }
    })();
  </script>
</body>
</html>`;
}
async function handleWorkerRequest(request, env, ctx) {
  const url = new URL(request.url);
  const path3 = url.pathname;
  const method = request.method.toUpperCase();
  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(request, env) });
  }
  if (path3 === "/api/health" && method === "GET") {
    const [dbHealth, r2Health] = await Promise.all([
      probeD1Health(env.DB),
      probeR2Health(env)
    ]);
    const r2Cfg = getR2ConfigStatus(env);
    const driveCfg = getDriveIntegrationConfigStatus(env);
    const aiConfigured = Boolean((env.GEMINI_API_KEY || "").trim());
    const workersAiBound = Boolean(env.AI);
    const assistantConfigured = aiConfigured || workersAiBound;
    const strict = url.searchParams.get("strict") === "1";
    if (!dbHealth.connected || strict && (!r2Health.connected || !r2Cfg.configured)) {
      return jsonResponse(
        request,
        env,
        {
          status: "degraded",
          backend: "Cloudflare Workers + D1 + R2",
          database: "Cloudflare D1",
          databaseConnected: dbHealth.connected,
          r2Connected: r2Health.connected,
          r2Configured: r2Cfg.configured,
          latencyMs: dbHealth.latencyMs,
          r2LatencyMs: r2Health.latencyMs,
          errorCode: !dbHealth.connected ? dbHealth.errorCode || "DATABASE_UNAVAILABLE" : !r2Cfg.configured ? "R2_CONFIG_REQUIRED" : r2Health.errorCode || "R2_STORAGE_UNAVAILABLE",
          capabilities: {
            cloudSync: { configured: dbHealth.connected, connected: dbHealth.connected },
            r2Storage: { ...r2Cfg, connected: r2Health.connected },
            googleDriveBackup: driveCfg,
            aiAssistant: { configured: assistantConfigured }
          },
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        },
        503
      );
    }
    return jsonResponse(request, env, {
      status: "ok",
      backend: "Cloudflare Workers + D1 + R2",
      database: "Cloudflare D1",
      databaseConnected: dbHealth.connected,
      r2Connected: r2Health.connected,
      r2Configured: r2Cfg.configured,
      latencyMs: dbHealth.latencyMs,
      r2LatencyMs: r2Health.latencyMs,
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      hasApiKey: aiConfigured,
      aiAssistantConfigured: assistantConfigured,
      assistantProvider: workersAiBound ? "workers-ai" : aiConfigured ? "gemini" : "none",
      driveOAuthConfigured: driveCfg.oauthConfigured,
      googleDriveBackupConfigured: driveCfg.integrationConfigured,
      capabilities: {
        cloudSync: { configured: dbHealth.connected, connected: dbHealth.connected },
        r2Storage: { ...r2Cfg, connected: r2Health.connected },
        googleDriveBackup: driveCfg,
        aiAssistant: { configured: aiConfigured }
      }
    });
  }
  if (path3 === "/api/auth/login" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const identifier = body.identifier || body.email || body.phone || body.id || body.username;
      if (!identifier) {
        return jsonResponse(
          request,
          env,
          {
            success: false,
            errorCode: "MISSING_IDENTIFIER",
            error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0623\u0648 \u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641"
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
        user: serializeTeacherUser(user)
      });
    } catch (err) {
      return handleDomainError(request, env, err, "AUTHENTICATION_FAILED");
    }
  }
  if (path3 === "/api/auth/register" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const phone = String(body.phone || "").trim();
      const password = body.password;
      const subject = body.subject || "\u0639\u0627\u0645";
      const centerOrSchool = body.centerOrSchool || body.center_or_school || "";
      const recoveryPin = body.recoveryPin || body.recovery_pin || "";
      const missingFields = [];
      if (!name) missingFields.push("name (\u0627\u0633\u0645 \u0627\u0644\u0645\u0639\u0644\u0645)");
      if (!email && !phone) missingFields.push("email or phone (\u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0623\u0648 \u0627\u0644\u0647\u0627\u062A\u0641)");
      if (!password) {
        missingFields.push("password (\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631)");
      } else if (String(password).length < 4) {
        missingFields.push("password_too_short (\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u064A\u062C\u0628 \u0623\u0644\u0627 \u062A\u0642\u0644 \u0639\u0646 4 \u0623\u062D\u0631\u0641)");
      }
      if (missingFields.length > 0) {
        return jsonResponse(
          request,
          env,
          {
            success: false,
            error: `Missing field: ${missingFields[0]}`,
            errorCode: "VALIDATION_FAILED",
            missingFields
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
        recoveryPin
      });
      return jsonResponse(request, env, {
        success: true,
        token,
        refreshToken,
        user: serializeTeacherUser(user)
      });
    } catch (err) {
      return handleDomainError(request, env, err, "REGISTRATION_FAILED");
    }
  }
  if (path3 === "/api/auth/refresh" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const rt = String(body.refreshToken || "").trim();
      if (!rt) {
        return jsonResponse(
          request,
          env,
          {
            success: false,
            errorCode: "MISSING_REFRESH_TOKEN",
            error: "Unauthorized: Missing refresh token."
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
            errorCode: "INVALID_REFRESH_TOKEN",
            error: "Unauthorized: Invalid or expired refresh token."
          },
          401
        );
      }
      return jsonResponse(request, env, {
        success: true,
        token: refreshed.token,
        refreshToken: refreshed.refreshToken,
        user: serializeTeacherUser(refreshed.user)
      });
    } catch (err) {
      return handleDomainError(request, env, err, "REFRESH_FAILED");
    }
  }
  if (path3 === "/api/auth/logout" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user, token } = await requireTeacherAuth(request, env, body, url);
      await revokeTeacherSessionByToken(env.DB, token, user.id);
      return jsonResponse(request, env, { success: true });
    } catch (err) {
      return handleDomainError(request, env, err, "LOGOUT_FAILED");
    }
  }
  if (path3 === "/api/auth/me" && method === "GET") {
    try {
      const { user } = await requireTeacherAuth(request, env, void 0, url);
      return jsonResponse(request, env, { success: true, user: serializeTeacherUser(user) });
    } catch (err) {
      return handleDomainError(request, env, err, "ME_FAILED");
    }
  }
  if (path3 === "/api/auth/reset-password" && method === "POST") {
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
      return handleDomainError(request, env, err, "RESET_PASSWORD_FAILED");
    }
  }
  if (path3 === "/api/auth/recovery-pin" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const result = await setRecoveryPin(env.DB, user.id, body.currentPassword, body.newRecoveryPin);
      return jsonResponse(request, env, result);
    } catch (err) {
      return handleDomainError(request, env, err, "SET_RECOVERY_PIN_FAILED");
    }
  }
  if (path3 === "/api/sync/ops" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      if (!Array.isArray(body.ops)) {
        return jsonResponse(
          request,
          env,
          {
            success: false,
            errorCode: "INVALID_SYNC_OPS",
            error: "Invalid sync ops payload: expected ops array"
          },
          400
        );
      }
      const sinceSeq = Number(body.sinceSeq ?? 0);
      const cursorEpoch = body.cursorEpoch !== void 0 && body.cursorEpoch !== null ? Number(body.cursorEpoch) : void 0;
      const result = await applySyncOperations(env.DB, user.id, body.ops, sinceSeq, cursorEpoch);
      let autoBackupStarted = false;
      if (result.autoBackupDue && env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET) {
        autoBackupStarted = true;
        const backupPromise = createAndUploadEncryptedBackup(env, env.DB, user.id, {
          triggerType: "post_sync"
        }).catch(() => {
        });
        if (ctx && typeof ctx.waitUntil === "function") {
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
        autoBackupStarted
      });
    } catch (err) {
      return handleDomainError(request, env, err, "CLOUD_SYNC_SERVER_ERROR");
    }
  }
  if (path3 === "/api/sync/delta" && method === "GET") {
    try {
      const { user } = await requireTeacherAuth(request, env, void 0, url);
      const sinceSeq = Number(url.searchParams.get("sinceSeq") ?? 0);
      const limit = Number(url.searchParams.get("limit") || 250);
      const epochRaw = url.searchParams.get("cursorEpoch");
      const cursorEpoch = epochRaw !== null ? Number(epochRaw) : void 0;
      const delta = await getSyncDeltaSince(env.DB, user.id, sinceSeq, limit, cursorEpoch);
      return jsonResponse(request, env, {
        success: true,
        records: delta.records,
        serverSeq: delta.serverSeq,
        headServerSeq: delta.headServerSeq,
        cursorEpoch: delta.cursorEpoch,
        earliestValidSeq: delta.earliestValidSeq,
        hasMore: delta.hasMore,
        resetAllBefore: delta.resetAllBefore
      });
    } catch (err) {
      return handleDomainError(request, env, err, "CLOUD_SYNC_SERVER_ERROR");
    }
  }
  if (path3 === "/api/sync/reset" && method === "POST") {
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
        verifiedActiveSessions: result.verifiedActiveSessions
      });
    } catch (err) {
      return handleDomainError(request, env, err, "CLOUD_SYNC_SERVER_ERROR");
    }
  }
  if (path3 === "/api/files/uploads/init" && method === "POST") {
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
          byteSize: body.byteSize !== void 0 ? Number(body.byteSize) : void 0,
          sha256: body.sha256
        },
        url.origin
      );
      return jsonResponse(request, env, { success: true, ...session });
    } catch (err) {
      return handleDomainError(request, env, err, "FILE_UPLOAD_INIT_FAILED");
    }
  }
  const uploadCompleteMatch = path3.match(/^\/api\/files\/uploads\/([^/]+)\/complete$/);
  if (uploadCompleteMatch && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const uploadId = decodeURIComponent(uploadCompleteMatch[1]);
      const result = await completeFileUpload(env, env.DB, user.id, uploadId);
      return jsonResponse(request, env, result);
    } catch (err) {
      return handleDomainError(request, env, err, "FILE_UPLOAD_COMPLETE_FAILED");
    }
  }
  const uploadPutMatch = path3.match(/^\/api\/files\/uploads\/([^/]+)$/);
  if (uploadPutMatch && method === "PUT") {
    try {
      const uploadId = decodeURIComponent(uploadPutMatch[1]);
      const sigToken = url.searchParams.get("sig");
      let authenticatedTeacherId = null;
      const authToken = extractAuthToken(request, void 0, url);
      if (authToken) {
        const user = await getTeacherByToken(env.DB, authToken);
        if (user) authenticatedTeacherId = user.id;
      } else if (!sigToken) {
        throw new AuthDomainError("Unauthorized: Missing upload signature or auth token.", 401, "MISSING_TOKEN");
      }
      const rawBuf = await request.arrayBuffer();
      const bodyBytes = new Uint8Array(rawBuf);
      const result = await handleR2BinaryUpload(env, env.DB, uploadId, {
        sigToken,
        authenticatedTeacherId,
        bodyBytes,
        requestContentType: request.headers.get("Content-Type")
      });
      return jsonResponse(request, env, result);
    } catch (err) {
      return handleDomainError(request, env, err, "FILE_UPLOAD_PUT_FAILED");
    }
  }
  if (path3 === "/api/files/cleanup" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const res = await cleanupOrphanR2Files(env, env.DB, {
        teacherId: user.id,
        beforeIso: typeof body.beforeIso === "string" ? body.beforeIso : void 0
      });
      return jsonResponse(request, env, { success: true, ...res });
    } catch (err) {
      return handleDomainError(request, env, err, "FILE_CLEANUP_FAILED");
    }
  }
  if (path3 === "/api/files" && method === "GET") {
    try {
      const { user } = await requireTeacherAuth(request, env, void 0, url);
      const files = await listEntityFiles(env.DB, user.id, {
        entityType: url.searchParams.get("entityType"),
        entityId: url.searchParams.get("entityId"),
        category: url.searchParams.get("category")
      });
      return jsonResponse(request, env, { success: true, files });
    } catch (err) {
      return handleDomainError(request, env, err, "FILE_LIST_FAILED");
    }
  }
  const fileDownloadMatch = path3.match(/^\/api\/files\/([^/]+)\/download$/);
  if (fileDownloadMatch && method === "GET") {
    try {
      const { user } = await requireTeacherAuth(request, env, void 0, url);
      const fileId = decodeURIComponent(fileDownloadMatch[1]);
      const { file, r2Object } = await downloadOwnedFileFromR2(env, env.DB, user.id, fileId);
      const headers = buildCorsHeaders(request, env);
      headers.set("Content-Type", file.contentType);
      headers.set("Content-Length", String(r2Object.size || file.byteSize));
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("Cache-Control", "private, max-age=300");
      headers.set(
        "Content-Disposition",
        `inline; filename="${file.originalFileName.replace(/"/g, "")}"`
      );
      if (r2Object.etag) headers.set("ETag", r2Object.etag);
      return new Response(r2Object.body, { status: 200, headers });
    } catch (err) {
      return handleDomainError(request, env, err, "FILE_DOWNLOAD_FAILED");
    }
  }
  const fileIdMatch = path3.match(/^\/api\/files\/([^/]+)$/);
  if (fileIdMatch && method === "GET") {
    try {
      const { user } = await requireTeacherAuth(request, env, void 0, url);
      const fileId = decodeURIComponent(fileIdMatch[1]);
      const file = await getOwnedFileMetadata(env.DB, user.id, fileId);
      return jsonResponse(request, env, { success: true, file });
    } catch (err) {
      return handleDomainError(request, env, err, "FILE_META_FAILED");
    }
  }
  if (fileIdMatch && method === "DELETE") {
    try {
      const { user } = await requireTeacherAuth(request, env, void 0, url);
      const fileId = decodeURIComponent(fileIdMatch[1]);
      const res = await deleteOwnedFile(env, env.DB, user.id, fileId);
      return jsonResponse(request, env, res);
    } catch (err) {
      return handleDomainError(request, env, err, "FILE_DELETE_FAILED");
    }
  }
  if (path3 === "/api/teacher/settings" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const cleanProfile = body.teacherProfile ? JSON.stringify(stripSensitiveFieldsFromRecord(body.teacherProfile)) : null;
      const cleanNotif = body.notificationSettings ? JSON.stringify(stripSensitiveFieldsFromRecord(body.notificationSettings)) : null;
      const cleanApp = body.appSettings ? JSON.stringify(stripSensitiveFieldsFromRecord(body.appSettings)) : null;
      await env.DB.prepare(
        `INSERT INTO teacher_settings (teacher_id, teacher_profile_json, notification_settings_json, app_settings_json, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(teacher_id) DO UPDATE SET
             teacher_profile_json=COALESCE(excluded.teacher_profile_json, teacher_settings.teacher_profile_json),
             notification_settings_json=COALESCE(excluded.notification_settings_json, teacher_settings.notification_settings_json),
             app_settings_json=COALESCE(excluded.app_settings_json, teacher_settings.app_settings_json),
             updated_at=excluded.updated_at`
      ).bind(user.id, cleanProfile, cleanNotif, cleanApp, nowIso).run();
      return jsonResponse(request, env, { success: true, updatedAt: nowIso });
    } catch (err) {
      return handleDomainError(request, env, err, "SETTINGS_SAVE_ERROR");
    }
  }
  if (path3 === "/api/drive/oauth/url" && method === "GET") {
    try {
      const { user } = await requireTeacherAuth(request, env, void 0, url);
      const platform = url.searchParams.get("platform") === "android" ? "android" : "web";
      const clientOrigin = url.searchParams.get("clientOrigin") || request.headers.get("Origin") || "";
      const res = await createDriveAuthUrl(env, env.DB, user.id, {
        platform,
        redirectOrigin: url.origin,
        clientOrigin
      });
      return jsonResponse(request, env, { success: true, ...res });
    } catch (err) {
      return handleDomainError(request, env, err, "DRIVE_OAUTH_URL_FAILED");
    }
  }
  if (path3 === "/api/drive/oauth/callback" && method === "GET") {
    try {
      const callbackRes = await handleDriveOAuthCallback(env, env.DB, {
        code: url.searchParams.get("code"),
        state: url.searchParams.get("state"),
        error: url.searchParams.get("error"),
        requestOrigin: url.origin
      });
      if (url.searchParams.get("format") === "json") {
        return jsonResponse(request, env, callbackRes, callbackRes.success ? 200 : 400);
      }
      return htmlResponse(
        request,
        env,
        buildOAuthCallbackHtml(callbackRes),
        callbackRes.success ? 200 : 400
      );
    } catch (err) {
      const msg = String(err?.message || "OAuth callback failure");
      if (url.searchParams.get("format") === "json") {
        return jsonResponse(request, env, { success: false, error: msg }, 400);
      }
      return htmlResponse(
        request,
        env,
        buildOAuthCallbackHtml({ success: false, platform: "web", error: msg }),
        400
      );
    }
  }
  if (path3 === "/api/drive/client-session" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const driveAccessToken = (request.headers.get("x-drive-access-token") || body.driveAccessToken || "").trim();
      const status = await registerClientDriveSession(env, env.DB, user.id, driveAccessToken, {
        email: typeof body.googleEmail === "string" ? body.googleEmail : void 0,
        name: typeof body.googleName === "string" ? body.googleName : void 0
      });
      return jsonResponse(request, env, { success: true, ...status });
    } catch (err) {
      return handleDomainError(request, env, err, "DRIVE_CLIENT_SESSION_FAILED");
    }
  }
  if (path3 === "/api/drive/status" && method === "GET") {
    try {
      const { user } = await requireTeacherAuth(request, env, void 0, url);
      const status = await getDriveStatus(env, env.DB, user.id);
      return jsonResponse(request, env, { success: true, ...status });
    } catch (err) {
      return handleDomainError(request, env, err, "DRIVE_STATUS_FAILED");
    }
  }
  if (path3 === "/api/drive/disconnect" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const res = await disconnectDrive(env, env.DB, user.id);
      return jsonResponse(request, env, res);
    } catch (err) {
      return handleDomainError(request, env, err, "DRIVE_DISCONNECT_FAILED");
    }
  }
  if (path3 === "/api/drive/settings" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const updated = await updateDriveSettingsSafe(env, user.id, body);
      return jsonResponse(request, env, { success: true, ...updated });
    } catch (err) {
      return handleDomainError(request, env, err, "DRIVE_SETTINGS_FAILED");
    }
  }
  if (path3 === "/api/drive/recovery-key" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const keyInfo = await getOrProvisionTeacherBackupKey(env, env.DB, user.id, {
        customPassphrase: typeof body.customPassphrase === "string" && body.customPassphrase.trim() ? body.customPassphrase.trim() : void 0
      });
      return jsonResponse(request, env, {
        success: true,
        generatedRecoveryCode: keyInfo.generatedRecoveryCode || null,
        hasCustomPassphrase: keyInfo.hasCustomPassphrase,
        keyVersion: keyInfo.keyVersion
      });
    } catch (err) {
      return handleDomainError(request, env, err, "BACKUP_KEY_FAILED");
    }
  }
  if (path3 === "/api/drive/recovery-key/rotate" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const rotated = await rotateBackupRecoveryPassphrase(
        env,
        env.DB,
        user.id,
        typeof body.newPassphrase === "string" && body.newPassphrase.trim() ? body.newPassphrase.trim() : void 0
      );
      return jsonResponse(request, env, { success: true, ...rotated });
    } catch (err) {
      return handleDomainError(request, env, err, "BACKUP_KEY_ROTATE_FAILED");
    }
  }
  if (path3 === "/api/drive/backup" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const extraSettings = body.extraSettings ? {
        notificationSettings: body.extraSettings.notificationSettings ? stripSensitiveFieldsFromRecord(body.extraSettings.notificationSettings) : null,
        appSettings: body.extraSettings.appSettings ? stripSensitiveFieldsFromRecord(body.extraSettings.appSettings) : null,
        teacherProfile: body.extraSettings.teacherProfile ? stripSensitiveFieldsFromRecord(body.extraSettings.teacherProfile) : null
      } : void 0;
      if (extraSettings) {
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        await env.DB.prepare(
          `INSERT INTO teacher_settings (teacher_id, teacher_profile_json, notification_settings_json, app_settings_json, updated_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(teacher_id) DO UPDATE SET
               teacher_profile_json=COALESCE(excluded.teacher_profile_json, teacher_settings.teacher_profile_json),
               notification_settings_json=COALESCE(excluded.notification_settings_json, teacher_settings.notification_settings_json),
               app_settings_json=COALESCE(excluded.app_settings_json, teacher_settings.app_settings_json),
               updated_at=excluded.updated_at`
        ).bind(
          user.id,
          extraSettings.teacherProfile ? JSON.stringify(extraSettings.teacherProfile) : null,
          extraSettings.notificationSettings ? JSON.stringify(extraSettings.notificationSettings) : null,
          extraSettings.appSettings ? JSON.stringify(extraSettings.appSettings) : null,
          nowIso
        ).run();
      }
      const driveAccessToken = (request.headers.get("x-drive-access-token") || "").trim() || void 0;
      const result = await createAndUploadEncryptedBackup(env, env.DB, user.id, {
        triggerType: body.triggerType === "daily" || body.triggerType === "post_sync" ? body.triggerType : "manual",
        ephemeralAccessToken: driveAccessToken,
        extraSettings
      });
      return jsonResponse(request, env, result);
    } catch (err) {
      return handleDomainError(request, env, err, "DRIVE_BACKUP_FAILED");
    }
  }
  if (path3 === "/api/drive/backups" && method === "GET") {
    try {
      const { user } = await requireTeacherAuth(request, env, void 0, url);
      const driveAccessToken = (request.headers.get("x-drive-access-token") || "").trim() || void 0;
      const listRes = await listTeacherDriveBackups(env, env.DB, user.id, driveAccessToken);
      return jsonResponse(request, env, { success: true, ...listRes });
    } catch (err) {
      return handleDomainError(request, env, err, "DRIVE_LIST_FAILED");
    }
  }
  const previewMatch = path3.match(/^\/api\/drive\/backups\/([^/]+)\/preview$/);
  if (previewMatch && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const driveFileId = decodeURIComponent(previewMatch[1]);
      const driveAccessToken = (request.headers.get("x-drive-access-token") || "").trim() || void 0;
      const preview = await previewTeacherDriveBackup(
        env,
        env.DB,
        user.id,
        driveFileId,
        typeof body.recoveryKey === "string" ? body.recoveryKey : void 0,
        driveAccessToken
      );
      return jsonResponse(request, env, { success: true, preview });
    } catch (err) {
      return handleDomainError(request, env, err, "DRIVE_PREVIEW_FAILED");
    }
  }
  const restoreMatch = path3.match(/^\/api\/drive\/backups\/([^/]+)\/restore$/);
  if (restoreMatch && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const driveFileId = decodeURIComponent(restoreMatch[1]);
      const driveAccessToken = (request.headers.get("x-drive-access-token") || "").trim() || void 0;
      const conflictMode = body.conflictMode === "replace_all" || body.conflictMode === "merge_prefer_backup" || body.conflictMode === "merge_prefer_cloud" ? body.conflictMode : "merge_prefer_cloud";
      const restored = await restoreFromTeacherDriveBackup(
        env,
        env.DB,
        user.id,
        driveFileId,
        {
          conflictMode,
          recoveryKeyOrPassphrase: typeof body.recoveryKey === "string" ? body.recoveryKey : void 0,
          ephemeralAccessToken: driveAccessToken
        }
      );
      return jsonResponse(request, env, restored);
    } catch (err) {
      return handleDomainError(request, env, err, "DRIVE_RESTORE_FAILED");
    }
  }
  const deleteMatch = path3.match(/^\/api\/drive\/backups\/([^/]+)$/);
  if (deleteMatch && method === "DELETE") {
    try {
      const { user } = await requireTeacherAuth(request, env, void 0, url);
      const driveFileId = decodeURIComponent(deleteMatch[1]);
      const driveAccessToken = (request.headers.get("x-drive-access-token") || "").trim() || void 0;
      const delRes = await deleteTeacherDriveBackup(
        env,
        env.DB,
        user.id,
        driveFileId,
        driveAccessToken
      );
      return jsonResponse(request, env, delRes);
    } catch (err) {
      return handleDomainError(request, env, err, "DRIVE_DELETE_FAILED");
    }
  }
  if (path3 === "/api/ai/lesson-plan" && method === "POST") {
    const { topic, subject, gradeLevel, duration = "45 mins", objectives } = await readJsonBody(request);
    const fallbackPlan = `# \u062E\u0637\u0629 \u062F\u0631\u0633: ${topic || "\u0627\u0644\u0645\u0641\u0627\u0647\u064A\u0645 \u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629"}
**\u0627\u0644\u0645\u0627\u062F\u0629:** ${subject || "\u0639\u0627\u0645"} | **\u0627\u0644\u0635\u0641:** ${gradeLevel || "\u0627\u0644\u0645\u0631\u062D\u0644\u0629 \u0627\u0644\u062F\u0631\u0627\u0633\u064A\u0629"} | **\u0627\u0644\u0645\u062F\u0629:** ${duration}

## \u{1F3AF} \u0627\u0644\u0623\u0647\u062F\u0627\u0641 \u0627\u0644\u062A\u0639\u0644\u064A\u0645\u064A\u0629
- \u0641\u0647\u0645 \u0627\u0644\u0637\u0627\u0644\u0628 \u0644\u0644\u0645\u0641\u0627\u0647\u064A\u0645 \u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629 \u0644\u0640 ${topic || "\u0645\u0648\u0636\u0648\u0639 \u0627\u0644\u062F\u0631\u0633"}.
- \u062A\u0637\u0628\u064A\u0642 3 \u0623\u0645\u062B\u0644\u0629 \u0639\u0645\u0644\u064A\u0629 \u0648\u062A\u0645\u0627\u0631\u064A\u0646 \u062A\u0641\u0627\u0639\u0644\u064A\u0629.
- \u062A\u0642\u064A\u064A\u0645 \u0627\u0633\u062A\u064A\u0639\u0627\u0628 \u0627\u0644\u0637\u0644\u0627\u0628 \u0648\u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u0623\u062F\u0627\u0621.`;
    const text = await callGeminiRest(
      env.GEMINI_API_KEY,
      `Create a detailed lesson plan in Arabic. Subject: ${subject}, Grade: ${gradeLevel}, Topic: ${topic}, Duration: ${duration}, Goals: ${objectives || "Interactive activity"}`
    );
    return jsonResponse(request, env, { plan: text || fallbackPlan });
  }
  if (path3 === "/api/ai/parent-message" && method === "POST") {
    const { studentName, parentName, reason, tone = "professional & warm", details, teacherName = "\u0627\u0644\u0645\u0639\u0644\u0645" } = await readJsonBody(request);
    const fallbackSubject = `\u062A\u0642\u0631\u064A\u0631 \u0645\u062A\u0627\u0628\u0639\u0629 \u0628\u062E\u0635\u0648\u0635 \u0627\u0644\u0637\u0627\u0644\u0628/\u0629 ${studentName || "\u0627\u0644\u0645\u062D\u062A\u0631\u0645/\u0629"}`;
    const fallbackBody = `\u0627\u0644\u0633\u0644\u0627\u0645 \u0639\u0644\u064A\u0643\u0645 \u0648\u0631\u062D\u0645\u0629 \u0627\u0644\u0644\u0647 \u0648\u0628\u0631\u0643\u0627\u062A\u0647 \u0648\u0644\u064A \u0623\u0645\u0631 \u0627\u0644\u0637\u0627\u0644\u0628/\u0629 ${studentName || "\u0627\u0644\u0645\u062D\u062A\u0631\u0645/\u0629"}\u060C

\u0646\u0648\u062F \u0625\u062D\u0627\u0637\u062A\u0643\u0645 \u0639\u0644\u0645\u0627\u064B \u0628\u0645\u062A\u0627\u0628\u0639\u0629 \u0623\u062F\u0627\u0621 \u0627\u0644\u0637\u0627\u0644\u0628/\u0629 \u0641\u064A \u0627\u0644\u062D\u0635\u0635 \u0627\u0644\u062F\u0631\u0627\u0633\u064A\u0629.
${details ? `\u0645\u0644\u0627\u062D\u0638\u0627\u062A: ${details}
` : ""}
\u0645\u0639 \u0623\u0637\u064A\u0628 \u0627\u0644\u062A\u062D\u064A\u0627\u062A\u060C
${teacherName}`;
    const text = await callGeminiRest(
      env.GEMINI_API_KEY,
      `Draft parent message JSON {"subject": string, "message": string} in Arabic. Teacher: ${teacherName}, Student: ${studentName}, Parent: ${parentName || "\u0648\u0644\u064A \u0627\u0644\u0623\u0645\u0631"}, Reason: ${reason}, Tone: ${tone}, Details: ${details || ""}`,
      { json: true }
    );
    if (text) {
      try {
        return jsonResponse(request, env, JSON.parse(text));
      } catch {
      }
    }
    return jsonResponse(request, env, { subject: fallbackSubject, message: fallbackBody });
  }
  if ((path3 === "/api/ai/quiz" || path3 === "/api/ai/quiz-generator") && method === "POST") {
    const { topic, subject, gradeLevel, questionCount = 4, difficulty = "Medium" } = await readJsonBody(request);
    const fallbackQuestions = [
      {
        id: "q1",
        question: `\u0645\u0627 \u0647\u0648 \u0627\u0644\u0645\u0641\u0647\u0648\u0645 \u0627\u0644\u0623\u0633\u0627\u0633\u064A \u0627\u0644\u0645\u0631\u062A\u0628\u0637 \u0628\u0640 (${topic || "\u0647\u0630\u0627 \u0627\u0644\u0645\u0648\u0636\u0648\u0639"})\u061F`,
        options: ["\u0645\u0641\u0647\u0648\u0645 \u0631\u0626\u064A\u0633\u064A \u0645\u062D\u0648\u0631\u064A", "\u0639\u0627\u0645\u0644 \u062B\u0627\u0646\u0648\u064A \u063A\u064A\u0631 \u0645\u0628\u0627\u0634\u0631", "\u062D\u0627\u0644\u0629 \u0634\u0627\u0630\u0629 \u0645\u0624\u0642\u062A\u0629", "\u0645\u0639\u0644\u0648\u0645\u0629 \u063A\u064A\u0631 \u0645\u0631\u062A\u0628\u0637\u0629"],
        correctAnswer: "\u0645\u0641\u0647\u0648\u0645 \u0631\u0626\u064A\u0633\u064A \u0645\u062D\u0648\u0631\u064A",
        explanation: "\u0647\u0630\u0627 \u0647\u0648 \u0627\u0644\u0623\u0633\u0627\u0633 \u0627\u0644\u0630\u064A \u064A\u0646\u0628\u0646\u064A \u0639\u0644\u064A\u0647 \u0627\u0644\u062F\u0631\u0633."
      }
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
          questions: Array.isArray(parsed) ? parsed : parsed.questions || fallbackQuestions
        });
      } catch {
      }
    }
    return jsonResponse(request, env, { questions: fallbackQuestions });
  }
  if (path3 === "/api/ai/attendance-insights" && method === "POST") {
    const { attendanceSummary = [], teacherSubject = "\u0639\u0627\u0645", teacherName = "\u0627\u0644\u0645\u0639\u0644\u0645" } = await readJsonBody(request);
    const fallback = {
      overallHealthScore: 95,
      headline: "\u0627\u0633\u062A\u0642\u0631\u0627\u0631 \u0639\u0627\u0645 \u0641\u064A \u062D\u0636\u0648\u0631 \u0627\u0644\u0637\u0644\u0627\u0628",
      summary: "\u064A\u0648\u0635\u0649 \u0628\u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u0637\u0644\u0627\u0628 \u0627\u0644\u0645\u062A\u063A\u064A\u0628\u064A\u0646 \u0644\u0644\u062D\u0641\u0627\u0638 \u0639\u0644\u0649 \u0627\u0633\u062A\u0645\u0631\u0627\u0631\u064A\u0629 \u0627\u0644\u062A\u062D\u0635\u064A\u0644 \u0627\u0644\u0623\u0643\u0627\u062F\u064A\u0645\u064A.",
      attentionNeededStudents: [],
      positiveNotes: "\u0645\u0639\u0638\u0645 \u0627\u0644\u0637\u0644\u0627\u0628 \u064A\u062D\u0627\u0641\u0638\u0648\u0646 \u0639\u0644\u0649 \u062D\u0636\u0648\u0631 \u0645\u0646\u062A\u0638\u0645.",
      generatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const text = attendanceSummary.length > 0 ? await callGeminiRest(
      env.GEMINI_API_KEY,
      `Analyze attendance JSON in Arabic for ${teacherName} (${teacherSubject}): ${JSON.stringify(attendanceSummary.slice(0, 30))}`,
      { json: true }
    ) : null;
    if (text) {
      try {
        return jsonResponse(request, env, JSON.parse(text));
      } catch {
      }
    }
    return jsonResponse(request, env, fallback);
  }
  if ((path3 === "/api/ai/report" || path3 === "/api/ai/student-remark") && method === "POST") {
    const { studentName, subject, gradeAverage, attendanceRate } = await readJsonBody(request);
    const fallbackRemark = {
      remark: `${studentName || "\u0627\u0644\u0637\u0627\u0644\u0628"} \u0623\u0638\u0647\u0631 \u0627\u0644\u062A\u0632\u0627\u0645\u0627\u064B \u0648\u0627\u062C\u062A\u0647\u0627\u062F\u0627\u064B \u0645\u0644\u062D\u0648\u0638\u0627\u064B \u0641\u064A \u0645\u0627\u062F\u0629 ${subject || "\u0627\u0644\u062F\u0631\u0627\u0633\u064A\u0629"}. \u0628\u0645\u0639\u062F\u0644 ${gradeAverage || "88%"} \u0648\u062D\u0636\u0648\u0631 ${attendanceRate || "95%"}.`,
      actionPlan: ["\u0627\u0644\u0645\u0634\u0627\u0631\u0643\u0629 \u0627\u0644\u0645\u0633\u062A\u0645\u0631\u0629 \u0641\u064A \u0627\u0644\u0623\u0646\u0634\u0637\u0629", "\u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0623\u0633\u0628\u0648\u0639\u064A\u0629 \u0644\u0644\u0645\u0641\u0627\u0647\u064A\u0645"]
    };
    const text = await callGeminiRest(
      env.GEMINI_API_KEY,
      `Generate Arabic report card JSON {"remark": string, "actionPlan": string[]} for Student: ${studentName}, Subject: ${subject}, Grade: ${gradeAverage}, Attendance: ${attendanceRate}`,
      { json: true }
    );
    if (text) {
      try {
        return jsonResponse(request, env, JSON.parse(text));
      } catch {
      }
    }
    return jsonResponse(request, env, fallbackRemark);
  }
  if ((path3 === "/api/ai/copilot" || path3 === "/api/ai/homework-help") && method === "POST") {
    const { prompt, context } = await readJsonBody(request);
    const fallbackResponse = {
      response: "1. \u062A\u0642\u0633\u064A\u0645 \u0627\u0644\u0623\u0646\u0634\u0637\u0629 \u0625\u0644\u0649 \u0645\u0631\u0627\u062D\u0644 \u0648\u0627\u0636\u062D\u0629.\n2. \u062A\u0634\u062C\u064A\u0639 \u0627\u0644\u0645\u0634\u0627\u0631\u0643\u0629 \u0627\u0644\u062A\u0641\u0627\u0639\u0644\u064A\u0629.\n3. \u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u0648\u0627\u062C\u0628\u0627\u062A \u0628\u0634\u0643\u0644 \u0645\u0633\u062A\u0645\u0631."
    };
    const text = await callGeminiRest(
      env.GEMINI_API_KEY,
      `${context ? `Context: ${context}
` : ""}Question: ${prompt}`,
      { systemInstruction: "You are an expert K-12 educator assisting a teacher in Arabic." }
    );
    return jsonResponse(request, env, { response: text || fallbackResponse.response });
  }
  if (path3 === "/api/assistant/health" && method === "GET") {
    try {
      const { user } = await requireTeacherAuth(request, env, void 0, url);
      const model = env.ASSISTANT_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
      let modelOk = false;
      let sample = "";
      try {
        const probe = await env.AI.run(model, {
          messages: [{ role: "user", content: "\u0642\u0648\u0644 \u0643\u0644\u0645\u0629: \u062A\u0645\u0627\u0645" }],
          max_tokens: 20
        });
        sample = String(probe?.response || "").slice(0, 60);
        modelOk = true;
      } catch (e) {
        sample = String(e?.message || e).slice(0, 160);
      }
      return jsonResponse(request, env, { success: true, teacher: user.email, model, modelOk, sample });
    } catch (err) {
      return handleDomainError(request, env, err, "ASSISTANT_HEALTH_FAILED");
    }
  }
  if (path3 === "/api/assistant/chat" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const message = String(body.message || "").trim();
      if (!message) {
        return jsonResponse(request, env, { success: false, errorCode: "EMPTY_MESSAGE", error: "\u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0641\u0627\u0636\u064A\u0629" }, 400);
      }
      let currentStudent = null;
      if (body.studentId) {
        const row = await env.DB.prepare(
          `SELECT id, name, grade_level FROM students WHERE teacher_id = ? AND id = ? AND deleted = 0`
        ).bind(user.id, String(body.studentId)).first();
        if (!row) {
          return jsonResponse(request, env, { success: false, errorCode: "STUDENT_NOT_FOUND", error: "\u0627\u0644\u0637\u0627\u0644\u0628 \u062F\u0647 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F \u0639\u0646\u062F\u0643" }, 404);
        }
        currentStudent = { id: row.id, name: row.name, gradeLevel: row.grade_level || "" };
      }
      const threadId = String(body.threadId || `thr_${crypto.randomUUID()}`);
      const now = (/* @__PURE__ */ new Date()).toISOString();
      await env.DB.prepare(
        `INSERT INTO assistant_threads (id, teacher_id, title, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at`
      ).bind(threadId, user.id, message.slice(0, 60), now, now).run();
      const historyRows = await env.DB.prepare(
        `SELECT role, content FROM assistant_messages
          WHERE thread_id = ? AND teacher_id = ? AND role IN ('user','assistant')
          ORDER BY created_at DESC LIMIT 8`
      ).bind(threadId, user.id).all();
      const history = (historyRows.results || []).reverse();
      await env.DB.prepare(
        `INSERT INTO assistant_messages (id, thread_id, teacher_id, role, content, created_at)
         VALUES (?, ?, ?, 'user', ?, ?)`
      ).bind(`msg_${crypto.randomUUID()}`, threadId, user.id, message, now).run();
      const profile = { name: user.name || "\u0627\u0644\u0645\u0639\u0644\u0645", subject: user.subject || "\u0639\u0627\u0645", center: "" };
      const result = await runAssistantTurn(
        env,
        user.id,
        history,
        message,
        profile,
        async (tool, args, summaryAr, ops) => {
          const actionId = `act_${crypto.randomUUID()}`;
          await env.DB.prepare(
            `INSERT INTO assistant_actions (id, teacher_id, thread_id, tool_name, args_json, ops_json, summary_ar, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'proposed', ?)`
          ).bind(actionId, user.id, threadId, tool, JSON.stringify(args), JSON.stringify(ops), summaryAr, (/* @__PURE__ */ new Date()).toISOString()).run();
          return actionId;
        },
        currentStudent
      );
      await env.DB.prepare(
        `INSERT INTO assistant_messages (id, thread_id, teacher_id, role, content, created_at)
         VALUES (?, ?, ?, 'assistant', ?, ?)`
      ).bind(`msg_${crypto.randomUUID()}`, threadId, user.id, result.reply, (/* @__PURE__ */ new Date()).toISOString()).run();
      return jsonResponse(request, env, {
        success: true,
        threadId,
        reply: result.reply,
        proposals: result.proposals,
        model: result.model,
        steps: result.steps
      });
    } catch (err) {
      return handleDomainError(request, env, err, "ASSISTANT_CHAT_FAILED");
    }
  }
  if (path3 === "/api/assistant/apply" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const actionId = String(body.actionId || "").trim();
      const decision = String(body.decision || "apply");
      if (!actionId) {
        return jsonResponse(request, env, { success: false, errorCode: "MISSING_ACTION", error: "\u0645\u0641\u064A\u0634 \u0625\u062C\u0631\u0627\u0621 \u0645\u062D\u062F\u062F" }, 400);
      }
      const row = await env.DB.prepare(
        `SELECT id, ops_json, status FROM assistant_actions WHERE teacher_id = ? AND id = ?`
      ).bind(user.id, actionId).first();
      if (!row) {
        return jsonResponse(request, env, { success: false, errorCode: "ACTION_NOT_FOUND", error: "\u0627\u0644\u0625\u062C\u0631\u0627\u0621 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F" }, 404);
      }
      if (row.status !== "proposed") {
        return jsonResponse(request, env, { success: false, errorCode: "ACTION_ALREADY_HANDLED", error: `\u0627\u0644\u0625\u062C\u0631\u0627\u0621 \u0627\u062A\u0646\u0641\u0630 \u0642\u0628\u0644 \u0643\u062F\u0647 (${row.status})` }, 409);
      }
      if (decision === "reject") {
        await env.DB.prepare(`UPDATE assistant_actions SET status = 'rejected', applied_at = ? WHERE id = ?`).bind((/* @__PURE__ */ new Date()).toISOString(), actionId).run();
        return jsonResponse(request, env, { success: true, status: "rejected" });
      }
      const ops = JSON.parse(row.ops_json);
      const applied = await applyProposal(env, user.id, ops);
      const ok = (applied.rejectedOps || []).length === 0;
      await env.DB.prepare(
        `UPDATE assistant_actions SET status = ?, result_json = ?, applied_at = ? WHERE id = ?`
      ).bind(ok ? "applied" : "failed", JSON.stringify({ acked: applied.ackedOpIds, rejected: applied.rejectedOps }), (/* @__PURE__ */ new Date()).toISOString(), actionId).run();
      return jsonResponse(request, env, {
        success: ok,
        status: ok ? "applied" : "failed",
        ackedOpIds: applied.ackedOpIds,
        rejectedOps: applied.rejectedOps,
        serverSeq: applied.serverSeq
      });
    } catch (err) {
      return handleDomainError(request, env, err, "ASSISTANT_APPLY_FAILED");
    }
  }
  if (path3 === "/api/assistant/backfill/preview" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const preview = await previewBackfill(env, user.id, {
        reportKey: String(body.reportKey || ""),
        studentId: body.studentId ? String(body.studentId) : null,
        header: {
          name: String(body.header && body.header.name ? body.header.name : ""),
          gradeLevel: body.header && body.header.gradeLevel ? String(body.header.gradeLevel) : null,
          parentName: body.header && body.header.parentName ? String(body.header.parentName) : null,
          parentPhone: body.header && body.header.parentPhone ? String(body.header.parentPhone) : null
        },
        lessons: Array.isArray(body.lessons) ? body.lessons : []
      });
      return jsonResponse(request, env, { success: true, ...preview });
    } catch (err) {
      if (typeof err?.status === "number") return handleDomainError(request, env, err, "BACKFILL_PREVIEW_FAILED");
      return jsonResponse(request, env, { success: false, errorCode: "BACKFILL_PREVIEW_FAILED", error: String(err?.message || err) }, 400);
    }
  }
  if (path3 === "/api/assistant/backfill/apply" && method === "POST") {
    try {
      const body = await readJsonBody(request);
      const { user } = await requireTeacherAuth(request, env, body, url);
      const result = await applyBackfill(env, user.id, {
        reportKey: String(body.reportKey || ""),
        studentId: body.studentId ? String(body.studentId) : null,
        header: {
          name: String(body.header && body.header.name ? body.header.name : ""),
          gradeLevel: body.header && body.header.gradeLevel ? String(body.header.gradeLevel) : null,
          parentName: body.header && body.header.parentName ? String(body.header.parentName) : null,
          parentPhone: body.header && body.header.parentPhone ? String(body.header.parentPhone) : null
        },
        lessons: Array.isArray(body.lessons) ? body.lessons : []
      });
      return jsonResponse(request, env, { success: true, ...result });
    } catch (err) {
      if (typeof err?.status === "number") return handleDomainError(request, env, err, "BACKFILL_APPLY_FAILED");
      return jsonResponse(request, env, { success: false, errorCode: "BACKFILL_APPLY_FAILED", error: String(err?.message || err) }, 400);
    }
  }
  if (path3.startsWith("/api/")) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        errorCode: "API_ROUTE_NOT_FOUND",
        error: "Requested API endpoint does not exist."
      },
      404
    );
  }
  if (env.ASSETS) {
    return env.ASSETS.fetch(request);
  }
  return jsonResponse(request, env, { service: "classy-api", status: "ok", version: env.APP_VERSION || "2.2.0" }, 200);
}
async function updateDriveSettingsSafe(env, teacherId, body) {
  return updateDriveSettings(env, env.DB, teacherId, {
    autoDailyEnabled: typeof body.autoDailyEnabled === "boolean" ? body.autoDailyEnabled : void 0,
    backupEveryNSyncs: body.backupEveryNSyncs !== void 0 ? Number(body.backupEveryNSyncs) : void 0,
    retentionCount: body.retentionCount !== void 0 ? Number(body.retentionCount) : void 0
  });
}

// cloudflare/test/d1SqliteAdapter.ts
var import_sql = __toESM(require("sql.js"), 1);
function bindArgs(_stmt, values) {
  return values.map((v) => {
    if (v === void 0 || v === null) return null;
    if (typeof v === "boolean") return v ? 1 : 0;
    if (typeof v === "number" || typeof v === "string" || v instanceof Uint8Array) return v;
    return String(v);
  });
}
var SqlJsD1PreparedStatement = class _SqlJsD1PreparedStatement {
  db;
  query;
  values;
  onWrite;
  constructor(db, query, values = [], onWrite) {
    this.db = db;
    this.query = query;
    this.values = values;
    this.onWrite = onWrite;
  }
  bind(...values) {
    return new _SqlJsD1PreparedStatement(this.db, this.query, values, this.onWrite);
  }
  async first(colName) {
    const start = Date.now();
    const stmt = this.db.prepare(this.query);
    try {
      stmt.bind(bindArgs(stmt, this.values));
      if (!stmt.step()) {
        return null;
      }
      const row = stmt.getAsObject();
      if (colName) {
        return row[colName] ?? null;
      }
      return row;
    } finally {
      stmt.free();
      void start;
    }
  }
  async run() {
    const start = Date.now();
    this.db.run(this.query, bindArgs(null, this.values));
    const changes = this.db.getRowsModified();
    if (this.onWrite) this.onWrite();
    return {
      results: [],
      success: true,
      meta: {
        duration: Date.now() - start,
        changes,
        last_row_id: 0
      }
    };
  }
  async all() {
    const start = Date.now();
    const stmt = this.db.prepare(this.query);
    const results = [];
    try {
      stmt.bind(bindArgs(stmt, this.values));
      while (stmt.step()) {
        results.push(stmt.getAsObject());
      }
    } finally {
      stmt.free();
    }
    return {
      results,
      success: true,
      meta: {
        duration: Date.now() - start,
        changes: 0,
        last_row_id: 0
      }
    };
  }
  /** Used internally by batch() inside an active transaction */
  executeInTx() {
    const start = Date.now();
    const trimmed = this.query.trim().toUpperCase();
    if (trimmed.startsWith("SELECT")) {
      const stmt = this.db.prepare(this.query);
      const results = [];
      try {
        stmt.bind(bindArgs(stmt, this.values));
        while (stmt.step()) {
          results.push(stmt.getAsObject());
        }
      } finally {
        stmt.free();
      }
      return {
        results,
        success: true,
        meta: { duration: Date.now() - start, changes: 0, last_row_id: 0 }
      };
    }
    this.db.run(this.query, bindArgs(null, this.values));
    return {
      results: [],
      success: true,
      meta: {
        duration: Date.now() - start,
        changes: this.db.getRowsModified(),
        last_row_id: 0
      }
    };
  }
};
var SqlJsD1Database = class {
  sqlite;
  persistFn;
  constructor(sqlite, persistFn) {
    this.sqlite = sqlite;
    this.persistFn = persistFn;
  }
  notifyPersist = () => {
    if (this.persistFn) {
      this.persistFn(this.sqlite.export());
    }
  };
  prepare(query) {
    return new SqlJsD1PreparedStatement(this.sqlite, query, [], this.notifyPersist);
  }
  async batch(statements) {
    if (!statements || statements.length === 0) return [];
    const results = [];
    this.sqlite.run("BEGIN IMMEDIATE");
    try {
      for (const stmt of statements) {
        if (!(stmt instanceof SqlJsD1PreparedStatement)) {
          throw new Error("Foreign prepared statement in D1 batch");
        }
        results.push(stmt.executeInTx());
      }
      this.sqlite.run("COMMIT");
      this.notifyPersist();
      return results;
    } catch (err) {
      try {
        this.sqlite.run("ROLLBACK");
      } catch {
      }
      throw err;
    }
  }
  async exec(query) {
    this.sqlite.exec(query);
    this.notifyPersist();
    return { ok: true };
  }
  exportBytes() {
    return this.sqlite.export();
  }
  close() {
    this.sqlite.close();
  }
};
var cachedSqlJs = null;
async function getSqlJs() {
  if (!cachedSqlJs) {
    const init = import_sql.default.default || import_sql.default;
    cachedSqlJs = await init();
  }
  return cachedSqlJs;
}
async function createD1SqliteDatabase(migrationSql, options) {
  const SQL = await getSqlJs();
  const db = options?.initialBytes ? new SQL.Database(options.initialBytes) : new SQL.Database();
  db.run("PRAGMA foreign_keys = ON;");
  db.exec(migrationSql);
  return new SqlJsD1Database(db, options?.onPersist);
}

// cloudflare/test/r2MemoryAdapter.ts
var import_fs = __toESM(require("fs"), 1);
var import_path = __toESM(require("path"), 1);
async function toUint8Array(value) {
  if (value === null) return new Uint8Array(0);
  if (typeof value === "string") return new TextEncoder().encode(value);
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  const reader = value.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value: chunk } = await reader.read();
    if (done) break;
    if (chunk) {
      chunks.push(chunk);
      total += chunk.byteLength;
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}
var MemoryOrDiskR2Bucket = class {
  store = /* @__PURE__ */ new Map();
  rootDir;
  constructor(options) {
    if (options?.diskDir) {
      this.rootDir = import_path.default.resolve(options.diskDir);
      import_fs.default.mkdirSync(this.rootDir, { recursive: true });
    }
  }
  safeDiskPath(key) {
    if (!this.rootDir) return null;
    const normalized = key.replace(/^\/+/, "").replace(/\.\./g, "_");
    const resolved = import_path.default.resolve(this.rootDir, normalized);
    if (!resolved.startsWith(this.rootDir)) {
      throw new Error("Path traversal rejected in R2 adapter");
    }
    return resolved;
  }
  writeToDisk(key, entry) {
    const filePath = this.safeDiskPath(key);
    if (!filePath) return;
    import_fs.default.mkdirSync(import_path.default.dirname(filePath), { recursive: true });
    import_fs.default.writeFileSync(filePath, entry.bytes);
    import_fs.default.writeFileSync(
      `${filePath}.meta.json`,
      JSON.stringify({
        etag: entry.etag,
        httpMetadata: entry.httpMetadata,
        customMetadata: entry.customMetadata,
        uploaded: entry.uploaded.toISOString()
      })
    );
  }
  readFromDisk(key) {
    const filePath = this.safeDiskPath(key);
    if (!filePath || !import_fs.default.existsSync(filePath)) return null;
    const bytes = new Uint8Array(import_fs.default.readFileSync(filePath));
    let meta = {};
    try {
      if (import_fs.default.existsSync(`${filePath}.meta.json`)) {
        meta = JSON.parse(import_fs.default.readFileSync(`${filePath}.meta.json`, "utf-8"));
      }
    } catch {
    }
    return {
      bytes,
      etag: meta.etag || `"${bytes.byteLength}"`,
      httpMetadata: meta.httpMetadata,
      customMetadata: meta.customMetadata,
      uploaded: meta.uploaded ? new Date(meta.uploaded) : /* @__PURE__ */ new Date()
    };
  }
  deleteFromDisk(key) {
    const filePath = this.safeDiskPath(key);
    if (!filePath) return;
    try {
      if (import_fs.default.existsSync(filePath)) import_fs.default.unlinkSync(filePath);
      if (import_fs.default.existsSync(`${filePath}.meta.json`)) import_fs.default.unlinkSync(`${filePath}.meta.json`);
    } catch {
    }
  }
  getEntry(key) {
    const inMem = this.store.get(key);
    if (inMem) return inMem;
    const onDisk = this.readFromDisk(key);
    if (onDisk) {
      this.store.set(key, onDisk);
      return onDisk;
    }
    return null;
  }
  async head(key) {
    const entry = this.getEntry(key);
    if (!entry) return null;
    return {
      key,
      size: entry.bytes.byteLength,
      etag: entry.etag,
      httpMetadata: entry.httpMetadata,
      customMetadata: entry.customMetadata,
      uploaded: entry.uploaded
    };
  }
  async get(key) {
    const entry = this.getEntry(key);
    if (!entry) return null;
    const copy = new Uint8Array(entry.bytes);
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(copy);
        controller.close();
      }
    });
    return {
      key,
      size: copy.byteLength,
      etag: entry.etag,
      httpMetadata: entry.httpMetadata,
      customMetadata: entry.customMetadata,
      uploaded: entry.uploaded,
      body: stream,
      async arrayBuffer() {
        return copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength);
      }
    };
  }
  async put(key, value, options) {
    const bytes = await toUint8Array(value);
    const digest = await sha256Hex(bytes);
    const entry = {
      bytes,
      etag: `"${digest.slice(0, 32)}"`,
      httpMetadata: options?.httpMetadata,
      customMetadata: options?.customMetadata,
      uploaded: /* @__PURE__ */ new Date()
    };
    this.store.set(key, entry);
    this.writeToDisk(key, entry);
    return {
      key,
      size: bytes.byteLength,
      etag: entry.etag,
      httpMetadata: entry.httpMetadata,
      customMetadata: entry.customMetadata,
      uploaded: entry.uploaded
    };
  }
  async delete(keys) {
    const arr = Array.isArray(keys) ? keys : [keys];
    for (const k of arr) {
      this.store.delete(k);
      this.deleteFromDisk(k);
    }
  }
  async list(options) {
    const prefix = options?.prefix || "";
    const limit = Math.max(1, Math.min(1e3, Number(options?.limit || 1e3)));
    const objects = [];
    for (const [key, entry] of this.store.entries()) {
      if (prefix && !key.startsWith(prefix)) continue;
      objects.push({
        key,
        size: entry.bytes.byteLength,
        etag: entry.etag,
        httpMetadata: entry.httpMetadata,
        customMetadata: entry.customMetadata,
        uploaded: entry.uploaded
      });
      if (objects.length >= limit) break;
    }
    return {
      objects,
      truncated: false
    };
  }
  // Test helper: inspect raw stored keys count
  listRawKeys() {
    return Array.from(this.store.keys());
  }
};

// server.ts
import_dotenv.default.config();
var app = (0, import_express.default)();
var PORT = Number(process.env.PORT) || 3e3;
var DATA_DIR = import_path2.default.join(process.cwd(), ".data");
var D1_SQLITE_FILE = import_path2.default.join(DATA_DIR, "classy_d1_dev.sqlite");
var R2_DISK_DIR = import_path2.default.join(DATA_DIR, "r2_dev_bucket");
var devD1Promise = null;
var devR2Bucket = null;
async function getDevD1() {
  if (!devD1Promise) {
    devD1Promise = (async () => {
      import_fs2.default.mkdirSync(DATA_DIR, { recursive: true });
      const migrationPath = import_path2.default.join(
        process.cwd(),
        "cloudflare",
        "migrations",
        "0001_clean_schema.sql"
      );
      const migrationSql = import_fs2.default.readFileSync(migrationPath, "utf-8");
      const initialBytes = import_fs2.default.existsSync(D1_SQLITE_FILE) ? new Uint8Array(import_fs2.default.readFileSync(D1_SQLITE_FILE)) : void 0;
      return createD1SqliteDatabase(migrationSql, {
        initialBytes,
        onPersist: (bytes) => {
          try {
            import_fs2.default.mkdirSync(DATA_DIR, { recursive: true });
            import_fs2.default.writeFileSync(D1_SQLITE_FILE, bytes);
          } catch {
          }
        }
      });
    })();
  }
  return devD1Promise;
}
function getDevR2() {
  if (!devR2Bucket) {
    devR2Bucket = new MemoryOrDiskR2Bucket({ diskDir: R2_DISK_DIR });
  }
  return devR2Bucket;
}
function buildDevWorkerEnv(db) {
  return {
    DB: db,
    // Workers AI is not available in the local dev server; the assistant routes
    // report it as unavailable instead of crashing.
    AI: {
      run: async () => {
        throw new Error("Workers AI binding is not available in the local dev server");
      }
    },
    BUCKET: getDevR2(),
    APP_VERSION: "2.2.0",
    BACKUP_SCHEMA_VERSION: "1.0",
    GOOGLE_DRIVE_FOLDER_NAME: process.env.GOOGLE_DRIVE_FOLDER_NAME || "Classy Backups",
    DEFAULT_BACKUP_RETENTION: process.env.DEFAULT_BACKUP_RETENTION || "30",
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || "https://localhost,capacitor://localhost,http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000",
    JWT_HMAC_SECRET: process.env.JWT_HMAC_SECRET || "",
    DRIVE_TOKEN_ENCRYPTION_KEY: process.env.DRIVE_TOKEN_ENCRYPTION_KEY || "",
    BACKUP_KEK_MASTER_SECRET: process.env.BACKUP_KEK_MASTER_SECRET || "",
    GOOGLE_OAUTH_CLIENT_ID: process.env.GOOGLE_OAUTH_CLIENT_ID || "",
    GOOGLE_OAUTH_CLIENT_SECRET: process.env.GOOGLE_OAUTH_CLIENT_SECRET || "",
    GOOGLE_OAUTH_REDIRECT_URI: process.env.GOOGLE_OAUTH_REDIRECT_URI || "",
    GEMINI_API_KEY: process.env.GEMINI_API_KEY || ""
  };
}
app.use(
  (0, import_cors.default)({
    origin: true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "HEAD", "PATCH"],
    allowedHeaders: [
      "Origin",
      "X-Requested-With",
      "Content-Type",
      "Accept",
      "Authorization",
      "x-auth-token",
      "x-drive-access-token",
      "Cache-Control",
      "Pragma",
      "Expires"
    ]
  })
);
app.options("*", (0, import_cors.default)());
app.use("/api/files/uploads", import_express.default.raw({ type: "*/*", limit: "25mb" }));
app.use(
  import_express.default.json({
    limit: "50mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    }
  })
);
app.use(
  import_express.default.urlencoded({
    extended: true,
    limit: "50mb",
    verify: (req, _res, buf) => {
      if (!req.rawBody) req.rawBody = buf;
    }
  })
);
var AI_MODELS_CASCADE = ["gemini-3.8-flash", "gemini-3.7-flash"];
var aiClient = null;
function getGenAI() {
  if (!aiClient && process.env.GEMINI_API_KEY) {
    aiClient = new import_genai.GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return aiClient;
}
async function safeGenerateContent(ai, params) {
  for (const model of AI_MODELS_CASCADE) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.contents,
        config: params.config
      });
      if (response && response.text) return response.text;
    } catch {
      continue;
    }
  }
  return null;
}
app.post("/api/ai/lesson-plan", async (req, res) => {
  const { topic, subject, gradeLevel, duration = "45 mins", objectives } = req.body || {};
  const ai = getGenAI();
  const fallbackPlan = `# \u062E\u0637\u0629 \u062F\u0631\u0633: ${topic || "\u0627\u0644\u0645\u0641\u0627\u0647\u064A\u0645 \u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629"}
**\u0627\u0644\u0645\u0627\u062F\u0629:** ${subject || "\u0639\u0627\u0645"} | **\u0627\u0644\u0635\u0641:** ${gradeLevel || "\u0627\u0644\u0645\u0631\u062D\u0644\u0629 \u0627\u0644\u062F\u0631\u0627\u0633\u064A\u0629"} | **\u0627\u0644\u0645\u062F\u0629:** ${duration}

## \u{1F3AF} \u0627\u0644\u0623\u0647\u062F\u0627\u0641 \u0627\u0644\u062A\u0639\u0644\u064A\u0645\u064A\u0629
- \u0641\u0647\u0645 \u0627\u0644\u0637\u0627\u0644\u0628 \u0644\u0644\u0645\u0641\u0627\u0647\u064A\u0645 \u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629 \u0644\u0640 ${topic || "\u0645\u0648\u0636\u0648\u0639 \u0627\u0644\u062F\u0631\u0633"}.
- \u062A\u0637\u0628\u064A\u0642 3 \u0623\u0645\u062B\u0644\u0629 \u0639\u0645\u0644\u064A\u0629 \u0648\u062A\u0645\u0627\u0631\u064A\u0646 \u062A\u0641\u0627\u0639\u0644\u064A\u0629.
- \u062A\u0642\u064A\u064A\u0645 \u0627\u0633\u062A\u064A\u0639\u0627\u0628 \u0627\u0644\u0637\u0644\u0627\u0628 \u0648\u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u0623\u062F\u0627\u0621.`;
  if (!ai) return res.json({ plan: fallbackPlan });
  try {
    const prompt = `You are a master educator. Create a detailed, highly practical lesson plan in Arabic.
Subject: ${subject}
Grade Level: ${gradeLevel}
Topic: ${topic}
Duration: ${duration}
Goals: ${objectives || "Interactive activity"}`;
    const text = await safeGenerateContent(ai, { contents: prompt });
    return res.json({ plan: text || fallbackPlan });
  } catch {
    return res.json({ plan: fallbackPlan });
  }
});
app.post("/api/ai/parent-message", async (req, res) => {
  const { studentName, parentName, reason, tone = "professional & warm", details, teacherName = "\u0627\u0644\u0645\u0639\u0644\u0645" } = req.body || {};
  const ai = getGenAI();
  const fallbackSubject = `\u062A\u0642\u0631\u064A\u0631 \u0645\u062A\u0627\u0628\u0639\u0629 \u0628\u062E\u0635\u0648\u0635 \u0627\u0644\u0637\u0627\u0644\u0628/\u0629 ${studentName || "\u0627\u0644\u0645\u062D\u062A\u0631\u0645/\u0629"}`;
  const fallbackBody = `\u0627\u0644\u0633\u0644\u0627\u0645 \u0639\u0644\u064A\u0643\u0645 \u0648\u0631\u062D\u0645\u0629 \u0627\u0644\u0644\u0647 \u0648\u0628\u0631\u0643\u0627\u062A\u0647 \u0648\u0644\u064A \u0623\u0645\u0631 \u0627\u0644\u0637\u0627\u0644\u0628/\u0629 ${studentName || "\u0627\u0644\u0645\u062D\u062A\u0631\u0645/\u0629"}\u060C

\u0646\u0648\u062F \u0625\u062D\u0627\u0637\u062A\u0643\u0645 \u0639\u0644\u0645\u0627\u064B \u0628\u0645\u062A\u0627\u0628\u0639\u0629 \u0623\u062F\u0627\u0621 \u0627\u0644\u0637\u0627\u0644\u0628/\u0629 \u0641\u064A \u0627\u0644\u062D\u0635\u0635 \u0627\u0644\u062F\u0631\u0627\u0633\u064A\u0629.
${details ? `\u0645\u0644\u0627\u062D\u0638\u0627\u062A: ${details}
` : ""}
\u0645\u0639 \u0623\u0637\u064A\u0628 \u0627\u0644\u062A\u062D\u064A\u0627\u062A\u060C
${teacherName}`;
  if (!ai) return res.json({ subject: fallbackSubject, message: fallbackBody });
  try {
    const prompt = `Draft parent message JSON {"subject": string, "message": string} in Arabic.
Teacher: ${teacherName}
Student: ${studentName}
Parent: ${parentName || "\u0648\u0644\u064A \u0627\u0644\u0623\u0645\u0631"}
Reason: ${reason}
Tone: ${tone}
Details: ${details || ""}`;
    const text = await safeGenerateContent(ai, {
      contents: prompt,
      config: { responseMimeType: "application/json" }
    });
    if (text) {
      try {
        return res.json(JSON.parse(text));
      } catch {
      }
    }
    return res.json({ subject: fallbackSubject, message: text || fallbackBody });
  } catch {
    return res.json({ subject: fallbackSubject, message: fallbackBody });
  }
});
async function handleQuizRequest(req, res) {
  const { topic, subject, gradeLevel, questionCount = 4, difficulty = "Medium" } = req.body || {};
  const ai = getGenAI();
  const fallbackQuestions = [
    {
      id: "q1",
      question: `\u0645\u0627 \u0647\u0648 \u0627\u0644\u0645\u0641\u0647\u0648\u0645 \u0627\u0644\u0623\u0633\u0627\u0633\u064A \u0627\u0644\u0645\u0631\u062A\u0628\u0637 \u0628\u0640 (${topic || "\u0647\u0630\u0627 \u0627\u0644\u0645\u0648\u0636\u0648\u0639"})\u061F`,
      options: ["\u0645\u0641\u0647\u0648\u0645 \u0631\u0626\u064A\u0633\u064A \u0645\u062D\u0648\u0631\u064A", "\u0639\u0627\u0645\u0644 \u062B\u0627\u0646\u0648\u064A \u063A\u064A\u0631 \u0645\u0628\u0627\u0634\u0631", "\u062D\u0627\u0644\u0629 \u0634\u0627\u0630\u0629 \u0645\u0624\u0642\u062A\u0629", "\u0645\u0639\u0644\u0648\u0645\u0629 \u063A\u064A\u0631 \u0645\u0631\u062A\u0628\u0637\u0629"],
      correctAnswer: "\u0645\u0641\u0647\u0648\u0645 \u0631\u0626\u064A\u0633\u064A \u0645\u062D\u0648\u0631\u064A",
      explanation: "\u0647\u0630\u0627 \u0647\u0648 \u0627\u0644\u0623\u0633\u0627\u0633 \u0627\u0644\u0630\u064A \u064A\u0646\u0628\u0646\u064A \u0639\u0644\u064A\u0647 \u0627\u0644\u062F\u0631\u0633."
    }
  ];
  if (!ai) return res.json({ questions: fallbackQuestions });
  try {
    const prompt = `Generate a ${questionCount}-question multiple-choice quiz JSON array in Arabic on Subject: ${subject}, Grade: ${gradeLevel}, Topic: ${topic}, Difficulty: ${difficulty}.`;
    const text = await safeGenerateContent(ai, {
      contents: prompt,
      config: { responseMimeType: "application/json" }
    });
    if (text) {
      try {
        const parsed = JSON.parse(text);
        return res.json({ questions: Array.isArray(parsed) ? parsed : parsed.questions || fallbackQuestions });
      } catch {
      }
    }
    return res.json({ questions: fallbackQuestions });
  } catch {
    return res.json({ questions: fallbackQuestions });
  }
}
app.post("/api/ai/quiz-generator", handleQuizRequest);
app.post("/api/ai/quiz", handleQuizRequest);
app.post("/api/ai/attendance-insights", async (req, res) => {
  const { attendanceSummary = [], teacherSubject = "\u0639\u0627\u0645", teacherName = "\u0627\u0644\u0645\u0639\u0644\u0645" } = req.body || {};
  const ai = getGenAI();
  const fallback = {
    overallHealthScore: 95,
    headline: "\u0627\u0633\u062A\u0642\u0631\u0627\u0631 \u0639\u0627\u0645 \u0641\u064A \u062D\u0636\u0648\u0631 \u0627\u0644\u0637\u0644\u0627\u0628",
    summary: "\u064A\u0648\u0635\u0649 \u0628\u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u0637\u0644\u0627\u0628 \u0627\u0644\u0645\u062A\u063A\u064A\u0628\u064A\u0646 \u0644\u0644\u062D\u0641\u0627\u0638 \u0639\u0644\u0649 \u0627\u0633\u062A\u0645\u0631\u0627\u0631\u064A\u0629 \u0627\u0644\u062A\u062D\u0635\u064A\u0644 \u0627\u0644\u0623\u0643\u0627\u062F\u064A\u0645\u064A.",
    attentionNeededStudents: [],
    positiveNotes: "\u0645\u0639\u0638\u0645 \u0627\u0644\u0637\u0644\u0627\u0628 \u064A\u062D\u0627\u0641\u0638\u0648\u0646 \u0639\u0644\u0649 \u062D\u0636\u0648\u0631 \u0645\u0646\u062A\u0638\u0645.",
    generatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (!ai || attendanceSummary.length === 0) return res.json(fallback);
  try {
    const prompt = `Analyze attendance JSON in Arabic for ${teacherName} (${teacherSubject}): ${JSON.stringify(
      attendanceSummary.slice(0, 30)
    )}`;
    const text = await safeGenerateContent(ai, {
      contents: prompt,
      config: { responseMimeType: "application/json" }
    });
    if (text) {
      try {
        return res.json(JSON.parse(text));
      } catch {
      }
    }
    return res.json(fallback);
  } catch {
    return res.json(fallback);
  }
});
async function handleStudentRemarkRequest(req, res) {
  const { studentName, subject, gradeAverage, attendanceRate } = req.body || {};
  const ai = getGenAI();
  const fallbackRemark = {
    remark: `${studentName || "\u0627\u0644\u0637\u0627\u0644\u0628"} \u0623\u0638\u0647\u0631 \u0627\u0644\u062A\u0632\u0627\u0645\u0627\u064B \u0648\u0627\u062C\u062A\u0647\u0627\u062F\u0627\u064B \u0645\u0644\u062D\u0648\u0638\u0627\u064B \u0641\u064A \u0645\u0627\u062F\u0629 ${subject || "\u0627\u0644\u062F\u0631\u0627\u0633\u064A\u0629"}. \u0628\u0645\u0639\u062F\u0644 ${gradeAverage || "88%"} \u0648\u062D\u0636\u0648\u0631 ${attendanceRate || "95%"}.`,
    actionPlan: ["\u0627\u0644\u0645\u0634\u0627\u0631\u0643\u0629 \u0627\u0644\u0645\u0633\u062A\u0645\u0631\u0629 \u0641\u064A \u0627\u0644\u0623\u0646\u0634\u0637\u0629", "\u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0623\u0633\u0628\u0648\u0639\u064A\u0629 \u0644\u0644\u0645\u0641\u0627\u0647\u064A\u0645"]
  };
  if (!ai) return res.json(fallbackRemark);
  try {
    const prompt = `Generate Arabic report card JSON {"remark": string, "actionPlan": string[]} for Student: ${studentName}, Subject: ${subject}, Grade: ${gradeAverage}, Attendance: ${attendanceRate}`;
    const text = await safeGenerateContent(ai, {
      contents: prompt,
      config: { responseMimeType: "application/json" }
    });
    if (text) {
      try {
        return res.json(JSON.parse(text));
      } catch {
      }
    }
    return res.json(fallbackRemark);
  } catch {
    return res.json(fallbackRemark);
  }
}
app.post("/api/ai/student-remark", handleStudentRemarkRequest);
app.post("/api/ai/report", handleStudentRemarkRequest);
async function handleCopilotRequest(req, res) {
  const { prompt, context } = req.body || {};
  const ai = getGenAI();
  const fallbackResponse = {
    response: "1. \u062A\u0642\u0633\u064A\u0645 \u0627\u0644\u0623\u0646\u0634\u0637\u0629 \u0625\u0644\u0649 \u0645\u0631\u0627\u062D\u0644 \u0648\u0627\u0636\u062D\u0629.\n2. \u062A\u0634\u062C\u064A\u0639 \u0627\u0644\u0645\u0634\u0627\u0631\u0643\u0629 \u0627\u0644\u062A\u0641\u0627\u0639\u0644\u064A\u0629.\n3. \u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u0648\u0627\u062C\u0628\u0627\u062A \u0628\u0634\u0643\u0644 \u0645\u0633\u062A\u0645\u0631."
  };
  if (!ai) return res.json(fallbackResponse);
  try {
    const text = await safeGenerateContent(ai, {
      contents: `${context ? `Context: ${context}
` : ""}Question: ${prompt}`,
      config: { systemInstruction: "You are an expert K-12 educator assisting a teacher in Arabic." }
    });
    return res.json({ response: text || fallbackResponse.response });
  } catch {
    return res.json(fallbackResponse);
  }
}
app.post("/api/ai/copilot", handleCopilotRequest);
app.post("/api/ai/homework-help", handleCopilotRequest);
app.all("/api/*", async (req, res, next) => {
  try {
    const db = await getDevD1();
    const env = buildDevWorkerEnv(db);
    const protocol = req.protocol || "http";
    const host = req.get("host") || `127.0.0.1:${PORT}`;
    const targetUrl = `${protocol}://${host}${req.originalUrl}`;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === void 0) continue;
      if (Array.isArray(v)) headers.set(k, v.join(", "));
      else headers.set(k, String(v));
    }
    const method = req.method.toUpperCase();
    let body = void 0;
    if (method !== "GET" && method !== "HEAD") {
      if (Buffer.isBuffer(req.body)) {
        body = new Uint8Array(req.body);
      } else if (req.rawBody && Buffer.isBuffer(req.rawBody)) {
        body = new Uint8Array(req.rawBody);
      } else if (req.body && typeof req.body === "object" && Object.keys(req.body).length > 0) {
        body = JSON.stringify(req.body);
      }
    }
    const workerReq = new Request(targetUrl, {
      method,
      headers,
      body
    });
    const workerRes = await handleWorkerRequest(workerReq, env);
    res.status(workerRes.status);
    workerRes.headers.forEach((val, key) => {
      if (key.toLowerCase() === "transfer-encoding") return;
      res.setHeader(key, val);
    });
    const buf = Buffer.from(await workerRes.arrayBuffer());
    return res.send(buf);
  } catch (err) {
    return next(err);
  }
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path2.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(import_path2.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Classy dev server (Worker D1 + R2 + Vite) running on http://0.0.0.0:${PORT}`);
  });
}
if (process.env.CLASSY_DISABLE_AUTO_LISTEN !== "1") {
  startServer();
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  app,
  startServer
});
//# sourceMappingURL=server.cjs.map
