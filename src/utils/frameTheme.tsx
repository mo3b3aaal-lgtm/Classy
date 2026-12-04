import React from 'react';
import { StudentAvatarId } from '../types';
import {
  ResolvableAvatarStudent,
  resolveStudentAvatar,
} from './studentProgression';
import { STUDENT_AVATAR_DEFINITIONS } from './studentAvatars';

export interface FrameCardTheme {
  frameKey: StudentAvatarId;
  level: number;
  nameAr: string;
  nameEn: string;
  tierAr: string;
  tierEn: string;
  cardBgClass: string;
  cardBorderClass: string;
  pillClass: string;
  glowColor: string;
}

type StudentCardThemeInput =
  | ResolvableAvatarStudent
  | StudentAvatarId
  | string
  | null
  | undefined;

/**
 * Derives a subtle card accent theme for higher tiers (Level 4 -> Level 12 MAX)
 * derived strictly from the new 12-avatar collection, while keeping Levels 1–3
 * on the calm default Harbor Mint surface.
 */
export function getStudentFrameCardTheme(input?: StudentCardThemeInput): FrameCardTheme | null {
  if (!input) return null;

  const def =
    typeof input === 'object'
      ? resolveStudentAvatar(input)
      : resolveStudentAvatar(null, input);

  const level = def.tier;

  if (level <= 3) {
    return null;
  }

  if (level === 4 || level === 10 || level === 12) {
    return {
      frameKey: def.id,
      level,
      nameAr: def.titleAr,
      nameEn: def.titleEn,
      tierAr: def.shortLabelAr,
      tierEn: def.shortLabelEn,
      cardBgClass:
        'bg-gradient-to-br from-[#FAF5FF]/95 via-white/95 to-[#F3E8FF]/65 dark:from-[#23193E]/95 dark:via-[#122338]/95 dark:to-[#2C1D4B]/90',
      cardBorderClass:
        'border-[#E9D5FF] hover:border-[#D8B4FE] dark:border-[#C084FC]/45 dark:hover:border-[#D8B4FE]/70 shadow-xs',
      pillClass:
        'bg-[#FAF5FF] border-[#E9D5FF] text-[#7E22CE] dark:bg-[#2D1E4A] dark:border-[#C084FC]/50 dark:text-[#E9D5FF]',
      glowColor: 'rgba(126, 34, 206, 0.32)',
    };
  }

  if (level === 5 || level === 9 || level === 11) {
    return {
      frameKey: def.id,
      level,
      nameAr: def.titleAr,
      nameEn: def.titleEn,
      tierAr: def.shortLabelAr,
      tierEn: def.shortLabelEn,
      cardBgClass:
        'bg-gradient-to-br from-[#F0F9FF]/95 via-white/95 to-[#E0F2FE]/65 dark:from-[#0F2942]/95 dark:via-[#112338]/95 dark:to-[#1E2E3B]/90',
      cardBorderClass:
        'border-[#BAE6FD] hover:border-[#7DD3FC] dark:border-[#38BDF8]/45 dark:hover:border-[#7DD3FC]/70 shadow-xs',
      pillClass:
        'bg-[#F0F9FF] border-[#BAE6FD] text-[#0369A1] dark:bg-[#0C2D48] dark:border-[#38BDF8]/45 dark:text-[#BAE6FD]',
      glowColor: 'rgba(14, 165, 233, 0.34)',
    };
  }

  if (level === 7 || level === 8) {
    return {
      frameKey: def.id,
      level,
      nameAr: def.titleAr,
      nameEn: def.titleEn,
      tierAr: def.shortLabelAr,
      tierEn: def.shortLabelEn,
      cardBgClass:
        'bg-gradient-to-br from-[#FFF1F2]/95 via-white/95 to-[#FFE4E6]/60 dark:from-[#2D1322]/95 dark:via-[#142336]/95 dark:to-[#3A162B]/90',
      cardBorderClass:
        'border-[#FECDD3] hover:border-[#FDA4AF] dark:border-[#FB7185]/45 dark:hover:border-[#FDA4AF]/70 shadow-xs',
      pillClass:
        'bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C] dark:bg-[#3B1729] dark:border-[#FB7185]/50 dark:text-[#FECDD3]',
      glowColor: 'rgba(225, 29, 72, 0.3)',
    };
  }

  // Level 6 — Solaris Cyan Wing (Golden Horizon)
  const lv6 = STUDENT_AVATAR_DEFINITIONS[6];
  return {
    frameKey: lv6.id,
    level: 6,
    nameAr: lv6.titleAr,
    nameEn: lv6.titleEn,
    tierAr: lv6.shortLabelAr,
    tierEn: lv6.shortLabelEn,
    cardBgClass:
      'bg-gradient-to-br from-[#FFFDF5]/95 via-white/95 to-[#FEF3C7]/60 dark:from-[#2B2212]/95 dark:via-[#142336]/95 dark:to-[#332611]/90',
    cardBorderClass:
      'border-[#FDE68A] hover:border-[#FCD34D] dark:border-[#F59E0B]/45 dark:hover:border-[#FBBF24]/70 shadow-xs',
    pillClass:
      'bg-[#FFFDF5] border-[#FDE68A] text-[#B45309] dark:bg-[#362812] dark:border-[#F59E0B]/50 dark:text-[#FDE68A]',
    glowColor: 'rgba(245, 158, 11, 0.32)',
  };
}

const AVATAR_BG_SIZE_CLASSES: Record<'card' | 'compact' | 'hero', string> = {
  card: 'w-28 h-28',
  compact: 'w-20 h-20',
  hero: 'w-32 h-32',
};

/**
 * Corner background artwork using ONLY the student's resolved new avatar image.
 */
export const AvatarCardBackground: React.FC<{
  student?: ResolvableAvatarStudent | null;
  avatarId?: 'auto' | StudentAvatarId | null;
  size?: 'card' | 'compact' | 'hero';
  className?: string;
}> = React.memo(({ student, avatarId, size = 'card', className = '' }) => {
  const avatarDef = resolveStudentAvatar(student, avatarId);
  const sizeClass = AVATAR_BG_SIZE_CLASSES[size] || AVATAR_BG_SIZE_CLASSES.card;

  return (
    <img
      src={avatarDef.assetSrc}
      alt=""
      aria-hidden="true"
      referrerPolicy="no-referrer"
      draggable={false}
      loading="lazy"
      className={`absolute top-0 end-0 ${sizeClass} pointer-events-none opacity-[0.11] dark:opacity-[0.16] select-none object-contain ${className}`}
    />
  );
});
