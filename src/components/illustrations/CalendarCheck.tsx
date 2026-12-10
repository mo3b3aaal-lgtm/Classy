import React from 'react';
import type { IllustrationProps } from './types';

/**
 * CalendarCheck: calendar card with a mint check badge.
 * Soft-shaded, outline-free style, 200x160, bottom-anchored.
 * Bold shapes so it still reads at 56x48.
 */
export const CalendarCheck: React.FC<IllustrationProps> = ({ className = '', ...props }) => {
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
        <linearGradient id="cc-body" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor="#FCFEFE" />
          <stop offset="100%" stopColor="#E4F2EF" />
        </linearGradient>
        <linearGradient id="cc-head" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2A5580" />
          <stop offset="100%" stopColor="#17375E" />
        </linearGradient>
        <linearGradient id="cc-badge" x1="0" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor="#CFF1EC" />
          <stop offset="100%" stopColor="#5EC4B8" />
        </linearGradient>
        <linearGradient id="cc-orange" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFC182" />
          <stop offset="100%" stopColor="#F09A3E" />
        </linearGradient>
      </defs>

      {/* nudged up so the drawing clears the card edge it is anchored to */}
      <g transform="translate(0,-10)">

      <circle cx="100" cy="86" r="62" fill="#B9DAD6" opacity="0.16" />
      <ellipse cx="100" cy="150" rx="56" ry="6" fill="#000000" opacity="0.14" />

      {/* calendar body */}
      <rect x="30" y="26" width="140" height="124" rx="20" fill="url(#cc-body)" />
      <rect x="30" y="26" width="140" height="124" rx="20" stroke="#8FD5CB" strokeOpacity="0.5" strokeWidth="2" />
      {/* header */}
      <path d="M30 46c0-11 9-20 20-20h100c11 0 20 9 20 20v12H30z" fill="url(#cc-head)" />
      <path d="M30 46c0-11 9-20 20-20h100c11 0 20 9 20 20v4H30z" fill="#FFFFFF" opacity="0.10" />
      {/* rings */}
      <rect x="58" y="12" width="11" height="26" rx="5.5" fill="url(#cc-orange)" />
      <rect x="120" y="12" width="11" height="26" rx="5.5" fill="#8FD5CB" />

      {/* date grid */}
      <g fill="#17375E" opacity="0.18">
        <rect x="48" y="72" width="24" height="16" rx="8" />
        <rect x="80" y="72" width="24" height="16" rx="8" />
        <rect x="112" y="72" width="24" height="16" rx="8" />
        <rect x="48" y="98" width="24" height="16" rx="8" />
        <rect x="80" y="98" width="24" height="16" rx="8" />
        <rect x="48" y="124" width="24" height="16" rx="8" />
      </g>
      <rect x="112" y="98" width="24" height="16" rx="8" fill="#8FD5CB" opacity="0.8" />

      {/* check badge */}
      <circle cx="152" cy="120" r="30" fill="#FFFFFF" />
      <circle cx="152" cy="120" r="25" fill="url(#cc-badge)" />
      <circle cx="152" cy="120" r="25" fill="#FFFFFF" opacity="0.10" />
      <path d="M141 120l8 8.5 16-18" stroke="#0E4C46" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
};

export default CalendarCheck;
