import React from 'react';
import type { IllustrationProps } from './types';

/**
 * ReportChart: report panel with rising bars and a presenter.
 * Soft-shaded, outline-free style, 200x160, bottom-anchored.
 */
export const ReportChart: React.FC<IllustrationProps> = ({ className = '', ...props }) => {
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
        <linearGradient id="rc-panel" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#EAF6F4" />
        </linearGradient>
        <linearGradient id="rc-mint" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#CFF1EC" />
          <stop offset="100%" stopColor="#8FD5CB" />
        </linearGradient>
        <linearGradient id="rc-orange" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFC182" />
          <stop offset="100%" stopColor="#EE9737" />
        </linearGradient>
        <linearGradient id="rc-navy" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#20456F" />
          <stop offset="100%" stopColor="#122C4C" />
        </linearGradient>
        <linearGradient id="rc-shirt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFC182" />
          <stop offset="100%" stopColor="#EE9737" />
        </linearGradient>
        <linearGradient id="rc-skin" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="#F6CBA6" />
          <stop offset="100%" stopColor="#E3A87F" />
        </linearGradient>
      </defs>

      <ellipse cx="130" cy="146" rx="56" ry="7" fill="#17375E" opacity="0.08" />

      {/* panel */}
      <rect x="72" y="20" width="116" height="112" rx="16" fill="url(#rc-panel)" />
      <rect x="72" y="20" width="116" height="112" rx="16" stroke="#DCEBE8" />
      <rect x="84" y="32" width="46" height="7" rx="3.5" fill="#17375E" opacity="0.28" />
      <rect x="84" y="45" width="28" height="6" rx="3" fill="#17375E" opacity="0.14" />

      {/* grid */}
      <g stroke="#D8E9E6" strokeWidth="1.6" strokeDasharray="2 6">
        <path d="M84 66h92M84 88h92M84 110h92" />
      </g>

      {/* bars */}
      <rect x="88" y="88" width="14" height="22" rx="5" fill="url(#rc-mint)" />
      <rect x="110" y="72" width="14" height="38" rx="5" fill="url(#rc-navy)" opacity="0.85" />
      <rect x="132" y="56" width="14" height="54" rx="5" fill="url(#rc-orange)" />
      <rect x="154" y="70" width="14" height="40" rx="5" fill="url(#rc-mint)" />
      <path d="M84 112h92" stroke="#17375E" strokeOpacity="0.18" strokeWidth="2" strokeLinecap="round" />

      {/* trend */}
      <path d="M92 84l22-14 22-14 22 8" stroke="#17375E" strokeOpacity="0.28" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 7" />

      {/* presenter */}
      <path d="M20 150v-28c0-11 8-19 19-19h12c11 0 19 8 19 19v28z" fill="url(#rc-shirt)" />
      <rect x="41" y="94" width="8" height="10" rx="4" fill="#E3A87F" />
      <circle cx="45" cy="82" r="14.5" fill="url(#rc-skin)" />
      <path d="M30 80c0-10 6-16 15-16s15 6 15 16c-3-6-8-8-15-8s-12 2-15 8z" fill="#1B2C44" />
      <circle cx="40" cy="83" r="1.5" fill="#16263D" />
      <circle cx="50" cy="83" r="1.5" fill="#16263D" />
      <path d="M41 89c2 1.6 4.4 1.6 6.4 0" stroke="#16263D" strokeWidth="1.8" strokeLinecap="round" />
      {/* pointing arm */}
      <path d="M62 112l30-40" stroke="url(#rc-shirt)" strokeWidth="7.5" strokeLinecap="round" />
      <circle cx="93" cy="70" r="4.4" fill="url(#rc-skin)" />
    </svg>
  );
};

export default ReportChart;
