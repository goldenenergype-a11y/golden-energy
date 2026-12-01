import React, { useState } from 'react';

interface GoldenLogoProps {
  size?: number;
  className?: string;
}

export const GoldenLogo: React.FC<GoldenLogoProps> = ({
  size = 38,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="geGoldGrad" x1="12" y1="8" x2="88" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F6D365" />
            <stop offset="50%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#9A7817" />
          </linearGradient>
          <linearGradient id="geBlueGrad" x1="50" y1="16" x2="50" y2="84" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00E5FF" />
            <stop offset="100%" stopColor="#0077CC" />
          </linearGradient>
        </defs>
        <polygon
          points="50,5 82,18 95,50 82,82 50,95 18,82 5,50 18,18"
          fill="#050507"
          stroke="url(#geGoldGrad)"
          strokeWidth="3"
        />
        <polygon
          points="50,22 59,46 52,46 57,78 41,52 48,52"
          fill="url(#geBlueGrad)"
        />
      </svg>
    );
  }

  return (
    <span
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center overflow-hidden shrink-0 ${className}`}
    >
      <img
        src="/assets/aistudio/2_15667d9b.png"
        alt="Logo GOLDEN ENERGY"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-contain scale-[1.52] select-none pointer-events-none drop-shadow-[0_0_8px_rgba(212,175,55,0.28)]"
      />
    </span>
  );
};
