import React, { useState, useEffect } from 'react';
import { Sparkles, ShieldCheck } from 'lucide-react';

const STATUS_MESSAGES = [
  'Establishing Secure Architecture...',
  'Curating Verified Portfolio...',
  'Synchronizing High-Value Estates...',
  'Welcome to EstateVault',
];

const INTRO_SESSION_KEY = 'ev_intro_seen_v1';

const PremiumLoader = ({ minDuration = 500, onFinished }) => {
  const alreadySeen =
    typeof window !== 'undefined' && sessionStorage.getItem(INTRO_SESSION_KEY) === '1';

  const [progress, setProgress] = useState(0);
  const [isExiting, setIsExiting] = useState(false);
  const [isMounted, setIsMounted] = useState(!alreadySeen);

  useEffect(() => {
    if (alreadySeen) {
      if (onFinished) onFinished();
      return;
    }

    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // ignore sessionStorage failure
    }

    // Lock scroll during loading
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const startTime = Date.now();
    let animationFrameId;

    const updateProgress = () => {
      const elapsed = Date.now() - startTime;
      const rawProgress = Math.min(elapsed / minDuration, 1);

      // Smooth ease-out cubic curve for natural, weighted progress feel
      const eased = 1 - Math.pow(1 - rawProgress, 3);
      const currentPct = Math.min(Math.round(eased * 100), 100);

      setProgress(currentPct);

      if (rawProgress < 1) {
        animationFrameId = requestAnimationFrame(updateProgress);
      } else {
        setTimeout(() => {
          setIsExiting(true);
          setTimeout(() => {
            setIsMounted(false);
            document.body.style.overflow = originalOverflow;
            if (onFinished) onFinished();
          }, 420);
        }, 120);
      }
    };

    animationFrameId = requestAnimationFrame(updateProgress);

    return () => {
      cancelAnimationFrame(animationFrameId);
      document.body.style.overflow = originalOverflow;
    };
  }, [alreadySeen, minDuration, onFinished]);

  if (!isMounted) return null;

  // Determine active status message based on percentage
  const messageIndex =
    progress < 30 ? 0 : progress < 65 ? 1 : progress < 95 ? 2 : 3;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-slate-50 dark:bg-[#07080c] select-none overflow-hidden transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isExiting ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* ── Architectural Grid Overlay ─────────────────────────────────────── */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.04]"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255, 255, 255, 0.4) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255, 255, 255, 0.4) 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px',
        }}
      />

      {/* ── Ambient Radial Glow Orbs ────────────────────────────────────────── */}
      <div className="absolute w-[min(520px,85vw)] h-[min(520px,85vw)] rounded-full bg-gradient-to-tr from-indigo-600/20 via-violet-500/10 to-transparent blur-[130px] pointer-events-none animate-loader-glow" />
      <div className="absolute w-[min(360px,75vw)] h-[min(360px,75vw)] rounded-full bg-amber-500/10 blur-[110px] pointer-events-none translate-x-12 translate-y-16 sm:translate-x-28 sm:translate-y-24" />

      {/* ── Viewport Architectural Framing Elements ───────────────────────── */}
      <div className="absolute top-6 left-4 sm:left-6 flex items-center gap-2 text-[10px] font-mono tracking-widest text-slate-500 dark:text-white/30 uppercase">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400/80 animate-ping" />
        <span>EstateVault · System Online</span>
      </div>
      <div className="absolute top-6 right-6 text-[10px] font-mono tracking-widest text-slate-500 dark:text-white/30 uppercase hidden sm:block">
        Verified Residences &amp; Estates
      </div>
      <div className="absolute bottom-6 left-6 text-[10px] font-mono tracking-widest text-slate-400 dark:text-white/20 uppercase hidden sm:block">
        Secured Architecture · AES-256
      </div>
      <div className="absolute bottom-6 right-4 sm:right-6 text-[10px] font-mono tracking-widest text-slate-500 dark:text-white/30 uppercase">
        {progress === 100 ? 'Ready' : 'Loading Assets'}
      </div>

      {/* ── Centerpiece: Luxury Emblem & Glowing Orbitals ─────────────────── */}
      <div className="relative flex flex-col items-center justify-center">
        {/* Orbital Track 1 (Outer Clockwise) */}
        <div className="absolute w-36 h-36 sm:w-40 sm:h-40 rounded-full border border-dashed border-indigo-400/20 animate-loader-spin pointer-events-none">
          <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-indigo-400 shadow-[0_0_12px_#818cf8]" />
        </div>

        {/* Orbital Track 2 (Inner Counter-Clockwise) */}
        <div className="absolute w-28 h-28 sm:w-32 sm:h-32 rounded-full border border-slate-300 dark:border-white/10 animate-loader-spin-reverse pointer-events-none">
          <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-amber-400 dark:bg-amber-300 shadow-[0_0_10px_#fde047]" />
        </div>

        {/* Center Crest Box */}
        <div className="relative w-20 h-20 sm:w-22 sm:h-22 rounded-2xl bg-white/90 dark:bg-black/60 border border-slate-200 dark:border-white/15 backdrop-blur-2xl shadow-[0_0_50px_rgba(99,102,241,0.25)] flex items-center justify-center overflow-hidden">
          {/* Shimmer sweep effect */}
          <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent animate-loader-shimmer pointer-events-none" />

          {/* Logo */}
          <img
            src="/logo.png"
            alt="EstateVault"
            width="48"
            height="48"
            fetchPriority="high"
            className="w-12 h-12 object-contain drop-shadow-[0_4px_16px_rgba(255,255,255,0.2)] transition-transform duration-500 hover:scale-105"
            onError={(e) => {
              // Graceful fallback to Shield icon if logo file fails
              e.currentTarget.style.display = 'none';
              e.currentTarget.nextElementSibling?.classList.remove('hidden');
            }}
          />
          <div className="hidden text-indigo-400">
            <ShieldCheck className="w-10 h-10 stroke-[1.5]" />
          </div>
        </div>

        {/* ── Brand Typography ────────────────────────────────────────────── */}
        <div className="mt-8 text-center space-y-1.5 px-4 max-w-full">
          <div className="flex items-center justify-center gap-2">
            <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-500 dark:text-amber-300/80" />
            <h1 className="text-base sm:text-lg font-semibold tracking-[0.22em] sm:tracking-[0.4em] text-slate-900 dark:text-white uppercase font-geist">
              EstateVault
            </h1>
            <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-500 dark:text-amber-300/80" />
          </div>
          <p className="text-[10px] sm:text-[11px] font-normal tracking-[0.12em] sm:tracking-[0.25em] text-slate-600 dark:text-neutral-400 uppercase leading-relaxed">
            Architectural Residences &amp; Luxury Living
          </p>
        </div>

        {/* ── Progress Bar & Counter ──────────────────────────────────────── */}
        <div className="mt-7 flex flex-col items-center gap-2.5">
          {/* Track */}
          <div className="w-52 sm:w-64 h-[2.5px] bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden relative shadow-inner">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 via-sky-400 to-amber-300 rounded-full relative transition-all duration-75 ease-out"
              style={{ width: `${progress}%` }}
            >
              {/* Glowing Lead Edge */}
              <div className="absolute right-0 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white shadow-[0_0_10px_#ffffff]" />
            </div>
          </div>

          {/* Dynamic Percentage & Status Subtext */}
          <div className="flex items-center justify-between w-52 sm:w-64 text-slate-600 dark:text-neutral-400 text-[11px] font-mono">
            <span className="text-[10px] tracking-wider text-slate-600 dark:text-neutral-400 transition-all duration-300">
              {STATUS_MESSAGES[messageIndex]}
            </span>
            <span className="text-slate-900 dark:text-neutral-200 font-semibold tracking-widest pl-2">
              {progress < 10 ? `0${progress}` : progress}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PremiumLoader;
