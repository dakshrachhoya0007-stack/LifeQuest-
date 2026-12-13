import React from 'react';

export const GoldenWorldTreeEmblem: React.FC<{ className?: string }> = ({
  className = 'w-9 h-9',
}) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="lqPrismCoreGrad" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#00E5FF" />
        <stop offset="55%" stopColor="#F5F7FA" />
        <stop offset="100%" stopColor="#A3FF12" />
      </linearGradient>
      <radialGradient id="lqCoreGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.28" />
        <stop offset="70%" stopColor="#111A24" stopOpacity="0.35" />
        <stop offset="100%" stopColor="#050609" stopOpacity="0" />
      </radialGradient>
    </defs>

    <circle cx="32" cy="32" r="28" fill="url(#lqCoreGlow)" stroke="#1C2935" strokeWidth="1.25" />
    <circle cx="32" cy="32" r="23" stroke="#00E5FF" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="4 4" />

    {/* Geometric Performance Octagon / Vector Pulse */}
    <polygon
      points="32,12 49,22 49,42 32,52 15,42 15,22"
      fill="#0B1018"
      fillOpacity="0.75"
      stroke="url(#lqPrismCoreGrad)"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M21 34L27 28L31 35L38 22L43 30"
      stroke="#00E5FF"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="38" cy="22" r="2.2" fill="#A3FF12" />
    <circle cx="32" cy="12" r="1.8" fill="#00E5FF" />
    <circle cx="32" cy="52" r="1.8" fill="#00E5FF" />
  </svg>
);
