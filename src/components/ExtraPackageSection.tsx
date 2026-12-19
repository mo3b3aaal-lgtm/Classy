import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MintCard } from './ui/MintCard';
import { Toggle } from './ui/Toggle';
import { AppIcon, type AppIconName } from './ui/AppIcon';
import {
  FEATURE_SWITCH_KEYS,
  FeatureSwitchKey,
  FeatureSwitches,
  readFeatureSwitches,
  setFeatureSwitch,
  subscribeFeatureSwitches,
} from '../utils/featureSwitches';
import { reconcileScheduledNotifications } from '../utils/notificationCenter';

/**
 * «باقة إضافية» - the extra package.
 *
 * Everything the app can do beyond the four screens a teacher actually needs lives
 * behind its own switch here. All of them are closed on a fresh install, there is no
 * master switch, and the section stays collapsed until it is opened, so a teacher who
 * never touches it sees the same calm app he started with.
 */

interface ExtraPackageSectionProps {
  userId?: string;
  isEn?: boolean;
}

interface SwitchRow {
  key: FeatureSwitchKey;
  titleAr: string;
  titleEn: string;
  hintAr: string;
  hintEn: string;
  icon: AppIconName;
}

/**
 * Order matters: the first three are the ones a teacher is most likely to want, and the
 * ones that cannot confuse a beginner. Notifications and behaviour come later on purpose.
 */
const SWITCH_ROWS: SwitchRow[] = [
  {
    key: 'avatars',
    titleAr: 'الأفاتار والمستويات',
    titleEn: 'Avatars and levels',
    hintAr: 'صور وألقاب للطلاب تتغير مع الحضور والواجبات.',
    hintEn: 'Pictures and titles that change with attendance and homework.',
    icon: 'sparkles',
  },
  {
    key: 'advancedReports',
    titleAr: 'التقارير المتقدمة',
    titleEn: 'Advanced reports',
    hintAr: 'منحنيات وخريطة حضور جنب التقرير العادي.',
    hintEn: 'Charts and an attendance map next to the normal report.',
    icon: 'barChart3',
  },
  {
    key: 'timetable',
    titleAr: 'الجدول الأسبوعي',
    titleEn: 'Weekly timetable',
    hintAr: 'شاشة فيها الأسبوع كله ومواعيد الحصص.',
    hintEn: 'One screen with the whole week and its lesson times.',
    icon: 'calendar',
  },
  {
    key: 'groups',
    titleAr: 'المجموعات',
    titleEn: 'Groups',
    hintAr: 'تجميع الطلاب في مجموعات بدل ملف لكل طالب.',
    hintEn: 'Keep students in groups instead of one file each.',
    icon: 'groups',
  },
  {
    key: 'fullStudentForm',
    titleAr: 'استمارة الطالب الكاملة',
    titleEn: 'Full student form',
    hintAr: 'كل حقول بيانات الطالب، مش الخمسة الأساسية بس.',
    hintEn: 'Every student field, not just the five basic ones.',
    icon: 'edit',
  },
  {
    key: 'fullStudio',
    titleAr: 'استديو الحصة الكامل',
    titleEn: 'Full lesson studio',
    hintAr: 'كل خانات استديو الحصة، مش الحصص والحضور والرصيد بس.',
    hintEn: 'Every field in the lesson studio, not just count, attendance and balance.',
    icon: 'sliders',
  },
  {
    key: 'extraBilling',
    titleAr: 'طرق دفع إضافية',
    titleEn: 'Extra payment methods',
    hintAr: 'الرصيد والباقات والدفع بالساعة، غير الشهري والحصة.',
    hintEn: 'Balance, packages and hourly, on top of monthly and per-session.',
    icon: 'wallet',
  },
  {
    key: 'notifications',
    titleAr: 'التنبيهات',
    titleEn: 'Notifications',
    hintAr: 'تنبيه على الموبايل قبل الحصة وبعد الغياب.',
    hintEn: 'A phone alert before a lesson and after an absence.',
    icon: 'bell',
  },
  {
    key: 'homework',
    titleAr: 'الواجبات',
    titleEn: 'Homework',
    hintAr: 'تسجيل واجب وتقييمه لكل طالب.',
    hintEn: 'Record and grade homework for each student.',
    icon: 'book',
  },
  {
    key: 'behavior',
    titleAr: 'السلوك والنقاط',
    titleEn: 'Behaviour and points',
    hintAr: 'تسجيل ملاحظة سلوك ونقاط لكل طالب.',
    hintEn: 'Log a behaviour note and points for each student.',
    icon: 'star',
  },
];

export const ExtraPackageSection: React.FC<ExtraPackageSectionProps> = ({ userId, isEn = false }) => {
  const [open, setOpen] = useState(false);
  const [switches, setSwitches] = useState<FeatureSwitches>(() => readFeatureSwitches(userId));

  // Re-read when the account changes, so two teachers on one phone never share switches.
  useEffect(() => {
    setSwitches(readFeatureSwitches(userId));
  }, [userId]);

  // Stay in step with any other screen that writes the same store.
  useEffect(() => subscribeFeatureSwitches(() => setSwitches(readFeatureSwitches(userId))), [userId]);

  const handleToggle = useCallback(
    (key: FeatureSwitchKey, next: boolean) => {
      const updated = setFeatureSwitch(key, next, userId);
      setSwitches(updated);
      // Closing notifications has to reach the phone now, not at the next app start: this
      // cancels the alarms already registered instead of letting them fire behind a hidden
      // bell. Opening it schedules again on the same call.
      if (key === 'notifications') {
        reconcileScheduledNotifications({ userId }).catch(() => {});
      }
    },
    [userId]
  );

  const enabledCount = useMemo(
    () => FEATURE_SWITCH_KEYS.filter((key) => switches[key]).length,
    [switches]
  );

  const summary = enabledCount === 0
    ? isEn
      ? 'Nothing is on'
      : 'مفيش حاجة مفتوحة'
    : isEn
    ? `${enabledCount} on`
    : `${enabledCount} مفتوحة`;

  return (
    <section className="space-y-2" data-tutorial-id="settings-extra-package">
      <h2 className="t-caption text-slate uppercase tracking-wider px-1">
        {isEn ? 'Extra package' : 'باقة إضافية'}
      </h2>
      <MintCard className="bg-mint-soft p-4 sm:p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-page flex items-center justify-center text-orange shrink-0 shadow-xs">
              <AppIcon name="layers" size={20} weight="fill" />
            </div>
            <div className="min-w-0">
              <h3 className="t-card text-navy font-bold leading-tight">
                {isEn ? 'Everything else, closed by default' : 'كل حاجة زيادة، مقفولة من الأول'}
              </h3>
              <p className="t-meta text-slate text-xs mt-0.5 leading-snug">
                {isEn
                  ? 'The app works with all of these off. Open only what you need.'
                  : 'التطبيق شغال وكل دي مقفولة. افتح اللي تحتاجه بس.'}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-slate tabular-nums shrink-0 pt-0.5">{summary}</span>
        </div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-page border border-line py-2.5 text-sm font-bold text-navy active:scale-[0.99] transition-transform"
        >
          {open
            ? isEn
              ? 'Hide the switches'
              : 'إخفاء المفاتيح'
            : isEn
            ? 'Show the switches'
            : 'عرض المفاتيح'}
        </button>

        {open && (
          <div className="space-y-1.5 pt-1">
            {SWITCH_ROWS.map((row) => {
              const checked = switches[row.key] === true;
              return (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-page border border-line px-3.5 py-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-mint-soft flex items-center justify-center text-navy shrink-0">
                      <AppIcon name={row.icon} size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="t-meta text-navy font-bold leading-tight">
                        {isEn ? row.titleEn : row.titleAr}
                      </p>
                      <p className="t-meta text-slate text-[11px] mt-0.5 leading-snug">
                        {isEn ? row.hintEn : row.hintAr}
                      </p>
                    </div>
                  </div>
                  <Toggle
                    id={`feature-switch-${row.key}`}
                    checked={checked}
                    onChange={(next) => handleToggle(row.key, next)}
                    ariaLabel={isEn ? row.titleEn : row.titleAr}
                  />
                </div>
              );
            })}
            <p className="t-meta text-slate text-[11px] px-1 pt-1 leading-snug">
              {isEn
                ? 'Opening a switch adds its screens. Closing it hides them again; nothing you already recorded is deleted.'
                : 'اللي تفتحه بيضيف شاشاته، واللي تقفله بيخفيه تاني. مفيش حاجة سجلتها بتتمسح.'}
            </p>
          </div>
        )}
      </MintCard>
    </section>
  );
};

export default ExtraPackageSection;
