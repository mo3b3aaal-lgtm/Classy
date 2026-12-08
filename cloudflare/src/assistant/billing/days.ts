/**
 * Canonical weekday keys, copied from the app's schedule utilities so the Worker
 * agrees with the client about what 'thursday' means.
 */
export type CanonicalWeekday =
  | 'saturday'
  | 'sunday'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday';

export const CANONICAL_WEEKDAYS: CanonicalWeekday[] = [
  'saturday',
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
];

export const CANONICAL_WEEKDAY_KEYS = CANONICAL_WEEKDAYS;

/**
 * Maps Canonical Weekdays to standard JavaScript Day Index (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
 */
export const CANONICAL_TO_DAY_INDEX: Record<CanonicalWeekday, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

/**
 * Maps standard JavaScript Day Index (0 = Sunday, 6 = Saturday) to Canonical Weekday
 */
export const DAY_INDEX_TO_CANONICAL: Record<number, CanonicalWeekday> = {
  0: 'sunday',
  1: 'monday',
  2: 'tuesday',
  3: 'wednesday',
  4: 'thursday',
  5: 'friday',
  6: 'saturday',
};

