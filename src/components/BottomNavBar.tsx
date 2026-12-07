import React, { useState, useRef, useEffect } from 'react';
import { ActiveTab, TeacherProfile } from '../types';
import { useTranslation } from '../utils/i18n';
import { AppIcon, type AppIconName } from './ui/AppIcon';
import { triggerLightHaptic } from '../utils/haptics';

interface BottomNavBarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onOpenQuickAdd: () => void;
  isQuickAddOpen?: boolean;
  teacherProfile?: TeacherProfile | null;
}

type NavSlot =
  | { kind: 'tab'; id: ActiveTab; icon: AppIconName; label: string }
  | { kind: 'action'; id: 'quick_add'; icon: AppIconName; label: string }
  | { kind: 'avatar'; id: 'settings'; label: string };

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeTab,
  onTabChange,
  onOpenQuickAdd,
  isQuickAddOpen = false,
  teacherProfile,
}) => {
  const { t, isRTL, language } = useTranslation();
  const isEn = language.startsWith('en');
  const [poppingSlot, setPoppingSlot] = useState<string | null>(null);
  const popTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (popTimerRef.current !== null) {
        window.clearTimeout(popTimerRef.current);
      }
    };
  }, []);

  // Five evenly spaced slots. The last one is the teacher's own avatar, which
  // opens the teacher profile, the way a profile tab reads at a glance.
  const slots: NavSlot[] = [
    { kind: 'tab', id: 'dashboard', icon: 'home', label: t('navDashboard') || 'الرئيسية' },
    { kind: 'tab', id: 'sessions', icon: 'sessions', label: t('navSessions') || 'الحصص' },
    {
      kind: 'action',
      id: 'quick_add',
      icon: 'plus',
      label: isEn ? 'Quick Actions' : 'إجراء سريع',
    },
    { kind: 'tab', id: 'reports', icon: 'reports', label: t('navReports') || 'التقارير' },
    {
      kind: 'avatar',
      id: 'settings',
      label: teacherProfile?.name || (isEn ? 'My profile' : 'ملفي'),
    },
  ];

  const isSlotActive = (slot: NavSlot): boolean => {
    if (slot.kind === 'action') return isQuickAddOpen;
    if (slot.kind === 'avatar') return activeTab === 'settings';
    return activeTab === slot.id;
  };

  const pop = (slotId: string) => {
    if (popTimerRef.current !== null) {
      window.clearTimeout(popTimerRef.current);
    }
    setPoppingSlot(slotId);
    popTimerRef.current = window.setTimeout(() => {
      setPoppingSlot(null);
      popTimerRef.current = null;
    }, 240);
  };

  const handleSlotPress = (slot: NavSlot) => {
    triggerLightHaptic();
    pop(slot.id);
    if (slot.kind === 'action') {
      onOpenQuickAdd();
      return;
    }
    onTabChange(slot.id as ActiveTab);
  };

  const teacherPhotoUrl = (
    teacherProfile as (TeacherProfile & { avatarUrl?: string }) | null | undefined
  )?.avatarUrl;

  const renderSlot = (slot: NavSlot) => {
    const isActive = isSlotActive(slot);

    if (slot.kind === 'avatar') {
      return (
        <div key={slot.id} className="flex-1 h-full flex items-center justify-center">
          <button
            type="button"
            data-tutorial-id="bottom-nav-profile"
            onClick={() => handleSlotPress(slot)}
            aria-label={slot.label}
            title={slot.label}
            className={`flex items-center justify-center h-[46px] w-[56px] rounded-[16px] transition-colors duration-200 cursor-pointer select-none ${
              isActive ? 'bg-navy-soft' : 'bg-transparent'
            } ${poppingSlot === slot.id ? 'animate-icon-pop' : ''}`}
          >
            <span
              className={`w-[32px] h-[32px] rounded-full overflow-hidden flex items-center justify-center bg-mint-soft text-navy text-[11px] font-bold shrink-0 ${
                isActive ? 'ring-2 ring-mint' : 'ring-2 ring-white/70'
              }`}
            >
              {teacherPhotoUrl ? (
                <img
                  src={teacherPhotoUrl}
                  alt={slot.label}
                  className="w-full h-full object-cover"
                  draggable={false}
                />
              ) : (
                <AppIcon name="user" weight="fill" size={17} />
              )}
            </span>
          </button>
        </div>
      );
    }

    return (
      <div key={slot.id} className="flex-1 h-full flex items-center justify-center">
        <button
          type="button"
          data-tutorial-id={
            slot.kind === 'action' ? 'bottom-nav-quick-add' : `bottom-nav-${slot.id}`
          }
          onClick={() => handleSlotPress(slot)}
          aria-label={slot.label}
          title={slot.label}
          className={`flex items-center justify-center h-[46px] w-[56px] rounded-[16px] transition-colors duration-200 cursor-pointer select-none ${
            isActive ? 'bg-navy-soft' : 'bg-transparent'
          }`}
        >
          <span
            className={`flex items-center justify-center text-white ${
              poppingSlot === slot.id ? 'animate-icon-pop' : ''
            } ${
              slot.kind === 'action' && isQuickAddOpen
                ? 'rotate-45 transition-transform duration-150'
                : 'rotate-0 transition-transform duration-150'
            }`}
          >
            <AppIcon name={slot.icon} weight="regular" size={26} />
          </span>
        </button>
      </div>
    );
  };

  return (
    <nav
      data-tutorial-id="bottom-nav-bar"
      aria-label="Bottom Navigation"
      dir={isRTL ? 'rtl' : 'ltr'}
      className="absolute bottom-[calc(14px+env(safe-area-inset-bottom,0px))] inset-x-4 h-[62px] bg-navy rounded-full shadow-navy z-40 px-2 flex items-center justify-between select-none"
    >
      {slots.map(renderSlot)}
    </nav>
  );
};

export default BottomNavBar;
