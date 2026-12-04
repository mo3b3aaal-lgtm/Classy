import React, { useState, useRef, useEffect } from 'react';
import { AppIcon } from './ui/AppIcon';
import { StudentAvatarId } from '../types';
import { StudentAvatar } from './StudentAvatar';
import { useTranslation } from '../utils/i18n';
import { getStudentProgression, resolveStudentAvatar } from '../utils/studentProgression';
import {
  normalizeManualAvatarId,
  ORDERED_STUDENT_AVATARS,
} from '../utils/studentAvatars';

interface StudentAvatarSelectorProps {
  selectedAvatarId?: 'auto' | StudentAvatarId;
  onSelectAvatar: (avatarId: 'auto' | StudentAvatarId) => void;
  studentId?: string;
  studentName?: string;
  avatarColor?: string;
  profilePhoto?: string | null;
  profilePhotoFileId?: string | null;
  className?: string;
}

export const StudentAvatarSelector: React.FC<StudentAvatarSelectorProps> = ({
  selectedAvatarId = 'auto',
  onSelectAvatar,
  studentId,
  studentName,
  avatarColor,
  profilePhoto,
  profilePhotoFileId,
  className = '',
}) => {
  const { language } = useTranslation();
  const isEn = language.startsWith('en');
  const effectiveStudentName = studentName || (isEn ? 'Student' : 'طالب');

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const normalizedManual =
    selectedAvatarId && selectedAvatarId !== 'auto'
      ? normalizeManualAvatarId(selectedAvatarId)
      : null;
  const isAutoSelected = !normalizedManual;
  const currentValue: 'auto' | StudentAvatarId = normalizedManual || 'auto';

  const liveProgression = getStudentProgression(studentId || 'temp');
  const autoResolvedAvatar = resolveStudentAvatar(
    { id: studentId || 'temp', avatarMode: 'auto', avatarId: 'auto' },
    'auto'
  );
  const activeAvatarDef = normalizedManual
    ? resolveStudentAvatar({
        id: studentId || 'temp',
        avatarMode: 'manual',
        avatarId: normalizedManual,
      })
    : autoResolvedAvatar;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelect = (value: 'auto' | StudentAvatarId) => {
    onSelectAvatar(value);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <label className="font-bold text-navy text-xs sm:text-sm flex items-center gap-1.5">
          <AppIcon name="award" size={14} className="text-navy" />
          <span>{isEn ? 'Student Level & Avatar' : 'أفاتار ومستوى الطالب'}</span>
        </label>
        <span className="text-[11px] font-semibold text-slate tabular-nums">
          {isAutoSelected
            ? isEn
              ? `${autoResolvedAvatar.shortLabelEn} · ${liveProgression.totalXp} XP`
              : `${autoResolvedAvatar.shortLabelAr} · ${liveProgression.totalXp} نقطة`
            : isEn
            ? activeAvatarDef.shortLabelEn
            : activeAvatarDef.shortLabelAr}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-start transition-all cursor-pointer shadow-2xs ${
          isOpen
            ? 'bg-mint-soft/30 border-navy ring-2 ring-navy/20'
            : 'bg-gradient-to-r from-mint-soft/40 via-white to-white border-navy/30 hover:border-navy shadow-xs'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="shrink-0 w-11 h-11 flex items-center justify-center">
            <StudentAvatar
              student={{
                id: studentId || 'temp',
                name: effectiveStudentName,
                avatarColor,
                profilePhoto,
                profilePhotoFileId,
                avatarId: currentValue,
                avatarMode: isAutoSelected ? 'auto' : 'manual',
              }}
              avatarId={currentValue}
              size="sm"
            />
          </div>

          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-navy truncate">
              {isAutoSelected
                ? isEn
                  ? `Auto by Level (${autoResolvedAvatar.nameEn})`
                  : `تلقائي حسب المستوى (${autoResolvedAvatar.nameAr})`
                : isEn
                ? activeAvatarDef.titleEn
                : activeAvatarDef.titleAr}
            </p>
            <p className="text-[11px] text-slate truncate">
              {isAutoSelected
                ? isEn
                  ? 'Starts at Level 1 and upgrades automatically to Level 12 MAX'
                  : 'يبدأ من المستوى 1 ويتطور تلقائياً حتى المستوى 12 الأقصى'
                : isEn
                ? activeAvatarDef.descEn
                : activeAvatarDef.descAr}
            </p>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-1 text-slate">
          <AppIcon
            name="chevron-down"
            size={16}
            className={`transition-transform duration-200 ${isOpen ? 'rotate-180 text-navy' : ''}`}
          />
        </div>
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={isEn ? 'Select Student Avatar' : 'اختر أفاتار الطالب'}
          className="absolute z-50 start-0 end-0 mt-1.5 p-1.5 rounded-2xl bg-page border border-line shadow-2xl space-y-1 max-h-80 overflow-y-auto animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="px-3 py-1.5 border-b border-line flex items-center justify-between text-[11px] font-bold text-slate">
            <span>{isEn ? 'Level 1 to Level 12 MAX Progression' : 'تدرج المستويات (من 1 حتى 12 MAX)'}</span>
            <span className="text-[10px] text-slate/80 tabular-nums">
              {isEn ? '12 Avatars' : '12 أفاتار'}
            </span>
          </div>

          <button
            type="button"
            role="option"
            aria-selected={isAutoSelected}
            onClick={() => handleSelect('auto')}
            className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-xl border text-start transition-all cursor-pointer frame-dropdown-option ${
              isAutoSelected
                ? 'bg-mint-soft border-navy ring-1 ring-navy/30 shadow-xs frame-dropdown-option-active'
                : 'bg-page border-transparent hover:border-line hover:bg-mint-soft/30'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="shrink-0 w-12 h-11 flex items-center justify-center">
                <StudentAvatar
                  student={{
                    id: studentId || 'temp',
                    name: effectiveStudentName,
                    avatarColor,
                    profilePhoto,
                    profilePhotoFileId,
                    avatarId: 'auto',
                    avatarMode: 'auto',
                  }}
                  avatarId="auto"
                  size="sm"
                />
              </div>

              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs sm:text-sm font-black text-navy truncate">
                    {isEn ? 'Auto by Level & Behavior' : 'تلقائي حسب المستوى والسلوك'}
                  </span>
                  <span aria-hidden="true" className="text-slate/50 text-xs shrink-0">
                    ·
                  </span>
                  <span className="text-[11px] font-semibold text-slate shrink-0 tabular-nums">
                    {isEn ? autoResolvedAvatar.shortLabelEn : autoResolvedAvatar.shortLabelAr}
                  </span>
                </div>
                <p className="text-[11px] text-slate line-clamp-1 leading-snug">
                  {isEn ? autoResolvedAvatar.nameEn : autoResolvedAvatar.nameAr}
                </p>
              </div>
            </div>

            <div className="shrink-0 flex items-center justify-center">
              {isAutoSelected ? (
                <div className="w-6 h-6 rounded-full bg-navy text-white flex items-center justify-center shadow-xs">
                  <AppIcon name="check" size={13} weight="bold" />
                </div>
              ) : (
                <div className="w-5 h-5 rounded-full border border-line" />
              )}
            </div>
          </button>

          {ORDERED_STUDENT_AVATARS.map((av) => {
            const isSelected = currentValue === av.id;
            return (
              <button
                key={av.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelect(av.id)}
                className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-xl border text-start transition-all cursor-pointer frame-dropdown-option ${
                  isSelected
                    ? 'bg-mint-soft border-navy ring-1 ring-navy/30 shadow-xs frame-dropdown-option-active'
                    : 'bg-page border-transparent hover:border-line hover:bg-mint-soft/30'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="shrink-0 w-12 h-11 flex items-center justify-center">
                    <StudentAvatar
                      student={{
                        id: studentId || 'temp',
                        name: effectiveStudentName,
                        avatarColor,
                        profilePhoto,
                        profilePhotoFileId,
                        avatarId: av.id,
                        avatarMode: 'manual',
                      }}
                      avatarId={av.id}
                      size="sm"
                    />
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs sm:text-sm font-black text-navy truncate">
                        {isEn ? av.nameEn : av.nameAr}
                      </span>
                      <span aria-hidden="true" className="text-slate/50 text-xs shrink-0">
                        ·
                      </span>
                      <span className="text-[11px] font-semibold text-slate shrink-0 tabular-nums">
                        {isEn ? av.shortLabelEn : av.shortLabelAr}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate line-clamp-1 leading-snug">
                      {isEn ? av.descEn : av.descAr}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 flex items-center justify-center">
                  {isSelected ? (
                    <div className="w-6 h-6 rounded-full bg-navy text-white flex items-center justify-center shadow-xs">
                      <AppIcon name="check" size={13} weight="bold" />
                    </div>
                  ) : (
                    <div className="w-5 h-5 rounded-full border border-line" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
