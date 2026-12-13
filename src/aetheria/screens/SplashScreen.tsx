import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';

export const SplashScreen: React.FC = () => {
  const { setRoute } = useAetheria();
  const [taglineVisible, setTaglineVisible] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setTaglineVisible(true), 450);
    const routeTimer = setTimeout(() => setRoute('auth'), 2500);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(routeTimer);
    };
  }, [setRoute]);

  return (
    <div
      onClick={() => setRoute('auth')}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') setRoute('auth');
      }}
      aria-label="Enter LifeQuest Login"
      className="min-h-screen bg-[#0B0615] text-[#F5F3FF] relative flex flex-col items-center justify-center px-6 overflow-hidden cursor-pointer select-none"
    >
      {/* Subtle Cosmic Starfield & Top Glow */}
      <div aria-hidden="true" className="absolute inset-0 aetheria-starfield opacity-70 pointer-events-none" />
      <div
        aria-hidden="true"
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] h-[360px] rounded-full pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, rgba(139,92,246,0.34) 0%, rgba(109,40,217,0.12) 48%, transparent 72%)',
        }}
      />

      {/* Animated Rotating Arcane Portal & Runes */}
      <div className="relative w-52 h-52 flex items-center justify-center mb-8">
        <svg
          viewBox="0 0 220 220"
          className="w-52 h-52 animate-portal-spin drop-shadow-[0_0_24px_rgba(139,92,246,0.65)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="portalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="50%" stopColor="#A78BFA" />
              <stop offset="100%" stopColor="#6D28D9" />
            </linearGradient>
          </defs>
          <circle
            cx="110"
            cy="110"
            r="98"
            fill="none"
            stroke="url(#portalGrad)"
            strokeWidth="2"
            strokeDasharray="12 8 3 8"
            opacity="0.85"
          />
          <circle
            cx="110"
            cy="110"
            r="80"
            fill="none"
            stroke="#8B5CF6"
            strokeWidth="1.5"
            strokeDasharray="4 10"
            opacity="0.7"
          />
          <polygon
            points="110,18 190,156 30,156"
            fill="none"
            stroke="#A78BFA"
            strokeWidth="1.2"
            opacity="0.45"
          />
          <polygon
            points="110,202 30,64 190,64"
            fill="none"
            stroke="#FBBF24"
            strokeWidth="1.2"
            opacity="0.4"
          />
        </svg>

        <div className="absolute inset-8 rounded-full border border-[#FBBF24]/45 animate-portal-spin-reverse pointer-events-none" />

        <div className="w-24 h-24 rounded-full bg-[#1A0F2E]/95 border border-[#A78BFA]/60 shadow-[0_0_40px_rgba(139,92,246,0.55)] flex items-center justify-center">
          <Sparkles className="w-10 h-10 text-[#FBBF24]" />
        </div>
      </div>

      {/* Logo & Tagline */}
      <div className="relative z-10 text-center max-w-[330px]">
        <h1
          className="font-cinzel font-bold text-[36px] tracking-[0.12em] leading-none bg-clip-text text-transparent"
          style={{
            backgroundImage: 'linear-gradient(135deg, #FDE68A 0%, #FBBF24 30%, #A78BFA 72%, #8B5CF6 100%)',
          }}
        >
          LIFEQUEST
        </h1>
        <p className="font-rajdhani font-bold uppercase tracking-[0.26em] text-[14px] text-[#B8A9D9] mt-2">
          World of Aetheria
        </p>

        <p
          className={`mt-5 text-[14px] text-[#F5F3FF]/90 transition-all duration-700 ${
            taglineVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
          }`}
        >
          Your life is your greatest quest.
        </p>

        <p className="mt-10 text-[11px] font-rajdhani uppercase tracking-[0.14em] text-[#7C6B9E]">
          Tap anywhere to enter
        </p>
      </div>
    </div>
  );
};
