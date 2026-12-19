import React from 'react';
import { StudentAvatarId } from '../types';
import {
  ResolvableAvatarStudent,
  resolveStudentAvatar,
} from './studentProgression';
import { isFeatureEnabled } from './featureSwitches';
import { getActiveUserId } from './storage';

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

type CardTint = Pick<FrameCardTheme, 'cardBgClass' | 'cardBorderClass' | 'pillClass' | 'glowColor'> & { tintHex: string };

/**
 * One card tint per level from Level 4 up, each picked from the dominant colour of
 * that level's frame artwork so the card picks up the same wash as the frame it shows.
 * The class shape and the alpha values are identical across levels; only the hue
 * changes. Levels 1-3 stay on the calm default Harbor Mint surface.
 */
const LEVEL_CARD_TINTS: Record<number, CardTint> = {
  // Level 4 — gold and teal frame, teal plumage
  4: {
    cardBgClass:
      'bg-gradient-to-br from-[#F0FDFA]/95 via-white/95 to-[#CCFBF1]/65 dark:from-[#163B38] dark:via-[#122338] dark:to-[#1B4B47]',
    cardBorderClass:
      'border-[#99F6E4] hover:border-[#5EEAD4] dark:border-[#2DD4BF]/45 dark:hover:border-[#5EEAD4]/70 shadow-xs',
    pillClass:
      'bg-[#F0FDFA] border-[#99F6E4] text-[#0F766E] dark:bg-[#1C403D] dark:border-[#2DD4BF]/50 dark:text-[#99F6E4]',
    glowColor: 'rgba(15, 118, 110, 0.32)',
    tintHex: '#0F766E',
  },
  // Level 5 — rose-pink crystal plumage
  5: {
    cardBgClass:
      'bg-gradient-to-br from-[#FDF2F8]/95 via-white/95 to-[#FCE7F3]/65 dark:from-[#3B1625] dark:via-[#122338] dark:to-[#4B1B2E]',
    cardBorderClass:
      'border-[#FBCFE8] hover:border-[#F9A8D4] dark:border-[#F472B6]/45 dark:hover:border-[#F9A8D4]/70 shadow-xs',
    pillClass:
      'bg-[#FDF2F8] border-[#FBCFE8] text-[#BE185D] dark:bg-[#401C2A] dark:border-[#F472B6]/50 dark:text-[#FBCFE8]',
    glowColor: 'rgba(190, 24, 93, 0.32)',
    tintHex: '#BE185D',
  },
  // Level 6 — golden horizon
  6: {
    cardBgClass:
      'bg-gradient-to-br from-[#FFFDF5]/95 via-white/95 to-[#FEF3C7]/60 dark:from-[#2B2212]/95 dark:via-[#142336]/95 dark:to-[#332611]/90',
    cardBorderClass:
      'border-[#FDE68A] hover:border-[#FCD34D] dark:border-[#F59E0B]/45 dark:hover:border-[#FBBF24]/70 shadow-xs',
    pillClass:
      'bg-[#FFFDF5] border-[#FDE68A] text-[#B45309] dark:bg-[#362812] dark:border-[#F59E0B]/50 dark:text-[#FDE68A]',
    glowColor: 'rgba(245, 158, 11, 0.32)',
    tintHex: '#B45309',
  },
  // Level 7 — violet plumage over silver
  7: {
    cardBgClass:
      'bg-gradient-to-br from-[#F5F3FF]/95 via-white/95 to-[#EDE9FE]/65 dark:from-[#21163B] dark:via-[#122338] dark:to-[#291B4B]',
    cardBorderClass:
      'border-[#DDD6FE] hover:border-[#C4B5FD] dark:border-[#A78BFA]/45 dark:hover:border-[#C4B5FD]/70 shadow-xs',
    pillClass:
      'bg-[#F5F3FF] border-[#DDD6FE] text-[#6D28D9] dark:bg-[#271C40] dark:border-[#A78BFA]/50 dark:text-[#DDD6FE]',
    glowColor: 'rgba(109, 40, 217, 0.32)',
    tintHex: '#6D28D9',
  },
  // Level 8 — crimson plumage
  8: {
    cardBgClass:
      'bg-gradient-to-br from-[#FFF1F2]/95 via-white/95 to-[#FFE4E6]/60 dark:from-[#2D1322]/95 dark:via-[#142336]/95 dark:to-[#3A162B]/90',
    cardBorderClass:
      'border-[#FECDD3] hover:border-[#FDA4AF] dark:border-[#FB7185]/45 dark:hover:border-[#FDA4AF]/70 shadow-xs',
    pillClass:
      'bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C] dark:bg-[#3B1729] dark:border-[#FB7185]/50 dark:text-[#FECDD3]',
    glowColor: 'rgba(225, 29, 72, 0.3)',
    tintHex: '#BE123C',
  },
  // Level 9 — deep purple plumage
  9: {
    cardBgClass:
      'bg-gradient-to-br from-[#FAF5FF]/95 via-white/95 to-[#F3E8FF]/65 dark:from-[#2A163B] dark:via-[#122338] dark:to-[#351B4B]',
    cardBorderClass:
      'border-[#E9D5FF] hover:border-[#D8B4FE] dark:border-[#C084FC]/45 dark:hover:border-[#D8B4FE]/70 shadow-xs',
    pillClass:
      'bg-[#FAF5FF] border-[#E9D5FF] text-[#7E22CE] dark:bg-[#2F1C40] dark:border-[#C084FC]/50 dark:text-[#E9D5FF]',
    glowColor: 'rgba(126, 34, 206, 0.32)',
    tintHex: '#7E22CE',
  },
  // Level 10 — plum and magenta
  10: {
    cardBgClass:
      'bg-gradient-to-br from-[#FDF4FF]/95 via-white/95 to-[#FAE8FF]/65 dark:from-[#36163B] dark:via-[#122338] dark:to-[#451B4B]',
    cardBorderClass:
      'border-[#F5D0FE] hover:border-[#F0ABFC] dark:border-[#E879F9]/45 dark:hover:border-[#F0ABFC]/70 shadow-xs',
    pillClass:
      'bg-[#FDF4FF] border-[#F5D0FE] text-[#A21CAF] dark:bg-[#3B1C40] dark:border-[#E879F9]/50 dark:text-[#F5D0FE]',
    glowColor: 'rgba(162, 28, 175, 0.32)',
    tintHex: '#A21CAF',
  },
  // Level 11 — lavender plumage over silver
  11: {
    cardBgClass:
      'bg-gradient-to-br from-[#EEF2FF]/95 via-white/95 to-[#E0E7FF]/65 dark:from-[#18163B] dark:via-[#122338] dark:to-[#1D1B4B]',
    cardBorderClass:
      'border-[#C7D2FE] hover:border-[#A5B4FC] dark:border-[#818CF8]/45 dark:hover:border-[#A5B4FC]/70 shadow-xs',
    pillClass:
      'bg-[#EEF2FF] border-[#C7D2FE] text-[#4338CA] dark:bg-[#1D1C40] dark:border-[#818CF8]/50 dark:text-[#C7D2FE]',
    glowColor: 'rgba(67, 56, 202, 0.32)',
    tintHex: '#4338CA',
  },
  // Level 12 — gold and azure
  12: {
    cardBgClass:
      'bg-gradient-to-br from-[#EFF6FF]/95 via-white/95 to-[#DBEAFE]/65 dark:from-[#16203B] dark:via-[#122338] dark:to-[#1B284B]',
    cardBorderClass:
      'border-[#BFDBFE] hover:border-[#93C5FD] dark:border-[#60A5FA]/45 dark:hover:border-[#93C5FD]/70 shadow-xs',
    pillClass:
      'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8] dark:bg-[#1C2540] dark:border-[#60A5FA]/50 dark:text-[#BFDBFE]',
    glowColor: 'rgba(29, 78, 216, 0.32)',
    tintHex: '#1D4ED8',
  },
};

/**
 * Derives a subtle card accent theme for higher tiers (Level 4 -> Level 12 MAX)
 * from the frame artwork of that level, while keeping Levels 1-3 on the calm
 * default Harbor Mint surface.
 */
export function getStudentFrameCardTheme(input?: StudentCardThemeInput): FrameCardTheme | null {
  if (!input) return null;

  // Extra package - avatars and levels: with the switch closed a card carries no frame art
  // behind it and falls back to its plain surface. The student's data is untouched.
  if (!isFeatureEnabled('avatars', getActiveUserId())) return null;

  const def =
    typeof input === 'object'
      ? resolveStudentAvatar(input)
      : resolveStudentAvatar(null, input);

  const level = def.tier;
  const tint = LEVEL_CARD_TINTS[level];

  if (!tint) {
    return null;
  }

  return {
    frameKey: def.id,
    level,
    nameAr: def.titleAr,
    nameEn: def.titleEn,
    tierAr: def.shortLabelAr,
    tierEn: def.shortLabelEn,
    cardBgClass: tint.cardBgClass,
    cardBorderClass: tint.cardBorderClass,
    pillClass: tint.pillClass,
    glowColor: tint.glowColor,
  };
}

const fade = (dir: string, stops: string) => ({
  maskImage: `linear-gradient(${dir}, ${stops})`,
  WebkitMaskImage: `linear-gradient(${dir}, ${stops})`,
});

/**
 * One half-frame fragment: a soft base, a bright glint layer for dark cards and a
 * deepened metal layer that reads as shine on light cards.
 */
const FragmentLayers: React.FC<{ src: string; style: React.CSSProperties }> = ({ src, style }) => (
  <>
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      draggable={false}
      loading="lazy"
      className="absolute max-w-none object-contain opacity-[0.16] dark:opacity-[0.22]"
      style={{ ...style, filter: 'saturate(1.35) contrast(1.08)' }}
    />
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      draggable={false}
      loading="lazy"
      className="absolute max-w-none object-contain mix-blend-multiply opacity-[0.2] dark:opacity-0"
      style={{ ...style, filter: 'brightness(0.62) saturate(2.2)' }}
    />
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      draggable={false}
      loading="lazy"
      className="absolute max-w-none object-contain mix-blend-screen opacity-0 dark:opacity-[0.38]"
      style={{ ...style, filter: 'brightness(1.8) saturate(1.6)' }}
    />
  </>
);

/**
 * Card background: one half-frame arc entering from the card's start edge, cropped and
 * faded out well before the middle, with a glint riding the metal. Uses only the
 * student's resolved frame artwork, at the same opacity band as the old watermark.
 */
export const AvatarCardBackground: React.FC<{
  student?: ResolvableAvatarStudent | null;
  avatarId?: 'auto' | StudentAvatarId | null;
  size?: 'card' | 'compact' | 'hero';
  className?: string;
}> = React.memo(({ student, avatarId, size = 'card', className = '' }) => {
  // Same switch: the decorative picture layer behind a card disappears, the card does not.
  if (!isFeatureEnabled('avatars', getActiveUserId())) return null;
  const avatarDef = resolveStudentAvatar(student, avatarId);
  const src = avatarDef.assetSrc;
  const tint = LEVEL_CARD_TINTS[avatarDef.tier]?.tintHex || '#17375E';

  const geo: React.CSSProperties = {
    height: '190%',
    insetInlineStart: '-13%',
    top: '50%',
    transform: 'translateY(-50%)',
    ...fade('to left', 'rgba(0,0,0,1) 0%, rgba(0,0,0,1) 26%, rgba(0,0,0,0) 80%'),
  };

  return (
    <div
      className={`absolute inset-0 overflow-hidden pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <FragmentLayers src={src} style={geo} />
      <span
        className="absolute"
        style={{
          insetInlineStart: '6%',
          top: '46%',
          width: '11%',
          height: '1.5px',
          background: `linear-gradient(90deg, transparent 0%, ${tint} 32%, #FFFFFF 50%, ${tint} 68%, transparent 100%)`,
          opacity: 0.8,
          transform: 'rotate(-24deg)',
          boxShadow: '0 0 7px rgba(255,255,255,0.5)',
        }}
      />
      <span
        className="absolute"
        style={{
          insetInlineStart: '16%',
          top: '52%',
          width: '4.5px',
          height: '4.5px',
          borderRadius: '9999px',
          background: '#FFFFFF',
          opacity: 0.85,
          boxShadow: `0 0 9px 2px ${tint}`,
        }}
      />
    </div>
  );
});
