/**
 * Feature switches for «باقة إضافية» (the extra package).
 *
 * The app is built for a teacher who wants four things: الطالب، الحصة، الفلوس، التقرير.
 * Everything else is still there, but it sits behind its own switch instead of being on
 * every screen at once. All seven are off on a fresh install, and the app has to stay
 * fully usable with all seven off - that is the whole point of the mode.
 *
 * Rules this file exists to enforce:
 * 1. One switch per feature. There is deliberately no "open everything" switch.
 * 2. Off means hidden, never deleted: stored records stay where they are, and a surface
 *    that already has data keeps showing it read-only rather than silently resetting it
 *    (billing modes and groups especially - see the gating work that follows).
 * 3. This is a device preference, not domain data. It lives in localStorage beside the
 *    language and motion-speed keys, is never synced, and never touches the SQLite
 *    domain tables or the server schema.
 */

export type FeatureSwitchKey =
  | 'avatars'
  | 'behavior'
  | 'homework'
  | 'notifications'
  | 'advancedReports'
  | 'extraBilling'
  | 'timetable'
  | 'groups'
  | 'fullStudentForm'
  | 'fullStudio';

export const FEATURE_SWITCH_KEYS: readonly FeatureSwitchKey[] = [
  'avatars',
  'behavior',
  'homework',
  'notifications',
  'advancedReports',
  'extraBilling',
  'timetable',
  'groups',
  'fullStudentForm',
  'fullStudio',
] as const;

export type FeatureSwitches = Record<FeatureSwitchKey, boolean>;

/** Every switch starts closed. Keep this in sync with FEATURE_SWITCH_KEYS. */
export const DEFAULT_FEATURE_SWITCHES: FeatureSwitches = {
  avatars: false,
  behavior: false,
  homework: false,
  notifications: false,
  advancedReports: false,
  extraBilling: false,
  timetable: false,
  groups: false,
  fullStudentForm: false,
  fullStudio: false,
};

const STORAGE_PREFIX = 'tm_v2_feature_switches';
const CHANGE_EVENT = 'classy:feature-switches-changed';

function storageKey(userId?: string): string {
  return userId ? `${STORAGE_PREFIX}_${userId}` : STORAGE_PREFIX;
}

/**
 * Reads the switches for one teacher, merged over the defaults so that a switch added in
 * a later version starts closed for everyone instead of undefined.
 */
export function readFeatureSwitches(userId?: string): FeatureSwitches {
  const merged: FeatureSwitches = { ...DEFAULT_FEATURE_SWITCHES };
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return merged;
    const parsed = JSON.parse(raw) as Partial<Record<FeatureSwitchKey, unknown>>;
    if (!parsed || typeof parsed !== 'object') return merged;
    for (const key of FEATURE_SWITCH_KEYS) {
      if (typeof parsed[key] === 'boolean') merged[key] = parsed[key] as boolean;
    }
  } catch {
    // Unreadable or half-written value: fall back to everything closed rather than
    // guessing, because a wrong "on" shows a beginner screens he did not ask for.
  }
  return merged;
}

export function writeFeatureSwitches(next: FeatureSwitches, userId?: string): void {
  const safe: FeatureSwitches = { ...DEFAULT_FEATURE_SWITCHES };
  for (const key of FEATURE_SWITCH_KEYS) {
    safe[key] = next[key] === true;
  }
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(safe));
  } catch {
    // A failed write must not take the screen down; the switch simply will not stick.
  }
  try {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { userId } }));
  } catch {
    // CustomEvent is unavailable in a few embedded webviews; the in-memory subscribers
    // of the calling component still see their own update.
  }
}

export function isFeatureEnabled(key: FeatureSwitchKey, userId?: string): boolean {
  return readFeatureSwitches(userId)[key] === true;
}

export function setFeatureSwitch(key: FeatureSwitchKey, enabled: boolean, userId?: string): FeatureSwitches {
  const next = readFeatureSwitches(userId);
  next[key] = enabled === true;
  writeFeatureSwitches(next, userId);
  return next;
}

/** Notifies on every write, so two screens showing the same switch cannot drift apart. */
export function subscribeFeatureSwitches(listener: () => void): () => void {
  const handler = () => listener();
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
