import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from './ui/AppIcon';
import { StudentAvatar } from './StudentAvatar';
import { StudentAvatarId, TeacherProfile } from '../types';
import { normalizeManualAvatarId, ORDERED_STUDENT_AVATARS } from '../utils/studentAvatars';
import { compressImage } from '../utils/imageCompressor';
import { db } from '../utils/storage';
import { useTranslation } from '../utils/i18n';

/**
 * Teacher identity (photo + decorative frame).
 *
 * Reuses the students' own avatar pipeline: the same compressed data-URL photo
 * (256x256, quality 0.8) stored on the profile record, and the same 12 frame
 * PNGs from /assets/avatars, drawn by the existing <StudentAvatar /> renderer.
 * Everything is optional: with no photo set nothing new is rendered anywhere.
 *
 * The sheet is rendered in a portal on document.body and laid out as a flex
 * column with a non-scrolling footer, so the Save button is always on screen
 * and always clears the Android navigation bar / gesture area.
 */

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === 'string') resolve(event.target.result);
      else reject(new Error('Failed to read image file'));
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

interface TeacherAvatarPickerProps {
  isOpen: boolean;
  teacherProfile: TeacherProfile;
  onClose: () => void;
  onSaved: (profile: TeacherProfile) => void;
}

export const TeacherAvatarPicker: React.FC<TeacherAvatarPickerProps> = ({
  isOpen,
  teacherProfile,
  onClose,
  onSaved,
}) => {
  const { language, isRTL } = useTranslation();
  const isEn = language.startsWith('en');

  const [photo, setPhoto] = useState<string | undefined>(teacherProfile.profilePhoto);
  const [frame, setFrame] = useState<StudentAvatarId | null>(
    normalizeManualAvatarId(teacherProfile.achievementFrame)
  );
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPhoto(teacherProfile.profilePhoto);
    setFrame(normalizeManualAvatarId(teacherProfile.achievementFrame));
    setError(null);
    setIsSaving(false);
  }, [isOpen, teacherProfile.profilePhoto, teacherProfile.achievementFrame]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsCompressing(true);
    setError(null);
    try {
      // Exactly the students' photo pipeline: 256x256, quality 0.8 data URL.
      const compressed = await compressImage(file, 256, 256, 0.8);
      setPhoto(compressed);
    } catch (err) {
      // Some camera formats cannot be drawn on a canvas in the WebView. Fall back
      // to the file itself so the photo still appears and can be saved.
      console.error('Failed to compress teacher photo:', err);
      try {
        const raw = await readFileAsDataUrl(file);
        if (raw.length > 700_000) {
          setError(isEn ? 'This image is too large.' : 'الصورة كبيرة أوي.');
        } else {
          setPhoto(raw);
        }
      } catch {
        setError(isEn ? 'Could not read this image.' : 'مش قادر أقرأ الصورة دي.');
      }
    } finally {
      setIsCompressing(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhoto(undefined);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      const updated: TeacherProfile = {
        ...teacherProfile,
        profilePhoto: photo,
        achievementFrame: frame || undefined,
      };
      await db.saveTeacherProfileAsync(updated);
      onSaved(updated);
      onClose();
    } catch (err) {
      console.error('Failed to save teacher identity:', err);
      setError(isEn ? 'Could not save. Try again.' : 'الحفظ فشل. جرّب تاني.');
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  const previewKey = photo ? `photo-${photo.length}-${photo.slice(-16)}` : 'empty';

  const sheet = (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-navy/40 backdrop-blur-[2px] animate-in fade-in duration-150"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      dir={isRTL ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        data-testid="teacher-picker-sheet"
        className="w-full max-w-md flex flex-col rounded-t-3xl bg-page border-t border-line shadow-2xl animate-in slide-in-from-bottom duration-200"
        style={{ maxHeight: 'min(92dvh, calc(100dvh - env(safe-area-inset-top, 0px) - 8px))' }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="shrink-0 px-5 pt-4 pb-2 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-navy">
              {isEn ? 'Your photo & frame' : 'صورتك وإطارك'}
            </h3>
            <p className="text-[11.5px] text-slate mt-0.5">
              {isEn ? 'Shown at the top of your dashboard' : 'تظهر في أعلى الصفحة الرئيسية'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'إغلاق'}
            className="shrink-0 w-9 h-9 rounded-full bg-white border border-line text-slate flex items-center justify-center cursor-pointer"
          >
            <AppIcon name="close" size={16} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-3 space-y-3">
          <div className="flex flex-col items-center gap-2">
            <StudentAvatar
              key={previewKey}
              student={{
                id: 'teacher',
                name: teacherProfile.name,
                profilePhoto: photo || undefined,
                avatarId: frame || 'auto',
                avatarMode: frame ? 'manual' : 'auto',
              }}
              profilePhoto={photo || undefined}
              avatarId={frame || 'auto'}
              size="xl"
              showFrame={Boolean(frame)}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isCompressing}
                className="btn-navy px-3.5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <AppIcon name="upload" size={14} />
                <span>
                  {isCompressing
                    ? isEn
                      ? 'Preparing...'
                      : 'جاري التجهيز...'
                    : photo
                    ? isEn
                      ? 'Change photo'
                      : 'تغيير الصورة'
                    : isEn
                    ? 'Add photo'
                    : 'اختر صورة'}
                </span>
              </button>
              {photo && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="px-3 py-2 text-xs font-semibold rounded-xl border border-line bg-white text-slate inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <AppIcon name="trash" size={14} />
                  <span>{isEn ? 'Remove' : 'مسح الصورة'}</span>
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-navy flex items-center gap-1.5">
                <AppIcon name="award" size={14} className="text-navy" />
                <span>{isEn ? 'Frame' : 'الإطار'}</span>
              </p>
              <span className="text-[10.5px] text-slate">{isEn ? '12 frames' : '١٢ إطار'}</span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setFrame(null)}
                aria-pressed={!frame}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2 cursor-pointer transition-all ${
                  !frame
                    ? 'border-navy ring-1 ring-navy/30 bg-mint-soft/40'
                    : 'border-line bg-white hover:border-navy/40'
                }`}
              >
                <div className="w-14 h-14 flex items-center justify-center">
                  <StudentAvatar
                    key={`none-${previewKey}`}
                    student={{
                      id: 'teacher',
                      name: teacherProfile.name,
                      profilePhoto: photo || undefined,
                      avatarId: 'auto',
                      avatarMode: 'auto',
                    }}
                    profilePhoto={photo || undefined}
                    avatarId="auto"
                    size="md"
                    showFrame={false}
                  />
                </div>
                <span className="text-[10px] font-semibold text-slate">
                  {isEn ? 'No frame' : 'بدون إطار'}
                </span>
              </button>

              {ORDERED_STUDENT_AVATARS.map((definition) => {
                const selected = frame === definition.id;
                return (
                  <button
                    key={definition.id}
                    type="button"
                    onClick={() => setFrame(definition.id)}
                    aria-pressed={selected}
                    title={isEn ? definition.titleEn : definition.titleAr}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2 cursor-pointer transition-all ${
                      selected
                        ? 'border-navy ring-1 ring-navy/30 bg-mint-soft/40'
                        : 'border-line bg-white hover:border-navy/40'
                    }`}
                  >
                    <div className="w-14 h-14 flex items-center justify-center">
                      <StudentAvatar
                        key={`${definition.id}-${previewKey}`}
                        student={{
                          id: 'teacher',
                          name: teacherProfile.name,
                          profilePhoto: photo || undefined,
                          avatarId: definition.id,
                          avatarMode: 'manual',
                        }}
                        profilePhoto={photo || undefined}
                        avatarId={definition.id}
                        size="md"
                        showFrame
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-slate">
                      {definition.shortLabelAr}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div
          data-testid="teacher-picker-footer"
          className="shrink-0 px-5 pt-2 bg-page border-t border-line"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}
        >
          {error && (
            <p className="mb-2 text-[11.5px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || isCompressing}
            className="btn-navy w-full py-2.5 text-sm font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <AppIcon name="check" size={16} />
            <span>{isSaving ? (isEn ? 'Saving...' : 'جاري الحفظ...') : isEn ? 'Save' : 'حفظ'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return sheet;
  return createPortal(sheet, document.body);
};

interface TeacherHeaderCardProps {
  teacherProfile: TeacherProfile;
  onSaved: (profile: TeacherProfile) => void;
}

/**
 * Slim identity row at the very top of the dashboard.
 * Renders nothing at all until a photo is set, so the dashboard is untouched for
 * anyone who does not use it.
 */
export const TeacherHeaderCard: React.FC<TeacherHeaderCardProps> = ({ teacherProfile, onSaved }) => {
  const { language } = useTranslation();
  const isEn = language.startsWith('en');
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const hasPhoto = Boolean(
    teacherProfile.profilePhoto && teacherProfile.profilePhoto.startsWith('data:image')
  );
  if (!hasPhoto) return null;

  const frame = normalizeManualAvatarId(teacherProfile.achievementFrame);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsPickerOpen(true)}
        data-testid="teacher-header-card"
        className="w-full flex items-center gap-3 rounded-2xl bg-white border border-line px-3.5 py-2.5 shadow-xs text-start cursor-pointer active:scale-[0.995] transition-transform"
      >
        <StudentAvatar
          student={{
            id: 'teacher',
            name: teacherProfile.name,
            profilePhoto: teacherProfile.profilePhoto,
            avatarId: frame || 'auto',
            avatarMode: frame ? 'manual' : 'auto',
          }}
          profilePhoto={teacherProfile.profilePhoto}
          avatarId={frame || 'auto'}
          size="lg"
          showFrame={Boolean(frame)}
        />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-navy truncate">{teacherProfile.name}</p>
          <p className="text-[12px] text-slate truncate">{teacherProfile.subject}</p>
        </div>
        <span className="shrink-0 flex items-center gap-1 text-[11px] font-semibold text-slate">
          <AppIcon name="edit" size={14} />
          <span>{isEn ? 'Edit' : 'تعديل'}</span>
        </span>
      </button>

      <TeacherAvatarPicker
        isOpen={isPickerOpen}
        teacherProfile={teacherProfile}
        onClose={() => setIsPickerOpen(false)}
        onSaved={onSaved}
      />
    </>
  );
};

interface TeacherIdentityRowProps {
  teacherProfile: TeacherProfile;
  onSaved: (profile: TeacherProfile) => void;
}

/** Settings entry point for the teacher photo and frame. */
export const TeacherIdentityRow: React.FC<TeacherIdentityRowProps> = ({ teacherProfile, onSaved }) => {
  const { language } = useTranslation();
  const isEn = language.startsWith('en');
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const frame = normalizeManualAvatarId(teacherProfile.achievementFrame);
  const hasPhoto = Boolean(
    teacherProfile.profilePhoto && teacherProfile.profilePhoto.startsWith('data:image')
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setIsPickerOpen(true)}
        className="w-full flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5 text-start cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <StudentAvatar
            student={{
              id: 'teacher',
              name: teacherProfile.name,
              profilePhoto: hasPhoto ? teacherProfile.profilePhoto : undefined,
              avatarId: frame || 'auto',
              avatarMode: frame ? 'manual' : 'auto',
            }}
            profilePhoto={hasPhoto ? teacherProfile.profilePhoto : undefined}
            avatarId={frame || 'auto'}
            size="sm"
            showFrame={Boolean(frame) && hasPhoto}
          />
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-navy truncate">
              {isEn ? 'Teacher photo & frame' : 'صورتي وإطاري'}
            </p>
            <p className="text-[11px] text-slate truncate">
              {hasPhoto
                ? isEn
                  ? 'Tap to change photo or frame'
                  : 'اضغط لتغيير الصورة أو الإطار'
                : isEn
                ? 'Add a photo to show it at the top of the dashboard'
                : 'أضف صورتك لتظهر في أعلى الصفحة الرئيسية'}
            </p>
          </div>
        </div>
        <AppIcon name="chevronEnd" size={16} className="shrink-0 text-slate" />
      </button>

      <TeacherAvatarPicker
        isOpen={isPickerOpen}
        teacherProfile={teacherProfile}
        onClose={() => setIsPickerOpen(false)}
        onSaved={onSaved}
      />
    </>
  );
};
