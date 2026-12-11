import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertOctagon,
  BarChart3,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Fuel,
  Gauge,
  Layers,
  LogOut,
  MapPin,
  Maximize2,
  Minimize2,
  MonitorPlay,
  MoonStar,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import {
  createWallLayout,
  getWallLayouts,
  getWallState,
  publishWallLayout,
  rollbackWallLayout,
} from '../../api/wallHealthAuditApi';
import { useAuth } from '../../context/AuthContext';
import type { AssetStatus } from '../../types/admin';
import type { LoadStatus } from '../../types/operations';
import type {
  WallCctvTile,
  WallDashboardTile,
  WallFleetTile,
  WallLayoutRecord,
  WallLayoutType,
  WallState,
} from '../../types/wallHealthAudit';
import { formatIstDateTime } from '../../utils/dateTime';
import { getLiveTruckVisualMeta } from '../../utils/fleetStatus';
import {
  CameraFullWallOverlay,
  type FullWallCameraItem,
} from '../../components/cctv/CameraFullWallOverlay';
import { LiveCameraStream } from '../../components/cctv/LiveCameraStream';
import { LiveFleetMap, type LiveFleetMapVehicle } from '../../components/fleet/LiveFleetMap';
import { PulseIndicator } from '../../components/motion/PulseIndicator';
import { BuddyIdleScreen } from '../../components/wall/BuddyIdleScreen';
import { CommandButton } from '../../components/ui/CommandButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { GlassCard } from '../../components/ui/GlassCard';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { SkeletonCard } from '../../components/ui/SkeletonCard';
import { StatusBadge, type StatusState } from '../../components/ui/StatusBadge';

type WallCameraGridCount = 1 | 4 | 9 | 16;

const layoutTypes: WallLayoutType[] = ['Mixed', 'CCTV', 'Fleet', 'Dispatch'];
const wallCameraGridOptions: WallCameraGridCount[] = [1, 4, 9, 16];

function mapAssetBadge(status: AssetStatus): { state: StatusState; text?: string } {
  if (status === 'Maintenance') {
    return { state: 'Warning', text: 'Maintenance' };
  }
  return { state: status };
}

function formatWallIstClock(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

function formatWallHeaderTitle(rawTitle?: string | null): string {
  const cleaned = (rawTitle ?? '')
    .replace(/\b(vizag\s+)?pilot\b/gi, '')
    .replace(/\bmixed\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || 'Operations Command Wall';
}

function splitChannelLabel(name: string, sourceIdentifier: string): {
  code: string;
  label: string;
} {
  const match = /^(CH-\d+)\s+(.+)$/i.exec(name.trim());
  if (match) {
    return { code: match[1].toUpperCase(), label: match[2].trim() };
  }
  return { code: sourceIdentifier, label: name };
}

function getFleetDotClass(loadStatus: LoadStatus, isStale: boolean): string {
  if (isStale) {
    return 'bg-amber-500';
  }
  switch (loadStatus) {
    case 'Loaded':
      return 'bg-emerald-600';
    case 'Empty':
      return 'bg-[#005B9F]';
    case 'Unknown':
      return 'bg-slate-500';
  }
}

function getFleetBadgeClass(loadStatus: LoadStatus, isStale: boolean): string {
  if (isStale) {
    return 'border-amber-300 bg-amber-50 text-amber-800';
  }
  switch (loadStatus) {
    case 'Loaded':
      return 'border-emerald-300 bg-emerald-50 text-emerald-800';
    case 'Empty':
      return 'border-[#005B9F]/30 bg-[#EBF3FB] text-[#005B9F]';
    case 'Unknown':
      return 'border-slate-300 bg-slate-100 text-slate-700';
  }
}

function getWallFleetPresentation(
  tile: Pick<WallFleetTile, 'telemetryStatus' | 'loadStatus' | 'isStale'>
): {
  dotClass: string;
  badgeClass: string;
  topBarClass: string;
  headerTintClass: string;
  iconBoxClass: string;
  isMoving: boolean;
  listLabel: string;
  cardLabel: string;
} {
  if (tile.telemetryStatus) {
    const meta = getLiveTruckVisualMeta(tile.telemetryStatus);
    return {
      dotClass: meta.dotClass,
      badgeClass: meta.pillClass,
      topBarClass: meta.topBarClass,
      headerTintClass: meta.headerTintClass,
      iconBoxClass: meta.iconBoxClass,
      isMoving: meta.state === 'MOVING',
      listLabel: meta.label,
      cardLabel: meta.label,
    };
  }
  const legacyTopBar = tile.isStale
    ? 'bg-amber-500'
    : tile.loadStatus === 'Loaded'
      ? 'bg-emerald-600'
      : tile.loadStatus === 'Empty'
        ? 'bg-[#005B9F]'
        : 'bg-slate-500';
  const legacyHeaderTint = tile.isStale
    ? 'border-amber-200/80 bg-amber-50/75'
    : tile.loadStatus === 'Loaded'
      ? 'border-emerald-200/80 bg-emerald-50/70'
      : tile.loadStatus === 'Empty'
        ? 'border-[#005B9F]/20 bg-[#EBF3FB]/80'
        : 'border-[#E2E8F0] bg-[#F8FAFC]';
  const legacyIconBox = tile.isStale
    ? 'border-amber-300 bg-amber-100 text-amber-800'
    : tile.loadStatus === 'Loaded'
      ? 'border-emerald-300 bg-emerald-100 text-emerald-700'
      : tile.loadStatus === 'Empty'
        ? 'border-[#005B9F]/30 bg-[#EBF3FB] text-[#005B9F]'
        : 'border-slate-300 bg-slate-100 text-slate-700';

  return {
    dotClass: getFleetDotClass(tile.loadStatus, tile.isStale),
    badgeClass: getFleetBadgeClass(tile.loadStatus, tile.isStale),
    topBarClass: legacyTopBar,
    headerTintClass: legacyHeaderTint,
    iconBoxClass: legacyIconBox,
    isMoving: false,
    listLabel: tile.isStale ? 'Stale' : tile.loadStatus,
    cardLabel: tile.isStale ? 'Stale Tracker' : tile.loadStatus,
  };
}

function getCameraGridLayoutClass(count: WallCameraGridCount): string {
  switch (count) {
    case 1:
      return 'grid-cols-1 grid-rows-1';
    case 4:
      return 'grid-cols-2 grid-rows-2';
    case 9:
      return 'grid-cols-3 grid-rows-3';
    case 16:
      return 'grid-cols-4 grid-rows-4';
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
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

function WallSeamlessCctvTile({
  cam,
  index,
  dense,
  onOpen,
}: {
  cam: WallCctvTile;
  index: number;
  dense: boolean;
  onOpen: () => void;
}) {
  const [isLive, setIsLive] = useState(false);
  const { code, label } = splitChannelLabel(cam.name, cam.sourceIdentifier);
  const isOffline = cam.status === 'Offline';

  const statusText = isOffline
    ? 'OFFLINE'
    : isLive
      ? 'LIVE'
      : cam.isStale
        ? 'STALE'
        : cam.status === 'Online'
          ? 'READY'
          : cam.status.toUpperCase();

  const heartbeatText = isOffline
    ? 'Signal Lost'
    : cam.isStale
      ? `Stale HB · ${cam.heartbeatAgeMinutes !== null ? `${Math.round(cam.heartbeatAgeMinutes)}m ago` : '—'}`
      : `HB Active · ${cam.heartbeatAgeMinutes !== null ? `${Math.round(cam.heartbeatAgeMinutes)}m ago` : '—'}`;

  return (
    <motion.button
      layout
      type="button"
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{
        layout: { type: 'spring', stiffness: 320, damping: 28 },
        opacity: { duration: 0.22, delay: Math.min(index * 0.015, 0.12), ease: 'easeOut' },
        scale: { duration: 0.22, delay: Math.min(index * 0.015, 0.12), ease: 'easeOut' },
      }}
      onClick={onOpen}
      className="group relative h-full w-full min-h-0 min-w-0 cursor-zoom-in overflow-hidden border border-transparent bg-[#0D243C] text-left transition-colors hover:z-10 hover:border-[#005B9F]/60 hover:ring-1 hover:ring-[#005B9F]/70"
    >
      <LiveCameraStream
        whepUrl={cam.whepUrl}
        onLiveStateChange={setIsLive}
        className="absolute inset-0 z-0"
        badgeClassName="bottom-1.5 right-2 transition-opacity group-hover:opacity-0"
        fallback={
          <div className="flex h-full w-full flex-col items-center justify-center px-2 text-center">
            <div
              className={`flex items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200 transition-colors group-hover:border-[#005B9F]/70 group-hover:bg-[#005B9F]/20 group-hover:text-sky-200 ${
                dense ? 'h-7 w-7' : 'h-8 w-8'
              }`}
            >
              <Camera className={dense ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
            </div>
            <span
              className={`mt-1 font-medium text-slate-200/90 ${
                dense ? 'text-[9px] leading-tight' : 'text-[10px]'
              }`}
            >
              Awaiting Stream
            </span>
          </div>
        }
      />

      {/* Subtle Readability Gradient Scrim */}
      <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-[#060E18]/75 via-transparent to-[#060E18]/80" />

      {/* HUD Top-Left: Code + Name */}
      <div
        className={`pointer-events-none absolute z-10 flex max-w-[74%] items-center gap-1.5 ${
          dense ? 'top-1 left-1.5 text-[10px]' : 'top-1.5 left-2 text-[11px]'
        }`}
      >
        <span className="shrink-0 font-mono-telemetry font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
          {code}
        </span>
        {!dense && (
          <span
            title={label}
            className="truncate font-medium text-slate-100/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]"
          >
            {label}
          </span>
        )}
      </div>

      {/* HUD Top-Right: Pulsing Status Indicator */}
      <div
        className={`pointer-events-none absolute z-10 flex items-center gap-1 ${
          dense ? 'top-1 right-1.5' : 'top-1.5 right-2'
        }`}
      >
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono-telemetry text-[9px] font-bold leading-none backdrop-blur-[2px] ${
            isOffline
              ? 'border-rose-400/60 bg-rose-500/25 text-rose-200'
              : isLive
                ? 'border-emerald-400/60 bg-emerald-500/25 text-emerald-200'
                : cam.isStale
                  ? 'border-amber-400/60 bg-amber-500/25 text-amber-200'
                  : 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
          }`}
        >
          {isLive ? (
            <PulseIndicator variant="online" size="xs" />
          ) : (
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isOffline
                  ? 'bg-rose-400'
                  : cam.isStale
                    ? 'animate-pulse bg-amber-400'
                    : 'bg-emerald-400'
              }`}
            />
          )}
          {!dense && statusText}
        </span>
      </div>

      {/* HUD Bottom-Left: Heartbeat Status / Age */}
      {!dense && (
        <div className="pointer-events-none absolute bottom-1.5 left-2 z-10 max-w-[65%] truncate font-mono-telemetry text-[10px] font-medium drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
          <span
            className={
              isOffline
                ? 'text-rose-300'
                : cam.isStale
                  ? 'text-amber-200'
                  : 'text-slate-200'
            }
          >
            {heartbeatText}
          </span>
        </div>
      )}

      {/* HUD Bottom-Right (hover): Click to expand */}
      <div
        className={`pointer-events-none absolute right-2 bottom-1.5 z-10 inline-flex items-center gap-1 rounded border border-[#005B9F]/55 bg-[#060E18]/90 px-1.5 py-0.5 font-mono-telemetry text-[10px] font-medium text-sky-200 opacity-0 transition-opacity group-hover:opacity-100 ${
          dense ? 'hidden' : ''
        }`}
      >
        <Maximize2 className="h-2.5 w-2.5 text-sky-300" />
        <span>Click to expand</span>
      </div>
    </motion.button>
  );
}

const wallInputClass =
  'w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15';

export function TouchscreenWallPage() {
  const { hasRole } = useAuth();
  const canManageLayouts = hasRole('PlatformAdmin') || hasRole('ShiftSupervisor');

  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [wallState, setWallState] = useState<WallState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [istClock, setIstClock] = useState(() => formatWallIstClock(new Date()));
  const [wallShellActive, setWallShellActive] = useState(true);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);
  const [idleActive, setIdleActive] = useState(false);
  const lastInteractionMsRef = useRef<number>(Date.now());
  const wallAbortRef = useRef<AbortController | null>(null);
  const wallRequestSeqRef = useRef(0);

  // Command Wall interactive split state
  const [cameraGridCount, setCameraGridCount] = useState<WallCameraGridCount>(4);
  const [cameraPage, setCameraPage] = useState(0);
  const [fullCameraId, setFullCameraId] = useState<string | null>(null);
  const [expandedPane, setExpandedPane] = useState<'none' | 'cctv' | 'fleet'>('none');
  const [selectedWallFleetId, setSelectedWallFleetId] = useState<string | null>(null);
  const [enlargedDispatch, setEnlargedDispatch] = useState<WallDashboardTile | null>(null);

  // Supervisor Layout Manager state
  const [managerOpen, setManagerOpen] = useState(false);
  const [layouts, setLayouts] = useState<WallLayoutRecord[]>([]);
  const [layoutsLoading, setLayoutsLoading] = useState(false);
  const [managerError, setManagerError] = useState<string | null>(null);
  const [actingLayoutId, setActingLayoutId] = useState<string | null>(null);
  const [rollingBack, setRollingBack] = useState(false);

  // Create layout form
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<WallLayoutType>('Mixed');
  const [newIdleSeconds, setNewIdleSeconds] = useState('60');
  const [newConfigJson, setNewConfigJson] = useState('');
  const [publishOnCreate, setPublishOnCreate] = useState(true);
  const [creatingLayout, setCreatingLayout] = useState(false);

  const fetchWallState = useCallback(
    async (silent = false) => {
      wallAbortRef.current?.abort();
      const controller = new AbortController();
      wallAbortRef.current = controller;
      const requestSeq = ++wallRequestSeqRef.current;

      if (!silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const next = await getWallState(selectedSiteId || undefined, controller.signal);
        if (controller.signal.aborted || wallRequestSeqRef.current !== requestSeq) {
          return;
        }
        setWallState(next);
        // Interrupt idle screen immediately whenever an unacknowledged Critical alert exists.
        if (next.criticalAlerts.length > 0) {
          setIdleActive(false);
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof Error && (err.name === 'CanceledError' || err.name === 'AbortError'))
        ) {
          return;
        }
        if (wallRequestSeqRef.current === requestSeq) {
          setError(extractApiErrorMessage(err, 'Failed to load Shared Touchscreen Wall telemetry.'));
        }
      } finally {
        if (!silent && wallRequestSeqRef.current === requestSeq) {
          setLoading(false);
        }
      }
    },
    [selectedSiteId]
  );

  useEffect(() => {
    void fetchWallState(false);
    return () => {
      wallAbortRef.current?.abort();
    };
  }, [fetchWallState]);

  // Live 10-second polling for tiles and critical alert interruption
  useEffect(() => {
    const poll = window.setInterval(() => {
      void fetchWallState(true);
    }, 10000);
    return () => window.clearInterval(poll);
  }, [fetchWallState]);

  // Live IST digital clock
  useEffect(() => {
    const tick = window.setInterval(() => {
      setIstClock(formatWallIstClock(new Date()));
    }, 1000);
    return () => window.clearInterval(tick);
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const syncFullscreen = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  // Track user interactions for idle timeout without re-rendering on pointer motion
  useEffect(() => {
    const bump = () => {
      lastInteractionMsRef.current = Date.now();
    };
    window.addEventListener('pointerdown', bump, { passive: true });
    window.addEventListener('touchstart', bump, { passive: true });
    window.addEventListener('keydown', bump, { passive: true });
    window.addEventListener('mousemove', bump, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', bump);
      window.removeEventListener('touchstart', bump);
      window.removeEventListener('keydown', bump);
      window.removeEventListener('mousemove', bump);
    };
  }, []);

  const hasCriticalInterrupt = (wallState?.criticalAlerts.length ?? 0) > 0;
  const idleTimeoutMs = Math.max(5, wallState?.publishedLayout?.idleTimeoutSeconds ?? 60) * 1000;

  useEffect(() => {
    if (
      idleActive ||
      hasCriticalInterrupt ||
      managerOpen ||
      fullCameraId !== null ||
      enlargedDispatch !== null
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      if (Date.now() - lastInteractionMsRef.current >= idleTimeoutMs) {
        setIdleActive(true);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    idleActive,
    hasCriticalInterrupt,
    managerOpen,
    fullCameraId,
    enlargedDispatch,
    idleTimeoutMs,
  ]);

  const handleWakeFromIdle = useCallback(() => {
    setIdleActive(false);
    lastInteractionMsRef.current = Date.now();
  }, []);

  const toggleBrowserFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Browser fullscreen can be blocked outside direct user gesture in some contexts.
    }
  }, []);

  const handleExitWallMode = async () => {
    setWallShellActive(false);
    setExpandedPane('none');
    if (document.fullscreenElement && document.exitFullscreen) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore fullscreen exit rejection
      }
    }
  };

  const publishedLayout = wallState?.publishedLayout ?? null;
  const activeType = publishedLayout?.layoutType ?? 'Mixed';
  const showCctv = activeType === 'Mixed' || activeType === 'CCTV';
  const showFleet = activeType === 'Mixed' || activeType === 'Fleet';
  const showDispatch = activeType === 'Dispatch';
  const isCctvFullWall = expandedPane === 'cctv' && showCctv && showFleet;
  const isFleetFullWall = expandedPane === 'fleet' && showFleet && showCctv;

  // Keyboard shortcuts: Esc (exit expanded pane), M (toggle full-wall map), F (fullscreen)
  // Camera takeover keyboard shortcuts (Esc / Left / Right / F) are handled inside CameraFullWallOverlay.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        idleActive ||
        managerOpen ||
        enlargedDispatch !== null ||
        fullCameraId !== null ||
        isEditableTarget(event.target)
      ) {
        return;
      }

      if (event.key === 'Escape' && expandedPane !== 'none') {
        event.preventDefault();
        setExpandedPane('none');
      } else if ((event.key === 'm' || event.key === 'M') && showFleet && showCctv) {
        event.preventDefault();
        setExpandedPane((prev) => (prev === 'fleet' ? 'none' : 'fleet'));
      } else if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        void toggleBrowserFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    idleActive,
    managerOpen,
    enlargedDispatch,
    fullCameraId,
    expandedPane,
    showFleet,
    showCctv,
    toggleBrowserFullscreen,
  ]);

  const openManager = async () => {
    setManagerOpen(true);
    setManagerError(null);
    setLayoutsLoading(true);
    try {
      const site = selectedSiteId || wallState?.selectedSiteId || undefined;
      const list = await getWallLayouts(site);
      setLayouts(list);
      if (wallState?.publishedLayout && !newName) {
        setNewName(wallState.publishedLayout.name);
        setNewType(wallState.publishedLayout.layoutType);
        setNewIdleSeconds(String(wallState.publishedLayout.idleTimeoutSeconds));
      }
    } catch (err) {
      setManagerError(extractApiErrorMessage(err, 'Unable to load wall layout versions.'));
    } finally {
      setLayoutsLoading(false);
    }
  };

  const refreshLayoutsList = async () => {
    const site = selectedSiteId || wallState?.selectedSiteId || undefined;
    const list = await getWallLayouts(site);
    setLayouts(list);
  };

  const handleCreateVersion = async (e: FormEvent) => {
    e.preventDefault();
    const targetSite = selectedSiteId || wallState?.selectedSiteId;
    if (!targetSite || !newName.trim()) {
      setManagerError('Active site and layout name are required.');
      return;
    }
    const timeoutVal = Number(newIdleSeconds);
    if (!Number.isInteger(timeoutVal) || timeoutVal < 5 || timeoutVal > 3600) {
      setManagerError('Idle timeout must be between 5 and 3600 seconds.');
      return;
    }

    setCreatingLayout(true);
    setManagerError(null);
    try {
      const created = await createWallLayout({
        siteId: targetSite,
        name: newName.trim(),
        layoutType: newType,
        configJson: newConfigJson.trim() || null,
        idleTimeoutSeconds: timeoutVal,
        publishImmediately: publishOnCreate,
      });
      setNewConfigJson('');
      setFeedback(
        `Created layout '${created.name}' (v${created.version})${
          created.isPublished ? ' and published to touchscreen wall.' : '.'
        }`
      );
      await Promise.all([refreshLayoutsList(), fetchWallState(true)]);
    } catch (err) {
      setManagerError(extractApiErrorMessage(err, 'Failed to create wall layout version.'));
    } finally {
      setCreatingLayout(false);
    }
  };

  const handlePublishLayout = async (layoutId: string) => {
    setActingLayoutId(layoutId);
    setManagerError(null);
    try {
      const pub = await publishWallLayout(layoutId);
      setFeedback(`Published '${pub.name}' (v${pub.version}) to Shared Wall.`);
      await Promise.all([refreshLayoutsList(), fetchWallState(true)]);
    } catch (err) {
      setManagerError(extractApiErrorMessage(err, 'Failed to publish wall layout.'));
    } finally {
      setActingLayoutId(null);
    }
  };

  const handleRollback = async () => {
    const targetSite = selectedSiteId || wallState?.selectedSiteId;
    if (!targetSite) {
      return;
    }
    setRollingBack(true);
    setManagerError(null);
    try {
      const result = await rollbackWallLayout(targetSite);
      setFeedback(result.message);
      await Promise.all([refreshLayoutsList(), fetchWallState(true)]);
    } catch (err) {
      setManagerError(extractApiErrorMessage(err, 'Rollback failed.'));
    } finally {
      setRollingBack(false);
    }
  };

  const cctvTiles = wallState?.cctvTiles ?? [];
  const fleetTiles = wallState?.fleetTiles ?? [];

  const totalCctvCount = cctvTiles.length;
  const onlineCctvCount = useMemo(
    () => cctvTiles.filter((c) => c.status === 'Online').length,
    [cctvTiles]
  );

  const totalCameraPages = Math.max(1, Math.ceil(totalCctvCount / cameraGridCount));
  const safeCameraPage = Math.min(cameraPage, totalCameraPages - 1);

  const visibleCctvTiles = useMemo(
    () =>
      cctvTiles.slice(
        safeCameraPage * cameraGridCount,
        (safeCameraPage + 1) * cameraGridCount
      ),
    [cctvTiles, safeCameraPage, cameraGridCount]
  );

  const fullWallCameras = useMemo<FullWallCameraItem[]>(
    () =>
      cctvTiles.map((c) => ({
        id: c.id,
        name: c.name,
        sourceIdentifier: c.sourceIdentifier,
        status: c.status,
        isStale: c.isStale,
        whepUrl: c.whepUrl,
        lastHeartbeat: c.lastHeartbeat,
        subtitle: 'Read-only Touchscreen Wall tile (stream controls disabled on WallDisplay)',
      })),
    [cctvTiles]
  );

  const wallFleetMapItems = useMemo<LiveFleetMapVehicle[]>(
    () =>
      fleetTiles.map((t) => ({
        id: t.id,
        vehicleNumber: t.vehicleNumber,
        trackerId: t.trackerId,
        tripReference: t.tripReference,
        lat: t.lastLat,
        lng: t.lastLng,
        loadStatus: t.loadStatus,
        isStale: t.isStale,
        signalAgeMinutes: t.signalAgeMinutes,
        eta: t.eta,
        dwellMinutes: t.dwellMinutes,
        telemetryStatus: t.telemetryStatus ?? null,
        speedKmh: t.speedKmh ?? null,
        headingDegrees: t.headingDegrees ?? null,
        ignitionOn: t.ignitionOn ?? null,
        powerOn: t.powerOn ?? null,
        gpsFixOn: t.gpsFixOn ?? null,
        satelliteCount: t.satelliteCount ?? null,
        fuelLevel: t.fuelLevel ?? null,
        odometerKm: t.odometerKm ?? null,
        externalVoltage: t.externalVoltage ?? null,
        location: t.location ?? null,
        vehicleType: t.vehicleType ?? null,
        deviceModel: t.deviceModel ?? null,
        gpsActualTimeUtc: t.lastGpsAt,
      })),
    [fleetTiles]
  );

  const selectedWallFleetTile: WallFleetTile | null = useMemo(
    () => fleetTiles.find((t) => t.id === selectedWallFleetId) ?? null,
    [fleetTiles, selectedWallFleetId]
  );

  const shellClass = wallShellActive
    ? 'fixed inset-0 z-40 flex h-screen flex-col overflow-hidden bg-[#F8FAFC] text-[#0D243C]'
    : 'flex h-[calc(100vh-8rem)] min-h-[560px] flex-col overflow-hidden rounded-2xl border border-[#D8E4F0] bg-[#F8FAFC] text-[#0D243C] shadow-xs';

  return (
    <div className={shellClass}>
      {/* Slim Top Command Bar (48px Porcelain Header) */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#D8E4F0] bg-white px-3.5 shadow-[0_1px_8px_-2px_rgba(13,36,60,0.06)]">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              hasCriticalInterrupt
                ? 'animate-pulse bg-rose-600 shadow-[0_0_8px_rgba(220,38,38,0.6)]'
                : 'animate-pulse bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.55)]'
            }`}
          />
          <h1 className="truncate text-xs font-bold tracking-tight text-[#0D243C] sm:text-sm">
            {formatWallHeaderTitle(publishedLayout?.name)}
          </h1>
          <span className="shrink-0 font-mono-telemetry text-xs font-semibold text-[#005B9F]">
            {istClock} IST
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {wallState?.hasPublishedLayout && (
            <div className="mr-1 hidden items-center gap-2.5 text-[11px] text-[#627D98] xl:flex">
              {showCctv && (
                <span>
                  Cameras online{' '}
                  <b className="font-mono-telemetry text-[#0D243C]">
                    {onlineCctvCount}/{totalCctvCount}
                  </b>{' '}
                  &middot; showing{' '}
                  <b className="font-mono-telemetry text-[#0D243C]">
                    {visibleCctvTiles.length}
                  </b>
                </span>
              )}
              {showFleet && (
                <span>
                  Vehicles{' '}
                  <b className="font-mono-telemetry text-[#0D243C]">
                    {fleetTiles.length}
                  </b>
                </span>
              )}
            </div>
          )}

          {wallState && wallState.sites.length > 0 && (
            <select
              aria-label="Select site"
              value={selectedSiteId || wallState.selectedSiteId || ''}
              onChange={(e) => {
                setSelectedSiteId(e.target.value);
                setSelectedWallFleetId(null);
                setCameraPage(0);
              }}
              className="h-8 max-w-[138px] rounded-lg border border-[#CBD5E1] bg-white px-2 text-[11px] font-semibold text-[#0D243C] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
            >
              {wallState.sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          )}

          {canManageLayouts && (
            <>
              <button
                type="button"
                onClick={() => void openManager()}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[11px] font-semibold text-[#0D243C] transition hover:border-[#005B9F] hover:bg-[#EBF3FB] hover:text-[#005B9F]"
              >
                <Layers className="h-3.5 w-3.5 text-[#005B9F]" />
                <span className="hidden md:inline">Manage Layouts</span>
              </button>

              <button
                type="button"
                onClick={() => setIdleActive(true)}
                disabled={hasCriticalInterrupt}
                title={
                  hasCriticalInterrupt
                    ? 'Cannot enter idle while unacknowledged Critical alerts are active'
                    : 'Switch display to Idle Screen'
                }
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[11px] font-semibold text-[#0D243C] transition hover:border-[#005B9F] hover:bg-[#EBF3FB] hover:text-[#005B9F] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <MoonStar className="h-3.5 w-3.5 text-[#9A6D22]" />
                <span className="hidden lg:inline">Idle Screen</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => void fetchWallState(false)}
            title="Sync wall telemetry"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#005B9F] px-2.5 text-[11px] font-semibold text-white shadow-xs transition hover:bg-[#00467C]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Sync Wall</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleBrowserFullscreen()}
            title="Fullscreen (F)"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[11px] font-semibold text-[#0D243C] transition hover:border-[#005B9F] hover:bg-[#EBF3FB] hover:text-[#005B9F]"
          >
            {isBrowserFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5 text-[#005B9F]" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 text-[#005B9F]" />
            )}
            <span className="hidden sm:inline">
              {isBrowserFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            </span>
          </button>

          {wallShellActive ? (
            <button
              type="button"
              onClick={() => void handleExitWallMode()}
              title="Exit edge-to-edge wall shell to navigation view"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 text-[11px] font-semibold text-[#334E68] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Exit Wall Mode</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setWallShellActive(true)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#005B9F] bg-[#EBF3FB] px-2.5 text-[11px] font-semibold text-[#005B9F] transition hover:bg-[#005B9F] hover:text-white"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Enter Wall Mode</span>
            </button>
          )}
        </div>
      </header>

      {/* Compact Alerts / Feedback Strips (shrink-0 so wall stays 0-scroll) */}
      {error && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-rose-300 bg-rose-50 px-3.5 py-1.5 text-xs text-rose-800">
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-xs text-emerald-800">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer font-semibold text-emerald-700 hover:text-emerald-950"
          >
            Dismiss
          </button>
        </div>
      )}

      {hasCriticalInterrupt && wallState && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b-2 border-rose-500 bg-rose-50 px-3.5 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <AlertOctagon className="h-4 w-4 shrink-0 text-rose-700" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
              Critical Alert Interruption
            </span>
            <span className="truncate text-xs font-semibold text-rose-950">
              {wallState.criticalAlerts[0]?.title}
              {wallState.criticalAlerts.length > 1
                ? ` (+${wallState.criticalAlerts.length - 1} more active)`
                : ''}
            </span>
          </div>
          <span className="font-mono-telemetry text-[11px] font-semibold text-rose-700">
            Acknowledge from signed-in workstation
          </span>
        </div>
      )}

      {/* Main Command Wall Area */}
      {loading && !wallState ? (
        <div
          aria-hidden="true"
          className="grid flex-1 min-h-0 grid-cols-1 gap-1.5 bg-slate-200/80 p-1.5 lg:grid-cols-2"
        >
          {/* Left CCTV Wall Skeleton */}
          <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[#D8E4F0] bg-white shadow-xs">
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#D8E4F0] bg-[#F8FAFC] px-3">
              <div className="h-3 w-28 animate-pulse rounded bg-slate-200" />
              <div className="h-5 w-24 animate-pulse rounded-md bg-slate-200" />
            </div>
            <div className="grid flex-1 min-h-0 grid-cols-2 grid-rows-2 gap-1 bg-slate-100 p-1">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex flex-col justify-between rounded bg-slate-200/85 p-2.5 animate-pulse"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-3 w-20 rounded bg-slate-300/90" />
                    <div className="h-3.5 w-12 rounded-full bg-slate-300/90" />
                  </div>
                  <div className="mx-auto h-7 w-7 rounded-lg bg-slate-300/80" />
                  <div className="h-2.5 w-24 rounded bg-slate-300/80" />
                </div>
              ))}
            </div>
          </div>

          {/* Right Map Pane Skeleton */}
          <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[#D8E4F0] bg-white shadow-xs">
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#D8E4F0] bg-[#F8FAFC] px-3">
              <div className="h-3 w-36 animate-pulse rounded bg-slate-200" />
              <div className="h-5 w-20 animate-pulse rounded-md bg-slate-200" />
            </div>
            <div className="relative flex-1 min-h-0 bg-[#EBF3FB]/75 p-3">
              <div className="h-7 w-56 animate-pulse rounded-xl border border-[#D8E4F0] bg-white/85" />
              <div className="absolute top-3 right-3 h-36 w-52 animate-pulse rounded-xl border border-[#D8E4F0] bg-white/85 p-2.5">
                <div className="h-3 w-24 rounded bg-slate-200" />
                <div className="mt-2.5 space-y-2">
                  <div className="h-6 rounded-lg bg-slate-100" />
                  <div className="h-6 rounded-lg bg-slate-100" />
                  <div className="h-6 rounded-lg bg-slate-100" />
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : !wallState || !wallState.hasPublishedLayout ? (
        <div className="flex flex-1 min-h-0 items-center justify-center p-6">
          <EmptyState
            title="No wall layout published for this site yet"
            description={
              canManageLayouts
                ? 'Open Manage Layouts to create and publish a preset for this site.'
                : 'Ask a Shift Supervisor or Platform Admin to publish a Touchscreen Wall layout.'
            }
            icon={MonitorPlay}
            action={
              canManageLayouts ? (
                <CommandButton variant="primary" size="sm" icon={Layers} onClick={() => void openManager()}>
                  Manage Layouts
                </CommandButton>
              ) : undefined
            }
          />
        </div>
      ) : showDispatch ? (
        /* Dispatch-Only Layout Mode */
        <div className="flex-1 min-h-0 overflow-y-auto p-4">
          <GlassCard accent="default" className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#005B9F]" />
                <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-[#0D243C]">
                  Dispatch &amp; Weighbridge BI ({wallState.dashboardTiles.length})
                </h3>
              </div>
            </div>
            {wallState.dashboardTiles.length === 0 ? (
              <p className="text-xs text-[#627D98]">No dashboard feeds on this site.</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {wallState.dashboardTiles.map((rep) => {
                  const badge = mapAssetBadge(rep.status);
                  return (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => setEnlargedDispatch(rep)}
                      className="flex min-h-[64px] w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3 text-left transition hover:border-[#005B9F]/45 hover:bg-[#EBF3FB]/60"
                    >
                      <div>
                        <p className="text-xs font-bold text-[#0D243C]">{rep.name}</p>
                        <p className="mt-0.5 font-mono-telemetry text-[11px] text-[#627D98]">
                          {rep.sourceIdentifier} &bull; {formatIstDateTime(rep.lastValidDataAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {rep.isStale && <StatusBadge state="Stale" text="Stale" />}
                        <StatusBadge state={badge.state} text={badge.text} />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </GlassCard>
        </div>
      ) : (
        /* 50/50 Split-Screen Command Wall (Mixed) or Single-Mode CCTV/Fleet */
        <main
          className={`grid flex-1 min-h-0 gap-1.5 bg-slate-200/80 p-1.5 ${
            showCctv && showFleet && expandedPane === 'none'
              ? 'grid-cols-1 lg:grid-cols-2'
              : 'grid-cols-1'
          }`}
        >
          {/* LEFT PANE: Seamless Live CCTV Wall */}
          {showCctv && !isFleetFullWall && (
            <section
              aria-label="Live CCTV Wall"
              className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[#D8E4F0] bg-white shadow-xs"
            >
              {/* Slim Pane Header (36px) */}
              <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[#D8E4F0] bg-[#F8FAFC] px-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0D243C]">
                    Live CCTV
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono-telemetry text-[10px] font-bold text-rose-600">
                    <PulseIndicator variant="critical" size="sm" />
                    LIVE
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {totalCctvCount > cameraGridCount && (
                    <div className="inline-flex items-center rounded-md border border-[#CBD5E1] bg-white">
                      <button
                        type="button"
                        disabled={safeCameraPage === 0}
                        onClick={() => setCameraPage(Math.max(0, safeCameraPage - 1))}
                        aria-label="Previous camera page"
                        className="cursor-pointer px-1.5 py-0.5 text-[#334E68] hover:bg-[#EBF3FB] hover:text-[#005B9F] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span className="border-x border-[#E2E8F0] px-1.5 font-mono-telemetry text-[10px] font-semibold text-[#0D243C]">
                        {safeCameraPage + 1}/{totalCameraPages}
                      </span>
                      <button
                        type="button"
                        disabled={safeCameraPage >= totalCameraPages - 1}
                        onClick={() =>
                          setCameraPage(Math.min(totalCameraPages - 1, safeCameraPage + 1))
                        }
                        aria-label="Next camera page"
                        className="cursor-pointer px-1.5 py-0.5 text-[#334E68] hover:bg-[#EBF3FB] hover:text-[#005B9F] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  <div
                    role="group"
                    aria-label="Cameras per screen"
                    className="inline-flex overflow-hidden rounded-md border border-[#CBD5E1] bg-white"
                  >
                    {wallCameraGridOptions.map((n, index) => {
                      const active = cameraGridCount === n;
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => {
                            const nextMaxPage = Math.max(0, Math.ceil(totalCctvCount / n) - 1);
                            setCameraGridCount(n);
                            setCameraPage((prev) => Math.min(prev, nextMaxPage));
                          }}
                          className={`cursor-pointer px-2.5 py-0.5 font-mono-telemetry text-[11px] font-semibold transition ${
                            index > 0 ? 'border-l border-[#CBD5E1]' : ''
                          } ${
                            active
                              ? 'bg-[#005B9F] text-white'
                              : 'bg-white text-[#334E68] hover:bg-[#EBF3FB] hover:text-[#005B9F]'
                          }`}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>

                  {showFleet && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPane((prev) => (prev === 'cctv' ? 'none' : 'cctv'))
                      }
                      title={
                        isCctvFullWall
                          ? 'Back to 50/50 split wall (Esc)'
                          : 'Expand Live CCTV grid to Full Wall'
                      }
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                        isCctvFullWall
                          ? 'border-[#005B9F] bg-[#005B9F] text-white'
                          : 'border-[#CBD5E1] bg-white text-[#0D243C] hover:border-[#005B9F] hover:bg-[#EBF3FB] hover:text-[#005B9F]'
                      }`}
                    >
                      {isCctvFullWall ? (
                        <>
                          <Minimize2 className="h-3 w-3" />
                          Back to Wall
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3 w-3" />
                          Full Wall
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Tight Full-Height Camera Grid */}
              {visibleCctvTiles.length === 0 ? (
                <div className="flex flex-1 min-h-0 items-center justify-center bg-[#060E18] p-4 text-xs text-slate-300">
                  No CCTV channels registered on this site.
                </div>
              ) : (
                <motion.div
                  layout
                  transition={{ layout: { type: 'spring', stiffness: 320, damping: 28 } }}
                  className={`grid flex-1 min-h-0 auto-rows-fr gap-1 bg-[#060E18] p-1 ${getCameraGridLayoutClass(
                    cameraGridCount
                  )}`}
                >
                  {visibleCctvTiles.map((cam, idx) => (
                    <WallSeamlessCctvTile
                      key={cam.id}
                      cam={cam}
                      index={idx}
                      dense={cameraGridCount === 16}
                      onOpen={() => setFullCameraId(cam.id)}
                    />
                  ))}
                </motion.div>
              )}
            </section>
          )}

          {/* RIGHT PANE: Full-Height Vehicle Tracking Map */}
          {showFleet && !isCctvFullWall && (
            <section
              aria-label="Live Vehicle Tracking Map"
              className="relative isolate z-0 flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[#D8E4F0] bg-white shadow-xs"
            >
              {/* Slim Pane Header (36px) */}
              <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[#D8E4F0] bg-[#F8FAFC] px-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0D243C]">
                    Vehicle Tracking
                  </span>
                  {wallState?.fleetProviderStatus === 'ok' ? (
                    <span
                      title={
                        wallState.fleetLastSyncedAtUtc
                          ? `Way4Track synced at ${formatIstDateTime(wallState.fleetLastSyncedAtUtc)}`
                          : 'Way4Track telematics connected'
                      }
                      className="inline-flex items-center gap-1.5 font-mono-telemetry text-[10px] font-bold text-emerald-700"
                    >
                      <PulseIndicator variant="online" size="sm" />
                      LIVE &bull; Way4Track
                    </span>
                  ) : wallState?.fleetProviderStatus === 'degraded' ? (
                    <span
                      title="Way4Track upstream temporarily unreachable; showing cached positions"
                      className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono-telemetry text-[10px] font-bold text-amber-800"
                    >
                      DEGRADED &bull; Way4Track
                    </span>
                  ) : (
                    <span
                      title="Way4Track credentials not configured; showing local/demo trips"
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono-telemetry text-[10px] font-semibold text-[#475569]"
                    >
                      LOCAL / DEMO
                    </span>
                  )}
                  {wallState?.fleetLastSyncedAtUtc && (
                    <span className="hidden font-mono-telemetry text-[10px] text-[#627D98] xl:inline">
                      {formatIstDateTime(wallState.fleetLastSyncedAtUtc)}
                    </span>
                  )}
                </div>

                {showCctv && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedPane((prev) => (prev === 'fleet' ? 'none' : 'fleet'))
                    }
                    title={
                      isFleetFullWall
                        ? 'Back to 50/50 split wall (M / Esc)'
                        : 'Expand map to Full Wall (M)'
                    }
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      isFleetFullWall
                        ? 'border-[#005B9F] bg-[#005B9F] text-white'
                        : 'border-[#CBD5E1] bg-white text-[#0D243C] hover:border-[#005B9F] hover:bg-[#EBF3FB] hover:text-[#005B9F]'
                    }`}
                  >
                    {isFleetFullWall ? (
                      <>
                        <Minimize2 className="h-3 w-3" />
                        Back to Wall
                      </>
                    ) : (
                      <>
                        <Maximize2 className="h-3 w-3" />
                        Full Wall
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* 100%-Height Leaflet Map + Floating Translucent Glass Cards */}
              <div className="relative isolate z-0 flex-1 min-h-0 overflow-hidden bg-[#EBF3FB]">
                <LiveFleetMap
                  vehicles={wallFleetMapItems}
                  selectedVehicleId={selectedWallFleetId}
                  onSelectVehicle={(id) => setSelectedWallFleetId(id)}
                  readOnly
                  disableMarkerPopup={true}
                  heightClass="h-full"
                  className="rounded-none border-0"
                  resetPlacement="below-zoom"
                  invalidateTrigger={`${expandedPane}-${wallShellActive}-${activeType}`}
                />

                {/* Floating Translucent Vehicle List Overlay (top-right) */}
                {fleetTiles.length > 0 && (
                  <div className="absolute top-3 right-3 z-[420] flex max-h-[46%] w-56 flex-col overflow-hidden rounded-xl border border-[#D8E4F0] bg-white/90 shadow-md backdrop-blur-md">
                    <div className="flex shrink-0 items-center justify-between border-b border-[#D8E4F0]/80 px-2.5 py-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#0D243C]">
                        <Truck className="h-3 w-3 text-[#005B9F]" />
                        Fleet ({fleetTiles.length})
                      </span>
                      <span className="font-mono-telemetry text-[10px] text-[#627D98]">
                        Tap to track
                      </span>
                    </div>
                    <div className="overflow-y-auto p-1">
                      {fleetTiles.map((trip) => {
                        const isSelected = selectedWallFleetId === trip.id;
                        const presentation = getWallFleetPresentation(trip);
                        return (
                          <button
                            key={trip.id}
                            type="button"
                            onClick={() => setSelectedWallFleetId(trip.id)}
                            className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition ${
                              isSelected
                                ? 'bg-[#EBF3FB] ring-1 ring-[#005B9F]'
                                : 'hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${presentation.dotClass}`}
                            />
                            <span className="truncate font-mono-telemetry text-[11px] font-semibold text-[#0D243C]">
                              {trip.vehicleNumber}
                            </span>
                            <span
                              className={`ml-auto shrink-0 rounded border px-1 py-0.5 text-[9px] font-semibold leading-none ${presentation.badgeClass}`}
                            >
                              {presentation.listLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Floating Selected-Vehicle Detail Card (bottom-left) */}
                <AnimatePresence mode="wait">
                  {selectedWallFleetTile && (() => {
                    const selectedPresentation = getWallFleetPresentation(selectedWallFleetTile);
                    const hasLiveTelemetry = Boolean(selectedWallFleetTile.telemetryStatus);
                    const isSpeedPositive =
                      (selectedWallFleetTile.speedKmh ?? 0) > 0 || selectedPresentation.isMoving;

                    return (
                      <motion.div
                        key={selectedWallFleetTile.id}
                        initial={{ opacity: 0, y: 12, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.98 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="absolute bottom-3 left-3 z-[420] w-[320px] max-w-[calc(100%-1.5rem)] overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white/95 shadow-[0_14px_34px_-8px_rgba(13,36,60,0.28)] backdrop-blur-md sm:w-[360px]"
                      >
                        {/* 4px Status Accent Bar */}
                        <div className={`h-1 w-full ${selectedPresentation.topBarClass}`} />

                        {/* Tinted Header Strip */}
                        <div
                          className={`flex items-start justify-between gap-2.5 border-b px-3.5 py-2.5 ${selectedPresentation.headerTintClass}`}
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            <div
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border shadow-2xs ${selectedPresentation.iconBoxClass}`}
                            >
                              <Truck className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate font-mono-telemetry text-sm font-bold tracking-tight text-[#0D243C] sm:text-[15px]">
                                  {selectedWallFleetTile.vehicleNumber}
                                </span>
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight shadow-2xs ${selectedPresentation.badgeClass}`}
                                >
                                  {selectedPresentation.isMoving ? (
                                    <span className="relative flex h-2 w-2">
                                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75" />
                                      <span className="relative inline-flex h-2 w-2 rounded-full bg-green-600" />
                                    </span>
                                  ) : (
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${selectedPresentation.dotClass}`}
                                    />
                                  )}
                                  {selectedPresentation.cardLabel}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] font-medium text-[#475569]">
                                {selectedWallFleetTile.tripReference} &bull;{' '}
                                <span className="font-mono-telemetry text-[#005B9F]">
                                  IMEI {selectedWallFleetTile.trackerId}
                                </span>
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedWallFleetId(null)}
                            aria-label="Close vehicle card"
                            title="Close vehicle card"
                            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white/95 px-2 text-[10px] font-semibold text-[#334E68] shadow-2xs transition hover:border-[#005B9F] hover:bg-[#EBF3FB] hover:text-[#005B9F]"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Close</span>
                          </button>
                        </div>

                        {/* Highlighted Telemetry Body */}
                        <div className="space-y-2.5 p-3">
                          {hasLiveTelemetry ? (
                            <div className="grid grid-cols-2 gap-2">
                              {/* 1. Speed */}
                              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
                                  <Gauge className="h-3 w-3 text-[#005B9F]" />
                                  Speed
                                </span>
                                <span
                                  className={`mt-1 block font-mono-telemetry text-sm font-bold ${
                                    isSpeedPositive ? 'text-green-700' : 'text-[#0D243C]'
                                  }`}
                                >
                                  {selectedWallFleetTile.speedKmh !== null &&
                                  selectedWallFleetTile.speedKmh !== undefined
                                    ? `${selectedWallFleetTile.speedKmh} km/h`
                                    : '—'}
                                </span>
                              </div>

                              {/* 2. Ignition */}
                              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
                                  <Power className="h-3 w-3 text-[#005B9F]" />
                                  Ignition
                                </span>
                                <div className="mt-1">
                                  {selectedWallFleetTile.ignitionOn === true ? (
                                    <span className="inline-flex items-center rounded-md border border-green-300 bg-green-50 px-2 py-0.5 text-[11px] font-bold text-green-800">
                                      Ignition ON
                                    </span>
                                  ) : selectedWallFleetTile.ignitionOn === false ? (
                                    <span className="inline-flex items-center rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-800">
                                      Ignition OFF
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                      —
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* 3. Fuel Level */}
                              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
                                  <Fuel className="h-3 w-3 text-[#005B9F]" />
                                  Fuel Level
                                </span>
                                <span className="mt-1 block font-mono-telemetry text-sm font-bold text-[#005B9F]">
                                  {selectedWallFleetTile.fuelLevel !== null &&
                                  selectedWallFleetTile.fuelLevel !== undefined
                                    ? selectedWallFleetTile.fuelLevel
                                    : '—'}
                                </span>
                              </div>

                              {/* 4. GPS Fix (IST) */}
                              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
                                  <Clock3 className="h-3 w-3 text-[#005B9F]" />
                                  GPS Fix (IST)
                                </span>
                                <span className="mt-1 block font-mono-telemetry text-[11px] font-semibold leading-snug text-[#0D243C]">
                                  {selectedWallFleetTile.lastGpsAt
                                    ? formatIstDateTime(selectedWallFleetTile.lastGpsAt)
                                    : '—'}
                                </span>
                                {selectedWallFleetTile.signalAgeMinutes !== null && (
                                  <span
                                    className={`mt-0.5 block font-mono-telemetry text-[10px] font-semibold ${
                                      selectedWallFleetTile.isStale
                                        ? 'text-amber-700'
                                        : 'text-green-700'
                                    }`}
                                  >
                                    {`${Math.round(selectedWallFleetTile.signalAgeMinutes)}m ago`}
                                  </span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-2">
                              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
                                  Load State
                                </span>
                                <span className="mt-1 block text-xs font-bold text-[#0D243C]">
                                  {selectedWallFleetTile.loadStatus}
                                </span>
                              </div>
                              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
                                  Dwell Time
                                </span>
                                <span className="mt-1 block font-mono-telemetry text-xs font-bold text-[#0D243C]">
                                  {selectedWallFleetTile.dwellMinutes} min
                                </span>
                              </div>
                              <div className="col-span-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
                                  <Clock3 className="h-3 w-3 text-[#005B9F]" />
                                  ETA (IST)
                                </span>
                                <span className="mt-1 block font-mono-telemetry text-[11px] font-semibold text-[#0D243C]">
                                  {selectedWallFleetTile.eta
                                    ? formatIstDateTime(selectedWallFleetTile.eta)
                                    : '—'}
                                </span>
                              </div>
                            </div>
                          )}

                          {selectedWallFleetTile.location && (
                            <div className="flex items-start gap-2 rounded-xl border border-[#D8E4F0] bg-[#EBF3FB]/70 px-3 py-2">
                              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#005B9F]" />
                              <span className="text-[11px] font-medium leading-snug text-[#0D243C]">
                                {selectedWallFleetTile.location}
                              </span>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    );
                  })()}
                </AnimatePresence>
              </div>
            </section>
          )}
        </main>
      )}

      {/* Dispatch BI Tile Modal (for Dispatch-only preset) */}
      <ModalDialog
        open={enlargedDispatch !== null}
        onClose={() => setEnlargedDispatch(null)}
        title={enlargedDispatch?.name ?? 'Dispatch & Weighbridge Report'}
        subtitle="Sanitized Read-Only Wall Zoom View"
        maxWidthClass="max-w-xl"
        zIndexClass="z-[60]"
      >
        {enlargedDispatch && (
          <div className="grid gap-3 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="text-[#627D98]">Report ID</span>
              <p className="font-mono-telemetry font-semibold text-[#005B9F]">
                {enlargedDispatch.sourceIdentifier}
              </p>
            </div>
            <div>
              <span className="text-[#627D98]">Status</span>
              <p className="font-semibold text-[#0D243C]">{enlargedDispatch.status}</p>
            </div>
            <div>
              <span className="text-[#627D98]">Last Valid Data (IST)</span>
              <p className="font-mono-telemetry text-[#334E68]">
                {formatIstDateTime(enlargedDispatch.lastValidDataAt)}
              </p>
            </div>
            <div>
              <span className="text-[#627D98]">Freshness State</span>
              <p className="font-medium text-[#0D243C]">
                {enlargedDispatch.isStale ? 'Stale Source' : 'Within Threshold'}
              </p>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Supervisor / Admin Wall Layout Manager Modal */}
      {canManageLayouts && (
        <ModalDialog
          open={managerOpen}
          onClose={() => setManagerOpen(false)}
          title="Wall Layout Version Manager"
          subtitle={`Manage published presets & rollback for ${wallState?.selectedSiteName ?? 'site'}`}
          maxWidthClass="max-w-3xl"
          zIndexClass="z-[60]"
        >
          <div className="space-y-5">
            {managerError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {managerError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3">
              <div className="text-xs text-[#334E68]">
                Need to revert quickly? Republish the previous layout version atomically.
              </div>
              <CommandButton
                variant="secondary"
                size="sm"
                icon={RotateCcw}
                loading={rollingBack}
                onClick={() => void handleRollback()}
              >
                Rollback to Previous Version
              </CommandButton>
            </div>

            {/* Existing Versions */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#627D98]">
                Layout History ({layouts.length})
              </h4>
              {layoutsLoading ? (
                <SkeletonCard />
              ) : layouts.length === 0 ? (
                <p className="text-xs text-[#627D98]">No wall layouts exist for this site yet.</p>
              ) : (
                <div className="space-y-2">
                  {layouts.map((layout) => (
                    <div
                      key={layout.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                        layout.isPublished
                          ? 'border-[#C59648]/55 bg-[#FDF7E8]'
                          : 'border-[#D8E4F0] bg-[#F8FAFC]'
                      }`}
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#0D243C]">{layout.name}</span>
                          <span className="font-mono-telemetry rounded border border-[#005B9F]/25 bg-[#EBF3FB] px-1.5 py-0.5 text-[10px] font-semibold text-[#005B9F]">
                            v{layout.version}
                          </span>
                          <span className="text-[#627D98]">{layout.layoutType}</span>
                          {layout.isPublished && (
                            <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Published
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-[#627D98]">
                          Idle: {layout.idleTimeoutSeconds}s &bull; Updated by {layout.updatedByName ?? 'System'}{' '}
                          ({formatIstDateTime(layout.updatedAt)})
                        </p>
                      </div>
                      {!layout.isPublished && (
                        <CommandButton
                          variant="primary"
                          size="sm"
                          icon={Upload}
                          loading={actingLayoutId === layout.id}
                          onClick={() => void handlePublishLayout(layout.id)}
                        >
                          Publish
                        </CommandButton>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Create New Version Form */}
            <form
              onSubmit={handleCreateVersion}
              className="space-y-3 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-4"
            >
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-[#9A6D22]" />
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#9A6D22]">
                  Create New Layout Version
                </h4>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-[#334E68]">
                    Layout Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Operations Command Wall"
                    className={`${wallInputClass} placeholder:text-[#94A3B8]`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#334E68]">
                    Preset Type
                  </label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as WallLayoutType)}
                    className={wallInputClass}
                  >
                    {layoutTypes.map((lt) => (
                      <option key={lt} value={lt}>
                        {lt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#334E68]">
                    Idle Screen Timeout (seconds)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={3600}
                    required
                    value={newIdleSeconds}
                    onChange={(e) => setNewIdleSeconds(e.target.value)}
                    className={wallInputClass}
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#334E68]">
                    <span>Publish immediately</span>
                    <input
                      type="checkbox"
                      checked={publishOnCreate}
                      onChange={(e) => setPublishOnCreate(e.target.checked)}
                      className="h-4 w-4 accent-[#005B9F]"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#334E68]">
                  Custom Config JSON (optional &mdash; auto-generated if empty)
                </label>
                <textarea
                  rows={2}
                  value={newConfigJson}
                  onChange={(e) => setNewConfigJson(e.target.value)}
                  placeholder='{"gridColumns":12,"panels":[{"id":"cctv-wall","type":"CCTV"}]}'
                  className={`${wallInputClass} font-mono-telemetry text-[11px] placeholder:text-[#94A3B8]`}
                />
              </div>

              <div className="flex justify-end">
                <CommandButton type="submit" variant="primary" size="sm" loading={creatingLayout}>
                  Save Layout Version
                </CommandButton>
              </div>
            </form>
          </div>
        </ModalDialog>
      )}

      {/* True Full-Wall Camera Takeover */}
      <CameraFullWallOverlay
        cameras={fullWallCameras}
        activeCameraId={fullCameraId}
        backLabel="Back to wall"
        isFullscreen={isBrowserFullscreen}
        onToggleFullscreen={() => void toggleBrowserFullscreen()}
        onClose={() => setFullCameraId(null)}
        onSelectCamera={(id) => setFullCameraId(id)}
        fallbackHint="Read-only Touchscreen Wall tile (stream controls disabled on WallDisplay)."
      />

      {/* Full-Screen Brand Video Buddy Idle Screen */}
      <BuddyIdleScreen
        active={idleActive && !hasCriticalInterrupt}
        siteName={wallState?.selectedSiteName}
        layoutName={publishedLayout ? formatWallHeaderTitle(publishedLayout.name) : undefined}
        onWake={handleWakeFromIdle}
      />
    </div>
  );
}
