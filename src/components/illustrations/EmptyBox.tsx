import React from 'react';
import type { IllustrationProps } from './types';

/**
 * EmptyBox: open empty box with soft floating sparkles.
 * Soft-shaded, outline-free style, 200x160, bottom-anchored.
 */
export const EmptyBox: React.FC<IllustrationProps> = ({ className = '', ...props }) => {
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
        <linearGradient id="eb-front" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E4F2EF" />
        </linearGradient>
        <linearGradient id="eb-side" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#CFE8E3" />
          <stop offset="100%" stopColor="#B4D7D1" />
        </linearGradient>
        <linearGradient id="eb-lid" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1D446E" />
          <stop offset="100%" stopColor="#102A49" />
        </linearGradient>
        <linearGradient id="eb-inner" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9FD6CD" />
          <stop offset="100%" stopColor="#CFEFEA" />
        </linearGradient>
      </defs>

      <circle cx="100" cy="86" r="58" fill="#B9DAD6" opacity="0.14" />
      <ellipse cx="100" cy="148" rx="56" ry="7" fill="#17375E" opacity="0.10" />

      {/* open lid */}
      <path d="M46 62l46-24 46 24-46 22z" fill="url(#eb-lid)" />
      <path d="M46 62l46-24 46 24-46 22z" fill="#FFFFFF" opacity="0.06" />

      {/* inner cavity */}
      <path d="M56 66l34 17v22l-34-17z" fill="url(#eb-inner)" opacity="0.75" />

      {/* box front */}
      <path d="M56 66l34 17v56l-34-17z" fill="url(#eb-front)" />
      <path d="M144 66l-34 17v56l34-17z" fill="url(#eb-side)" />
      <path d="M90 83v56" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.6" />
      <path d="M56 66l34 17 34-17" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="1.6" />

      {/* sparkles */}
      <path d="M146 34l2 5.5 5.5 2-5.5 2-2 5.5-2-5.5-5.5-2 5.5-2z" fill="#8FD5CB" />
      <path d="M42 92l1.6 4.4 4.4 1.6-4.4 1.6L42 104l-1.6-4.4L36 98l4.4-1.6z" fill="#F09A3E" opacity="0.85" />
      <circle cx="60" cy="36" r="3" fill="#F09A3E" opacity="0.7" />
    </svg>
  );
};

export default EmptyBox;
