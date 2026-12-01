'use client';

import React, { useId } from 'react';

interface ChatBloomIconProps {
  size?: number;
  fastSpin?: boolean;
  className?: string;
}

export const ChatBloomIcon: React.FC<ChatBloomIconProps> = ({
  size = 24,
  fastSpin = false,
  className = '',
}) => {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `gr-${safeId}`;
  const glowId = `gl-${safeId}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`bloom-icon shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6ee7b7" />
          <stop offset="1" stopColor="#15803d" />
        </linearGradient>
        <radialGradient id={glowId} cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#34d399" stopOpacity=".55" />
          <stop offset="1" stopColor="#34d399" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle className="bl-pulse" cx="32" cy="32" r="30" fill={`url(#${glowId})`} />
      <path
        d="M32 6C46 6 58 15 58 29C58 43 46 52 32 52C29 52 26 51.6 23.5 51L12 58L14.5 46C9.5 42.5 6 36.5 6 29C6 15 18 6 32 6Z"
        fill="none"
        stroke={`url(#${gradId})`}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <g
        className="bl-spin"
        style={fastSpin ? { animationDuration: '2s' } : undefined}
      >
        <ellipse cx="32" cy="19" rx="4.5" ry="8" fill={`url(#${gradId})`} opacity=".9" />
        <ellipse
          cx="32"
          cy="19"
          rx="4.5"
          ry="8"
          transform="rotate(90 32 29)"
          fill={`url(#${gradId})`}
          opacity=".9"
        />
        <ellipse
          cx="32"
          cy="19"
          rx="4.5"
          ry="8"
          transform="rotate(45 32 29)"
          fill="#34d399"
          opacity=".7"
        />
        <ellipse
          cx="32"
          cy="19"
          rx="4.5"
          ry="8"
          transform="rotate(135 32 29)"
          fill="#34d399"
          opacity=".7"
        />
      </g>
      <circle cx="32" cy="29" r="4" fill="#fff" stroke="#16a34a" strokeWidth="1.5" />
    </svg>
  );
};
