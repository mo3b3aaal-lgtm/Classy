// =============================================================================
// Classy Cloudflare R2 Binary File Storage Lifecycle Engine
// Lifecycle: PENDING_UPLOAD -> UPLOADED -> VERIFIED -> ACTIVE -> PENDING_DELETE -> DELETED
// =============================================================================

import {
  D1Database,
  Env,
  FileCategory,
  FileDomainError,
  FileLifecycleStatus,
  StorageUnavailableError,
  SyncFileRecord,
} from './types';
import {
  randomHex,
  sha256Hex,
  signUploadUrlToken,
  verifyUploadUrlToken,
} from './crypto';
import { getOrInitSyncMeta } from './syncEngine';

const UPLOAD_URL_TTL_MS = 15 * 60 * 1000; // 15 minutes
const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024; // 20 MB

const MIME_TO_EXTENSIONS: Record<string, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'application/pdf': ['pdf'],
  'text/plain': ['txt'],
};

const PROFILE_PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VALID_CATEGORIES = new Set<FileCategory>([
  'student_profile_photo',
  'student_attachment',
  'homework_attachment',
  'general',
]);

interface FileDbRow {
  id: string;
  teacher_id: string;
  entity_type: string;
  entity_id: string;
  category: FileCategory;
  original_file_name: string;
  content_type: string;
  byte_size: number;
  sha256: string | null;
  r2_key: string;
  status: FileLifecycleStatus;
  replaced_by_file_id: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  verified_at: string | null;
  deleted_at: string | null;
}

interface UploadSessionRow {
  upload_id: string;
  file_id: string;
  teacher_id: string;
  r2_key: string;
  content_type: string;
  max_bytes: number;
  expected_sha256: string | null;
  status: 'PENDING_UPLOAD' | 'UPLOADED' | 'COMPLETED' | 'EXPIRED' | 'ABORTED';
  expires_at: string;
  created_at: string;
  completed_at: string | null;
}

function getBucket(env: Env) {
  if (!env.BUCKET) {
    throw new StorageUnavailableError(
      'تخزين الملفات السحابي (Cloudflare R2) غير مهيأ حالياً؛ مطلوب ربط حاوية R2 (BUCKET) قبل الاستخدام.'
    );
  }
  return env.BUCKET;
}

export function getR2ConfigStatus(env: Env): {
  configured: boolean;
  bucketBound: boolean;
  signingConfigured: boolean;
  missingConfig: string[];
} {
  const bucketBound = Boolean(env.BUCKET);
  const signingConfigured = Boolean((env.JWT_HMAC_SECRET || '').trim());
  const missingConfig: string[] = [];
  if (!bucketBound) missingConfig.push('BUCKET');
  if (!signingConfigured) missingConfig.push('JWT_HMAC_SECRET');
  return {
    configured: bucketBound && signingConfigured,
    bucketBound,
    signingConfigured,
    missingConfig,
  };
}

function getUploadHmacSecret(env: Env): string {
  const s = (env.JWT_HMAC_SECRET || '').trim();
  if (!s) {
    throw new FileDomainError(
      'خدمة رفع الملفات إلى Cloudflare R2 تتطلب إعداد JWT_HMAC_SECRET على الخادم قبل الاستخدام.',
      503,
      'R2_CONFIG_REQUIRED'
    );
  }
  return s;
}

function sanitizeFileName(rawName: string): { safeName: string; ext: string } {
  const baseOnly = String(rawName || 'file.bin')
    .replace(/\\/g, '/')
    .split('/')
    .pop() || 'file.bin';
  const cleaned = baseOnly.replace(/[^a-zA-Z0-9._\-\u0600-\u06FF]/g, '_').slice(0, 120) || 'file.bin';
  const dotIdx = cleaned.lastIndexOf('.');
  const ext = dotIdx >= 0 ? cleaned.slice(dotIdx + 1).toLowerCase() : '';
  return { safeName: cleaned, ext };
}

function serializeFileRecord(row: FileDbRow): SyncFileRecord {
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
    downloadUrl: `/api/files/${encodeURIComponent(row.id)}/download`,
  };
}

export async function probeR2Health(env: Env): Promise<{
  connected: boolean;
  configured: boolean;
  latencyMs: number;
  errorCode?: string;
}> {
  const start = Date.now();
  const cfg = getR2ConfigStatus(env);
  if (!env.BUCKET) {
    return {
      connected: false,
      configured: false,
      latencyMs: Date.now() - start,
      errorCode: 'R2_BINDING_MISSING',
    };
  }
  try {
    await env.BUCKET.head('__classy_health_probe__');
    return {
      connected: true,
      configured: cfg.configured,
      latencyMs: Date.now() - start,
      ...(cfg.signingConfigured ? {} : { errorCode: 'R2_SIGNING_SECRET_MISSING' }),
    };
  } catch (err: any) {
    return {
      connected: false,
      configured: false,
      latencyMs: Date.now() - start,
      errorCode: String(err?.message || 'R2_PROBE_FAILED').slice(0, 80),
    };
  }
}

// -----------------------------------------------------------------------------
// 1. Initialize Signed Upload Session
// -----------------------------------------------------------------------------
export async function initFileUpload(
  env: Env,
  db: D1Database,
  teacherId: string,
  params: {
    entityType?: string;
    entityId?: string;
    category?: string;
    fileName?: string;
    contentType?: string;
    byteSize?: number;
    sha256?: string;
  },
  requestOrigin: string
) {
  getBucket(env);

  const category = (params.category || 'general') as FileCategory;
  if (!VALID_CATEGORIES.has(category)) {
    throw new FileDomainError(`Invalid file category: ${category}`, 400, 'INVALID_FILE_CATEGORY');
  }

  const contentType = String(params.contentType || '').split(';')[0].trim().toLowerCase();
  const allowedExts = MIME_TO_EXTENSIONS[contentType];
  if (!allowedExts) {
    throw new FileDomainError(
      `نوع الملف غير مدعوم (${contentType || 'unknown'}). الأنواع المسموحة: JPG, PNG, WebP, PDF, TXT.`,
      415,
      'UNSUPPORTED_MIME_TYPE'
    );
  }
  if (category === 'student_profile_photo' && !PROFILE_PHOTO_MIMES.has(contentType)) {
    throw new FileDomainError(
      'صورة الملف الشخصي يجب أن تكون JPEG أو PNG أو WebP فقط.',
      415,
      'INVALID_PROFILE_PHOTO_TYPE'
    );
  }

  const { safeName, ext } = sanitizeFileName(params.fileName || `upload.${allowedExts[0]}`);
  if (!ext || !allowedExts.includes(ext)) {
    throw new FileDomainError(
      `امتداد الملف (.${ext || 'none'}) لا يطابق نوع المحتوى (${contentType}).`,
      400,
      'MIME_EXTENSION_MISMATCH'
    );
  }

  const maxAllowed =
    category === 'student_profile_photo' ? PROFILE_PHOTO_MAX_BYTES : ATTACHMENT_MAX_BYTES;
  const declaredBytes = Number(params.byteSize || 0);
  if (!Number.isFinite(declaredBytes) || declaredBytes <= 0) {
    throw new FileDomainError('حجم الملف يجب أن يكون أكبر من 0 بايت.', 400, 'INVALID_FILE_SIZE');
  }
  if (declaredBytes > maxAllowed) {
    throw new FileDomainError(
      `حجم الملف يتجاوز الحد الأقصى المسموح (${Math.round(maxAllowed / (1024 * 1024))} MB).`,
      413,
      'FILE_TOO_LARGE'
    );
  }

  const entityType = String(params.entityType || 'teacher').trim() || 'teacher';
  const entityId = String(params.entityId || teacherId).trim() || teacherId;
  if (entityType.includes('..') || entityId.includes('..')) {
    throw new FileDomainError('Invalid entity identifier', 400, 'INVALID_ENTITY_ID');
  }

  // Verify entity ownership in D1 when referencing a student record
  if (entityType === 'student') {
    const ownedStudent = await db
      .prepare('SELECT id FROM students WHERE teacher_id = ? AND id = ? AND deleted = 0 LIMIT 1')
      .bind(teacherId, entityId)
      .first<{ id: string }>();
    if (!ownedStudent) {
      throw new FileDomainError(
        'الطالب المحدد غير موجود أو لا ينتمي إلى حسابك.',
        404,
        'ENTITY_NOT_FOUND'
      );
    }
  }

  const fileId = `file_${Date.now()}_${randomHex(6)}`;
  const uploadId = `upl_${Date.now()}_${randomHex(8)}`;
  const safeTeacherSeg = teacherId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const r2Key = `teachers/${safeTeacherSeg}/${category}/${fileId}.${ext}`;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresMs = nowMs + UPLOAD_URL_TTL_MS;
  const expiresAt = new Date(expiresMs).toISOString();
  const expectedSha = params.sha256 ? String(params.sha256).trim().toLowerCase() : null;

  await db.batch([
    db
      .prepare(
        `INSERT INTO files (
          id, teacher_id, entity_type, entity_id, category, original_file_name, content_type,
          byte_size, sha256, r2_key, status, replaced_by_file_id, version, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_UPLOAD', NULL, 1, ?, ?)`
      )
      .bind(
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
    db
      .prepare(
        `INSERT INTO file_upload_sessions (
          upload_id, file_id, teacher_id, r2_key, content_type, max_bytes, expected_sha256, status, expires_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING_UPLOAD', ?, ?)`
      )
      .bind(
        uploadId,
        fileId,
        teacherId,
        r2Key,
        contentType,
        maxAllowed,
        expectedSha,
        expiresAt,
        nowIso
      ),
  ]);

  const sig = await signUploadUrlToken(
    { uploadId, fileId, teacherId, expMs: expiresMs },
    getUploadHmacSecret(env)
  );
  const origin = requestOrigin.replace(/\/+$/, '');
  const uploadUrl = `${origin}/api/files/uploads/${encodeURIComponent(uploadId)}?sig=${encodeURIComponent(sig)}`;

  return {
    fileId,
    uploadId,
    uploadUrl,
    method: 'PUT' as const,
    contentType,
    maxBytes: maxAllowed,
    expiresAt,
    status: 'PENDING_UPLOAD' as FileLifecycleStatus,
  };
}

// -----------------------------------------------------------------------------
// 2. Binary Upload into R2 (Signed URL or Authenticated Owner)
// -----------------------------------------------------------------------------
export async function handleR2BinaryUpload(
  env: Env,
  db: D1Database,
  uploadId: string,
  options: {
    sigToken?: string | null;
    authenticatedTeacherId?: string | null;
    bodyBytes: Uint8Array;
    requestContentType?: string | null;
  }
) {
  const bucket = getBucket(env);

  const session = await db
    .prepare('SELECT * FROM file_upload_sessions WHERE upload_id = ? LIMIT 1')
    .bind(uploadId)
    .first<UploadSessionRow>();

  if (!session) {
    throw new FileDomainError('جلسة الرفع غير موجودة.', 404, 'UPLOAD_SESSION_NOT_FOUND');
  }

  let authorizedTeacher = options.authenticatedTeacherId || '';
  if (options.sigToken) {
    const verified = await verifyUploadUrlToken(options.sigToken, getUploadHmacSecret(env));
    if (!verified || verified.uploadId !== uploadId || verified.teacherId !== session.teacher_id) {
      throw new FileDomainError('رابط الرفع المؤقت غير صالح أو منتهي الصلاحية.', 403, 'INVALID_UPLOAD_SIGNATURE');
    }
    authorizedTeacher = verified.teacherId;
  }

  if (!authorizedTeacher || authorizedTeacher !== session.teacher_id) {
    throw new FileDomainError('غير مصرح لك برفع هذا الملف.', 403, 'FORBIDDEN');
  }

  if (session.status === 'COMPLETED') {
    const fileRow = await db.prepare('SELECT * FROM files WHERE id = ? LIMIT 1').bind(session.file_id).first<FileDbRow>();
    return {
      success: true,
      uploadId,
      fileId: session.file_id,
      status: 'COMPLETED',
      idempotent: true,
      file: fileRow ? serializeFileRecord(fileRow) : null,
    };
  }

  if (session.status === 'EXPIRED' || session.status === 'ABORTED') {
    throw new FileDomainError('انتهت صلاحية جلسة الرفع، يرجى بدء رفع جديد.', 410, 'UPLOAD_SESSION_EXPIRED');
  }

  if (new Date(session.expires_at).getTime() < Date.now()) {
    await db.batch([
      db.prepare(`UPDATE file_upload_sessions SET status = 'EXPIRED' WHERE upload_id = ?`).bind(uploadId),
      db.prepare(`UPDATE files SET status = 'FAILED', updated_at = ? WHERE id = ?`).bind(new Date().toISOString(), session.file_id),
    ]);
    throw new FileDomainError('انتهت مهلة رابط الرفع.', 410, 'UPLOAD_SESSION_EXPIRED');
  }

  const cleanReqMime = String(options.requestContentType || '').split(';')[0].trim().toLowerCase();
  if (cleanReqMime && cleanReqMime !== 'application/octet-stream' && cleanReqMime !== session.content_type) {
    throw new FileDomainError(
      `نوع الملف المرسل (${cleanReqMime}) لا يطابق النوع المصرح به (${session.content_type}).`,
      415,
      'CONTENT_TYPE_MISMATCH'
    );
  }

  const bytes = options.bodyBytes;
  if (!bytes || bytes.byteLength <= 0) {
    throw new FileDomainError('محتوى الملف فارغ (0 بايت).', 400, 'EMPTY_FILE_BODY');
  }
  if (bytes.byteLength > session.max_bytes) {
    throw new FileDomainError(
      `حجم الملف (${bytes.byteLength}) يتجاوز الحد الأقصى (${session.max_bytes}).`,
      413,
      'FILE_TOO_LARGE'
    );
  }

  const actualSha = await sha256Hex(bytes);
  if (session.expected_sha256 && actualSha !== session.expected_sha256.toLowerCase()) {
    await db
      .prepare(`UPDATE files SET status = 'FAILED', updated_at = ? WHERE id = ?`)
      .bind(new Date().toISOString(), session.file_id)
      .run();
    throw new FileDomainError(
      'فشل التحقق من بصمة الملف (SHA-256 Checksum Mismatch).',
      422,
      'CHECKSUM_MISMATCH'
    );
  }

  await bucket.put(session.r2_key, bytes, {
    httpMetadata: {
      contentType: session.content_type,
      cacheControl: 'private, max-age=300',
    },
    customMetadata: {
      teacherId: session.teacher_id,
      fileId: session.file_id,
      sha256: actualSha,
    },
  });

  const nowIso = new Date().toISOString();
  await db.batch([
    db
      .prepare(`UPDATE files SET status = 'UPLOADED', byte_size = ?, sha256 = ?, updated_at = ? WHERE id = ?`)
      .bind(bytes.byteLength, actualSha, nowIso, session.file_id),
    db
      .prepare(`UPDATE file_upload_sessions SET status = 'UPLOADED' WHERE upload_id = ?`)
      .bind(uploadId),
  ]);

  return {
    success: true,
    uploadId,
    fileId: session.file_id,
    byteSize: bytes.byteLength,
    sha256: actualSha,
    status: 'UPLOADED',
  };
}

// -----------------------------------------------------------------------------
// 3. Complete & Verify Upload -> Promote to ACTIVE (+ Replace Previous Avatar)
// -----------------------------------------------------------------------------
export async function completeFileUpload(
  env: Env,
  db: D1Database,
  teacherId: string,
  uploadId: string
) {
  const bucket = getBucket(env);

  const session = await db
    .prepare('SELECT * FROM file_upload_sessions WHERE upload_id = ? LIMIT 1')
    .bind(uploadId)
    .first<UploadSessionRow>();

  if (!session) {
    throw new FileDomainError('جلسة الرفع غير موجودة.', 404, 'UPLOAD_SESSION_NOT_FOUND');
  }
  if (session.teacher_id !== teacherId) {
    throw new FileDomainError('غير مصرح لك بتأكيد هذا الملف.', 403, 'FORBIDDEN');
  }

  const fileRow = await db
    .prepare('SELECT * FROM files WHERE id = ? AND teacher_id = ? LIMIT 1')
    .bind(session.file_id, teacherId)
    .first<FileDbRow>();

  if (!fileRow) {
    throw new FileDomainError('سجل الملف غير موجود.', 404, 'FILE_NOT_FOUND');
  }

  if (session.status === 'COMPLETED' && fileRow.status === 'ACTIVE') {
    return {
      success: true,
      idempotent: true,
      file: serializeFileRecord(fileRow),
    };
  }

  // Verify the actual object exists in R2 with non-zero bytes
  const headObj = await bucket.head(fileRow.r2_key);
  if (!headObj || headObj.size <= 0) {
    throw new FileDomainError(
      'الملف غير موجود أو غير مكتمل في تخزين R2. يرجى إعادة الرفع.',
      409,
      'R2_OBJECT_NOT_FOUND'
    );
  }

  const nowIso = new Date().toISOString();
  const stmts: any[] = [];
  let replacedOldR2Key: string | null = null;
  let replacedOldFileId: string | null = null;
  let nextVersion = Number(fileRow.version || 1);

  // If replacing a student profile photo, mark previous active photo as PENDING_DELETE -> DELETED
  if (fileRow.category === 'student_profile_photo' && fileRow.entity_type === 'student') {
    const prevPhoto = await db
      .prepare(
        `SELECT * FROM files
         WHERE teacher_id = ? AND entity_type = 'student' AND entity_id = ? AND category = 'student_profile_photo' AND status = 'ACTIVE' AND id != ?
         ORDER BY created_at DESC LIMIT 1`
      )
      .bind(teacherId, fileRow.entity_id, fileRow.id)
      .first<FileDbRow>();

    if (prevPhoto) {
      nextVersion = Number(prevPhoto.version || 1) + 1;
      replacedOldR2Key = prevPhoto.r2_key;
      replacedOldFileId = prevPhoto.id;
      stmts.push(
        db
          .prepare(
            `UPDATE files SET status = 'PENDING_DELETE', replaced_by_file_id = ?, updated_at = ? WHERE id = ? AND teacher_id = ?`
          )
          .bind(fileRow.id, nowIso, prevPhoto.id, teacherId)
      );
    }

    // Update student row + emit change log delta so synced devices pick up profilePhotoFileId
    const studentRow = await db
      .prepare('SELECT data_json, revision FROM students WHERE teacher_id = ? AND id = ? AND deleted = 0 LIMIT 1')
      .bind(teacherId, fileRow.entity_id)
      .first<{ data_json: string; revision: number }>();

    if (studentRow) {
      const meta = await getOrInitSyncMeta(db, teacherId);
      const nextSeq = meta.serverSeq + 1;
      const nextRev = Number(studentRow.revision || 1) + 1;
      let nextData: Record<string, any> = {};
      try {
        nextData = JSON.parse(studentRow.data_json);
      } catch {}
      nextData.profilePhotoFileId = fileRow.id;
      nextData.revision = nextRev;
      nextData.updatedAt = nowIso;
      const nextJson = JSON.stringify(nextData);

      stmts.push(
        db
          .prepare(
            `UPDATE students SET profile_photo_file_id = ?, revision = ?, updated_at = ?, server_seq = ?, data_json = ?
             WHERE teacher_id = ? AND id = ?`
          )
          .bind(fileRow.id, nextRev, nowIso, nextSeq, nextJson, teacherId, fileRow.entity_id),
        db
          .prepare(
            `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
             VALUES (?, 'student', ?, ?, ?, 0, NULL, ?, ?, ?)
             ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
               server_seq=excluded.server_seq, revision=excluded.revision, deleted=0, deleted_at=NULL,
               client_updated_at=excluded.client_updated_at, updated_at=excluded.updated_at, data_json=excluded.data_json`
          )
          .bind(teacherId, fileRow.entity_id, nextSeq, nextRev, nowIso, nowIso, nextJson),
        db
          .prepare(`UPDATE sync_meta SET server_seq = ?, updated_at = ? WHERE teacher_id = ?`)
          .bind(nextSeq, nowIso, teacherId)
      );
    }
  }

  stmts.unshift(
    db
      .prepare(
        `UPDATE files
         SET status = 'ACTIVE', byte_size = ?, version = ?, verified_at = ?, updated_at = ?
         WHERE id = ? AND teacher_id = ?`
      )
      .bind(headObj.size, nextVersion, nowIso, nowIso, fileRow.id, teacherId),
    db
      .prepare(`UPDATE file_upload_sessions SET status = 'COMPLETED', completed_at = ? WHERE upload_id = ?`)
      .bind(nowIso, uploadId)
  );

  await db.batch(stmts);

  // Clean up old R2 object after atomic promotion succeeded
  if (replacedOldR2Key && replacedOldFileId) {
    try {
      await bucket.delete(replacedOldR2Key);
      await db
        .prepare(`UPDATE files SET status = 'DELETED', deleted_at = ?, updated_at = ? WHERE id = ? AND teacher_id = ?`)
        .bind(nowIso, nowIso, replacedOldFileId, teacherId)
        .run();
    } catch {
      // Cron cleanup handles any leftover PENDING_DELETE objects safely
    }
  }

  const finalRow = await db
    .prepare('SELECT * FROM files WHERE id = ? LIMIT 1')
    .bind(fileRow.id)
    .first<FileDbRow>();

  return {
    success: true,
    idempotent: false,
    file: serializeFileRecord(finalRow!),
  };
}

// -----------------------------------------------------------------------------
// 4. List, Get Metadata, Download & Two-Stage Delete
// -----------------------------------------------------------------------------
export async function listEntityFiles(
  db: D1Database,
  teacherId: string,
  filters?: { entityType?: string | null; entityId?: string | null; category?: string | null }
) {
  let sql = `SELECT * FROM files WHERE teacher_id = ? AND status = 'ACTIVE'`;
  const binds: unknown[] = [teacherId];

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

  const res = await db.prepare(sql).bind(...binds).all<FileDbRow>();
  return (res.results || []).map(serializeFileRecord);
}

export async function getOwnedFileMetadata(
  db: D1Database,
  teacherId: string,
  fileId: string
): Promise<SyncFileRecord> {
  const row = await db.prepare('SELECT * FROM files WHERE id = ? LIMIT 1').bind(fileId).first<FileDbRow>();
  if (!row) {
    throw new FileDomainError('الملف غير موجود.', 404, 'FILE_NOT_FOUND');
  }
  if (row.teacher_id !== teacherId) {
    throw new FileDomainError('غير مصرح لك بالوصول إلى هذا الملف.', 403, 'FORBIDDEN');
  }
  if (row.status === 'DELETED' || row.status === 'PENDING_DELETE') {
    throw new FileDomainError('تم حذف هذا الملف.', 410, 'FILE_DELETED');
  }
  return serializeFileRecord(row);
}

export async function downloadOwnedFileFromR2(
  env: Env,
  db: D1Database,
  teacherId: string,
  fileId: string
) {
  const bucket = getBucket(env);
  const row = await db.prepare('SELECT * FROM files WHERE id = ? LIMIT 1').bind(fileId).first<FileDbRow>();
  if (!row) {
    throw new FileDomainError('الملف غير موجود.', 404, 'FILE_NOT_FOUND');
  }
  if (row.teacher_id !== teacherId) {
    throw new FileDomainError('غير مصرح لك بتحميل هذا الملف.', 403, 'FORBIDDEN');
  }
  if (row.status === 'DELETED' || row.status === 'PENDING_DELETE') {
    throw new FileDomainError('تم حذف هذا الملف.', 410, 'FILE_DELETED');
  }
  if (row.status !== 'ACTIVE') {
    throw new FileDomainError('الملف لم يكتمل رفعه والتحقق منه بعد.', 409, 'FILE_NOT_READY');
  }

  const obj = await bucket.get(row.r2_key);
  if (!obj) {
    throw new FileDomainError('تعذر العثور على بيانات الملف في R2.', 404, 'R2_OBJECT_MISSING');
  }

  return {
    file: serializeFileRecord(row),
    r2Object: obj,
  };
}

export async function deleteOwnedFile(
  env: Env,
  db: D1Database,
  teacherId: string,
  fileId: string
) {
  const bucket = getBucket(env);
  const row = await db.prepare('SELECT * FROM files WHERE id = ? LIMIT 1').bind(fileId).first<FileDbRow>();
  if (!row) {
    throw new FileDomainError('الملف غير موجود.', 404, 'FILE_NOT_FOUND');
  }
  if (row.teacher_id !== teacherId) {
    throw new FileDomainError('غير مصرح لك بحذف هذا الملف.', 403, 'FORBIDDEN');
  }

  if (row.status === 'DELETED') {
    return { success: true, fileId, status: 'DELETED' as FileLifecycleStatus, idempotent: true };
  }

  const nowIso = new Date().toISOString();
  // Stage 1: mark PENDING_DELETE and clear student profile_photo_file_id if linked
  const stmts: any[] = [
    db
      .prepare(`UPDATE files SET status = 'PENDING_DELETE', updated_at = ? WHERE id = ? AND teacher_id = ?`)
      .bind(nowIso, fileId, teacherId),
  ];

  if (row.category === 'student_profile_photo' && row.entity_type === 'student') {
    const studentRow = await db
      .prepare('SELECT data_json, revision, profile_photo_file_id FROM students WHERE teacher_id = ? AND id = ? LIMIT 1')
      .bind(teacherId, row.entity_id)
      .first<{ data_json: string; revision: number; profile_photo_file_id: string | null }>();

    if (studentRow && studentRow.profile_photo_file_id === fileId) {
      const meta = await getOrInitSyncMeta(db, teacherId);
      const nextSeq = meta.serverSeq + 1;
      const nextRev = Number(studentRow.revision || 1) + 1;
      let nextData: Record<string, any> = {};
      try {
        nextData = JSON.parse(studentRow.data_json);
      } catch {}
      nextData.profilePhotoFileId = null;
      nextData.revision = nextRev;
      nextData.updatedAt = nowIso;
      const nextJson = JSON.stringify(nextData);

      stmts.push(
        db
          .prepare(
            `UPDATE students SET profile_photo_file_id = NULL, revision = ?, updated_at = ?, server_seq = ?, data_json = ?
             WHERE teacher_id = ? AND id = ?`
          )
          .bind(nextRev, nowIso, nextSeq, nextJson, teacherId, row.entity_id),
        db
          .prepare(
            `INSERT INTO sync_change_log (teacher_id, entity_type, entity_id, server_seq, revision, deleted, deleted_at, client_updated_at, updated_at, data_json)
             VALUES (?, 'student', ?, ?, ?, 0, NULL, ?, ?, ?)
             ON CONFLICT(teacher_id, entity_type, entity_id) DO UPDATE SET
               server_seq=excluded.server_seq, revision=excluded.revision, updated_at=excluded.updated_at, data_json=excluded.data_json`
          )
          .bind(teacherId, row.entity_id, nextSeq, nextRev, nowIso, nowIso, nextJson),
        db
          .prepare(`UPDATE sync_meta SET server_seq = ?, updated_at = ? WHERE teacher_id = ?`)
          .bind(nextSeq, nowIso, teacherId)
      );
    }
  }

  await db.batch(stmts);

  // Stage 2: delete R2 binary object, then mark DELETED
  await bucket.delete(row.r2_key);
  await db
    .prepare(`UPDATE files SET status = 'DELETED', deleted_at = ?, updated_at = ? WHERE id = ? AND teacher_id = ?`)
    .bind(nowIso, nowIso, fileId, teacherId)
    .run();

  return { success: true, fileId, status: 'DELETED' as FileLifecycleStatus, idempotent: false };
}

// -----------------------------------------------------------------------------
// 5. Orphaned Upload & Pending-Delete R2 Garbage Collection
// -----------------------------------------------------------------------------
export async function cleanupOrphanR2Files(
  env: Env,
  db: D1Database,
  options?: { teacherId?: string; beforeIso?: string }
): Promise<{ expiredSessions: number; deletedR2Objects: number }> {
  const bucket = env.BUCKET;
  const cutoffIso = options?.beforeIso || new Date().toISOString();
  const nowIso = new Date().toISOString();

  let sessSql = `SELECT s.upload_id, s.file_id, s.r2_key, s.teacher_id
                 FROM file_upload_sessions s
                 WHERE s.status IN ('PENDING_UPLOAD', 'UPLOADED') AND s.expires_at < ?`;
  const sessBinds: unknown[] = [cutoffIso];
  if (options?.teacherId) {
    sessSql += ` AND s.teacher_id = ?`;
    sessBinds.push(options.teacherId);
  }
  sessSql += ` LIMIT 200`;

  const expiredRows = await db.prepare(sessSql).bind(...sessBinds).all<{
    upload_id: string;
    file_id: string;
    r2_key: string;
    teacher_id: string;
  }>();

  let pendingDelSql = `SELECT id, r2_key FROM files WHERE status = 'PENDING_DELETE'`;
  const pdBinds: unknown[] = [];
  if (options?.teacherId) {
    pendingDelSql += ` AND teacher_id = ?`;
    pdBinds.push(options.teacherId);
  }
  pendingDelSql += ` LIMIT 200`;
  const pendingDeleteRows = await db.prepare(pendingDelSql).bind(...pdBinds).all<{
    id: string;
    r2_key: string;
  }>();

  let deletedR2Objects = 0;
  const stmts: any[] = [];

  for (const s of expiredRows.results || []) {
    if (bucket) {
      try {
        await bucket.delete(s.r2_key);
        deletedR2Objects++;
      } catch {}
    }
    stmts.push(
      db.prepare(`UPDATE file_upload_sessions SET status = 'EXPIRED' WHERE upload_id = ?`).bind(s.upload_id),
      db
        .prepare(`UPDATE files SET status = 'FAILED', deleted_at = ?, updated_at = ? WHERE id = ? AND status != 'ACTIVE'`)
        .bind(nowIso, nowIso, s.file_id)
    );
  }

  for (const f of pendingDeleteRows.results || []) {
    if (bucket) {
      try {
        await bucket.delete(f.r2_key);
        deletedR2Objects++;
      } catch {}
    }
    stmts.push(
      db
        .prepare(`UPDATE files SET status = 'DELETED', deleted_at = ?, updated_at = ? WHERE id = ?`)
        .bind(nowIso, nowIso, f.id)
    );
  }

  if (stmts.length > 0) {
    await db.batch(stmts);
  }

  return {
    expiredSessions: (expiredRows.results || []).length,
    deletedR2Objects,
  };
}
