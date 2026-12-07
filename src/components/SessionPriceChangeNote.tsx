import React from 'react';
import type { SessionPriceChangeSummary } from '../types';

interface SessionPriceChangeNoteProps {
  priceChanges?: SessionPriceChangeSummary[];
  isEn?: boolean;
  currencyLabel?: string;
  label?: string;
  /** React's list key, declared explicitly because this component is rendered in a list. */
  key?: string;
}

/**
 * The dated price-change line shown at the top of a student's financial summary.
 *
 * Deliberately isolated and presentation-only: it renders whatever the summary
 * computed and holds no state, so it can be moved to another screen without
 * touching the billing maths.
 */
export default function SessionPriceChangeNote({
  priceChanges,
  isEn,
  currencyLabel,
  label,
}: SessionPriceChangeNoteProps) {
  if (!priceChanges || priceChanges.length === 0) return null;
  const currency = currencyLabel || '';

  return (
    <div className="mb-2 rounded-xl border border-[#E1EBEC] bg-[#FFFFFF] px-2.5 py-2">
      <div className="flex items-center gap-1.5 mb-1">
        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#E1EBEC]/60 text-[9px] font-black text-[#17375E]">
          !
        </span>
        <span className="text-[10px] font-black text-[#17375E]">
          {label || (isEn ? 'Session price changes' : 'تعديلات سعر الحصة')}
        </span>
      </div>
      <ul className="space-y-1">
        {priceChanges.map((change) => (
          <li key={`${change.effectiveDate}-${change.toPrice}`} className="text-[10px] font-bold text-[#0F2A4A] leading-relaxed">
            {isEn
              ? `Session price changed from ${change.fromPrice} to ${change.toPrice} ${currency} on ${change.effectiveDate}`
              : `تم تعديل سعر الحصة من ${change.fromPrice} إلى ${change.toPrice} ${currency} بتاريخ ${change.effectiveDate}`}
            <span className="block text-[#5F7083] font-bold">
              {isEn
                ? `Sessions at the new price: ${change.sessionsAtNewPrice} · at the old price: ${change.sessionsAtOldPrice}`
                : `الحصص بالسعر الجديد: ${change.sessionsAtNewPrice} · بالسعر القديم: ${change.sessionsAtOldPrice}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
