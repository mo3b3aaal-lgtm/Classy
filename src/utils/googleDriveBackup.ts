// =============================================================================
// Personal Google Drive Encrypted Backup & Restore Client Service
// Strictly separate from live Classy sync outbox & business mutations
// =============================================================================

import { Capacitor } from '@capacitor/core';
import { API_ROUTES, isCloudApiConfigured } from '../config/api';
import {
  applyDriveRestoredPackage,
  callAuthenticatedServerApi,
  db,
  getActiveUserId,
  registerPostSyncHook,
} from './storage';
import { checkOverallConnectivity } from './network';
import { getAppLanguage, setAppLanguage, type AppLanguage } from './i18n';
import { getStoredTheme, setAppTheme, type ThemeMode } from './theme';
import { isHapticsEnabled, setHapticsEnabled } from './haptics';
import { getAnimationSpeed, setAnimationSpeed, type AnimationSpeed } from './motion';
import { notifyBackupOrRestoreEvent } from './notificationCenter';
import {
  clearInMemoryDriveAccessToken,
  getInMemoryDriveAccessToken,
} from './driveOAuthClient';
import type { UserAccountDataPackage } from '../types';

export type DriveConnectionState =
  | 'connected'
  | 'expired'
  | 'revoked'
  | 'disconnected'
  | 'error';

export type DriveBackupConflictMode =
  | 'merge_prefer_cloud'
  | 'merge_prefer_backup'
  | 'replace_all';

export interface DriveBackupCounts {
  students: number;
  groups: number;
  enrollments: number;
  privateLessons: number;
  sessions: number;
  attendance: number;
  payments: number;
  creditLogs: number;
  behaviorLogs: number;
  studentReminders?: number;
  homeworkTests: number;
  homeworkAssignments: number;
  homeworkQuestionResults: number;
  monthlyInvoices: number;
  tombstones: number;
}

export interface DriveBackupStatus {
  connected: boolean;
  status: DriveConnectionState;
  authMode?: 'offline' | 'session' | 'none';
  sessionExpired?: boolean;
  googleEmail: string | null;
  googleName: string | null;
  folderName: string;
  folderId: string | null;
  lastError: string | null;
  autoDailyEnabled: boolean;
  backupEveryNSyncs: number;
  syncsSinceLastBackup: number;
  retentionCount: number;
  lastBackupAt: string | null;
  lastBackupFileId: string | null;
  lastBackupChecksum: string | null;
  verifiedBackupsCount: number;
  encryption: {
    configured: boolean;
    keyVersion: number;
    hasCustomPassphrase: boolean;
  };
  integrationConfigured?: boolean;
  oauthConfigured?: boolean;
  backupEncryptionConfigured?: boolean;
  missingConfig?: string[];
}

export interface DriveBackupHistoryItem {
  driveFileId: string;
  fileName: string;
  createdAt: string;
  verifiedAt: string | null;
  byteSize: number;
  schemaVersion: string;
  appCompatibilityVersion: string;
  triggerType: 'manual' | 'daily' | 'post_sync';
  checksumSha256: string | null;
  recordCounts: DriveBackupCounts | null;
  encryptionMode: string;
}

export interface DriveBackupPreview {
  verified: boolean;
  driveFileId: string;
  schemaVersion: string;
  appCompatibilityVersion: string;
  createdAt: string;
  checksumSha256: string;
  teacherMeta: {
    name: string;
    email: string;
    subject?: string;
    centerOrSchool?: string;
  };
  backupCounts: DriveBackupCounts;
  currentCloudCounts: DriveBackupCounts;
  hasConflicts: boolean;
}

const DRIVE_PREFS_CACHE_PREFIX = 'tm_v2_drive_prefs_';
const DAILY_BACKUP_STAMP_PREFIX = 'tm_v2_drive_daily_at_';
const DAILY_INTERVAL_MS = 24 * 60 * 60 * 1000;

interface CachedDrivePrefs {
  connected: boolean;
  autoDailyEnabled: boolean;
  backupEveryNSyncs: number;
  lastBackupAt: string | null;
  integrationConfigured?: boolean;
}

function readCachedDrivePrefs(userId: string): CachedDrivePrefs | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(`${DRIVE_PREFS_CACHE_PREFIX}${userId}`);
    return raw ? (JSON.parse(raw) as CachedDrivePrefs) : null;
  } catch {
    return null;
  }
}

function writeCachedDrivePrefs(userId: string, status: Partial<DriveBackupStatus>) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const prev = readCachedDrivePrefs(userId) || {
      connected: false,
      autoDailyEnabled: false,
      backupEveryNSyncs: 0,
      lastBackupAt: null,
    };
    const next: CachedDrivePrefs = {
      connected: status.connected !== undefined ? status.connected : prev.connected,
      autoDailyEnabled:
        status.autoDailyEnabled !== undefined ? status.autoDailyEnabled : prev.autoDailyEnabled,
      backupEveryNSyncs:
        status.backupEveryNSyncs !== undefined ? status.backupEveryNSyncs : prev.backupEveryNSyncs,
      lastBackupAt: status.lastBackupAt !== undefined ? status.lastBackupAt : prev.lastBackupAt,
      integrationConfigured:
        status.integrationConfigured !== undefined
          ? status.integrationConfigured
          : prev.integrationConfigured,
    };
    window.localStorage.setItem(`${DRIVE_PREFS_CACHE_PREFIX}${userId}`, JSON.stringify(next));
  } catch {}
}

function markDailyBackupTimestamp(userId: string, isoTime?: string) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      `${DAILY_BACKUP_STAMP_PREFIX}${userId}`,
      isoTime || new Date().toISOString()
    );
  } catch {}
}

function getLastDailyBackupTimestamp(userId: string): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(`${DAILY_BACKUP_STAMP_PREFIX}${userId}`);
    if (!raw) return 0;
    const ms = new Date(raw).getTime();
    return Number.isFinite(ms) ? ms : 0;
  } catch {
    return 0;
  }
}

function extractDriveApiError(res: { data: any; error?: string; status: number }): Error & {
  errorCode?: string;
  needsReconnect?: boolean;
  httpStatus?: number;
} {
  const msg =
    res.data?.error ||
    res.error ||
    (res.status === 0
      ? 'تعذر الوصول إلى الخادم السحابي حالياً.'
      : `HTTP ${res.status}`);
  const err = new Error(msg) as Error & {
    errorCode?: string;
    needsReconnect?: boolean;
    httpStatus?: number;
  };
  err.errorCode = res.data?.errorCode;
  err.needsReconnect = Boolean(res.data?.needsReconnect);
  err.httpStatus = res.status;
  return err;
}

export function collectSanitizedExtraSettings(userId?: string) {
  const uid = userId || getActiveUserId();
  const notif = db.getNotificationSettings(uid);
  const profile = db.getTeacherProfile(uid);
  return {
    notificationSettings: notif,
    teacherProfile: {
      name: profile.name,
      subject: profile.subject,
      phone: profile.phone || '',
      centerOrSchool: profile.centerOrSchool || '',
    },
    appSettings: {
      language: getAppLanguage(),
      theme: getStoredTheme(),
      hapticsEnabled: isHapticsEnabled(),
      animationSpeed: getAnimationSpeed(),
    },
  };
}

export function applyRestoredAppSettings(appSettings?: Record<string, any> | null) {
  if (!appSettings || typeof appSettings !== 'object') return;
  try {
    if (appSettings.theme === 'dark' || appSettings.theme === 'light') {
      setAppTheme(appSettings.theme as ThemeMode);
    }
    if (typeof appSettings.language === 'string' && (appSettings.language === 'ar' || appSettings.language === 'en')) {
      setAppLanguage(appSettings.language as AppLanguage);
    }
    if (typeof appSettings.hapticsEnabled === 'boolean') {
      setHapticsEnabled(appSettings.hapticsEnabled);
    }
    if (
      appSettings.animationSpeed === 'fast' ||
      appSettings.animationSpeed === 'balanced' ||
      appSettings.animationSpeed === 'relaxed'
    ) {
      setAnimationSpeed(appSettings.animationSpeed as AnimationSpeed);
    }
  } catch {}
}

function getDriveTokenHeaders(): Record<string, string> | undefined {
  const memTok = getInMemoryDriveAccessToken();
  return memTok ? { 'x-drive-access-token': memTok } : undefined;
}

export async function getDriveBackupStatus(userId?: string): Promise<DriveBackupStatus> {
  const uid = userId || getActiveUserId();
  const buildUnconfiguredStatus = (missing: string[]): DriveBackupStatus => ({
    connected: false,
    status: 'disconnected',
    authMode: 'none',
    googleEmail: null,
    googleName: null,
    folderName: 'Classy Backups',
    folderId: null,
    lastError: null,
    autoDailyEnabled: false,
    backupEveryNSyncs: 0,
    syncsSinceLastBackup: 0,
    retentionCount: 30,
    lastBackupAt: null,
    lastBackupFileId: null,
    lastBackupChecksum: null,
    verifiedBackupsCount: 0,
    encryption: {
      configured: false,
      keyVersion: 0,
      hasCustomPassphrase: false,
    },
    integrationConfigured: false,
    oauthConfigured: false,
    backupEncryptionConfigured: false,
    missingConfig: missing,
  });

  if (!isCloudApiConfigured()) {
    const unconfigured = buildUnconfiguredStatus(['VITE_CLOUDFLARE_WORKER_URL']);
    writeCachedDrivePrefs(uid, unconfigured);
    return unconfigured;
  }

  const res = await callAuthenticatedServerApi(uid, API_ROUTES.DRIVE_STATUS, {
    method: 'GET',
    timeoutMs: 15000,
  });
  if (res.data?.errorCode === 'CLOUD_CONFIG_REQUIRED') {
    const unconfigured = buildUnconfiguredStatus(['VITE_CLOUDFLARE_WORKER_URL']);
    writeCachedDrivePrefs(uid, unconfigured);
    return unconfigured;
  }
  if (!res.ok || !res.data?.success) {
    throw extractDriveApiError(res);
  }
  const status = { ...(res.data as DriveBackupStatus) };

  // In browser-preview session-only OAuth mode, the short-lived token lives strictly in memory
  if (status.connected && status.authMode === 'session' && !getInMemoryDriveAccessToken()) {
    status.connected = false;
    status.status = 'expired';
    status.sessionExpired = true;
  }

  writeCachedDrivePrefs(uid, status);
  if (status.lastBackupAt) {
    markDailyBackupTimestamp(uid, status.lastBackupAt);
  }
  return status;
}

export async function startGoogleDriveOAuthConnect(userId?: string): Promise<{
  success: boolean;
  googleEmail?: string;
  error?: string;
  authUrl?: string;
  needsManualOpen?: boolean;
}> {
  const uid = userId || getActiveUserId();
  const isNative = Capacitor.isNativePlatform();
  const platform = isNative ? 'android' : 'web';
  const clientOrigin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';

  const urlRes = await callAuthenticatedServerApi(
    uid,
    `${API_ROUTES.DRIVE_OAUTH_URL}?platform=${platform}&clientOrigin=${encodeURIComponent(clientOrigin)}`,
    { method: 'GET', timeoutMs: 15000 }
  );

  if (!urlRes.ok || !urlRes.data?.success || !urlRes.data?.authUrl) {
    throw extractDriveApiError(urlRes);
  }

  const authUrl = String(urlRes.data.authUrl);

  if (isNative) {
    const drivePlugin = (window as any)?.Capacitor?.Plugins?.DriveOAuthPlugin;
    if (drivePlugin && typeof drivePlugin.openAuthUrl === 'function') {
      await drivePlugin.openAuthUrl({ url: authUrl });
    } else {
      window.location.href = authUrl;
    }

    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => {
        window.removeEventListener('classy-drive-oauth-complete', onComplete as EventListener);
        resolve({ success: false, authUrl, needsManualOpen: true });
      }, 180000);

      const onComplete = (ev: CustomEvent<{ success: boolean; email?: string; error?: string }>) => {
        window.clearTimeout(timeout);
        window.removeEventListener('classy-drive-oauth-complete', onComplete as EventListener);
        if (ev.detail?.success) {
          resolve({ success: true, googleEmail: ev.detail.email });
        } else {
          resolve({ success: false, error: ev.detail?.error || 'OAuth cancelled' });
        }
      };

      window.addEventListener('classy-drive-oauth-complete', onComplete as EventListener);
    });
  }

  // Web popup flow (initiated directly from user interaction)
  const popup =
    typeof window !== 'undefined' && typeof window.open === 'function'
      ? window.open(
          authUrl,
          'classy_google_drive_oauth',
          'width=520,height=680,menubar=no,toolbar=no,status=no'
        )
      : null;

  if (!popup) {
    return {
      success: false,
      authUrl,
      needsManualOpen: true,
      error: 'يرجى فتح رابط مصادقة Google Drive أدناه لإكمال الربط.',
    };
  }

  return new Promise((resolve) => {
    let settled = false;
    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(pollTimer);
      window.clearTimeout(maxTimer);
    };

    const onMessage = (event: MessageEvent) => {
      const payload = event.data;
      if (!payload || payload.type !== 'CLASSY_DRIVE_OAUTH_RESULT') return;
      settled = true;
      cleanup();
      if (payload.success) {
        resolve({ success: true, googleEmail: payload.googleEmail });
      } else {
        resolve({ success: false, error: payload.error || 'فشل ربط Google Drive.' });
      }
    };

    const pollTimer = window.setInterval(() => {
      if (popup.closed && !settled) {
        settled = true;
        cleanup();
        resolve({ success: false, needsManualOpen: false });
      }
    }, 600);

    const maxTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve({ success: false, authUrl, needsManualOpen: true });
      }
    }, 180000);

    window.addEventListener('message', onMessage);
  });
}

export async function disconnectGoogleDrive(userId?: string): Promise<void> {
  const uid = userId || getActiveUserId();
  clearInMemoryDriveAccessToken();
  const res = await callAuthenticatedServerApi(uid, API_ROUTES.DRIVE_DISCONNECT, {
    method: 'POST',
    body: {},
    timeoutMs: 15000,
  });
  if (!res.ok || !res.data?.success) {
    throw extractDriveApiError(res);
  }
  writeCachedDrivePrefs(uid, {
    connected: false,
    autoDailyEnabled: false,
    backupEveryNSyncs: 0,
  });
}

export async function updateGoogleDriveSettings(
  patch: {
    autoDailyEnabled?: boolean;
    backupEveryNSyncs?: number;
    retentionCount?: number;
  },
  userId?: string
): Promise<DriveBackupStatus> {
  const uid = userId || getActiveUserId();
  const res = await callAuthenticatedServerApi(uid, API_ROUTES.DRIVE_SETTINGS, {
    method: 'POST',
    body: patch,
    timeoutMs: 15000,
  });
  if (!res.ok || !res.data?.success) {
    throw extractDriveApiError(res);
  }
  const status = res.data as DriveBackupStatus;
  writeCachedDrivePrefs(uid, status);
  return status;
}

export async function provisionOrFetchRecoveryKey(
  customPassphrase?: string,
  userId?: string
): Promise<{
  generatedRecoveryCode: string | null;
  hasCustomPassphrase: boolean;
  keyVersion: number;
}> {
  const uid = userId || getActiveUserId();
  const res = await callAuthenticatedServerApi(uid, API_ROUTES.DRIVE_RECOVERY_KEY, {
    method: 'POST',
    body: customPassphrase ? { customPassphrase } : {},
    timeoutMs: 15000,
  });
  if (!res.ok || !res.data?.success) {
    throw extractDriveApiError(res);
  }
  return {
    generatedRecoveryCode: res.data.generatedRecoveryCode || null,
    hasCustomPassphrase: Boolean(res.data.hasCustomPassphrase),
    keyVersion: Number(res.data.keyVersion || 1),
  };
}

export async function rotateRecoveryPassphrase(
  newPassphrase?: string,
  userId?: string
): Promise<{
  recoveryCode?: string;
  hasCustomPassphrase: boolean;
  keyVersion: number;
}> {
  const uid = userId || getActiveUserId();
  const res = await callAuthenticatedServerApi(uid, API_ROUTES.DRIVE_RECOVERY_KEY_ROTATE, {
    method: 'POST',
    body: newPassphrase ? { newPassphrase } : {},
    timeoutMs: 15000,
  });
  if (!res.ok || !res.data?.success) {
    throw extractDriveApiError(res);
  }
  return {
    recoveryCode: res.data.recoveryCode || undefined,
    hasCustomPassphrase: Boolean(res.data.hasCustomPassphrase),
    keyVersion: Number(res.data.keyVersion || 1),
  };
}

export async function triggerGoogleDriveBackup(
  triggerType: 'manual' | 'daily' | 'post_sync' = 'manual',
  userId?: string
): Promise<{
  backup: {
    id: string;
    driveFileId: string;
    fileName: string;
    checksumSha256: string;
    byteSize: number;
    recordCounts: DriveBackupCounts;
    createdAt: string;
    verifiedAt: string;
    encryptionMode: string;
  };
  generatedRecoveryCode?: string;
}> {
  const uid = userId || getActiveUserId();
  try {
    const extraSettings = collectSanitizedExtraSettings(uid);
    const res = await callAuthenticatedServerApi(uid, API_ROUTES.DRIVE_BACKUP, {
      method: 'POST',
      headers: getDriveTokenHeaders(),
      body: { triggerType, extraSettings },
      timeoutMs: 45000,
    });
    if (!res.ok || !res.data?.success) {
      throw extractDriveApiError(res);
    }

    const createdAt = res.data.backup?.createdAt || new Date().toISOString();
    markDailyBackupTimestamp(uid, createdAt);
    writeCachedDrivePrefs(uid, { lastBackupAt: createdAt, connected: true });

    try {
      notifyBackupOrRestoreEvent({
        eventType: 'backup_completed',
        userId: uid,
      });
    } catch {}

    return res.data;
  } catch (err: any) {
    try {
      notifyBackupOrRestoreEvent({
        eventType: 'backup_failed',
        detail: err?.message,
        userId: uid,
      });
    } catch {}
    throw err;
  }
}

export async function listGoogleDriveBackups(userId?: string): Promise<{
  folderId: string;
  folderName: string;
  backups: DriveBackupHistoryItem[];
}> {
  const uid = userId || getActiveUserId();
  const res = await callAuthenticatedServerApi(uid, API_ROUTES.DRIVE_BACKUPS, {
    method: 'GET',
    headers: getDriveTokenHeaders(),
    timeoutMs: 25000,
  });
  if (!res.ok || !res.data?.success) {
    throw extractDriveApiError(res);
  }
  return {
    folderId: res.data.folderId,
    folderName: res.data.folderName || 'Classy Backups',
    backups: Array.isArray(res.data.backups) ? res.data.backups : [],
  };
}

export async function previewGoogleDriveBackup(
  driveFileId: string,
  recoveryKey?: string,
  userId?: string
): Promise<DriveBackupPreview> {
  const uid = userId || getActiveUserId();
  const res = await callAuthenticatedServerApi(
    uid,
    `${API_ROUTES.DRIVE_BACKUPS}/${encodeURIComponent(driveFileId)}/preview`,
    {
      method: 'POST',
      headers: getDriveTokenHeaders(),
      body: recoveryKey ? { recoveryKey } : {},
      timeoutMs: 30000,
    }
  );
  if (!res.ok || !res.data?.success || !res.data?.preview) {
    throw extractDriveApiError(res);
  }
  return res.data.preview as DriveBackupPreview;
}

export async function restoreGoogleDriveBackup(
  driveFileId: string,
  options: {
    conflictMode: DriveBackupConflictMode;
    recoveryKey?: string;
  },
  userId?: string
): Promise<{
  success: boolean;
  conflictMode: DriveBackupConflictMode;
  checksumSha256: string;
  backupCreatedAt: string;
  restoredCounts: DriveBackupCounts;
  localRestoreCount?: { students: number; groups: number; sessions: number; payments: number };
}> {
  const uid = userId || getActiveUserId();
  try {
    const res = await callAuthenticatedServerApi(
      uid,
      `${API_ROUTES.DRIVE_BACKUPS}/${encodeURIComponent(driveFileId)}/restore`,
      {
        method: 'POST',
        headers: getDriveTokenHeaders(),
        body: {
          conflictMode: options.conflictMode,
          ...(options.recoveryKey ? { recoveryKey: options.recoveryKey } : {}),
        },
        timeoutMs: 45000,
      }
    );
    if (!res.ok || !res.data?.success || !res.data?.dataPackage) {
      throw extractDriveApiError(res);
    }

    const localRes = await applyDriveRestoredPackage(uid, {
      dataPackage: res.data.dataPackage as UserAccountDataPackage,
      conflictMode: options.conflictMode,
      serverSeq: res.data.serverSeq,
      notificationSettings: res.data.notificationSettings || null,
    });

    if (res.data.appSettings) {
      applyRestoredAppSettings(res.data.appSettings);
    }

    try {
      notifyBackupOrRestoreEvent({
        eventType: 'restore_completed',
        userId: uid,
      });
    } catch {}

    return {
      success: true,
      conflictMode: options.conflictMode,
      checksumSha256: res.data.checksumSha256,
      backupCreatedAt: res.data.backupCreatedAt,
      restoredCounts: res.data.restoredCounts,
      localRestoreCount: localRes.count,
    };
  } catch (err: any) {
    try {
      notifyBackupOrRestoreEvent({
        eventType: 'restore_failed',
        detail: err?.message,
        userId: uid,
      });
    } catch {}
    throw err;
  }
}

export async function deleteGoogleDriveBackup(
  driveFileId: string,
  userId?: string
): Promise<void> {
  const uid = userId || getActiveUserId();
  const res = await callAuthenticatedServerApi(
    uid,
    `${API_ROUTES.DRIVE_BACKUPS}/${encodeURIComponent(driveFileId)}`,
    {
      method: 'DELETE',
      headers: getDriveTokenHeaders(),
      timeoutMs: 20000,
    }
  );
  if (!res.ok || !res.data?.success) {
    throw extractDriveApiError(res);
  }
}

const inFlightAutoBackupUsers = new Set<string>();

export async function maybeRunDailyOrPostSyncBackup(
  userId?: string,
  meta?: { autoBackupStartedByServer?: boolean }
): Promise<void> {
  const uid = userId || getActiveUserId();
  if (!uid || uid === 'default_user') return;

  if (meta?.autoBackupStartedByServer) {
    markDailyBackupTimestamp(uid);
    return;
  }

  if (!isCloudApiConfigured()) {
    return;
  }

  const prefs = readCachedDrivePrefs(uid);
  if (!prefs || !prefs.connected || !prefs.autoDailyEnabled || prefs.integrationConfigured === false) {
    return;
  }

  const lastMs = Math.max(
    getLastDailyBackupTimestamp(uid),
    prefs.lastBackupAt ? new Date(prefs.lastBackupAt).getTime() || 0 : 0
  );
  if (Date.now() - lastMs < DAILY_INTERVAL_MS) {
    return;
  }

  if (inFlightAutoBackupUsers.has(uid)) return;
  inFlightAutoBackupUsers.add(uid);
  try {
    const net = await checkOverallConnectivity(true);
    if (!net.isOnline) return;
    await triggerGoogleDriveBackup('daily', uid);
  } catch {
    // Non-blocking background check; failures surface inside Settings status banner
  } finally {
    inFlightAutoBackupUsers.delete(uid);
  }
}

// Register strictly post-sync hook (never interferes with SQLite outbox live sync)
registerPostSyncHook(maybeRunDailyOrPostSyncBackup);
