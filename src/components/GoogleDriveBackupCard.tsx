import React, { useState, useEffect, useCallback } from 'react';
import { AppIcon } from './ui/AppIcon';
import { MintCard } from './ui/MintCard';
import { Toggle } from './ui/Toggle';
import { ToastType } from './ui/Toast';
import {
  deleteGoogleDriveBackup,
  disconnectGoogleDrive,
  DriveBackupConflictMode,
  DriveBackupHistoryItem,
  DriveBackupPreview,
  DriveBackupStatus,
  getDriveBackupStatus,
  listGoogleDriveBackups,
  previewGoogleDriveBackup,
  provisionOrFetchRecoveryKey,
  restoreGoogleDriveBackup,
  rotateRecoveryPassphrase,
  startGoogleDriveOAuthConnect,
  triggerGoogleDriveBackup,
  updateGoogleDriveSettings,
} from '../utils/googleDriveBackup';
import { formatSyncTimeArabic } from '../utils/storage';

interface GoogleDriveBackupCardProps {
  userId?: string;
  isEn: boolean;
  isActive: boolean;
  onDataRestored: () => void;
  onShowToast: (message: string, type?: ToastType) => void;
}

function formatBytesDisplay(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const GoogleDriveBackupCard: React.FC<GoogleDriveBackupCardProps> = ({
  userId,
  isEn,
  isActive,
  onDataRestored,
  onShowToast,
}) => {
  const [status, setStatus] = useState<DriveBackupStatus | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [pendingAuthUrl, setPendingAuthUrl] = useState<string | null>(null);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isLoadingBackups, setIsLoadingBackups] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [backups, setBackups] = useState<DriveBackupHistoryItem[]>([]);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [confirmDeleteFileId, setConfirmDeleteFileId] = useState<string | null>(null);

  // Recovery key / passphrase UI
  const [showRecoveryPanel, setShowRecoveryPanel] = useState(false);
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [customPassphrase, setCustomPassphrase] = useState('');
  const [isSavingKey, setIsSavingKey] = useState(false);

  // Preview & Restore Modal
  const [previewTargetFile, setPreviewTargetFile] = useState<DriveBackupHistoryItem | null>(null);
  const [previewData, setPreviewData] = useState<DriveBackupPreview | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [restoreRecoveryKey, setRestoreRecoveryKey] = useState('');
  const [conflictMode, setConflictMode] = useState<DriveBackupConflictMode>('merge_prefer_cloud');
  const [isRestoring, setIsRestoring] = useState(false);

  const loadStatus = useCallback(async () => {
    if (!userId) return;
    setIsLoadingStatus(true);
    setStatusError(null);
    try {
      const s = await getDriveBackupStatus(userId);
      setStatus(s);
    } catch (err: any) {
      setStatusError(err?.message || (isEn ? 'Unable to reach Drive backup service' : 'تعذر جلب حالة النسخ الاحتياطي في Google Drive'));
    } finally {
      setIsLoadingStatus(false);
    }
  }, [userId, isEn]);

  const loadBackups = useCallback(async () => {
    if (!userId) return;
    setIsLoadingBackups(true);
    try {
      const list = await listGoogleDriveBackups(userId);
      setBackups(list.backups);
      setStatusError(null);
    } catch (err: any) {
      const msg = err?.message || (isEn ? 'Failed to load Drive backups' : 'تعذر جلب قائمة النسخ من Google Drive');
      setStatusError(msg);
      if (err?.needsReconnect) {
        loadStatus();
      }
      onShowToast(msg, 'error');
    } finally {
      setIsLoadingBackups(false);
    }
  }, [userId, isEn, loadStatus, onShowToast]);

  useEffect(() => {
    if (!isActive || !userId) return;
    loadStatus();
  }, [isActive, userId, loadStatus]);

  useEffect(() => {
    const onOAuthDone = () => {
      setPendingAuthUrl(null);
      loadStatus();
    };
    window.addEventListener('classy-drive-oauth-complete', onOAuthDone as EventListener);
    return () => {
      window.removeEventListener('classy-drive-oauth-complete', onOAuthDone as EventListener);
    };
  }, [loadStatus]);

  const handleConnectDrive = async () => {
    if (!userId) return;
    setIsConnecting(true);
    setStatusError(null);
    setPendingAuthUrl(null);
    try {
      const res = await startGoogleDriveOAuthConnect(userId);
      if (res.success) {
        await loadStatus();
        onShowToast(
          isEn
            ? `Google Drive connected (${res.googleEmail || 'ready'})!`
            : `تم ربط Google Drive بنجاح (${res.googleEmail || 'جاهز'})!`,
          'success'
        );
      } else if (res.needsManualOpen && res.authUrl) {
        setPendingAuthUrl(res.authUrl);
        if (res.error) setStatusError(res.error);
      } else if (res.error) {
        setStatusError(res.error);
        onShowToast(res.error, 'error');
      }
    } catch (err: any) {
      const msg = err?.message || (isEn ? 'Failed to initiate Google Drive connection' : 'تعذر بدء ربط Google Drive');
      setStatusError(msg);
      onShowToast(msg, 'error');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnectDrive = async () => {
    if (!userId) return;
    setConfirmDisconnect(false);
    setIsConnecting(true);
    try {
      await disconnectGoogleDrive(userId);
      setBackups([]);
      setShowHistory(false);
      await loadStatus();
      onShowToast(
        isEn ? 'Google Drive disconnected. Your existing Drive backups remain untouched.' : 'تم فصل Google Drive. تظل نسخك المحفوظة في Drive بأمان.',
        'info'
      );
    } catch (err: any) {
      onShowToast(err?.message || (isEn ? 'Failed to disconnect Drive' : 'تعذر فصل Google Drive'), 'error');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleBackupNow = async () => {
    if (!userId) return;
    setIsBackingUp(true);
    setStatusError(null);
    try {
      const res = await triggerGoogleDriveBackup('manual', userId);
      if (res.generatedRecoveryCode) {
        setGeneratedKey(res.generatedRecoveryCode);
        setShowRecoveryPanel(true);
      }
      await loadStatus();
      if (showHistory) {
        await loadBackups();
      }
      onShowToast(
        isEn
          ? `Encrypted backup uploaded (${res.backup.recordCounts.students} students, ${res.backup.recordCounts.sessions} sessions).`
          : `تم رفع النسخة المشفرة بنجاح (${res.backup.recordCounts.students} طالب، ${res.backup.recordCounts.sessions} حصة).`,
        'success'
      );
    } catch (err: any) {
      const msg = err?.message || (isEn ? 'Encrypted Drive backup failed' : 'فشل رفع النسخة الاحتياطية إلى Google Drive');
      setStatusError(msg);
      if (err?.needsReconnect) {
        loadStatus();
      }
      onShowToast(msg, 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleUpdateSchedule = async (patch: {
    autoDailyEnabled?: boolean;
    backupEveryNSyncs?: number;
    retentionCount?: number;
  }) => {
    if (!userId) return;
    try {
      const updated = await updateGoogleDriveSettings(patch, userId);
      setStatus(updated);
      onShowToast(isEn ? 'Backup schedule updated.' : 'تم تحديث جدولة النسخ الاحتياطي.', 'success');
    } catch (err: any) {
      onShowToast(err?.message || (isEn ? 'Failed to update backup settings' : 'تعذر تحديث إعدادات النسخ'), 'error');
    }
  };

  const handleToggleHistory = async () => {
    const next = !showHistory;
    setShowHistory(next);
    if (next) {
      await loadBackups();
    }
  };

  const handleGenerateOrRotateKey = async (useCustom: boolean) => {
    if (!userId) return;
    if (useCustom && customPassphrase.trim().length < 6) {
      onShowToast(
        isEn ? 'Passphrase must be at least 6 characters.' : 'كلمة مرور التشفير يجب ألا تقل عن 6 أحرف.',
        'error'
      );
      return;
    }
    setIsSavingKey(true);
    try {
      const res = status?.encryption?.configured
        ? await rotateRecoveryPassphrase(useCustom ? customPassphrase.trim() : undefined, userId)
        : await provisionOrFetchRecoveryKey(useCustom ? customPassphrase.trim() : undefined, userId);
      if ('recoveryCode' in res && res.recoveryCode) {
        setGeneratedKey(res.recoveryCode);
      } else if ('generatedRecoveryCode' in res && res.generatedRecoveryCode) {
        setGeneratedKey(res.generatedRecoveryCode);
      } else {
        setGeneratedKey(null);
      }
      setCustomPassphrase('');
      await loadStatus();
      onShowToast(
        useCustom
          ? isEn
            ? 'Custom encryption passphrase saved.'
            : 'تم حفظ كلمة مرور التشفير الخاصة بك.'
          : isEn
          ? 'Recovery key generated! Save it in a safe place.'
          : 'تم توليد كود الاسترداد! احتفظ به في مكان آمن.',
        'success'
      );
    } catch (err: any) {
      onShowToast(err?.message || (isEn ? 'Failed to update backup key' : 'تعذر تحديث مفتاح التشفير'), 'error');
    } finally {
      setIsSavingKey(false);
    }
  };

  const openRestorePreview = async (item: DriveBackupHistoryItem) => {
    setPreviewTargetFile(item);
    setPreviewData(null);
    setPreviewError(null);
    setConflictMode('merge_prefer_cloud');
    setIsLoadingPreview(true);
    try {
      const preview = await previewGoogleDriveBackup(item.driveFileId, restoreRecoveryKey || undefined, userId);
      setPreviewData(preview);
    } catch (err: any) {
      setPreviewError(err?.message || (isEn ? 'Failed to decrypt & verify backup preview' : 'تعذر التحقق من النسخة الاحتياطية'));
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const retryPreviewWithKey = async () => {
    if (!previewTargetFile) return;
    setIsLoadingPreview(true);
    setPreviewError(null);
    try {
      const preview = await previewGoogleDriveBackup(
        previewTargetFile.driveFileId,
        restoreRecoveryKey.trim() || undefined,
        userId
      );
      setPreviewData(preview);
    } catch (err: any) {
      setPreviewError(err?.message || (isEn ? 'Invalid key or corrupted backup' : 'كود الاسترداد غير صحيح أو الملف تالف'));
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!previewTargetFile || !userId) return;
    setIsRestoring(true);
    setPreviewError(null);
    try {
      const res = await restoreGoogleDriveBackup(
        previewTargetFile.driveFileId,
        {
          conflictMode,
          recoveryKey: restoreRecoveryKey.trim() || undefined,
        },
        userId
      );
      setPreviewTargetFile(null);
      setPreviewData(null);
      setRestoreRecoveryKey('');
      onDataRestored();
      onShowToast(
        isEn
          ? `Backup restored (${res.restoredCounts.students} students, ${res.restoredCounts.groups} groups, ${res.restoredCounts.sessions} sessions).`
          : `تمت الاستعادة بنجاح (${res.restoredCounts.students} طالب، ${res.restoredCounts.groups} مجموعة، ${res.restoredCounts.sessions} حصة).`,
        'success'
      );
    } catch (err: any) {
      setPreviewError(err?.message || (isEn ? 'Restore failed. Local & cloud data left unchanged.' : 'فشلت الاستعادة. بقيت بياناتك الحالية دون تغيير.'));
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDeleteOldBackup = async (fileId: string) => {
    if (!userId) return;
    setConfirmDeleteFileId(null);
    try {
      await deleteGoogleDriveBackup(fileId, userId);
      await loadBackups();
      await loadStatus();
      onShowToast(isEn ? 'Old backup version removed from Google Drive.' : 'تم حذف النسخة القديمة من Google Drive.', 'info');
    } catch (err: any) {
      onShowToast(err?.message || (isEn ? 'Cannot delete backup' : 'تعذر حذف النسخة'), 'error');
    }
  };

  const isIntegrationConfigured = status ? status.integrationConfigured !== false : true;
  const missingConfigVars = Array.isArray(status?.missingConfig) ? status!.missingConfig : [];
  const isConnected = isIntegrationConfigured && Boolean(status?.connected);
  const needsReconnect =
    isIntegrationConfigured && (status?.status === 'revoked' || status?.status === 'expired');

  const handleToggleConnection = (nextChecked: boolean) => {
    if (isConnecting || !isIntegrationConfigured) return;
    if (nextChecked) {
      setConfirmDisconnect(false);
      handleConnectDrive();
    } else {
      setConfirmDisconnect(true);
    }
  };

  const statusBadge = !isIntegrationConfigured
    ? {
        label: isEn ? 'Setup Required' : 'يتطلب إعداداً',
        cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35',
      }
    : isConnected
    ? {
        label: isEn ? 'Connected' : 'متصل',
        cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      }
    : needsReconnect
    ? {
        label: isEn ? 'Disconnected · Reconnect' : 'غير متصل · يتطلب إعادة ربط',
        cls: 'bg-orange/15 text-orange border-orange/35',
      }
    : {
        label: isEn ? 'Disconnected' : 'غير متصل',
        cls: 'bg-slate/10 text-slate border-line',
      };

  return (
    <>
      <MintCard className="bg-mint-soft p-4 sm:p-5 space-y-3.5">
        {/* Header + Connect Google Drive Toggle Row */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-page flex items-center justify-center text-navy shrink-0 shadow-xs">
              <AppIcon name="shieldCheck" size={20} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="t-card text-navy font-bold leading-tight">
                  {isEn ? 'Connect Google Drive' : 'ربط Google Drive'}
                </h3>
                <span
                  data-testid="google-drive-connection-status"
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusBadge.cls}`}
                >
                  {statusBadge.label}
                </span>
              </div>
              <p className="t-meta text-slate text-xs mt-0.5 leading-snug">
                {isConnected && status?.googleEmail
                  ? isEn
                    ? `${status.googleEmail} · Folder: ${status.folderName}`
                    : `${status.googleEmail} · مجلد "${status.folderName}"`
                  : isEn
                  ? 'Personal encrypted backups (AES-256-GCM) in your Google Drive'
                  : 'نسخ احتياطية مشفرة (AES-256-GCM) تُحفظ في حسابك الشخصي على Google Drive'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Toggle
              id="settings-connect-google-drive-toggle"
              checked={isConnected}
              disabled={isConnecting || !isIntegrationConfigured}
              onChange={handleToggleConnection}
              ariaLabel={isEn ? 'Connect Google Drive' : 'ربط Google Drive'}
            />
            <button
              type="button"
              onClick={loadStatus}
              disabled={isLoadingStatus}
              className="w-8 h-8 rounded-full bg-page border border-line flex items-center justify-center text-slate hover:text-navy shrink-0 cursor-pointer"
              title={isEn ? 'Refresh status' : 'تحديث الحالة'}
            >
              <AppIcon name="refresh" size={14} className={isLoadingStatus ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {!isIntegrationConfigured && (
          <div
            data-testid="google-drive-config-required"
            className="p-3 rounded-2xl bg-page border border-amber-500/35 flex items-start gap-2.5"
          >
            <AppIcon name="warning" size={18} weight="fill" className="text-amber-600 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1 text-start">
              <p className="text-xs font-bold text-navy">
                {isEn
                  ? 'Google Drive Backup Configuration Required'
                  : 'يتطلب تفعيل إعدادات النسخ الاحتياطي عبر Google Drive'}
              </p>
              <p className="text-[11px] text-slate leading-relaxed">
                {isEn
                  ? 'This feature is disabled in preview until Google OAuth and backup encryption environment variables are configured before deployment. Local device storage, sync, and JSON export continue working normally.'
                  : 'تم تعطيل ربط Google Drive مؤقتاً لعدم ضبط متغيرات البيئة الخاصة بـ Google OAuth وتشفير النسخ الاحتياطي قبل النشر. جميع بيانات التطبيق والتصدير المحلي تعمل بشكل طبيعي.'}
              </p>
              {missingConfigVars.length > 0 && (
                <p className="font-mono text-[10px] text-slate break-all">
                  {isEn ? 'Missing variables: ' : 'المتغيرات المطلوبة: '}
                  {missingConfigVars.join(', ')}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Confirm disconnect when toggled off */}
        {confirmDisconnect && (
          <div className="p-3 rounded-2xl bg-page border border-coral/35 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-navy">
              {isEn
                ? 'Disconnect Google Drive? Your saved Drive backups remain untouched.'
                : 'هل تريد فصل حساب Google Drive؟ تظل نسخك الاحتياطية في Drive بأمان.'}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleDisconnectDrive}
                className="px-3 h-8 rounded-xl bg-coral text-white text-xs font-bold cursor-pointer"
              >
                {isEn ? 'Confirm Disconnect' : 'تأكيد الفصل'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDisconnect(false)}
                className="btn-soft px-2.5 h-8 text-xs"
              >
                {isEn ? 'Cancel' : 'إلغاء'}
              </button>
            </div>
          </div>
        )}

        {/* Reconnect / Error Alert Banner */}
        {(needsReconnect || status?.lastError || statusError) && (
          <div className="p-3 rounded-2xl bg-page border border-coral/35 flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0">
              <AppIcon name="shieldWarning" size={18} weight="fill" className="text-coral shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-navy">
                  {needsReconnect
                    ? isEn
                      ? 'Google Drive authorization needed'
                      : 'يتطلب إعادة مصادقة Google Drive'
                    : isEn
                    ? 'Drive Backup Notice'
                    : 'تنبيه النسخ الاحتياطي'}
                </p>
                <p className="text-[11px] text-slate mt-0.5 leading-snug break-words">
                  {statusError ||
                    status?.lastError ||
                    (status?.sessionExpired
                      ? isEn
                        ? 'Your temporary browser Drive session ended. Click Connect to sign in again.'
                        : 'انتهت جلسة المتصفح المؤقتة لـ Google Drive. اضغط ربط لتسجيل الدخول مجدداً.'
                      : '')}
                </p>
              </div>
            </div>
            {needsReconnect && (
              <button
                type="button"
                onClick={handleConnectDrive}
                disabled={isConnecting}
                className="btn-orange px-3 py-1.5 text-xs shrink-0"
              >
                {isEn ? 'Reconnect' : 'إعادة الربط'}
              </button>
            )}
          </div>
        )}

        {/* Fallback manual authorization link if browser blocked popup */}
        {pendingAuthUrl && (
          <div className="p-3 rounded-2xl bg-page border border-line flex items-center justify-between gap-2.5">
            <span className="text-xs font-bold text-navy">
              {isEn ? 'Complete Google Drive sign-in:' : 'أكمل تسجيل الدخول في Google Drive:'}
            </span>
            <a
              href={pendingAuthUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setPendingAuthUrl(null)}
              className="btn-navy px-3.5 py-1.5 text-xs shrink-0 no-underline"
            >
              {isEn ? 'Open Google' : 'فتح صفحة Google'}
            </a>
          </div>
        )}

        {/* Primary Action Row */}
        {!isConnected ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleConnectDrive}
              disabled={isConnecting || !isIntegrationConfigured}
              className="btn-navy px-4 h-10 text-xs flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <AppIcon name={isConnecting ? 'refresh' : 'cloudCheck'} size={16} className={isConnecting ? 'animate-spin' : ''} />
              <span>
                {!isIntegrationConfigured
                  ? isEn
                    ? 'Google Drive Not Configured'
                    : 'Google Drive غير مهيأ بعد'
                  : isConnecting
                  ? isEn
                    ? 'Connecting...'
                    : 'جاري فتح Google...'
                  : needsReconnect
                  ? isEn
                    ? 'Reconnect Google Drive'
                    : 'إعادة ربط Google Drive'
                  : isEn
                  ? 'Sign in with Google & Connect Drive'
                  : 'تسجيل الدخول وربط Google Drive'}
              </span>
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleBackupNow}
                disabled={isBackingUp}
                className="btn-orange px-4 h-9 min-h-[36px] text-xs flex items-center gap-1.5"
              >
                <AppIcon name={isBackingUp ? 'refresh' : 'upload'} size={15} className={isBackingUp ? 'animate-spin' : ''} />
                <span>
                  {isBackingUp
                    ? isEn
                      ? 'Encrypting & Uploading...'
                      : 'جاري التشفير والرفع...'
                    : isEn
                    ? 'Backup Now'
                    : 'نسخ احتياطي الآن'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleHistory}
                className="btn-soft px-3.5 h-9 min-h-[36px] text-xs flex items-center gap-1.5"
              >
                <AppIcon name="database" size={15} />
                <span>
                  {showHistory
                    ? isEn
                      ? 'Hide Backups'
                      : 'إخفاء السجل'
                    : isEn
                    ? `Versions (${status?.verifiedBackupsCount || 0})`
                    : `سجل النسخ (${status?.verifiedBackupsCount || 0})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowRecoveryPanel((v) => !v)}
                className="btn-soft px-3.5 h-9 min-h-[36px] text-xs flex items-center gap-1.5"
              >
                <AppIcon name="key" size={15} />
                <span>{isEn ? 'Encryption Key' : 'مفتاح التشفير'}</span>
              </button>

              {!confirmDisconnect ? (
                <button
                  type="button"
                  onClick={() => setConfirmDisconnect(true)}
                  className="btn-soft px-3 h-9 min-h-[36px] text-xs text-coral ms-auto"
                >
                  {isEn ? 'Disconnect' : 'فصل الحساب'}
                </button>
              ) : (
                <div className="flex items-center gap-1.5 ms-auto">
                  <button
                    type="button"
                    onClick={handleDisconnectDrive}
                    className="px-3 h-8 rounded-xl bg-coral text-white text-xs font-bold cursor-pointer"
                  >
                    {isEn ? 'Confirm' : 'تأكيد الفصل'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect(false)}
                    className="btn-soft px-2.5 h-8 text-xs"
                  >
                    {isEn ? 'Cancel' : 'إلغاء'}
                  </button>
                </div>
              )}
            </div>

            {/* Last Backup Metadata + Integrity Checksum */}
            <div className="p-2.5 rounded-2xl bg-page/80 border border-line/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <AppIcon
                  name={status?.lastBackupAt ? 'checkCircle' : 'clock'}
                  size={15}
                  className={status?.lastBackupAt ? 'text-teal shrink-0' : 'text-slate shrink-0'}
                />
                <span className="font-bold text-navy truncate">
                  {status?.lastBackupAt
                    ? isEn
                      ? `Last verified backup: ${formatSyncTimeArabic(status.lastBackupAt)}`
                      : `آخر نسخة موثقة: ${formatSyncTimeArabic(status.lastBackupAt)}`
                    : isEn
                    ? 'No Drive backups created yet'
                    : 'لم يتم إنشاء نسخة على Drive بعد'}
                </span>
              </div>
              {status?.lastBackupChecksum && (
                <span className="font-mono text-[10px] text-slate px-2 py-0.5 rounded-lg bg-mint-soft border border-line/60">
                  SHA256: {status.lastBackupChecksum.slice(0, 12)}…
                </span>
              )}
            </div>

            {/* Automatic Backup Schedule & Retention Controls */}
            <div className="space-y-2.5 pt-2 border-t border-line/70">
              <div className="flex items-center justify-between p-2.5 rounded-2xl bg-page border border-line/70">
                <div className="min-w-0 pe-2">
                  <span className="text-xs font-bold text-navy block">
                    {isEn ? 'Automatic Daily Backup' : 'نسخ احتياطي يومي تلقائي'}
                  </span>
                  <span className="text-[10px] text-slate block">
                    {isEn
                      ? 'Automatically encrypt & upload once every 24h after sync'
                      : 'رفع نسخة مشفرة تلقائياً مرة كل 24 ساعة بعد المزامنة'}
                  </span>
                </div>
                <Toggle
                  checked={Boolean(status?.autoDailyEnabled)}
                  onChange={(val) => handleUpdateSchedule({ autoDailyEnabled: val })}
                  ariaLabel="Automatic Daily Drive Backup"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate block">
                  {isEn ? 'Auto-backup after synced changes:' : 'نسخ تلقائي بعد عدد من المزامنات:'}
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {[
                    { val: 0, label: isEn ? 'Off' : 'إيقاف' },
                    { val: 5, label: isEn ? 'Every 5 syncs' : 'كل 5 مزامنات' },
                    { val: 10, label: isEn ? 'Every 10 syncs' : 'كل 10 مزامنات' },
                    { val: 25, label: isEn ? 'Every 25 syncs' : 'كل 25 مزامنة' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => handleUpdateSchedule({ backupEveryNSyncs: opt.val })}
                      className={`chip ${status?.backupEveryNSyncs === opt.val ? 'chip-active' : ''}`}
                    >
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate block">
                  {isEn ? 'Backup versions to keep in Drive:' : 'عدد النسخ التاريخية المحتفظ بها في Drive:'}
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {[10, 30, 60].map((ret) => (
                    <button
                      key={ret}
                      type="button"
                      onClick={() => handleUpdateSchedule({ retentionCount: ret })}
                      className={`chip ${status?.retentionCount === ret ? 'chip-active' : ''}`}
                    >
                      <span>{isEn ? `${ret} versions` : `${ret} نسخة`}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Encryption Recovery Key / Passphrase Panel */}
        {showRecoveryPanel && (
          <div className="p-3 rounded-2xl bg-page border border-line space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AppIcon name="lock" size={16} className="text-navy" />
                <span className="text-xs font-bold text-navy">
                  {isEn ? 'AES-256-GCM Recovery Key' : 'مفتاح التشفير والاسترداد'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowRecoveryPanel(false)}
                className="text-slate hover:text-navy cursor-pointer"
              >
                <AppIcon name="close" size={15} />
              </button>
            </div>
            <p className="text-[11px] text-slate leading-relaxed">
              {isEn
                ? 'Backups decrypt automatically on your signed-in account across phones. Save a Recovery Code or custom passphrase for offline/independent recovery.'
                : 'تُفك النسخ تلقائياً عند تسجيل الدخول بحسابك على أي هاتف. يمكنك أيضاً حفظ كود استرداد أو تعيين كلمة مرور تشفير مستقلة.'}
            </p>

            {generatedKey && (
              <div className="p-2.5 rounded-xl bg-mint-soft border border-teal/30 flex items-center justify-between gap-2">
                <code className="font-mono text-xs font-bold text-navy select-all">{generatedKey}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(generatedKey).catch(() => {});
                    onShowToast(isEn ? 'Recovery code copied!' : 'تم نسخ كود الاسترداد!', 'success');
                  }}
                  className="btn-soft px-2.5 py-1 text-[11px]"
                >
                  {isEn ? 'Copy' : 'نسخ'}
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="password"
                value={customPassphrase}
                onChange={(e) => setCustomPassphrase(e.target.value)}
                placeholder={isEn ? 'Optional custom passphrase (min 6 chars)' : 'كلمة مرور اختيارية للتشفير (6 أحرف+)'}
                className="classy-input flex-1 text-xs"
              />
              <button
                type="button"
                disabled={isSavingKey}
                onClick={() => handleGenerateOrRotateKey(true)}
                className="btn-navy px-3 text-xs h-9"
              >
                {isEn ? 'Set Passphrase' : 'حفظ كلمة المرور'}
              </button>
              <button
                type="button"
                disabled={isSavingKey}
                onClick={() => handleGenerateOrRotateKey(false)}
                className="btn-soft px-3 text-xs h-9"
              >
                {isEn ? 'New Recovery Code' : 'توليد كود جديد'}
              </button>
            </div>
          </div>
        )}

        {/* Drive Backup History List */}
        {showHistory && isConnected && (
          <div className="pt-2 border-t border-line/70 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-navy">
                {isEn ? 'Google Drive Backup History' : 'النسخ الاحتياطية المحفوظة في Drive'}
              </span>
              <button
                type="button"
                onClick={loadBackups}
                disabled={isLoadingBackups}
                className="text-[11px] font-bold text-teal flex items-center gap-1 cursor-pointer"
              >
                <AppIcon name="refresh" size={13} className={isLoadingBackups ? 'animate-spin' : ''} />
                <span>{isEn ? 'Refresh' : 'تحديث القائمة'}</span>
              </button>
            </div>

            {isLoadingBackups ? (
              <div className="p-4 text-center text-xs text-slate">
                {isEn ? 'Loading encrypted backups from Google Drive...' : 'جاري قراءة النسخ من Google Drive...'}
              </div>
            ) : backups.length === 0 ? (
              <div className="p-4 rounded-2xl bg-page border border-line text-center text-xs text-slate">
                {isEn
                  ? 'No backups found in Classy Backups folder yet. Tap "Backup Now" above.'
                  : 'لا توجد نسخ احتياطية بعد في مجلد Classy Backups. اضغط "نسخ احتياطي الآن".'}
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pe-1">
                {backups.map((b, idx) => (
                  <div
                    key={b.driveFileId}
                    className="p-3 rounded-2xl bg-page border border-line flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-navy truncate">{b.fileName}</span>
                        {idx === 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-mint-soft text-teal">
                            {isEn ? 'Latest' : 'الأحدث'}
                          </span>
                        )}
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate/10 text-slate">
                          {b.triggerType === 'daily'
                            ? isEn
                              ? 'Daily'
                              : 'يومي'
                            : b.triggerType === 'post_sync'
                            ? isEn
                              ? 'Auto'
                              : 'تلقائي'
                            : isEn
                            ? 'Manual'
                            : 'يدوي'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate mt-0.5">
                        {formatSyncTimeArabic(b.createdAt)} · {formatBytesDisplay(b.byteSize)}
                        {b.recordCounts
                          ? isEn
                            ? ` · ${b.recordCounts.students} students · ${b.recordCounts.sessions} lessons`
                            : ` · ${b.recordCounts.students} طالب · ${b.recordCounts.sessions} حصة`
                          : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openRestorePreview(b)}
                        className="btn-navy px-3 py-1.5 text-[11px]"
                      >
                        {isEn ? 'Preview & Restore' : 'معاينة واستعادة'}
                      </button>
                      {backups.length > 1 &&
                        (confirmDeleteFileId === b.driveFileId ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteOldBackup(b.driveFileId)}
                              className="px-2.5 h-8 rounded-xl bg-coral text-white text-[11px] font-bold cursor-pointer"
                            >
                              {isEn ? 'Confirm' : 'حذف'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteFileId(null)}
                              className="btn-soft px-2 h-8 text-[11px]"
                            >
                              {isEn ? 'Cancel' : 'إلغاء'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFileId(b.driveFileId)}
                            className="w-8 h-8 rounded-xl bg-mint-soft text-slate hover:text-coral flex items-center justify-center cursor-pointer"
                            title={isEn ? 'Delete old version' : 'حذف نسخة قديمة'}
                          >
                            <AppIcon name="trash" size={14} />
                          </button>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </MintCard>

      {/* Preview & Conflict Resolution Restore Modal */}
      {previewTargetFile && (
        <div
          className="fixed inset-0 z-50 bg-navy/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !isRestoring && setPreviewTargetFile(null)}
        >
          <div
            className="w-full sm:max-w-lg bg-page rounded-t-3xl sm:rounded-3xl border border-line p-5 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-mint-soft flex items-center justify-center text-navy">
                  <AppIcon name="shieldCheck" size={18} weight="duotone" />
                </div>
                <div>
                  <h4 className="t-card text-navy font-bold">
                    {isEn ? 'Verify & Restore Backup' : 'معاينة واستعادة النسخة الاحتياطية'}
                  </h4>
                  <p className="text-[11px] text-slate">{previewTargetFile.fileName}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => setPreviewTargetFile(null)}
                className="w-8 h-8 rounded-full bg-mint-soft flex items-center justify-center text-navy cursor-pointer"
              >
                <AppIcon name="close" size={15} />
              </button>
            </div>

            {isLoadingPreview ? (
              <div className="p-6 text-center space-y-2">
                <AppIcon name="refresh" size={24} className="animate-spin text-navy mx-auto" />
                <p className="text-xs font-bold text-slate">
                  {isEn
                    ? 'Downloading, decrypting AES-256-GCM & verifying SHA-256...'
                    : 'جاري التحميل وفك التشفير والتحقق من سلامة البيانات...'}
                </p>
              </div>
            ) : previewError ? (
              <div className="p-3.5 rounded-2xl bg-coral/10 border border-coral/35 space-y-2.5">
                <p className="text-xs font-bold text-coral">{previewError}</p>
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    value={restoreRecoveryKey}
                    onChange={(e) => setRestoreRecoveryKey(e.target.value)}
                    placeholder={isEn ? 'Enter Recovery Code or Passphrase...' : 'أدخل كود أو كلمة مرور الاسترداد...'}
                    className="classy-input flex-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={retryPreviewWithKey}
                    className="btn-navy px-3 text-xs h-9"
                  >
                    {isEn ? 'Decrypt' : 'فك التشفير'}
                  </button>
                </div>
              </div>
            ) : previewData ? (
              <>
                <div className="p-3 rounded-2xl bg-mint-soft border border-line space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-teal flex items-center gap-1">
                      <AppIcon name="checkCircle" size={14} />
                      <span>
                        {isEn ? 'AES-256-GCM & SHA-256 Verified' : 'تم التحقق من التشفير وسلامة البيانات'}
                      </span>
                    </span>
                    <span className="font-mono text-[10px] text-slate">
                      {previewData.checksumSha256.slice(0, 12)}…
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    {[
                      {
                        label: isEn ? 'Students' : 'الطلاب',
                        bkp: previewData.backupCounts.students,
                        cur: previewData.currentCloudCounts.students,
                      },
                      {
                        label: isEn ? 'Groups' : 'المجموعات',
                        bkp: previewData.backupCounts.groups,
                        cur: previewData.currentCloudCounts.groups,
                      },
                      {
                        label: isEn ? 'Lessons' : 'الحصص',
                        bkp: previewData.backupCounts.sessions,
                        cur: previewData.currentCloudCounts.sessions,
                      },
                      {
                        label: isEn ? 'Payments' : 'المدفوعات',
                        bkp: previewData.backupCounts.payments,
                        cur: previewData.currentCloudCounts.payments,
                      },
                    ].map((stat) => (
                      <div key={stat.label} className="p-2 rounded-xl bg-page border border-line/60 text-center">
                        <span className="text-[10px] text-slate block">{stat.label}</span>
                        <span className="text-sm font-extrabold text-navy block">{stat.bkp}</span>
                        <span className="text-[10px] text-slate/80 block">
                          {isEn ? `Now: ${stat.cur}` : `الحالي: ${stat.cur}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Conflict Resolution Choice */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-navy block">
                    {isEn ? 'Choose Restore Strategy:' : 'اختر طريقة الاستعادة عند وجود بيانات حالية:'}
                  </label>
                  {[
                    {
                      id: 'merge_prefer_cloud' as DriveBackupConflictMode,
                      title: isEn ? 'Safe Merge (Keep Newer Changes — Recommended)' : 'دمج آمن مع الاحتفاظ بالأحدث (موصى به)',
                      desc: isEn
                        ? 'Restores missing records and keeps any newer edits you already synced.'
                        : 'يستعيد السجلات المفقودة ويحافظ على أي تعديلات أحدث مسجلة لديك.',
                    },
                    {
                      id: 'merge_prefer_backup' as DriveBackupConflictMode,
                      title: isEn ? 'Merge & Prefer Backup Versions' : 'دمج وتفضيل بيانات النسخة الاحتياطية',
                      desc: isEn
                        ? 'Keeps extra records not in backup, but overwrites conflicting items with backup values.'
                        : 'يحتفظ بالسجلات الإضافية ويعتمد قيم النسخة الاحتياطية عند التضارب.',
                    },
                    {
                      id: 'replace_all' as DriveBackupConflictMode,
                      title: isEn ? 'Replace All Data Cleanly' : 'استبدال كامل النظيف',
                      desc: isEn
                        ? 'Replaces current teacher records completely with this verified backup snapshot.'
                        : 'يستبدل جميع البيانات الحالية بهذه النسخة الاحتياطية بالكامل (مناسب لهاتف جديد).',
                    },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className={`p-3 rounded-2xl border flex items-start gap-2.5 cursor-pointer transition-colors ${
                        conflictMode === opt.id
                          ? 'bg-mint-soft border-navy'
                          : 'bg-page border-line'
                      }`}
                    >
                      <input
                        type="radio"
                        name="drive_restore_mode"
                        checked={conflictMode === opt.id}
                        onChange={() => setConflictMode(opt.id)}
                        className="mt-1 accent-navy"
                      />
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-navy block">{opt.title}</span>
                        <span className="text-[11px] text-slate block mt-0.5 leading-snug">{opt.desc}</span>
                      </div>
                    </label>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={() => setPreviewTargetFile(null)}
                    className="btn-soft px-4 h-10 text-xs"
                  >
                    {isEn ? 'Cancel' : 'إلغاء'}
                  </button>
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={handleConfirmRestore}
                    className="btn-orange px-5 h-10 text-xs flex items-center gap-1.5"
                  >
                    <AppIcon name={isRestoring ? 'refresh' : 'download'} size={15} className={isRestoring ? 'animate-spin' : ''} />
                    <span>
                      {isRestoring
                        ? isEn
                          ? 'Restoring Atomically...'
                          : 'جاري الاستعادة...'
                        : isEn
                        ? 'Restore Backup Now'
                        : 'تنفيذ الاستعادة الآن'}
                    </span>
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
};
