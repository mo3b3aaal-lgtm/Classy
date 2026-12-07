import { StudentAvatarId, StudentAvatarTier } from '../types';

export interface StudentAvatarDefinition {
  tier: StudentAvatarTier;
  level: StudentAvatarTier;
  id: StudentAvatarId;
  frameId: StudentAvatarId;
  assetSrc: string;
  holeClass: string;
  minXp: number;
  nextLevelXp: number | null;
  isMax: boolean;
  nameEn: string;
  nameAr: string;
  shortLabelEn: string;
  shortLabelAr: string;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  accentHex: string;
}

/**
 * holeClass is the frame's transparent photo opening, measured from the PNG itself:
 * left/top are the opening's centre and w/h its size, all as a percentage of the
 * square 1200px canvas. Re-measure and update it whenever a frame image is replaced,
 * otherwise the photo sits off-centre inside the frame.
 */
export const STUDENT_AVATAR_DEFINITIONS: Record<StudentAvatarTier, StudentAvatarDefinition> = {
  1: {
    tier: 1,
    level: 1,
    id: 'avatar_1',
    frameId: 'avatar_1',
    assetSrc: '/assets/avatars/avatar-1.png',
    holeClass: 'left-[50.00%] top-[46.50%] w-[44.53%] h-[47.70%]',
    minXp: 0,
    nextLevelXp: 45,
    isMax: false,
    nameEn: 'Azure Laurel',
    nameAr: 'إكليل اللازورد',
    shortLabelEn: 'Lv. 1',
    shortLabelAr: 'المستوى 1',
    titleEn: 'Level 1 — Azure Laurel',
    titleAr: 'المستوى 1 — إكليل اللازورد',
    descEn: 'Entry golden wreath crowned with twin azure stones',
    descAr: 'إكليل ذهبي أساسي مرصع بحجري لازورد أزرقين',
    accentHex: '#2563EB',
  },
  2: {
    tier: 2,
    level: 2,
    id: 'avatar_2',
    frameId: 'avatar_2',
    assetSrc: '/assets/avatars/avatar-2.png',
    holeClass: 'left-[50.12%] top-[46.12%] w-[56.45%] h-[54.95%]',
    minXp: 45,
    nextLevelXp: 105,
    isMax: false,
    nameEn: 'Emerald Filigree',
    nameAr: 'زخرف الزمرد',
    shortLabelEn: 'Lv. 2',
    shortLabelAr: 'المستوى 2',
    titleEn: 'Level 2 — Emerald Filigree',
    titleAr: 'المستوى 2 — زخرف الزمرد',
    descEn: 'Polished gold band woven with glossy emerald-teal plumage',
    descAr: 'طوق ذهبي مصقول مزدان بريش زمردي لامع',
    accentHex: '#0D9488',
  },
  3: {
    tier: 3,
    level: 3,
    id: 'avatar_3',
    frameId: 'avatar_3',
    assetSrc: '/assets/avatars/avatar-3.png',
    holeClass: 'left-[50.00%] top-[51.38%] w-[63.37%] h-[55.95%]',
    minXp: 105,
    nextLevelXp: 180,
    isMax: false,
    nameEn: 'Prism Crystal',
    nameAr: 'بلور المنشور',
    shortLabelEn: 'Lv. 3',
    shortLabelAr: 'المستوى 3',
    titleEn: 'Level 3 — Prism Crystal',
    titleAr: 'المستوى 3 — بلور المنشور',
    descEn: 'Rose-gold ring wrapped in translucent amethyst-sapphire crystals',
    descAr: 'حلقة ذهب وردي محاطة ببلورات بنفسجية وزرقاء شفافة',
    accentHex: '#7C3AED',
  },
  4: {
    tier: 4,
    level: 4,
    id: 'avatar_4',
    frameId: 'avatar_4',
    assetSrc: '/assets/avatars/avatar-4.png',
    holeClass: 'left-[49.92%] top-[48.25%] w-[35.87%] h-[36.53%]',
    minXp: 180,
    nextLevelXp: 275,
    isMax: false,
    nameEn: 'Amethyst Sentinel',
    nameAr: 'حارس الجمشت',
    shortLabelEn: 'Lv. 4',
    shortLabelAr: 'المستوى 4',
    titleEn: 'Level 4 — Amethyst Sentinel',
    titleAr: 'المستوى 4 — حارس الجمشت',
    descEn: 'Symmetrical toothed gold armor framed by royal purple feathers',
    descAr: 'درع ذهبي متماثل مزدوج بريش أرجواني ملكي ولآلئ فضية',
    accentHex: '#7E22CE',
  },
  5: {
    tier: 5,
    level: 5,
    id: 'avatar_5',
    frameId: 'avatar_5',
    assetSrc: '/assets/avatars/avatar-5.png',
    holeClass: 'left-[50.42%] top-[50.08%] w-[40.87%] h-[51.03%]',
    minXp: 275,
    nextLevelXp: 390,
    isMax: false,
    nameEn: 'Frost Core Crest',
    nameAr: 'درع القلب الجليدي',
    shortLabelEn: 'Lv. 5',
    shortLabelAr: 'المستوى 5',
    titleEn: 'Level 5 — Frost Core Crest',
    titleAr: 'المستوى 5 — درع القلب الجليدي',
    descEn: 'Armored gold-violet crest anchored by a luminous icy core orb',
    descAr: 'شعار ذهبي بنفسجي مصفح يتوسطه قلب جليدي متوهج',
    accentHex: '#0284C7',
  },
  6: {
    tier: 6,
    level: 6,
    id: 'avatar_6',
    frameId: 'avatar_6',
    assetSrc: '/assets/avatars/avatar-6.png',
    holeClass: 'left-[49.88%] top-[48.38%] w-[45.28%] h-[44.95%]',
    minXp: 390,
    nextLevelXp: 530,
    isMax: false,
    nameEn: 'Solaris Cyan Wing',
    nameAr: 'أجنحة الشفق الذهبي',
    shortLabelEn: 'Lv. 6',
    shortLabelAr: 'المستوى 6',
    titleEn: 'Level 6 — Solaris Cyan Wing',
    titleAr: 'المستوى 6 — أجنحة الشفق الذهبي',
    descEn: 'Sweeping burnished gold wings charged with glowing cyan plasma',
    descAr: 'أجنحة ذهبية مصقولة متصاعدة مشحونة بوهج سماوي ساطع',
    accentHex: '#D97706',
  },
  7: {
    tier: 7,
    level: 7,
    id: 'avatar_7',
    frameId: 'avatar_7',
    assetSrc: '/assets/avatars/avatar-7.png',
    holeClass: 'left-[50.17%] top-[50.50%] w-[37.03%] h-[35.37%]',
    minXp: 530,
    nextLevelXp: 700,
    isMax: false,
    nameEn: 'Crimson Seraph',
    nameAr: 'أجنحة الياقوت القرمزي',
    shortLabelEn: 'Lv. 7',
    shortLabelAr: 'المستوى 7',
    titleEn: 'Level 7 — Crimson Seraph',
    titleAr: 'المستوى 7 — أجنحة الياقوت القرمزي',
    descEn: 'Wide rose-crimson wings cradling slate armor and radiant gems',
    descAr: 'أجنحة قرمزية واسعة تحتضن درعاً داكناً وجواهر متلألئة',
    accentHex: '#E11D48',
  },
  8: {
    tier: 8,
    level: 8,
    id: 'avatar_8',
    frameId: 'avatar_8',
    assetSrc: '/assets/avatars/avatar-8.png',
    holeClass: 'left-[49.58%] top-[47.96%] w-[44.20%] h-[39.78%]',
    minXp: 700,
    nextLevelXp: 900,
    isMax: false,
    nameEn: 'Shadow Phoenix',
    nameAr: 'عنقاء الظلال الملكية',
    shortLabelEn: 'Lv. 8',
    shortLabelAr: 'المستوى 8',
    titleEn: 'Level 8 — Shadow Phoenix',
    titleAr: 'المستوى 8 — عنقاء الظلال الملكية',
    descEn: 'Plum-armored phoenix wings accented with sharp gold talons and crimson glints',
    descAr: 'أجنحة عنقاء أرجوانية مصفحة بمخالب ذهبية ووميض قرمزي',
    accentHex: '#9D174D',
  },
  9: {
    tier: 9,
    level: 9,
    id: 'avatar_9',
    frameId: 'avatar_9',
    assetSrc: '/assets/avatars/avatar-9.png',
    holeClass: 'left-[49.92%] top-[50.46%] w-[43.20%] h-[41.62%]',
    minXp: 900,
    nextLevelXp: 1125,
    isMax: false,
    nameEn: 'Aether Chronos',
    nameAr: 'إطار الأثير المضيء',
    shortLabelEn: 'Lv. 9',
    shortLabelAr: 'المستوى 9',
    titleEn: 'Level 9 — Aether Chronos',
    titleAr: 'المستوى 9 — إطار الأثير المضيء',
    descEn: 'Precision gold-steel lattice flanked by radiant turquoise energy wings',
    descAr: 'شبكة ذهبية فولاذية دقيقة محاطة بأجنحة فيروزية مشعة',
    accentHex: '#0891B2',
  },
  10: {
    tier: 10,
    level: 10,
    id: 'avatar_10',
    frameId: 'avatar_10',
    assetSrc: '/assets/avatars/avatar-10.png',
    holeClass: 'left-[49.54%] top-[51.50%] w-[45.12%] h-[44.20%]',
    minXp: 1125,
    nextLevelXp: 1375,
    isMax: false,
    nameEn: 'Astral Valkyrie',
    nameAr: 'تاج النخبة الأرجواني',
    shortLabelEn: 'Lv. 10',
    shortLabelAr: 'المستوى 10',
    titleEn: 'Level 10 — Astral Valkyrie',
    titleAr: 'المستوى 10 — تاج النخبة الأرجواني',
    descEn: 'Grand angelic lavender wings with iridescent crown and twin amethyst gems',
    descAr: 'أجنحة سماوية فاخرة متوجة بجوهرة قزحية وأحجار جمشت مزدوجة',
    accentHex: '#6D28D9',
  },
  11: {
    tier: 11,
    level: 11,
    id: 'avatar_11',
    frameId: 'avatar_11',
    assetSrc: '/assets/avatars/avatar-11.png',
    holeClass: 'left-[49.92%] top-[44.83%] w-[44.03%] h-[40.70%]',
    minXp: 1375,
    nextLevelXp: 1650,
    isMax: false,
    nameEn: 'Sovereign Sapphire',
    nameAr: 'وسام الياقوت الملكي',
    shortLabelEn: 'Lv. 11',
    shortLabelAr: 'المستوى 11',
    titleEn: 'Level 11 — Sovereign Sapphire',
    titleAr: 'المستوى 11 — وسام الياقوت الملكي',
    descEn: 'Royal cobalt-and-gold crowned crest with double plumage and sapphire orbs',
    descAr: 'وسام ملكي أزرق وذهبي بتاج شاهق وأجنحة مزدوجة وأجرام ياقوتية',
    accentHex: '#1D4ED8',
  },
  12: {
    tier: 12,
    level: 12,
    id: 'avatar_12',
    frameId: 'avatar_12',
    assetSrc: '/assets/avatars/avatar-12.png',
    holeClass: 'left-[50.00%] top-[45.08%] w-[45.37%] h-[40.37%]',
    minXp: 1650,
    nextLevelXp: null,
    isMax: true,
    nameEn: 'Celestial Overlord (MAX)',
    nameAr: 'أسطورة المجد الأقصى',
    shortLabelEn: 'Lv. MAX',
    shortLabelAr: 'المستوى MAX',
    titleEn: 'Level 12 MAX — Celestial Overlord',
    titleAr: 'المستوى 12 MAX — أسطورة المجد الأقصى',
    descEn: 'Pinnacle violet-crystal winged crest crowned with eight radiant amethyst orbs',
    descAr: 'قمة التميز: أجنحة بلورية أرجوانية مهيبة تتألق بثمانية جواهر مضيئة',
    accentHex: '#7E22CE',
  },
};

export const ORDERED_STUDENT_AVATARS: StudentAvatarDefinition[] = [
  STUDENT_AVATAR_DEFINITIONS[1],
  STUDENT_AVATAR_DEFINITIONS[2],
  STUDENT_AVATAR_DEFINITIONS[3],
  STUDENT_AVATAR_DEFINITIONS[4],
  STUDENT_AVATAR_DEFINITIONS[5],
  STUDENT_AVATAR_DEFINITIONS[6],
  STUDENT_AVATAR_DEFINITIONS[7],
  STUDENT_AVATAR_DEFINITIONS[8],
  STUDENT_AVATAR_DEFINITIONS[9],
  STUDENT_AVATAR_DEFINITIONS[10],
  STUDENT_AVATAR_DEFINITIONS[11],
  STUDENT_AVATAR_DEFINITIONS[12],
];

export function avatarTierFromXp(xp: number): StudentAvatarTier {
  const safeXp = Math.max(0, Math.round(Number(xp) || 0));
  for (let tier = 12 as StudentAvatarTier; tier >= 1; tier = (tier - 1) as StudentAvatarTier) {
    if (safeXp >= STUDENT_AVATAR_DEFINITIONS[tier].minXp) {
      return tier;
    }
  }
  return 1;
}

export function avatarIdToTier(avatarId: StudentAvatarId): StudentAvatarTier {
  const num = Number(avatarId.replace('avatar_', ''));
  if (num >= 1 && num <= 12) {
    return num as StudentAvatarTier;
  }
  return 1;
}

export function normalizeManualAvatarId(
  rawAvatarId?: 'auto' | StudentAvatarId | string | null
): StudentAvatarId | null {
  if (!rawAvatarId) return null;
  const clean = String(rawAvatarId).trim().toLowerCase();
  if (!clean || clean === 'auto' || clean === 'none' || clean === 'default') {
    return null;
  }
  const match = clean.match(/^avatar_(\d{1,2})$/);
  if (match) {
    const tierNum = Number(match[1]);
    if (tierNum >= 1 && tierNum <= 12) {
      return `avatar_${tierNum}` as StudentAvatarId;
    }
  }
  return null;
}
