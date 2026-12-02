import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Radio,
} from 'lucide-react';
import type { AssetStatus } from '../../types/admin';
import { PulseIndicator } from '../motion/PulseIndicator';
import { LiveCameraStream } from './LiveCameraStream';

export interface FullWallCameraItem {
  id: string;
  name: string;
  sourceIdentifier: string;
  status: AssetStatus;
  isStale: boolean;
  whepUrl: string | null | undefined;
  lastHeartbeat?: string | null;
  subtitle?: string | null;
}

interface CameraFullWallOverlayProps {
  cameras: FullWallCameraItem[];
  activeCameraId: string | null;
  backLabel: string;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onClose: () => void;
  onSelectCamera: (id: string) => void;
  topBarActions?: ReactNode;
  sideDrawer?: ReactNode;
  fallbackHint?: string;
}

function formatFullWallIstTimestamp(date: Date): string {
  const datePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
    .format(date)
    .replace(/\//g, '-');

  const timePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);

  return `${datePart} ${timePart} IST`;
}

function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function getStatusPillClass(status: AssetStatus): string {
  switch (status) {
    case 'Online':
      return 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200';
    case 'Offline':
      return 'border-rose-400/60 bg-rose-500/25 text-rose-200';
    case 'Degraded':
    case 'Maintenance':
      return 'border-amber-400/50 bg-amber-500/20 text-amber-200';
  }
}

export function CameraFullWallOverlay({
  cameras,
  activeCameraId,
  backLabel,
  isFullscreen,
  onToggleFullscreen,
  onClose,
  onSelectCamera,
  topBarActions,
  sideDrawer,
  fallbackHint,
}: CameraFullWallOverlayProps) {
  const [isStreamLive, setIsStreamLive] = useState(false);
  const [liveTimestamp, setLiveTimestamp] = useState(() =>
    formatFullWallIstTimestamp(new Date())
  );

  const activeIndex = activeCameraId
    ? cameras.findIndex((c) => c.id === activeCameraId)
    : -1;
  const activeCamera = activeIndex >= 0 ? cameras[activeIndex] : null;

  useEffect(() => {
    setIsStreamLive(false);
  }, [activeCameraId]);

  useEffect(() => {
    if (!activeCamera) {
      return;
    }
    const tick = window.setInterval(() => {
      setLiveTimestamp(formatFullWallIstTimestamp(new Date()));
    }, 1000);
    return () => window.clearInterval(tick);
  }, [activeCamera]);

  useEffect(() => {
    if (!activeCamera) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (isEditableEventTarget(event.target)) {
        return;
      }

      if (event.key === 'ArrowLeft' && cameras.length > 1) {
        event.preventDefault();
        const prevIndex = (activeIndex - 1 + cameras.length) % cameras.length;
        onSelectCamera(cameras[prevIndex].id);
      } else if (event.key === 'ArrowRight' && cameras.length > 1) {
        event.preventDefault();
        const nextIndex = (activeIndex + 1) % cameras.length;
        onSelectCamera(cameras[nextIndex].id);
      } else if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        onToggleFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeCamera, activeIndex, cameras, onClose, onSelectCamera, onToggleFullscreen]);

  const stepCamera = (delta: number) => {
    if (cameras.length <= 1) {
      return;
    }
    const nextIndex = (activeIndex + delta + cameras.length) % cameras.length;
    onSelectCamera(cameras[nextIndex].id);
  };

  return (
    <AnimatePresence>
      {activeCamera && (
        <motion.div
          key="camera-full-wall-overlay"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          role="dialog"
          aria-modal="true"
          aria-label={`${activeCamera.name} full-wall camera view`}
          className="fixed inset-0 z-[70] flex flex-col bg-[#060E18] text-white"
        >
      {/* Slim Full-Wall Top Bar */}
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-800 bg-[#0D243C] px-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#122D4A] px-2.5 py-1 text-xs font-semibold text-white transition hover:border-[#005B9F] hover:bg-[#005B9F]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{backLabel}</span>
        </button>

        <div className="flex items-center">
          <button
            type="button"
            disabled={cameras.length <= 1}
            onClick={() => stepCamera(-1)}
            aria-label="Previous camera"
            title="Previous camera (Left Arrow)"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-l-lg border border-slate-700 bg-[#122D4A] text-slate-200 transition hover:border-[#005B9F] hover:bg-[#005B9F] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={cameras.length <= 1}
            onClick={() => stepCamera(1)}
            aria-label="Next camera"
            title="Next camera (Right Arrow)"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-r-lg border border-l-0 border-slate-700 bg-[#122D4A] text-slate-200 transition hover:border-[#005B9F] hover:bg-[#005B9F] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate text-xs font-bold tracking-tight text-white sm:text-sm">
            {activeCamera.name}
          </span>
          <span className="hidden shrink-0 rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 font-mono-telemetry text-[11px] font-semibold text-sky-200 sm:inline-flex">
            {activeCamera.sourceIdentifier}
          </span>
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getStatusPillClass(
              activeCamera.status
            )}`}
          >
            {activeCamera.status === 'Maintenance' ? 'Maint' : activeCamera.status}
          </span>
          {activeCamera.isStale && (
            <span className="hidden shrink-0 items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200 md:inline-flex">
              <AlertTriangle className="h-2.5 w-2.5" />
              STALE
            </span>
          )}
          {isStreamLive && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/60 bg-emerald-500/25 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
              <PulseIndicator variant="online" size="xs" />
              LIVE
            </span>
          )}
        </div>

        <span className="hidden font-mono-telemetry text-[11px] text-slate-400 lg:inline">
          Esc = back &middot; &larr; &rarr; = switch camera
        </span>

        {topBarActions}

        <button
          type="button"
          onClick={onToggleFullscreen}
          title="Fullscreen (F)"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#122D4A] px-2.5 py-1 text-xs font-semibold text-slate-100 transition hover:border-[#005B9F] hover:bg-[#005B9F]"
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </span>
        </button>
      </header>

      {/* Full-Bleed Camera Viewport */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#0D243C]">
        <LiveCameraStream
          key={activeCamera.id}
          whepUrl={activeCamera.whepUrl}
          onLiveStateChange={setIsStreamLive}
          className="h-full w-full"
          fallback={
            <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#DFB86E]/50 bg-[#C59648]/20 text-[#DFB86E]">
                <MonitorPlay className="h-8 w-8" />
              </div>
              <p className="mt-4 text-base font-semibold text-white">
                {activeCamera.sourceIdentifier} &bull; Media Gateway Awaiting Stream
              </p>
              <p className="mt-1.5 max-w-lg text-xs text-slate-300">
                {fallbackHint ??
                  activeCamera.subtitle ??
                  'Waiting for live WebRTC (WHEP) video feed from local media gateway.'}
              </p>
            </div>
          }
        />

        {/* Top-right Live Signal HUD */}
        <div className="pointer-events-none absolute top-3 right-4 z-10 flex items-center gap-2 font-mono-telemetry text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#060E18]/75 px-2.5 py-1 font-semibold text-white backdrop-blur-xs">
            <Radio
              className={`h-3.5 w-3.5 ${
                isStreamLive
                  ? 'text-emerald-400'
                  : activeCamera.status === 'Offline'
                    ? 'text-rose-400'
                    : 'text-amber-300'
              }`}
            />
            {isStreamLive
              ? 'LIVE STREAM'
              : activeCamera.status === 'Offline'
                ? 'SIGNAL LOST'
                : 'AWAITING STREAM'}
          </span>
        </div>

        {/* Bottom-left Live IST Timestamp */}
        <div className="pointer-events-none absolute bottom-3 left-4 z-10 flex flex-wrap items-center gap-2 font-mono-telemetry text-xs text-white">
          <span className="rounded-lg bg-[#060E18]/75 px-2.5 py-1 font-semibold shadow-sm backdrop-blur-xs">
            {liveTimestamp}
          </span>
          <span className="rounded-lg bg-[#060E18]/75 px-2.5 py-1 text-slate-300 backdrop-blur-xs">
            {activeCamera.sourceIdentifier}
          </span>
        </div>

        {sideDrawer}
      </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
