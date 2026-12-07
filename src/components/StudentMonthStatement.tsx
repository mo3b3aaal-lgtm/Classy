import React from 'react';
import type { MonthlyBillingLedgerItem } from '../types';
import { describeMonth, formatVacationRanges, monthHasMixedVacation } from '../utils/billingLabels';
import { getArabicMonthName } from '../utils/storage';

interface StudentMonthStatementProps {
  plans: { groupName: string; months: MonthlyBillingLedgerItem[] }[];
  isEn?: boolean;
  currencyLabel?: string;
}

const TONE_CLASSES: Record<string, string> = {
  paid: 'text-[#2E8B83]',
  partial: 'text-[#8A6D3B]',
  unpaid: 'text-[#D64545]',
  vacation: 'text-[#8A6D3B]',
};

/**
 * Month-by-month statement for one student, as a parent reads it.
 *
 * A vacation month is named as an unpaid vacation with its dates, never as paid
 * or unpaid, and a month that mixes vacation days with active days shows both its
 * payment state and the vacation range.
 */
export default function StudentMonthStatement({
  plans,
  isEn,
  currencyLabel,
}: StudentMonthStatementProps) {
  const currency = currencyLabel || '';
  const nonEmpty = plans.filter((plan) => plan.months.length > 0);
  if (nonEmpty.length === 0) return null;

  return (
    <div className="rounded-2xl border border-[#E1EBEC] bg-[#FFFFFF] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-black text-[#17375E]">
          {isEn ? 'Monthly statement' : 'كشف الأشهر'}
        </span>
        <span className="text-[9px] font-bold text-[#5F7083]">
          {isEn ? 'Due / Paid' : 'المستحق / المدفوع'}
        </span>
      </div>

      {nonEmpty.map((plan) => (
        <div key={plan.groupName} className="space-y-1">
          {plan.groupName ? (
            <span className="block text-[9px] font-black text-[#5F7083]">{plan.groupName}</span>
          ) : null}
          <div className="divide-y divide-[#E1EBEC]">
            {plan.months.map((month) => {
              const described = describeMonth(month, !!isEn, getArabicMonthName(month.month));
              const mixedNote = monthHasMixedVacation(month)
                ? formatVacationRanges(month, !!isEn)
                : '';
              return (
                <div
                  key={`${month.year}-${month.month}`}
                  className="flex items-start justify-between gap-2 py-1.5"
                >
                  <div className="min-w-0">
                    <span className="block text-[10px] font-bold text-[#0F2A4A] truncate">
                      {described.title}
                    </span>
                    <span
                      className={`block text-[9px] font-black ${
                        TONE_CLASSES[described.tone] || TONE_CLASSES.unpaid
                      }`}
                    >
                      {described.status}
                    </span>
                    {mixedNote ? (
                      <span className="block text-[9px] font-bold text-[#8A6D3B]">
                        {isEn ? `Vacation ${mixedNote}` : `إجازة ${mixedNote}`}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[10px] font-black text-[#0F2A4A] whitespace-nowrap tabular-nums">
                    {described.due} / {described.paid} {currency}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
