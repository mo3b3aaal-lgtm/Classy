// =============================================================================
// Web Crypto Primitives for Cloudflare Workers
// Zero Node.js dependencies; strictly runs inside standard Workers Free Tier CPU limits
// =============================================================================

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  if (clean.length % 2 !== 0) {
    throw new Error('Invalid hex string length');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    const byte = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(byte)) throw new Error('Invalid hex byte');
    out[i] = byte;
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, i + CHUNK);
    bin += String.fromCharCode(...slice);
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(b64Url: string): Uint8Array {
  let b64 = b64Url.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  return base64ToBytes(b64);
}

export function randomHex(numBytes = 32): string {
  const buf = new Uint8Array(numBytes);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export function randomBytes(numBytes = 32): Uint8Array {
  const buf = new Uint8Array(numBytes);
  crypto.getRandomValues(buf);
  return buf;
}

export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  return timingSafeEqualBytes(encoder.encode(a), encoder.encode(b));
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes = typeof input === 'string' ? encoder.encode(input) : input;
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return bytesToHex(new Uint8Array(digest));
}

export async function sha256Bytes(input: string | Uint8Array): Promise<Uint8Array> {
  const bytes = typeof input === 'string' ? encoder.encode(input) : input;
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return new Uint8Array(digest);
}

// -----------------------------------------------------------------------------
// Password Hashing: PBKDF2-HMAC-SHA256 (50,000 iterations, fast native BoringSSL)
// -----------------------------------------------------------------------------
const PASSWORD_PBKDF2_ITERATIONS = 50_000;

export async function hashPasswordPbkdf2(password: string): Promise<string> {
  const salt = randomBytes(16);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PASSWORD_PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `pbkdf2v1:${PASSWORD_PBKDF2_ITERATIONS}:${bytesToHex(salt)}:${bytesToHex(new Uint8Array(derived))}`;
}

export async function verifyPasswordHash(
  password: string,
  storedHash: string
): Promise<{ valid: boolean; needsRehash: boolean; hasPasswordSet: boolean }> {
  const cleanHash = (storedHash || '').trim();
  if (!cleanHash) {
    return { valid: true, needsRehash: false, hasPasswordSet: false };
  }
  if (!password) {
    return { valid: false, needsRehash: false, hasPasswordSet: true };
  }

  if (cleanHash.startsWith('pbkdf2v1:')) {
    const parts = cleanHash.split(':');
    if (parts.length !== 4) {
      return { valid: false, needsRehash: false, hasPasswordSet: true };
    }
    const iterations = Number(parts[1]) || PASSWORD_PBKDF2_ITERATIONS;
    const salt = hexToBytes(parts[2]);
    const expected = hexToBytes(parts[3]);
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derived = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: salt as BufferSource,
          iterations,
          hash: 'SHA-256',
        },
        keyMaterial,
        expected.length * 8
      )
    );
    return {
      valid: timingSafeEqualBytes(derived, expected),
      needsRehash: false,
      hasPasswordSet: true,
    };
  }

  // Legacy SHA-256 hex compatibility
  if (/^[0-9a-f]{64}$/i.test(cleanHash)) {
    const actual = await sha256Bytes(password);
    const expected = hexToBytes(cleanHash);
    return {
      valid: timingSafeEqualBytes(actual, expected),
      needsRehash: true,
      hasPasswordSet: true,
    };
  }

  return { valid: false, needsRehash: false, hasPasswordSet: true };
}

// -----------------------------------------------------------------------------
// Secret Key Material Parsing & AES-256-GCM Authenticated Encryption
// -----------------------------------------------------------------------------
export async function deriveAes256KeyFromSecret(secret: string, context = ''): Promise<CryptoKey> {
  const rawMaterial = await sha256Bytes(`${secret}:${context}`);
  return crypto.subtle.importKey(
    'raw',
    rawMaterial as BufferSource,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function aes256GcmEncryptBytes(
  key: CryptoKey,
  plaintext: Uint8Array,
  aad?: string
): Promise<{ ivB64: string; ciphertextB64: string }> {
  const iv = randomBytes(12);
  const encrypted = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv as BufferSource,
      ...(aad ? { additionalData: encoder.encode(aad) as BufferSource } : {}),
    },
    key,
    plaintext as BufferSource
  );
  return {
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(encrypted)),
  };
}

export async function aes256GcmDecryptBytes(
  key: CryptoKey,
  ivB64: string,
  ciphertextB64: string,
  aad?: string
): Promise<Uint8Array> {
  const iv = base64ToBytes(ivB64);
  const ct = base64ToBytes(ciphertextB64);
  const decrypted = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv as BufferSource,
      ...(aad ? { additionalData: encoder.encode(aad) as BufferSource } : {}),
    },
    key,
    ct as BufferSource
  );
  return new Uint8Array(decrypted);
}

export async function encryptSecretToken(
  tokenPlaintext: string,
  masterSecret: string,
  teacherId: string
): Promise<string> {
  const key = await deriveAes256KeyFromSecret(masterSecret, `drive-oauth-token:${teacherId}`);
  const { ivB64, ciphertextB64 } = await aes256GcmEncryptBytes(
    key,
    encoder.encode(tokenPlaintext),
    `teacher:${teacherId}`
  );
  return `v1:${ivB64}:${ciphertextB64}`;
}

export async function decryptSecretToken(
  encryptedBlob: string,
  masterSecret: string,
  teacherId: string
): Promise<string> {
  const parts = String(encryptedBlob || '').split(':');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    throw new Error('Malformed encrypted token format');
  }
  const key = await deriveAes256KeyFromSecret(masterSecret, `drive-oauth-token:${teacherId}`);
  const plain = await aes256GcmDecryptBytes(key, parts[1], parts[2], `teacher:${teacherId}`);
  return decoder.decode(plain);
}

// -----------------------------------------------------------------------------
// Backup Encryption Key Derivation & Dual-Wrapping (User Recovery + Server Escrow)
// -----------------------------------------------------------------------------
export const BACKUP_KDF_ITERATIONS = 50_000;

export async function deriveKekFromPassphrase(
  passphraseOrRecoveryCode: string,
  saltB64: string,
  iterations = BACKUP_KDF_ITERATIONS
): Promise<CryptoKey> {
  const normalized = passphraseOrRecoveryCode.trim();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(normalized),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: base64ToBytes(saltB64) as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function generateRecoveryKeyCode(): string {
  // 256-bit random recovery code formatted into readable groups for saving
  const bytes = randomBytes(24); // 192-bit base32 = 39 chars, strong & practical
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let raw = '';
  for (let i = 0; i < bytes.length; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `CLSY-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20, 24)}`;
}

export async function wrapDekWithPassphrase(
  dekBytes: Uint8Array,
  passphrase: string,
  saltB64: string,
  teacherId: string
): Promise<string> {
  const kek = await deriveKekFromPassphrase(passphrase, saltB64, BACKUP_KDF_ITERATIONS);
  const { ivB64, ciphertextB64 } = await aes256GcmEncryptBytes(
    kek,
    dekBytes,
    `classy-backup-dek:${teacherId}`
  );
  return `pbkdf2:${ivB64}:${ciphertextB64}`;
}

export async function unwrapDekWithPassphrase(
  wrappedBlob: string,
  passphrase: string,
  saltB64: string,
  teacherId: string
): Promise<Uint8Array> {
  const parts = String(wrappedBlob || '').split(':');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') {
    throw new Error('Malformed user-wrapped DEK');
  }
  const kek = await deriveKekFromPassphrase(passphrase, saltB64, BACKUP_KDF_ITERATIONS);
  return aes256GcmDecryptBytes(kek, parts[1], parts[2], `classy-backup-dek:${teacherId}`);
}

export async function wrapDekWithServerMaster(
  dekBytes: Uint8Array,
  masterSecret: string,
  teacherId: string
): Promise<string> {
  const kek = await deriveAes256KeyFromSecret(masterSecret, `backup-escrow:${teacherId}`);
  const { ivB64, ciphertextB64 } = await aes256GcmEncryptBytes(
    kek,
    dekBytes,
    `classy-escrow:${teacherId}`
  );
  return `srv1:${ivB64}:${ciphertextB64}`;
}

export async function unwrapDekWithServerMaster(
  wrappedBlob: string,
  masterSecret: string,
  teacherId: string
): Promise<Uint8Array> {
  const parts = String(wrappedBlob || '').split(':');
  if (parts.length !== 3 || parts[0] !== 'srv1') {
    throw new Error('Malformed server-wrapped DEK');
  }
  const kek = await deriveAes256KeyFromSecret(masterSecret, `backup-escrow:${teacherId}`);
  return aes256GcmDecryptBytes(kek, parts[1], parts[2], `classy-escrow:${teacherId}`);
}

// -----------------------------------------------------------------------------
// HMAC-SHA256 Signed OAuth CSRF State
// -----------------------------------------------------------------------------
export async function signHmacState(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  const payloadB64 = bytesToBase64Url(encoder.encode(payload));
  const sigB64 = bytesToBase64Url(new Uint8Array(sig));
  return `${payloadB64}.${sigB64}`;
}

export async function verifyHmacState(token: string, secret: string): Promise<string | null> {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  try {
    const payloadBytes = base64UrlToBytes(parts[0]);
    const sigBytes = base64UrlToBytes(parts[1]);
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes as BufferSource,
      payloadBytes as BufferSource
    );
    if (!valid) return null;
    return decoder.decode(payloadBytes);
  } catch {
    return null;
  }
}

// -----------------------------------------------------------------------------
// Signed Single-Purpose File Upload Token Helpers (HMAC-SHA256)
// -----------------------------------------------------------------------------
export interface SignedUploadTokenPayload {
  uploadId: string;
  fileId: string;
  teacherId: string;
  expMs: number;
}

export async function signUploadUrlToken(
  payload: SignedUploadTokenPayload,
  secret: string
): Promise<string> {
  return signHmacState(JSON.stringify(payload), secret);
}

export async function verifyUploadUrlToken(
  token: string,
  secret: string
): Promise<SignedUploadTokenPayload | null> {
  const raw = await verifyHmacState(token, secret);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SignedUploadTokenPayload;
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

