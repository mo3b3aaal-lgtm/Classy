import React from 'react';
import type { IllustrationProps } from './types';

/**
 * TeacherBoard: teacher presenting a chart on a board.
 * Soft-shaded, outline-free style, 200x160, bottom-anchored.
 */
export const TeacherBoard: React.FC<IllustrationProps> = ({ className = '', ...props }) => {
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
        <linearGradient id="tb-board" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#2A5580" />
          <stop offset="100%" stopColor="#152F4F" />
        </linearGradient>
        <linearGradient id="tb-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="60%" stopColor="#FFFFFF" stopOpacity="0.02" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="tb-mint" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#CFF1EC" />
          <stop offset="100%" stopColor="#8FD5CB" />
        </linearGradient>
        <linearGradient id="tb-orange" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFC182" />
          <stop offset="100%" stopColor="#F09A3E" />
        </linearGradient>
        <linearGradient id="tb-teal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7FD8CF" />
          <stop offset="100%" stopColor="#2E8B83" />
        </linearGradient>
        <linearGradient id="tb-shirt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFC182" />
          <stop offset="100%" stopColor="#EE9737" />
        </linearGradient>
        <linearGradient id="tb-skin" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="#F6CBA6" />
          <stop offset="100%" stopColor="#E3A87F" />
        </linearGradient>
      </defs>

      <ellipse cx="96" cy="150" rx="66" ry="7" fill="#17375E" opacity="0.10" />

      {/* board */}
      <rect x="18" y="16" width="126" height="104" rx="14" fill="url(#tb-board)" />
      <rect x="18" y="16" width="126" height="104" rx="14" fill="url(#tb-glass)" />
      <rect x="18" y="16" width="126" height="104" rx="14" stroke="#8FD5CB" strokeOpacity="0.42" strokeWidth="1.5" />
      {/* stand */}
      <rect x="74" y="118" width="12" height="24" rx="5" fill="#CFE4E1" />
      <rect x="56" y="140" width="48" height="7" rx="3.5" fill="#B7D3D0" />

      {/* bars */}
      <rect x="34" y="76" width="18" height="28" rx="6" fill="url(#tb-mint)" />
      <rect x="60" y="58" width="18" height="46" rx="6" fill="#FFFFFF" opacity="0.92" />
      <rect x="86" y="44" width="18" height="60" rx="6" fill="url(#tb-orange)" />
      <rect x="112" y="66" width="18" height="38" rx="6" fill="url(#tb-teal)" />
      {/* baseline + trend */}
      <path d="M34 110h96" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M40 70l26-14 26-8 26 12" stroke="#B9DAD6" strokeOpacity="0.55" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 7" />
      {/* title lines */}
      <rect x="34" y="28" width="44" height="6" rx="3" fill="#FFFFFF" opacity="0.55" />
      <rect x="34" y="40" width="28" height="6" rx="3" fill="#FFFFFF" opacity="0.28" />

      {/* teacher */}
      <ellipse cx="166" cy="150" rx="22" ry="6" fill="#17375E" opacity="0.10" />
      <path d="M148 148v-22c0-10 7-17 17-17s17 7 17 17v22z" fill="url(#tb-shirt)" />
      <rect x="160" y="94" width="9" height="12" rx="4.5" fill="#E3A87F" />
      <circle cx="164.5" cy="82" r="16" fill="url(#tb-skin)" />
      <path d="M148 80c0-10 7-16 16.5-16S181 70 181 80c-3-6-9-8-16.5-8s-13.5 2-16.5 8z" fill="#1B2C44" />
      <circle cx="159" cy="84" r="1.6" fill="#16263D" />
      <circle cx="170" cy="84" r="1.6" fill="#16263D" />
      <path d="M161 90c2 1.8 4.5 1.8 6.5 0" stroke="#16263D" strokeWidth="1.8" strokeLinecap="round" />
      {/* pointing arm + pointer */}
      <path d="M150 116l-16-8" stroke="url(#tb-shirt)" strokeWidth="7.5" strokeLinecap="round" />
      <rect x="128" y="102" width="3.5" height="20" rx="1.75" transform="rotate(24 130 112)" fill="#FFFFFF" opacity="0.85" />
      <circle cx="133" cy="106" r="4" fill="url(#tb-skin)" />
    </svg>
  );
};

export default TeacherBoard;
