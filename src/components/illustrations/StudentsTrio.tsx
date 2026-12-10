import React from 'react';
import type { IllustrationProps } from './types';

/**
 * StudentsTrio: three students standing together.
 * Soft-shaded, outline-free style, 200x160, bottom-anchored.
 */
export const StudentsTrio: React.FC<IllustrationProps> = ({ className = '', ...props }) => {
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
        <linearGradient id="st-orange" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFC182" />
          <stop offset="100%" stopColor="#EE9737" />
        </linearGradient>
        <linearGradient id="st-mint" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D8F4F0" />
          <stop offset="100%" stopColor="#8FD5CB" />
        </linearGradient>
        <linearGradient id="st-navy" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#20456F" />
          <stop offset="100%" stopColor="#122C4C" />
        </linearGradient>
        <linearGradient id="st-skin-a" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="#F6CBA6" />
          <stop offset="100%" stopColor="#E3A87F" />
        </linearGradient>
        <linearGradient id="st-skin-b" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="#A9703F" />
          <stop offset="100%" stopColor="#8A5530" />
        </linearGradient>
        <linearGradient id="st-skin-c" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="#E8B58C" />
          <stop offset="100%" stopColor="#C98F63" />
        </linearGradient>
      </defs>

      <circle cx="100" cy="90" r="62" fill="#B9DAD6" opacity="0.14" />
      <ellipse cx="100" cy="152" rx="66" ry="7" fill="#17375E" opacity="0.10" />

      {/* left student */}
      <path d="M22 150v-30c0-11 9-19 20-19h14c11 0 20 8 20 19v30z" fill="url(#st-orange)" />
      <path d="M70 116c-6 3-14 4-21 4s-15-1-21-4" stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="2" />
      <rect x="45" y="94" width="8" height="10" rx="4" fill="#E3A87F" />
      <circle cx="49" cy="82" r="14.5" fill="url(#st-skin-a)" />
      <path d="M34 80c0-10 6-16 15-16s15 6 15 16c-3-6-8-8-15-8s-12 2-15 8z" fill="#1B2C44" />
      <circle cx="44" cy="83" r="1.5" fill="#16263D" />
      <circle cx="54" cy="83" r="1.5" fill="#16263D" />
      <path d="M45 89c2 1.6 4.4 1.6 6.4 0" stroke="#16263D" strokeWidth="1.8" strokeLinecap="round" />

      {/* right student */}
      <path d="M144 150v-30c0-11 9-19 20-19h14c11 0 20 8 20 19v30z" fill="url(#st-mint)" opacity="0" />
      <path d="M124 150v-30c0-11 9-19 20-19h14c11 0 20 8 20 19v30z" fill="url(#st-mint)" />
      <rect x="147" y="94" width="8" height="10" rx="4" fill="#8A5530" />
      <circle cx="151" cy="82" r="14.5" fill="url(#st-skin-b)" />
      <path d="M136 80c0-10 6-16 15-16s15 6 15 16c-3-6-8-8-15-8s-12 2-15 8z" fill="#14202F" />
      <circle cx="146" cy="83" r="1.5" fill="#F4FBF9" />
      <circle cx="156" cy="83" r="1.5" fill="#F4FBF9" />
      <path d="M147 89c2 1.6 4.4 1.6 6.4 0" stroke="#F4FBF9" strokeWidth="1.8" strokeLinecap="round" />

      {/* center student, front */}
      <path d="M66 150v-40c0-12 10-21 22-21h24c12 0 22 9 22 21v40z" fill="url(#st-navy)" />
      <path d="M88 90h24l-12 14z" fill="#8FD5CB" opacity="0.9" />
      <rect x="96" y="78" width="9" height="11" rx="4.5" fill="#C98F63" />
      <circle cx="100.5" cy="66" r="16.5" fill="url(#st-skin-c)" />
      <path d="M84 64c0-11 7-18 16.5-18S117 53 117 64c-3-6-9-8-16.5-8s-13.5 2-16.5 8z" fill="#1B2C44" />
      <circle cx="95" cy="67" r="1.6" fill="#16263D" />
      <circle cx="106" cy="67" r="1.6" fill="#16263D" />
      <path d="M96 74c2.4 2 6 2 8.4 0" stroke="#16263D" strokeWidth="1.9" strokeLinecap="round" />
      <rect x="114" y="118" width="13" height="16" rx="4" fill="#CFEFEA" opacity="0.9" />
      <path d="M118 124h5M118 129h5" stroke="#17375E" strokeOpacity="0.35" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
};

export default StudentsTrio;
