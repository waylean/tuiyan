import React from 'react';

/**
 * Slowly rotating geometric Taiji (太极) celestial backdrop for the Tuiyan Launchpad.
 * Adds refined Yin (celestial cyan-indigo) & Yang (warm amber-vermilion) chromatic accents
 * to the obsidian architectural ground while preserving full text legibility.
 */
export const TaijiBackdrop: React.FC = () => {
  const ticks = Array.from({ length: 48 }, (_, i) => i * 7.5);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      <div className="absolute left-1/2 top-[52%] -translate-x-1/2 -translate-y-1/2 w-[720px] h-[720px] lg:w-[760px] lg:h-[760px] max-w-[94vw] max-h-[92vh] flex items-center justify-center opacity-95">
        <svg
          viewBox="0 0 640 640"
          className="w-full h-full block"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            {/* Soft dual-pole Yin/Yang radial ambient glow (adds restrained color without muddying contrast) */}
            <radialGradient id="taiji-yang-aura" cx="35%" cy="32%" r="55%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.16" />
              <stop offset="55%" stopColor="#fb7185" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#050505" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="taiji-yin-aura" cx="68%" cy="68%" r="55%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.16" />
              <stop offset="55%" stopColor="#818cf8" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#050505" stopOpacity="0" />
            </radialGradient>

            {/* Taiji half fills */}
            <linearGradient id="taiji-yang-fill" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f5f5f5" stopOpacity="0.13" />
              <stop offset="60%" stopColor="#f59e0b" stopOpacity="0.09" />
              <stop offset="100%" stopColor="#fb7185" stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id="taiji-yin-fill" x1="1" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.12" />
              <stop offset="60%" stopColor="#6366f1" stopOpacity="0.07" />
              <stop offset="100%" stopColor="#050505" stopOpacity="0.02" />
            </linearGradient>

            {/* Iridescent Yin-Yang dividing S-curve stroke */}
            <linearGradient id="taiji-rim-stroke" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.52" />
              <stop offset="50%" stopColor="#f5f5f5" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.52" />
            </linearGradient>
          </defs>

          {/* Subtle chromatic ambient halos rotating ultra-slowly with the Taiji */}
          <g className="tuiyan-taiji-cw">
            <circle cx="250" cy="250" r="240" fill="url(#taiji-yang-aura)" />
            <circle cx="390" cy="390" r="240" fill="url(#taiji-yin-aura)" />
          </g>

          {/* Outer Counter-Rotating Architectural Compass Ring */}
          <g className="tuiyan-taiji-ccw">
            <circle cx="320" cy="320" r="294" stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="3 6" />
            <circle cx="320" cy="320" r="264" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
            {ticks.map((deg) => {
              const major = deg % 45 === 0;
              const rad = (deg * Math.PI) / 180;
              const r1 = major ? 256 : 260;
              const r2 = major ? 274 : 268;
              return (
                <line
                  key={deg}
                  x1={320 + Math.cos(rad) * r1}
                  y1={320 + Math.sin(rad) * r1}
                  x2={320 + Math.cos(rad) * r2}
                  y2={320 + Math.sin(rad) * r2}
                  stroke={major ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.11)'}
                  strokeWidth={major ? '1.3' : '0.8'}
                />
              );
            })}
          </g>

          {/* Core Slowly Rotating Geometric Taiji (Center 320,320, R=210) */}
          <g className="tuiyan-taiji-cw">
            {/* Base Yin circle */}
            <circle cx="320" cy="320" r="210" fill="url(#taiji-yin-fill)" stroke="url(#taiji-rim-stroke)" strokeWidth="1.4" />

            {/* Yang half: right/top semicircle + upper bulb (r=105) - lower indent (r=105) */}
            <path
              d="M 320 110 A 210 210 0 0 1 320 530 A 105 105 0 0 1 320 320 A 105 105 0 0 0 320 110 Z"
              fill="url(#taiji-yang-fill)"
              stroke="url(#taiji-rim-stroke)"
              strokeWidth="1.2"
            />

            {/* Yang eye inside Yin half (warm amber-gold) */}
            <circle cx="320" cy="215" r="28" fill="rgba(5, 5, 5, 0.72)" stroke="#38bdf8" strokeOpacity="0.48" strokeWidth="1.2" />
            <circle cx="320" cy="215" r="7" fill="#38bdf8" fillOpacity="0.65" />

            {/* Yin eye inside Yang half (celestial cyan) */}
            <circle cx="320" cy="425" r="28" fill="rgba(245, 245, 245, 0.14)" stroke="#fbbf24" strokeOpacity="0.52" strokeWidth="1.2" />
            <circle cx="320" cy="425" r="7" fill="#fbbf24" fillOpacity="0.7" />
          </g>
        </svg>
      </div>
    </div>
  );
};
