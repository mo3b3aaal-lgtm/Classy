import React, { useState } from 'react';
import { BottomSheet } from './ui/BottomSheet';
import { AppIcon } from './ui/AppIcon';
import { db } from '../utils/storage';
import { useTranslation } from '../utils/i18n';

interface BackendTransitionModalProps {
  isOpen: boolean;
  onTransitionComplete: (mode: 'start_fresh' | 'keep_and_requeue', requeuedOps: number) => void;
}

export const BackendTransitionModal: React.FC<BackendTransitionModalProps> = ({
  isOpen,
  onTransitionComplete,
}) => {
  const { language } = useTranslation();
  const isEn = language.startsWith('en');

  const [isProcessing, setIsProcessing] = useState(false);
  const [confirmStartFresh, setConfirmStartFresh] = useState(false);
  const [backupDownloaded, setBackupDownloaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleDownloadJsonBackup = () => {
    try {
      const jsonStr = db.exportAccountBackup();
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `classy-pre-upgrade-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupDownloaded(true);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isEn ? 'Could not export local safety backup.' : 'تعذر تصدير النسخة الاحتياطية المحلية.')
      );
    }
  };

  const handleConfirmChoice = async (mode: 'start_fresh' | 'keep_and_requeue') => {
    if (mode === 'start_fresh' && !confirmStartFresh) {
      setConfirmStartFresh(true);
      return;
    }
    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const res = await db.executeBackendTransition(mode);
      onTransitionComplete(res.mode, res.requeuedOps);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isEn
            ? 'Failed to complete backend transition. Your local records remain untouched.'
            : 'تعذر إتمام التحديث المحلي. لا تزال بياناتك المحلية محفوظة بالكامل.')
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <BottomSheet
      id="backend-transition"
      isOpen={isOpen}
      onClose={() => {}}
      showClose={false}
      showHandle={false}
      maxWidthClass="sm:max-w-lg"
      title={isEn ? 'New Cloud Sync Upgrade Required' : 'تحديث نظام المزامنة السحابية الجديد'}
      subtitle={
        isEn
          ? 'Choose how to transition your existing device records to the new Cloudflare D1 & R2 sync engine.'
          : 'اختر كيفية انتقال بياناتك الحالية على الجهاز إلى محرك المزامنة الجديد.'
      }
      headerLeading={
        <div className="w-10 h-10 rounded-2xl bg-mint-soft text-navy flex items-center justify-center shrink-0 border border-line">
          <AppIcon name="database" size={20} weight="duotone" />
        </div>
      }
    >
      <div className="space-y-4 text-xs text-navy text-start">
        <div className="p-3.5 rounded-2xl bg-mint-soft border border-line space-y-1.5">
          <p className="font-bold leading-relaxed">
            {isEn
              ? 'Classy now uses a rebuilt Cloudflare D1 + R2 cloud sync backend that starts with an empty cloud workspace. Nothing on your device has been deleted.'
              : 'تم تحديث السيرفر السحابي للتطبيق بمحرك Cloudflare D1 + R2 جديد يبدأ بقاعدة سحابية فارغة. لم يتم حذف أي بيانات من جهازك تلقائياً.'}
          </p>
          <p className="text-slate font-medium">
            {isEn
              ? 'You can keep your existing local records and push them cleanly to the new cloud, or reset local sync cursors & local data for a clean start.'
              : 'يمكنك الاحتفاظ ببياناتك الحالية وإعادة مزامنتها إلى السحابة الجديدة، أو البدء من الصفر بعد تأكيدك الصريح.'}
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-coral-soft border border-coral/30 text-coral font-bold">
            {errorMsg}
          </div>
        )}

        {/* Step 1: Optional safety export */}
        <div className="p-3.5 rounded-2xl bg-page border border-line flex items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <strong className="font-black block">
              {isEn ? 'Optional: Local Safety Backup (JSON)' : 'اختياري: حفظ نسخة احتياطية أمان (JSON)'}
            </strong>
            <span className="text-[11px] text-slate block">
              {backupDownloaded
                ? isEn
                  ? 'Safety backup downloaded to your device.'
                  : 'تم حفظ ملف النسخة الاحتياطية على جهازك.'
                : isEn
                ? 'Save a copy of all current device data before choosing.'
                : 'احفظ نسخة احتياطية من جميع سجلات الجهاز قبل المتابعة.'}
            </span>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            onClick={handleDownloadJsonBackup}
            className="btn-soft px-3.5 py-2 text-xs shrink-0 flex items-center gap-1.5"
          >
            <AppIcon name={backupDownloaded ? 'check' : 'download'} size={14} />
            <span>{isEn ? 'Save Backup' : 'حفظ نسخة'}</span>
          </button>
        </div>

        {/* Option A: Keep Local Data & Re-queue */}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => handleConfirmChoice('keep_and_requeue')}
            className="w-full p-3.5 rounded-2xl bg-[#17375E] hover:bg-[#0F2A4A] disabled:opacity-60 text-white text-start space-y-1 transition-all cursor-pointer shadow-xs"
          >
            <div className="flex items-center justify-between">
              <strong className="font-black text-xs sm:text-sm">
                {isEn
                  ? 'Keep Local Data & Re-Sync to New Cloud'
                  : 'الاحتفاظ بالبيانات المحلية ومزامنتها مع السحابة الجديدة'}
              </strong>
              <AppIcon name="refresh" size={16} className={isProcessing ? 'animate-spin' : ''} />
            </div>
            <p className="text-[11px] text-white/80 font-medium">
              {isEn
                ? 'Resets old sync cursors cleanly and queues all local students, groups, private lessons, attendance, and payments to upload to D1.'
                : 'يعيد ضبط مؤشرات المزامنة القديمة ويرفع كافة بياناتك المحلية الحالية بأمان إلى قاعدة البيانات السحابية الجديدة.'}
            </p>
          </button>

          {/* Option B: Start Fresh with explicit confirmation */}
          <div className="p-3.5 rounded-2xl bg-page border border-line space-y-2">
            <div className="space-y-1">
              <strong className="font-black text-coral block">
                {isEn ? 'Start Fresh (Clear Local Data & Sync State)' : 'بداية جديدة نظيفة (مسح البيانات المحلية)'}
              </strong>
              <p className="text-[11px] text-slate font-medium">
                {isEn
                  ? 'Explicitly clears all legacy local records, queued operations, and sync cursors on this device to match the empty new cloud database.'
                  : 'يمسح السجلات المحلية القديمة وعمليات المزامنة السابقة على هذا الجهاز للبدء بقاعدة بيانات نظيفة وفارغة تماماً.'}
              </p>
            </div>

            {confirmStartFresh ? (
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => handleConfirmChoice('start_fresh')}
                  className="flex-1 px-3.5 py-2 rounded-xl bg-coral text-white font-black text-xs cursor-pointer"
                >
                  {isEn ? 'Confirm Local Reset & Start Fresh' : 'تأكيد مسح البيانات المحلية والبدء من الصفر'}
                </button>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setConfirmStartFresh(false)}
                  className="btn-soft px-3 py-2 text-xs"
                >
                  {isEn ? 'Cancel' : 'إلغاء'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handleConfirmChoice('start_fresh')}
                className="btn-soft w-full py-2 text-xs text-coral border-coral/30"
              >
                {isEn ? 'Start Fresh (Requires Confirmation)' : 'البدء من الصفر (يتطلب تأكيداً)'}
              </button>
            )}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
};
