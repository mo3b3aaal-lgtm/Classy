import { isCloudApiConfigured } from '../config/api';
import { getFullApiUrl, universalApiFetch, checkOverallConnectivity } from './network';
import { getCachedCloudCapabilities, runExactHealthCheckDiagnostics } from './diagnostics';
import {
  getKvFromSqliteCache,
  getPendingFileUploads,
  getUserFiles,
  removeLocalFileMetadata,
  removeLocalFileUploadQueueItem,
  updateLocalFileUploadQueueItem,
  upsertLocalFileMetadata,
  upsertLocalFileUploadQueueItem,
} from './sqliteSyncBridge';
import type {
  ClassyFileCategory,
  ClassyFileMetadata,
  FileUploadQueueItem,
} from '../types';

export interface R2StorageCapability {
  configured: boolean;
  connected: boolean;
  missingConfig: string[];
}

const CONFIG_REQUIRED_ERROR_CODES = new Set([
  'R2_CONFIG_REQUIRED',
  'CLOUD_CONFIG_REQUIRED',
  'R2_BINDING_MISSING',
  'R2_STORAGE_UNAVAILABLE',
  'R2_SIGNING_SECRET_MISSING',
]);

export function isR2ConfigRequiredErrorCode(errorCode?: string): boolean {
  return Boolean(errorCode && CONFIG_REQUIRED_ERROR_CODES.has(errorCode));
}

export async function checkR2StorageCapability(forceRefresh = false): Promise<R2StorageCapability> {
  if (!isCloudApiConfigured()) {
    return {
      configured: false,
      connected: false,
      missingConfig: ['VITE_CLOUDFLARE_WORKER_URL'],
    };
  }
  let caps = !forceRefresh ? getCachedCloudCapabilities() : null;
  if (!caps) {
    const diag = await runExactHealthCheckDiagnostics(5000);
    caps = (diag.parsedJson?.capabilities as typeof caps) || null;
  }
  const r2 = caps?.r2Storage;
  if (!r2) {
    return {
      configured: false,
      connected: false,
      missingConfig: ['BUCKET', 'JWT_HMAC_SECRET'],
    };
  }
  return {
    configured: Boolean(r2.configured),
    connected: Boolean(r2.connected),
    missingConfig: Array.isArray(r2.missingConfig)
      ? r2.missingConfig
      : r2.configured
      ? []
      : ['BUCKET', 'JWT_HMAC_SECRET'],
  };
}

export interface FileStorageAuthBridge {
  getAuthToken: (userId: string) => string;
  refreshAccessToken: (userId: string) => Promise<{ refreshed: boolean; token?: string }>;
  onStudentProfilePhotoLinked?: (userId: string, studentId: string, fileId: string) => void;
}

let authBridge: FileStorageAuthBridge | null = null;

export function registerFileStorageAuthBridge(bridge: FileStorageAuthBridge): void {
  authBridge = bridge;
}

function resolveToken(userId: string): string {
  if (authBridge) {
    return authBridge.getAuthToken(userId);
  }
  return getKvFromSqliteCache(`tm_v2_auth_token_${userId}`) || '';
}

async function tryRefreshToken(userId: string): Promise<string | null> {
  if (!authBridge) return null;
  const res = await authBridge.refreshAccessToken(userId);
  return res.refreshed && res.token ? res.token : null;
}

async function authorizedJsonCall(
  userId: string,
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: any; timeoutMs?: number } = {}
) {
  let token = resolveToken(userId);
  if (!token) {
    const refreshed = await tryRefreshToken(userId);
    if (refreshed) token = refreshed;
  }

  const dispatch = (tok: string) =>
    universalApiFetch(getFullApiUrl(path), {
      method: options.method || 'GET',
      headers: tok
        ? {
            Authorization: `Bearer ${tok}`,
            'x-auth-token': tok,
          }
        : undefined,
      body: options.body,
      timeoutMs: options.timeoutMs || 25000,
    });

  let res = await dispatch(token);
  if (res.status === 401) {
    const refreshed = await tryRefreshToken(userId);
    if (refreshed) {
      res = await dispatch(refreshed);
    }
  }
  return res;
}

// ============================================================================
// Binary & Hash Helpers (Pure Web Crypto + Safe Fallbacks)
// ============================================================================

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.includes(',') ? base64.split(',')[1] || '' : base64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function dataUrlToBytesAndMime(dataUrl: string): { bytes: Uint8Array; contentType: string; ext: string } {
  const match = /^data:([^;]+);base64,(.*)$/i.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Invalid image data URL');
  }
  const contentType = match[1].toLowerCase();
  const ext =
    contentType === 'image/png'
      ? 'png'
      : contentType === 'image/webp'
      ? 'webp'
      : 'jpg';
  return {
    bytes: base64ToUint8Array(match[2]),
    contentType,
    ext,
  };
}

export async function fileToUint8Array(file: File | Blob): Promise<Uint8Array> {
  const buf = await file.arrayBuffer();
  return new Uint8Array(buf);
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// ============================================================================
// In-Memory Authorized ObjectURL Cache for R2 Media Rendering
// ============================================================================

const MAX_OBJECT_URL_CACHE = 80;
const objectUrlCache = new Map<string, { url: string; lastUsed: number }>();
const inFlightDownloadMap = new Map<string, Promise<string | null>>();

export function invalidateCachedFileUrl(fileId: string): void {
  const cached = objectUrlCache.get(fileId);
  if (cached) {
    try {
      URL.revokeObjectURL(cached.url);
    } catch {}
    objectUrlCache.delete(fileId);
  }
}

export async function fetchAuthorizedFileObjectUrl(
  userId: string,
  fileId: string
): Promise<string | null> {
  if (!fileId) return null;
  const existing = objectUrlCache.get(fileId);
  if (existing) {
    existing.lastUsed = Date.now();
    return existing.url;
  }

  const inflight = inFlightDownloadMap.get(fileId);
  if (inflight) return inflight;

  const task = (async (): Promise<string | null> => {
    try {
      let token = resolveToken(userId);
      if (!token) {
        const refreshed = await tryRefreshToken(userId);
        if (refreshed) token = refreshed;
      }
      if (!token) return null;

      const downloadUrl = getFullApiUrl(`/api/files/${encodeURIComponent(fileId)}/download`);
      const doFetch = (tok: string) =>
        fetch(downloadUrl, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${tok}`,
            'x-auth-token': tok,
          },
          cache: 'no-store',
        });

      let res = await doFetch(token);
      if (res.status === 401) {
        const refreshed = await tryRefreshToken(userId);
        if (refreshed) {
          res = await doFetch(refreshed);
        }
      }
      if (!res.ok) {
        return null;
      }

      const blob = await res.blob();
      if (!blob || blob.size <= 0) return null;
      const objUrl = URL.createObjectURL(blob);

      if (objectUrlCache.size >= MAX_OBJECT_URL_CACHE) {
        let oldestKey: string | null = null;
        let oldestTime = Infinity;
        for (const [k, v] of objectUrlCache.entries()) {
          if (v.lastUsed < oldestTime) {
            oldestTime = v.lastUsed;
            oldestKey = k;
          }
        }
        if (oldestKey) {
          invalidateCachedFileUrl(oldestKey);
        }
      }

      objectUrlCache.set(fileId, { url: objUrl, lastUsed: Date.now() });
      return objUrl;
    } catch {
      return null;
    } finally {
      inFlightDownloadMap.delete(fileId);
    }
  })();

  inFlightDownloadMap.set(fileId, task);
  return task;
}

// ============================================================================
// Upload Flow (Init -> Signed Binary PUT -> Complete/Verify -> Local Cache)
// ============================================================================

export interface UploadToR2Params {
  userId: string;
  entityType: string;
  entityId: string;
  category: ClassyFileCategory;
  fileName: string;
  contentType: string;
  bytes: Uint8Array;
  sha256?: string;
}

export async function uploadFileToR2(params: UploadToR2Params): Promise<{
  success: boolean;
  file?: ClassyFileMetadata;
  replacedFileId?: string | null;
  error?: string;
  errorCode?: string;
  httpStatus?: number;
  configRequired?: boolean;
}> {
  if (!isCloudApiConfigured()) {
    return {
      success: false,
      error: 'Cloudflare Worker API URL is not configured yet.',
      errorCode: 'CLOUD_CONFIG_REQUIRED',
      httpStatus: 503,
      configRequired: true,
    };
  }

  const { userId, entityType, entityId, category, fileName, contentType, bytes } = params;
  const sha256 = params.sha256 || (await computeSha256Hex(bytes));

  // Step 1: Initialize upload session on Cloudflare Worker
  const initRes = await authorizedJsonCall(userId, '/api/files/uploads/init', {
    method: 'POST',
    body: {
      entityType,
      entityId,
      category,
      fileName,
      contentType,
      byteSize: bytes.byteLength,
      sha256,
    },
    timeoutMs: 15000,
  });

  if (!initRes.ok || !initRes.data?.success || !initRes.data?.uploadUrl) {
    const errorCode = initRes.data?.errorCode;
    return {
      success: false,
      error: initRes.data?.error || initRes.error || `HTTP ${initRes.status}`,
      errorCode,
      httpStatus: initRes.status,
      configRequired: isR2ConfigRequiredErrorCode(errorCode),
    };
  }

  const uploadId = String(initRes.data.uploadId);
  const uploadUrl = String(initRes.data.uploadUrl);
  const targetPutUrl = uploadUrl.startsWith('http') ? uploadUrl : getFullApiUrl(uploadUrl);

  // Step 2: PUT binary bytes directly to signed upload URL (Worker -> R2)
  const token = resolveToken(userId);
  const bodyCopy = new Uint8Array(bytes.byteLength);
  bodyCopy.set(bytes);
  const putBlob = new Blob([bodyCopy.buffer], { type: contentType });

  let putRes: Response;
  try {
    putRes = await fetch(targetPutUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
        ...(token ? { Authorization: `Bearer ${token}`, 'x-auth-token': token } : {}),
      },
      body: putBlob,
    });
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error during R2 binary PUT',
      httpStatus: 0,
    };
  }

  if (!putRes.ok) {
    let errBody: any = null;
    try {
      errBody = await putRes.json();
    } catch {}
    return {
      success: false,
      error: errBody?.error || `HTTP ${putRes.status} during binary upload`,
      errorCode: errBody?.errorCode,
      httpStatus: putRes.status,
    };
  }

  // Step 3: Complete & verify object in R2 + promote D1 status to ACTIVE
  const completeRes = await authorizedJsonCall(
    userId,
    `/api/files/uploads/${encodeURIComponent(uploadId)}/complete`,
    {
      method: 'POST',
      body: {},
      timeoutMs: 15000,
    }
  );

  if (!completeRes.ok || !completeRes.data?.success || !completeRes.data?.file) {
    return {
      success: false,
      error: completeRes.data?.error || completeRes.error || `HTTP ${completeRes.status}`,
      errorCode: completeRes.data?.errorCode,
      httpStatus: completeRes.status,
    };
  }

  const savedFile = completeRes.data.file as ClassyFileMetadata;
  upsertLocalFileMetadata(userId, savedFile);

  if (completeRes.data.replacedFileId) {
    invalidateCachedFileUrl(String(completeRes.data.replacedFileId));
    removeLocalFileMetadata(userId, String(completeRes.data.replacedFileId));
  }

  if (category === 'student_profile_photo' && entityType === 'student' && authBridge?.onStudentProfilePhotoLinked) {
    try {
      authBridge.onStudentProfilePhotoLinked(userId, entityId, savedFile.id);
    } catch {}
  }

  return {
    success: true,
    file: savedFile,
    replacedFileId: completeRes.data.replacedFileId || null,
  };
}

// ============================================================================
// Offline-Safe File Queue & Drain
// ============================================================================

export async function enqueueOfflineFileUpload(params: UploadToR2Params): Promise<FileUploadQueueItem> {
  const sha256 = params.sha256 || (await computeSha256Hex(params.bytes));
  const now = new Date().toISOString();
  const item: FileUploadQueueItem = {
    queueId: `fq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    userId: params.userId,
    entityType: params.entityType,
    entityId: params.entityId,
    category: params.category,
    fileName: params.fileName,
    contentType: params.contentType,
    byteSize: params.bytes.byteLength,
    base64Data: uint8ArrayToBase64(params.bytes),
    sha256,
    status: 'pending',
    fileId: null,
    retryCount: 0,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  };
  upsertLocalFileUploadQueueItem(item);
  return item;
}

export async function queueOfflineOrUploadFile(params: UploadToR2Params): Promise<{
  uploaded: boolean;
  queued: boolean;
  file?: ClassyFileMetadata;
  queueItem?: FileUploadQueueItem;
  error?: string;
  configRequired?: boolean;
}> {
  if (!isCloudApiConfigured()) {
    return {
      uploaded: false,
      queued: false,
      configRequired: true,
      error: 'Cloudflare Worker API URL is not configured yet.',
    };
  }

  const net = await checkOverallConnectivity(false);
  if (!net.deviceConnected) {
    const queueItem = await enqueueOfflineFileUpload(params);
    return { uploaded: false, queued: true, queueItem };
  }

  const res = await uploadFileToR2(params);
  if (res.success && res.file) {
    return { uploaded: true, queued: false, file: res.file };
  }

  if (res.configRequired) {
    return {
      uploaded: false,
      queued: false,
      configRequired: true,
      error: res.error,
    };
  }

  // Defer into offline SQLite queue on transient/network or student-not-yet-synced errors
  const recoverable =
    !res.httpStatus ||
    res.httpStatus === 0 ||
    res.httpStatus >= 500 ||
    res.errorCode === 'ENTITY_NOT_FOUND';
  if (recoverable) {
    const queueItem = await enqueueOfflineFileUpload(params);
    return { uploaded: false, queued: true, queueItem, error: res.error };
  }

  return { uploaded: false, queued: false, error: res.error };
}

const inFlightDrainByUser = new Map<string, Promise<{ uploaded: number; failed: number }>>();

export async function drainPendingFileUploads(
  userId: string
): Promise<{ uploaded: number; failed: number }> {
  const existing = inFlightDrainByUser.get(userId);
  if (existing) return existing;

  const task = (async () => {
    const pending = getPendingFileUploads(userId);
    if (pending.length === 0) return { uploaded: 0, failed: 0 };

    let uploaded = 0;
    let failed = 0;
    for (const item of pending) {
      updateLocalFileUploadQueueItem(userId, item.queueId, { status: 'uploading', lastError: null });
      try {
        const bytes = base64ToUint8Array(item.base64Data);
        const res = await uploadFileToR2({
          userId: item.userId,
          entityType: item.entityType,
          entityId: item.entityId,
          category: item.category,
          fileName: item.fileName,
          contentType: item.contentType,
          bytes,
          sha256: item.sha256,
        });
        if (res.success && res.file) {
          removeLocalFileUploadQueueItem(userId, item.queueId);
          uploaded++;
        } else {
          updateLocalFileUploadQueueItem(userId, item.queueId, {
            status: 'failed',
            lastError: res.error || 'Upload failed',
            incrementRetry: true,
          });
          failed++;
        }
      } catch (err: any) {
        updateLocalFileUploadQueueItem(userId, item.queueId, {
          status: 'failed',
          lastError: err?.message || 'Upload exception',
          incrementRetry: true,
        });
        failed++;
      }
    }
    return { uploaded, failed };
  })().finally(() => {
    inFlightDrainByUser.delete(userId);
  });

  inFlightDrainByUser.set(userId, task);
  return task;
}

// ============================================================================
// Entity File Listing & Two-Stage Deletion
// ============================================================================

export async function listFilesForEntity(
  userId: string,
  entityType: string,
  entityId: string,
  category?: ClassyFileCategory
): Promise<{ files: ClassyFileMetadata[]; fromCloud: boolean; error?: string; configRequired?: boolean }> {
  const localFallback = () =>
    getUserFiles(userId).filter(
      (f) =>
        f.entityType === entityType &&
        f.entityId === entityId &&
        (!category || f.category === category)
    );

  if (!isCloudApiConfigured()) {
    return { files: localFallback(), fromCloud: false, configRequired: true };
  }

  const net = await checkOverallConnectivity(false);
  if (!net.deviceConnected) {
    return { files: localFallback(), fromCloud: false };
  }

  try {
    const qs = new URLSearchParams({ entityType, entityId });
    if (category) qs.set('category', category);
    const res = await authorizedJsonCall(userId, `/api/files?${qs.toString()}`, { method: 'GET' });
    if (res.ok && res.data?.success && Array.isArray(res.data.files)) {
      const serverFiles = res.data.files as ClassyFileMetadata[];
      for (const f of serverFiles) {
        upsertLocalFileMetadata(userId, f);
      }
      return { files: serverFiles, fromCloud: true };
    }
    return {
      files: localFallback(),
      fromCloud: false,
      error: res.data?.error || res.error,
      configRequired: isR2ConfigRequiredErrorCode(res.data?.errorCode),
    };
  } catch (err: any) {
    return { files: localFallback(), fromCloud: false, error: err?.message };
  }
}

export async function deleteCloudFile(
  userId: string,
  fileId: string
): Promise<{ success: boolean; error?: string }> {
  const res = await authorizedJsonCall(userId, `/api/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    timeoutMs: 15000,
  });
  if (res.ok && res.data?.success) {
    invalidateCachedFileUrl(fileId);
    removeLocalFileMetadata(userId, fileId);
    return { success: true };
  }
  return {
    success: false,
    error: res.data?.error || res.error || `HTTP ${res.status}`,
  };
}
