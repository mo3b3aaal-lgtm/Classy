import React from 'react';
import type { IllustrationProps } from './types';

/**
 * WalletCoins: wallet with coins and a receipt peeking out.
 * Soft-shaded, outline-free style, 200x160, bottom-anchored.
 * Drawn with bold shapes so it still reads at 56x48.
 */
export const WalletCoins: React.FC<IllustrationProps> = ({ className = '', ...props }) => {
  return (
    <svg
      viewBox="0 0 200 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`w-full h-auto max-h-full select-none pointer-events-none ${className}`.trim()}
      {...props}
    >
      <defs>
        <linearGradient id="wc-body" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor="#3A6B9C" />
          <stop offset="55%" stopColor="#244F7B" />
          <stop offset="100%" stopColor="#17375E" />
        </linearGradient>
        <linearGradient id="wc-flap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFC182" />
          <stop offset="100%" stopColor="#EE9737" />
        </linearGradient>
        <linearGradient id="wc-coin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFDCAE" />
          <stop offset="100%" stopColor="#EE9737" />
        </linearGradient>
      </defs>

      {/* nudged up so the drawing clears the card edge it is anchored to */}
      <g transform="translate(0,-10)">

      <circle cx="100" cy="92" r="58" fill="#8FD5CB" opacity="0.10" />
      <ellipse cx="100" cy="150" rx="58" ry="6" fill="#000000" opacity="0.18" />

      {/* receipt behind */}
      <g transform="rotate(-9 66 58)">
        <rect x="46" y="16" width="44" height="62" rx="8" fill="#FFFFFF" />
        <rect x="55" y="28" width="26" height="7" rx="3.5" fill="#8FD5CB" />
        <rect x="55" y="43" width="26" height="6" rx="3" fill="#CFE4E1" />
        <rect x="55" y="55" width="16" height="6" rx="3" fill="#CFE4E1" />
      </g>

      {/* wallet body */}
      <rect x="28" y="80" width="144" height="68" rx="20" fill="url(#wc-body)" />
      <rect x="28" y="80" width="144" height="68" rx="20" stroke="#8FD5CB" strokeOpacity="0.45" strokeWidth="2" />
      <path d="M34 98c34-5 98-5 132 0" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="3" strokeLinecap="round" />

      {/* clasp flap */}
      <path d="M124 106h40c7 0 12 5 12 12v10c0 7-5 12-12 12h-40c-7 0-12-5-12-12v-10c0-7 5-12 12-12z" fill="url(#wc-flap)" />
      <circle cx="132" cy="123" r="6" fill="#FFFFFF" opacity="0.95" />

      {/* coin in front */}
      <circle cx="62" cy="124" r="19" fill="url(#wc-coin)" />
      <circle cx="62" cy="124" r="11" fill="none" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="3.4" />

      {/* floating coin */}
      <circle cx="160" cy="52" r="18" fill="#8FD5CB" />
      <circle cx="160" cy="52" r="10.5" fill="none" stroke="#17375E" strokeOpacity="0.22" strokeWidth="3.4" />
      </g>
    </svg>
  );
};

export default WalletCoins;
