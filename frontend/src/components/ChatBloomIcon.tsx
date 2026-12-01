'use client';

import React, { useId } from 'react';

interface ChatBloomIconProps {
  size?: number;
  fastSpin?: boolean;
  muted?: boolean;
  className?: string;
}

export const ChatBloomIcon: React.FC<ChatBloomIconProps> = ({
  size = 24,
  fastSpin = false,
  muted = false,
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
      {!muted && (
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
      )}
      {!muted && (
        <circle className="bl-pulse" cx="32" cy="32" r="30" fill={`url(#${glowId})`} />
      )}
      <path
        d="M32 6C46 6 58 15 58 29C58 43 46 52 32 52C29 52 26 51.6 23.5 51L12 58L14.5 46C9.5 42.5 6 36.5 6 29C6 15 18 6 32 6Z"
        fill="none"
        stroke={muted ? 'currentColor' : `url(#${gradId})`}
        strokeWidth={muted ? '3.6' : '3'}
        strokeLinejoin="round"
      />
      <g
        className="bl-spin"
        style={fastSpin ? { animationDuration: '2s' } : undefined}
      >
        <ellipse
          cx="32"
          cy="19"
          rx="4.5"
          ry="8"
          fill={muted ? 'currentColor' : `url(#${gradId})`}
          opacity={muted ? '.75' : '.9'}
        />
        <ellipse
          cx="32"
          cy="19"
          rx="4.5"
          ry="8"
          transform="rotate(90 32 29)"
          fill={muted ? 'currentColor' : `url(#${gradId})`}
          opacity={muted ? '.75' : '.9'}
        />
        <ellipse
          cx="32"
          cy="19"
          rx="4.5"
          ry="8"
          transform="rotate(45 32 29)"
          fill={muted ? 'currentColor' : '#34d399'}
          opacity={muted ? '.45' : '.7'}
        />
        <ellipse
          cx="32"
          cy="19"
          rx="4.5"
          ry="8"
          transform="rotate(135 32 29)"
          fill={muted ? 'currentColor' : '#34d399'}
          opacity={muted ? '.45' : '.7'}
        />
      </g>
      <circle
        cx="32"
        cy="29"
        r="4"
        fill={muted ? 'none' : '#fff'}
        stroke={muted ? 'currentColor' : '#16a34a'}
        strokeWidth="1.5"
      />
    </svg>
  );
};
