import React from 'react';
import { AppIcon, type AppIconName } from './ui/AppIcon';
import { getInitials } from './ui/Avatar';
import { AchievementFrame, StudentAvatarId } from '../types';
import { useTranslation } from '../utils/i18n';
import { getActiveUserId } from '../utils/storage';
import { fetchAuthorizedFileObjectUrl } from '../utils/fileStorage';
import { resolveStudentAvatar } from '../utils/studentProgression';
import { isFeatureEnabled } from '../utils/featureSwitches';

export interface StudentAvatarProps {
  student?: {
    id?: string;
    name?: string;
    avatarColor?: string;
    profilePhoto?: string | null;
    profilePhotoFileId?: string | null;
    avatarId?: 'auto' | StudentAvatarId | null;
    avatarMode?: 'auto' | 'manual';
    achievementFrame?: AchievementFrame | null;
    avatarFrameMode?: 'auto' | 'manual';
    levelBonusPoints?: number;
  } | null;
  name?: string;
  avatarColor?: string;
  profilePhoto?: string | null;
  profilePhotoFileId?: string | null;
  avatarId?: 'auto' | StudentAvatarId | null;
  achievementFrame?: AchievementFrame | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  showBadge?: boolean;
  showFrame?: boolean;
}

type AvatarSizeKey = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

const CONTAINER_BY_SIZE: Record<AvatarSizeKey, string> = {
  xs: 'w-8 h-8 text-[9px]',
  sm: 'w-11 h-11 text-[10px]',
  md: 'w-14 h-14 text-xs font-bold',
  lg: 'w-20 h-20 text-sm font-bold',
  xl: 'w-28 h-28 text-xl font-black',
  '2xl': 'w-36 h-36 text-2xl font-black',
};

const MONOGRAM_TEXT_BY_SIZE: Record<AvatarSizeKey, string> = {
  xs: 'text-[8px]',
  sm: 'text-[10px]',
  md: 'text-xs',
  lg: 'text-base',
  xl: 'text-xl',
  '2xl': 'text-2xl',
};

const BADGE_CONFIG_BY_SIZE: Record<AvatarSizeKey, { badge: string; iconSize: string }> = {
  xs: { badge: 'w-3.5 h-3.5 -top-0.5 -right-0.5 text-[8px]', iconSize: 'w-2 h-2' },
  sm: { badge: 'w-4 h-4 -top-0.5 -right-0.5 text-[9px]', iconSize: 'w-2.5 h-2.5' },
  md: { badge: 'w-5 h-5 -top-1 -right-1 text-[10px]', iconSize: 'w-3 h-3' },
  lg: { badge: 'w-6 h-6 -top-1 -right-1 text-xs', iconSize: 'w-3.5 h-3.5' },
  xl: { badge: 'w-7 h-7 -top-1.5 -right-1.5 text-xs', iconSize: 'w-4 h-4' },
  '2xl': { badge: 'w-8 h-8 -top-2 -right-2 text-sm', iconSize: 'w-4.5 h-4.5' },
};

function getMonogramSurfaceClass(color?: string): string {
  const normalized = (color || '').trim().toUpperCase();
  if (normalized === '#0F2A4A' || normalized === 'SLATE') {
    return 'bg-[#0F2A4A] text-white';
  }
  if (normalized === '#5F7083') {
    return 'bg-[#5F7083] text-white';
  }
  if (normalized === 'TEAL' || normalized === '#0F766E') {
    return 'bg-teal text-white';
  }
  return 'bg-[#17375E] text-white';
}

function areStudentAvatarPropsEqual(
  prev: StudentAvatarProps,
  next: StudentAvatarProps
): boolean {
  const prevAvatar = resolveStudentAvatar(prev.student, prev.avatarId);
  const nextAvatar = resolveStudentAvatar(next.student, next.avatarId);

  return (
    prevAvatar.id === nextAvatar.id &&
    prev.student?.id === next.student?.id &&
    prev.student?.name === next.student?.name &&
    prev.student?.avatarColor === next.student?.avatarColor &&
    prev.student?.profilePhoto === next.student?.profilePhoto &&
    prev.student?.profilePhotoFileId === next.student?.profilePhotoFileId &&
    prev.student?.avatarId === next.student?.avatarId &&
    prev.student?.avatarMode === next.student?.avatarMode &&
    prev.student?.levelBonusPoints === next.student?.levelBonusPoints &&
    prev.name === next.name &&
    prev.avatarColor === next.avatarColor &&
    prev.profilePhoto === next.profilePhoto &&
    prev.profilePhotoFileId === next.profilePhotoFileId &&
    prev.avatarId === next.avatarId &&
    prev.size === next.size &&
    prev.className === next.className &&
    prev.showBadge === next.showBadge &&
    prev.showFrame === next.showFrame
  );
}

const StudentAvatarInner: React.FC<StudentAvatarProps> = ({
  student,
  name: propName,
  avatarColor: propColor,
  profilePhoto: propPhoto,
  profilePhotoFileId: propPhotoFileId,
  avatarId: propAvatarId,
  size = 'md',
  className = '',
  showBadge = false,
  showFrame = true,
}) => {
  const { language: currentLang } = useTranslation();
  const isEn = currentLang.startsWith('en');

  // Extra package - avatars and levels: with the switch closed a student is a name and a
  // plain initial, no frame and no level badge. Read here rather than passed in, because
  // every student row in the app goes through this one component.
  const avatarsEnabled = isFeatureEnabled('avatars', getActiveUserId());

  const finalName = student?.name || propName || (isEn ? 'Student' : 'طالب');
  const finalPhoto = student?.profilePhoto !== undefined ? student?.profilePhoto : propPhoto;
  const effectiveFileId =
    student?.profilePhotoFileId !== undefined ? student?.profilePhotoFileId : propPhotoFileId;
  const effectiveColor = student?.avatarColor || propColor;

  const [r2PhotoUrl, setR2PhotoUrl] = React.useState<string | null>(null);
  const resolvedPhotoSrc = r2PhotoUrl || finalPhoto;

  const resolvedAvatar = resolveStudentAvatar(student, propAvatarId);

  const sizeKey: AvatarSizeKey =
    size === 'xs' ||
    size === 'sm' ||
    size === 'md' ||
    size === 'lg' ||
    size === 'xl' ||
    size === '2xl'
      ? size
      : 'md';
  const containerClass = CONTAINER_BY_SIZE[sizeKey];
  const monogramTextClass = MONOGRAM_TEXT_BY_SIZE[sizeKey];
  const badgeConfig = BADGE_CONFIG_BY_SIZE[sizeKey];

  const [imgError, setImgError] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    setImgError(false);
    if (!effectiveFileId) {
      setR2PhotoUrl(null);
      return;
    }
    fetchAuthorizedFileObjectUrl(getActiveUserId(), effectiveFileId)
      .then((objUrl) => {
        if (active && objUrl) {
          setR2PhotoUrl(objUrl);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [effectiveFileId]);

  React.useEffect(() => {
    setImgError(false);
  }, [finalPhoto]);

  const hasPhoto = Boolean(
    !imgError &&
      resolvedPhotoSrc &&
      typeof resolvedPhotoSrc === 'string' &&
      resolvedPhotoSrc.trim().length > 10 &&
      (resolvedPhotoSrc.startsWith('data:image') ||
        resolvedPhotoSrc.startsWith('http') ||
        resolvedPhotoSrc.startsWith('blob:') ||
        resolvedPhotoSrc.startsWith('/'))
  );

  const avatarTitle = isEn ? resolvedAvatar.titleEn : resolvedAvatar.titleAr;
  const monogramText = getInitials(finalName, isEn ? 'S' : 'ط');
  const monogramSurfaceClass = getMonogramSurfaceClass(effectiveColor);
  const shouldShowFrame = showFrame !== false && avatarsEnabled;
  const frameBleedClass = sizeKey === 'xs' || sizeKey === 'sm' ? '-inset-[8%]' : '-inset-[10%]';

  const badgeIcon: AppIconName =
    resolvedAvatar.tier >= 11
      ? 'crown'
      : resolvedAvatar.tier >= 8
      ? 'sparkles'
      : resolvedAvatar.tier >= 5
      ? 'gem'
      : 'award';
  const badgeBg =
    resolvedAvatar.tier >= 10
      ? 'bg-gradient-to-tr from-purple-700 to-sky-400 text-white shadow-sm'
      : resolvedAvatar.tier >= 6
      ? 'bg-gradient-to-tr from-sky-700 to-amber-400 text-white shadow-sm'
      : 'bg-gradient-to-tr from-amber-700 to-yellow-400 text-white shadow-sm';

  const photoContent = hasPhoto ? (
    <img
      src={resolvedPhotoSrc!}
      alt={finalName}
      referrerPolicy="no-referrer"
      draggable={false}
      loading="lazy"
      className="w-full h-full object-cover object-center rounded-full select-none"
      onError={() => setImgError(true)}
    />
  ) : (
    <span
      className={`w-full h-full rounded-full flex items-center justify-center font-bold tracking-tight leading-none select-none ${monogramSurfaceClass} ${monogramTextClass}`}
      aria-label={finalName}
    >
      {monogramText}
    </span>
  );

  return (
    <div
      data-testid="student-avatar-root"
      data-avatar-frame={shouldShowFrame ? resolvedAvatar.id : 'none'}
      className={`relative inline-flex items-center justify-center shrink-0 overflow-visible gaming-frame-root ${containerClass} ${className}`}
      title={shouldShowFrame ? `${finalName} · ${avatarTitle}` : finalName}
    >
      {shouldShowFrame ? (
        <div className={`absolute ${frameBleedClass} pointer-events-none select-none`}>
          {/* Bottom Layer: Student's personal photo (or default monogram initials) sized strictly to the frame opening */}
          <div
            data-testid="student-avatar-photo-layer"
            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full overflow-hidden flex items-center justify-center z-0 ${resolvedAvatar.holeClass}`}
          >
            {photoContent}
          </div>

          {/* Top Layer: Transparent PNG decorative frame overlay */}
          <img
            data-testid="student-avatar-frame-layer"
            src={resolvedAvatar.assetSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            loading="lazy"
            className="relative z-10 w-full h-full object-contain pointer-events-none select-none"
          />
        </div>
      ) : (
        <div
          data-testid="student-avatar-photo-layer"
          className="w-full h-full rounded-full overflow-hidden flex items-center justify-center shadow-sm relative z-0"
        >
          {photoContent}
        </div>
      )}

      {showBadge && avatarsEnabled && (
        <div
          className={`absolute ${badgeConfig.badge} rounded-full flex items-center justify-center ${badgeBg} z-20 animate-in zoom-in duration-150 motion-reduce:animate-none`}
          title={avatarTitle}
        >
          <AppIcon name={badgeIcon} weight="fill" className={badgeConfig.iconSize} />
        </div>
      )}
    </div>
  );
};

export const StudentAvatar = React.memo(StudentAvatarInner, areStudentAvatarPropsEqual);
