/**
 * Monthly billing policy and dated session pricing.
 *
 * Two decisions live here, in one place, so the ledger, the reminder panel and
 * the report cannot drift apart:
 *
 * 1. The cutover. The owner approved charging a monthly student for the sessions
 *    actually taken, at the session price, with unused paid money kept as a
 *    balance that never expires. That rule must not rewrite history he may
 *    already have shown a parent, so it applies from an effective month onward:
 *    every month before the cutover keeps exactly the figures it has today (a
 *    flat monthly price plus any extra sessions), and the cutover month is the
 *    first month billed the new way. A month is never split between the rules.
 *
 * 2. Dated session prices. A student's session price is their own plan price
 *    spread over the plan's sessions (800 / 8 = 100). When the owner edits that
 *    price, the change is dated: sessions before the change keep the old price,
 *    sessions on or after it use the new one, and extra sessions in a month are
 *    at the same price, never a penalty price. An enrollment with no dated price
 *    history resolves to its own price fields, exactly as before.
 */
import { addMoney, divideMoney, resolveConfiguredPrice, roundMoney } from './money';
import type { Enrollment, SessionPriceChange } from '../types';

/**
 * First month billed with the session-based rule.
 *
 * 2027-01: the first full calendar month that starts after the cutover was
 * agreed (December 2026). December 2026 was already running and may already be
 * paid or shown to a parent, so it stays on the old rule in full; starting on
 * the 1st keeps every month unambiguously on one side.
 */
export const SESSION_BILLING_EFFECTIVE_FROM = { year: 2027, month: 1 } as const;

/** True when the month is billed by the session-based rule. */
export function isSessionBillingMonth(year: number, month: number): boolean {
  if (year !== SESSION_BILLING_EFFECTIVE_FROM.year) {
    return year > SESSION_BILLING_EFFECTIVE_FROM.year;
  }
  return month >= SESSION_BILLING_EFFECTIVE_FROM.month;
}

/** The enrollment fields the session price is read from. */
export type SessionPriceCarrier = Pick<
  Enrollment,
  | 'customPrice'
  | 'baseSessionsPerMonth'
  | 'packagePrice'
  | 'packageSessionsCount'
  | 'priceHistory'
  | 'billingMode'
  | 'billingType'
>;

/**
 * The price of one session implied by the enrollment's current price fields.
 *
 * Monthly plans spread the monthly price over the base sessions; package plans
 * spread the package price over the package sessions; every other mode already
 * stores a unit price in `customPrice`.
 */
export function deriveSessionPrice(enrollment: SessionPriceCarrier): number {
  const mode = enrollment.billingMode || enrollment.billingType || 'monthly';
  if (mode === 'package') {
    const packagePrice = resolveConfiguredPrice(enrollment.packagePrice);
    if (packagePrice === undefined) return 100;
    const count = Math.max(1, enrollment.packageSessionsCount || 8);
    return divideMoney(packagePrice, count);
  }
  const configuredPrice = resolveConfiguredPrice(enrollment.customPrice);
  if (mode === 'monthly') {
    if (configuredPrice === undefined) return 100;
    const base = Math.max(1, enrollment.baseSessionsPerMonth || 8);
    return divideMoney(configuredPrice, base);
  }
  // prepaid / postpaid / per_session: customPrice is already the unit price
  return configuredPrice === undefined ? 100 : roundMoney(configuredPrice, 2);
}

/**
 * The price of one session in force on a given date.
 *
 * The latest dated change on or before the date wins; a session dated exactly on
 * the change date takes the new price. When no dated change covers the date, the
 * enrollment's current price applies, which is exactly the behaviour before
 * dated prices existed.
 */
export function sessionPriceOn(enrollment: SessionPriceCarrier, date?: string): number {
  const history = enrollment.priceHistory || [];
  if (date && history.length > 0) {
    let best: SessionPriceChange | undefined;
    for (const change of history) {
      if (!change || !change.effectiveDate || change.effectiveDate > date) continue;
      if (
        !best ||
        change.effectiveDate > best.effectiveDate ||
        (change.effectiveDate === best.effectiveDate &&
          (change.createdAt || '') >= (best.createdAt || ''))
      ) {
        best = change;
      }
    }
    if (best) return roundMoney(best.sessionPrice, 2);
  }
  return deriveSessionPrice(enrollment);
}

export interface MonthlySessionCharge {
  basePrice: number;
  extraCharge: number;
  totalRequired: number;
}

/**
 * Splits one month into its base and extra parts, each session at the price in
 * force on its own date. `pricesInDateOrder` must be ordered by session date so
 * that the base sessions are the month's first ones.
 */
export function sessionChargeFromPrices(
  pricesInDateOrder: number[],
  baseSessionsLimit: number
): MonthlySessionCharge {
  const limit = Math.max(1, baseSessionsLimit || 1);
  let basePrice = 0;
  let extraCharge = 0;
  pricesInDateOrder.forEach((price, index) => {
    if (index < limit) basePrice = addMoney(basePrice, price);
    else extraCharge = addMoney(extraCharge, price);
  });
  return { basePrice, extraCharge, totalRequired: addMoney(basePrice, extraCharge) };
}

/**
 * Builds the dated price change to store when the owner edits a plan price.
 *
 * Returns the entries to append to the enrollment's history: a baseline entry
 * for the OLD price dated at the enrollment's start (only on the very first
 * change, so earlier sessions keep their price and the report has a starting
 * point), followed by the NEW price dated today. Returns an empty array when the
 * session price did not actually change, so nothing is recorded for unrelated
 * edits such as vacations or schedules.
 */
export function buildPriceHistoryEntries(params: {
  previous: SessionPriceCarrier;
  next: SessionPriceCarrier;
  effectiveDate: string;
  now: string;
  newId: (suffix: string) => string;
  baselineDate?: string;
}): SessionPriceChange[] {
  const mode = params.previous.billingMode || params.previous.billingType || 'monthly';
  const nextMode = params.next.billingMode || params.next.billingType || 'monthly';
  // Only plans that bill per session carry a session price.
  if (mode === 'hourly' || nextMode === 'hourly') return [];

  const oldPrice = deriveSessionPrice(params.previous);
  const newPrice = deriveSessionPrice(params.next);
  if (roundMoney(oldPrice, 2) === roundMoney(newPrice, 2)) return [];

  const existing = params.previous.priceHistory || [];
  const entries: SessionPriceChange[] = [];
  if (existing.length === 0) {
    entries.push({
      id: params.newId('base'),
      effectiveDate: params.baselineDate || params.effectiveDate,
      sessionPrice: roundMoney(oldPrice, 2),
      monthlyPrice: roundMoney(params.previous.customPrice || 0, 2),
      baseSessionsPerMonth: params.previous.baseSessionsPerMonth || 8,
      createdAt: params.now,
    });
  }
  entries.push({
    id: params.newId('change'),
    effectiveDate: params.effectiveDate,
    sessionPrice: roundMoney(newPrice, 2),
    monthlyPrice: roundMoney(params.next.customPrice || 0, 2),
    baseSessionsPerMonth: params.next.baseSessionsPerMonth || 8,
    createdAt: params.now,
  });
  return entries;
}
