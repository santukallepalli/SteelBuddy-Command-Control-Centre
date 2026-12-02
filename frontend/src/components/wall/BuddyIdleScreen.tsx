import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  BuddyCommandWordmark,
  SteelBuddyLogo,
  VizagProfilesEmblem,
} from '../brand/BrandLogos';
import { BuddySilkWaveBackdrop } from '../brand/BuddySilkWaveBackdrop';

interface BuddyIdleScreenProps {
  active: boolean;
  siteName?: string | null;
  layoutName?: string | null;
  onWake: () => void;
}

function formatIdleIstClock(date: Date): { time: string; date: string } {
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);

  const dateStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);

  return { time, date: dateStr };
}

export function BuddyIdleScreen({
  active,
  siteName,
  layoutName,
  onWake,
}: BuddyIdleScreenProps) {
  const prefersReducedMotion = useReducedMotion();
  const [clock, setClock] = useState(() => formatIdleIstClock(new Date()));
  const [videoError, setVideoError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!active) {
      return;
    }
    const timer = window.setInterval(() => {
      setClock(formatIdleIstClock(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  useEffect(() => {
    if (!active) {
      return;
    }
    const handleKeyDown = () => {
      onWake();
    };
    window.addEventListener('keydown', handleKeyDown, { passive: true });
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active, onWake]);

  useEffect(() => {
    if (active && videoRef.current && !videoError) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play().catch(() => {
        // Autoplay with muted+playsInline is permitted in modern browsers; fallback handled gracefully if prevented.
      });
    }
  }, [active, videoError]);

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Buddy Command Control Centre Idle Screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
          onClick={onWake}
          onTouchStart={onWake}
          className="fixed inset-0 z-[80] flex cursor-pointer items-center justify-center overflow-hidden bg-white text-[#0D243C] select-none"
        >
          {!videoError ? (
            <>
              {/* Direct Full-Screen Brand Video Playback on #FFFFFF canvas so nothing clips */}
              <video
                ref={videoRef}
                src="/media/buddy-idle.mp4"
                autoPlay
                loop
                muted
                playsInline
                preload="auto"
                onError={() => setVideoError(true)}
                className="h-full w-full bg-white object-contain"
              />

              {/* Single compact translucent bottom status pill keeping the video 100% unobstructed */}
              <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 sm:bottom-5">
                <div className="mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-[#D8E4F0] bg-white/80 px-4 py-1.5 text-xs shadow-sm backdrop-blur-md">
                  <span className="font-mono-telemetry font-bold tracking-wide text-[#005B9F]">
                    {clock.time} <span className="text-[#9A6D22]">IST</span>
                  </span>
                  <span className="hidden text-[#CBD5E1] sm:inline">|</span>
                  <span className="text-center font-medium text-[#334E68]">
                    Touch screen, click, or press any key to resume live operations
                  </span>
                </div>
              </div>
            </>
          ) : (
            /* Graceful visual fallback if /media/buddy-idle.mp4 fails to load */
            <div className="relative flex h-full w-full flex-col justify-between px-6 py-7 sm:px-10 sm:py-9">
              <BuddySilkWaveBackdrop variant="idle" />

              <div className="relative z-10 flex w-full items-center justify-between gap-4">
                <SteelBuddyLogo size="lg" />
                <VizagProfilesEmblem size="lg" />
              </div>

              <motion.div
                initial={{ y: 12, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.55 }}
                className="relative z-10 mx-auto flex max-w-3xl flex-col items-center text-center"
              >
                <BuddyCommandWordmark variant="idle" />

                {(siteName || layoutName) && (
                  <p className="mt-4 rounded-full border border-[#C59648]/40 bg-white/90 px-4 py-1 text-xs font-semibold tracking-wide text-[#334E68] shadow-xs">
                    {[siteName, layoutName].filter(Boolean).join(' • ')}
                  </p>
                )}

                <div className="mt-8 rounded-2xl border border-[#D8E4F0] bg-white/90 px-9 py-5 shadow-[0_16px_42px_-12px_rgba(13,36,60,0.12)] backdrop-blur-md">
                  <p className="font-mono-telemetry text-4xl font-bold tracking-wider text-[#005B9F] sm:text-5xl">
                    {clock.time}{' '}
                    <span className="text-lg font-bold text-[#9A6D22]">IST</span>
                  </p>
                  <p className="mt-1.5 text-xs font-medium uppercase tracking-[0.2em] text-[#627D98]">
                    {clock.date}
                  </p>
                </div>

                <motion.p
                  animate={prefersReducedMotion ? undefined : { opacity: [0.55, 1, 0.55] }}
                  transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                  className="mt-9 rounded-full border border-[#D8E4F0] bg-white/85 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#334E68]"
                >
                  Touch screen, click, or press any key to resume live operations
                </motion.p>
              </motion.div>

              <div className="relative z-10 text-center text-[11px] font-medium uppercase tracking-[0.22em] text-[#627D98]">
                Buddy Command Control Centre &bull; 24/7 Operations Watch
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
