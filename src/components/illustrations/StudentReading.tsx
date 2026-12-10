import React from 'react';
import type { IllustrationProps } from './types';

/**
 * StudentReading: a student writing in an open book at a warm wooden desk.
 * Soft-shaded, outline-free style, 200x160, bottom-anchored.
 */
export const StudentReading: React.FC<IllustrationProps> = ({ className = '', ...props }) => {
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
        <linearGradient id="sr-desk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE6C8" />
          <stop offset="100%" stopColor="#F2C89A" />
        </linearGradient>
        <linearGradient id="sr-shirt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2A5580" />
          <stop offset="100%" stopColor="#17375E" />
        </linearGradient>
        <linearGradient id="sr-skin" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="#F8D0AC" />
          <stop offset="100%" stopColor="#E0A57C" />
        </linearGradient>
        <linearGradient id="sr-page" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#EAF6F4" />
        </linearGradient>
        <linearGradient id="sr-glow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8FE3D6" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#8FE3D6" stopOpacity="0.06" />
        </linearGradient>
      </defs>

      <circle cx="96" cy="84" r="58" fill="url(#sr-glow)" opacity="0.35" />
      <ellipse cx="100" cy="152" rx="64" ry="6" fill="#000000" opacity="0.18" />

      {/* student */}
      <path d="M70 126V104c0-11 9-19 20-19h14c11 0 20 8 20 19v22z" fill="url(#sr-shirt)" />
      <path d="M90 86h14l-7 11z" fill="#8FD5CB" />
      <rect x="94" y="74" width="9" height="12" rx="4.5" fill="#E0A57C" />
      <circle cx="98" cy="62" r="17" fill="url(#sr-skin)" />
      <path d="M81 60c0-11 7-18 17-18s17 7 17 18c-3-6-9-8-17-8s-14 2-17 8z" fill="#1B2C44" />
      <circle cx="92" cy="64" r="1.7" fill="#16263D" />
      <circle cx="104" cy="64" r="1.7" fill="#16263D" />
      <path d="M94 71c2.4 2 5.6 2 8 0" stroke="#16263D" strokeWidth="2" strokeLinecap="round" />
      {/* hair highlight */}
      <path d="M85 52c4-3 9-4 13-4" stroke="#8FD5CB" strokeOpacity="0.45" strokeWidth="2.2" strokeLinecap="round" />

      {/* desk */}
      <rect x="26" y="122" width="148" height="13" rx="6.5" fill="url(#sr-desk)" />
      <rect x="26" y="122" width="148" height="3" rx="1.5" fill="#FFF3E2" opacity="0.9" />
      <rect x="42" y="135" width="7" height="16" rx="3.5" fill="#D9AE80" />
      <rect x="151" y="135" width="7" height="16" rx="3.5" fill="#D9AE80" />

      {/* open book on the desk */}
      <path d="M74 120c12-4 24-4 36 0v-10c-12-4-24-4-36 0z" fill="#17375E" opacity="0.18" />
      <path d="M74 118c12-3.4 24-3.4 36 0l4-9c-14-4-30-4-44 0z" fill="#F09A3E" opacity="0.9" />
      <path d="M76 118c11-3 22-3 33 0v-2c-11-3-22-3-33 0z" fill="#17375E" opacity="0.25" />
      <path d="M72 116c12-4 24-4 34 0v10c-10-3.6-22-3.6-34 0z" fill="url(#sr-page)" />
      <path d="M140 116c-12-4-24-4-34 0v10c10-3.6 22-3.6 34 0z" fill="url(#sr-page)" />
      <path d="M106 117v9" stroke="#D6E7E4" strokeWidth="1.8" strokeLinecap="round" />
      <g stroke="#8FD5CB" strokeWidth="2.2" strokeLinecap="round">
        <path d="M80 121h20M80 126h14" />
        <path d="M112 121h20M112 126h15" />
      </g>

      {/* writing arm + pencil */}
      <path d="M118 100l10 14" stroke="url(#sr-shirt)" strokeWidth="7" strokeLinecap="round" />
      <circle cx="129" cy="116" r="4.2" fill="url(#sr-skin)" />
      <rect x="126" y="105" width="4" height="16" rx="2" transform="rotate(-30 128 113)" fill="#F5A04A" />
      <path d="M124 120l2.5 4.5 2.5-4.5z" fill="#17375E" />
      {/* resting hand */}
      <circle cx="74" cy="114" r="4.2" fill="url(#sr-skin)" />

      <path d="M158 88l1.6 4.4 4.4 1.6-4.4 1.6L158 100l-1.6-4.4-4.4-1.6 4.4-1.6z" fill="#F5A04A" opacity="0.95" />
    </svg>
  );
};

export default StudentReading;
