import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  HardDrive,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import {
  getCctvChannels,
  requestCctvStreamSession,
  runCctvHealthCheck,
} from '../../api/operationsApi';
import { useAuth } from '../../context/AuthContext';
import type { AssetStatus } from '../../types/admin';
import type {
  CctvChannel,
  CctvChannelsResponse,
  CctvStreamSession,
} from '../../types/operations';
import { formatIstDateTime } from '../../utils/dateTime';
import {
  CameraFullWallOverlay,
  type FullWallCameraItem,
} from '../../components/cctv/CameraFullWallOverlay';
import { LiveCameraStream } from '../../components/cctv/LiveCameraStream';
import { PageTransition } from '../../components/motion/PageTransition';
import { PulseIndicator } from '../../components/motion/PulseIndicator';
import { StaggerContainer } from '../../components/motion/StaggerContainer';
import { StaggerItem } from '../../components/motion/StaggerItem';
import { CommandButton } from '../../components/ui/CommandButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { GlassCard } from '../../components/ui/GlassCard';
import { MetricCard } from '../../components/ui/MetricCard';
import { SkeletonCard } from '../../components/ui/SkeletonCard';
import { StatusBadge, type StatusState } from '../../components/ui/StatusBadge';

type MosaicSize = 1 | 4 | 9 | 16;

const mosaicSizes: MosaicSize[] = [1, 4, 9, 16];
const assetStatuses: AssetStatus[] = ['Online', 'Degraded', 'Offline', 'Maintenance'];
const cctvOperateRoles = ['PlatformAdmin', 'ShiftSupervisor', 'CctvEngineer', 'IntegrationSupport'];

function mapStatusBadge(status: AssetStatus): { state: StatusState; text?: string } {
  if (status === 'Maintenance') {
    return { state: 'Warning', text: 'Maintenance' };
  }
  return { state: status };
}

function mapPulseVariant(status: AssetStatus) {
  switch (status) {
    case 'Online':
      return 'online' as const;
    case 'Degraded':
      return 'degraded' as const;
    case 'Maintenance':
      return 'warning' as const;
    case 'Offline':
      return 'offline' as const;
  }
}

function CctvMosaicTileViewport({ channel }: { channel: CctvChannel }) {
  const [isLive, setIsLive] = useState(false);

  return (
    <div className="relative flex aspect-video w-full flex-col justify-between overflow-hidden bg-[#0D243C] p-3">
      <LiveCameraStream
        whepUrl={channel.whepUrl}
        onLiveStateChange={setIsLive}
        className="absolute inset-0 z-0"
        badgeClassName="right-3 bottom-9"
        fallback={
          <div className="flex h-full w-full flex-col items-center justify-center px-2 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200 transition-colors group-hover:border-[#005B9F]/70 group-hover:bg-[#005B9F]/20 group-hover:text-sky-200">
              <MonitorPlay className="h-5 w-5" />
            </div>
            <p className="mt-2 text-[11px] font-medium text-white">
              Media Gateway Awaiting Stream
            </p>
            <p className="mt-0.5 text-[10px] text-slate-300/80">
              {channel.linkedRecorderIdentifier ?? channel.siteName}
            </p>
          </div>
        }
      />

      <div className="relative z-10 flex items-center justify-between gap-2 font-mono-telemetry text-[10px] text-slate-200">
        <span className="truncate rounded bg-[#0D243C]/65 px-1.5 py-0.5 font-medium backdrop-blur-[2px]">
          {channel.sourceIdentifier}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {isLive && (
            <span className="inline-flex items-center gap-1.5 rounded border border-emerald-400/60 bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200 backdrop-blur-[2px]">
              <PulseIndicator variant="online" size="xs" />
              LIVE
            </span>
          )}
          {channel.isStale ? (
            <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 backdrop-blur-[2px]">
              <AlertTriangle className="h-2.5 w-2.5" />
              STALE
            </span>
          ) : (
            !isLive && <span className="text-emerald-300">TELEMETRY OK</span>
          )}
        </div>
      </div>

      <div className="relative z-10 flex items-center justify-between gap-2 text-[10px] text-slate-200/90">
        <span className="truncate rounded bg-[#0D243C]/55 px-1.5 py-0.5 backdrop-blur-[2px]">
          {channel.ownerName}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded border border-transparent bg-[#0D243C]/65 px-1.5 py-0.5 text-sky-300 backdrop-blur-[2px] transition-colors group-hover:border-[#005B9F]/60 group-hover:bg-[#005B9F]/25 group-hover:text-sky-200">
          <Maximize2 className="h-3 w-3" />
          Focus
        </span>
      </div>
    </div>
  );
}

export function CctvPage() {
  const { hasRole } = useAuth();
  const canOperate = cctvOperateRoles.some((r) => hasRole(r));

  const [data, setData] = useState<CctvChannelsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters & Mosaic state
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<AssetStatus | ''>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [mosaicSize, setMosaicSize] = useState<MosaicSize>(16);
  const [pageIndex, setPageIndex] = useState(0);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);

  // Full-wall focus takeover & diagnostics drawer state
  const [selectedChannel, setSelectedChannel] = useState<CctvChannel | null>(null);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [streamSession, setStreamSession] = useState<CctvStreamSession | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);

  // Health check form inside diagnostics drawer
  const [healthStatus, setHealthStatus] = useState<AssetStatus | ''>('');
  const [healthNote, setHealthNote] = useState('');
  const [checkingHealth, setCheckingHealth] = useState(false);

  const loadChannels = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getCctvChannels({
        siteId: siteFilter || undefined,
        status: statusFilter,
        search: searchTerm,
      });
      setData(response);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load CCTV channels and recorder status.'));
    } finally {
      setLoading(false);
    }
  }, [siteFilter, statusFilter, searchTerm]);

  useEffect(() => {
    void loadChannels();
  }, [loadChannels]);

  useEffect(() => {
    setPageIndex(0);
  }, [siteFilter, statusFilter, searchTerm, mosaicSize]);

  const toggleBrowserFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejection outside direct gesture
    }
  }, []);

  useEffect(() => {
    const syncFullscreen = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    if (selectedChannel !== null) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        void toggleBrowserFullscreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedChannel, toggleBrowserFullscreen]);

  const initiateStreamSession = useCallback(
    async (channel: CctvChannel) => {
      if (!canOperate) {
        return;
      }
      setSessionLoading(true);
      setSessionError(null);
      try {
        const session = await requestCctvStreamSession(channel.id);
        setStreamSession(session);
      } catch (err) {
        setSessionError(extractApiErrorMessage(err, 'Unable to initiate stream session.'));
      } finally {
        setSessionLoading(false);
      }
    },
    [canOperate]
  );

  const handleOpenChannel = useCallback(
    (channel: CctvChannel) => {
      setSelectedChannel(channel);
      setStreamSession(null);
      setSessionError(null);
      setHealthStatus('');
      setHealthNote('');
      if (canOperate) {
        void initiateStreamSession(channel);
      }
    },
    [canOperate, initiateStreamSession]
  );

  const handleCloseFocus = () => {
    setSelectedChannel(null);
    setDiagnosticsOpen(false);
  };

  const handleRunHealthCheck = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedChannel) {
      return;
    }
    setCheckingHealth(true);
    setSessionError(null);
    try {
      const updated = await runCctvHealthCheck(selectedChannel.id, {
        status: healthStatus || null,
        note: healthNote.trim() || null,
      });
      setSelectedChannel(updated);
      setHealthNote('');
      setFeedback(
        `Health check recorded for ${updated.name} (${updated.sourceIdentifier}) • Status: ${updated.status}.`
      );
      await loadChannels();
    } catch (err) {
      setSessionError(extractApiErrorMessage(err, 'Unable to execute channel health check.'));
    } finally {
      setCheckingHealth(false);
    }
  };

  const channels = data?.channels ?? [];
  const totalPages = Math.max(1, Math.ceil(channels.length / mosaicSize));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  const visibleChannels = channels.slice(
    safePageIndex * mosaicSize,
    (safePageIndex + 1) * mosaicSize
  );

  const fullWallCameras = useMemo<FullWallCameraItem[]>(
    () =>
      channels.map((ch) => ({
        id: ch.id,
        name: ch.name,
        sourceIdentifier: ch.sourceIdentifier,
        status: ch.status,
        isStale: ch.isStale,
        whepUrl:
          selectedChannel?.id === ch.id
            ? (streamSession?.whepUrl ?? ch.whepUrl)
            : ch.whepUrl,
        lastHeartbeat: ch.lastHeartbeat,
        subtitle: `${ch.siteName}${ch.linkedRecorderIdentifier ? ` • ${ch.linkedRecorderIdentifier}` : ''}`,
      })),
    [channels, selectedChannel?.id, streamSession?.whepUrl]
  );

  const gridClass =
    mosaicSize === 1
      ? 'grid-cols-1 max-w-4xl mx-auto'
      : mosaicSize === 4
        ? 'grid-cols-1 md:grid-cols-2'
        : mosaicSize === 9
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#005B9F]">
            Surveillance Grid &bull; Recorders &amp; Channels
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0D243C]">
            CCTV Management
          </h2>
          <p className="mt-1 text-sm text-[#627D98]">
            Live DVR/NVR channel mosaic, heartbeat staleness detection, and audited stream session requests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CommandButton
            variant="secondary"
            size="md"
            icon={isBrowserFullscreen ? Minimize2 : Maximize2}
            onClick={() => void toggleBrowserFullscreen()}
            title="Fullscreen (F)"
          >
            {isBrowserFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </CommandButton>

          <CommandButton
            variant="primary"
            size="md"
            icon={RefreshCw}
            loading={loading}
            onClick={() => void loadChannels()}
          >
            Refresh Telemetry
          </CommandButton>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {feedback && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium text-emerald-700 hover:text-emerald-900"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : data ? (
        <StaggerContainer className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StaggerItem>
            <MetricCard
              label="Total Channels"
              value={data.summary.totalChannels}
              icon={Camera}
              subtitle={`${data.summary.recorderCount} linked recorder(s)`}
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Online Feeds"
              value={data.summary.onlineChannels}
              icon={MonitorPlay}
              accent="cyan"
              subtitle="Reporting nominal status"
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Offline / Degraded"
              value={data.summary.degradedOrOfflineChannels}
              icon={ShieldAlert}
              highlightAlert
              subtitle="Requires camera link inspection"
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Stale Heartbeats"
              value={data.summary.staleChannels}
              icon={Clock3}
              highlightAlert
              subtitle={`Threshold > ${data.staleThresholdMinutes}m`}
            />
          </StaggerItem>
        </StaggerContainer>
      ) : null}

      {/* Recorders Strip */}
      {data && data.recorders.length > 0 && (
        <GlassCard accent="cyan" className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-[#005B9F]" />
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D243C]">
                Edge Recorders (DVR / NVR)
              </h3>
            </div>
            <span className="font-mono-telemetry text-[11px] text-[#627D98]">
              Stale Threshold: {data.staleThresholdMinutes}m
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.recorders.map((rec) => {
              const badge = mapStatusBadge(rec.status);
              return (
                <div
                  key={rec.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#0D243C]">{rec.name}</span>
                      {rec.isStale && <StatusBadge state="Stale" text="Stale Heartbeat" />}
                    </div>
                    <p className="mt-1 font-mono-telemetry text-[11px] font-medium text-[#005B9F]">
                      {rec.sourceIdentifier} &bull; {rec.siteName}
                    </p>
                    <p className="mt-1 text-[11px] text-[#627D98]">
                      Owner: {rec.ownerName} &bull; Last HB: {formatIstDateTime(rec.lastHeartbeat)}
                    </p>
                  </div>
                  <StatusBadge state={badge.state} text={badge.text} />
                </div>
              );
            })}
          </div>
        </GlassCard>
      )}

      {/* Filter & Mosaic Switcher */}
      <GlassCard className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
                Site
              </label>
              <select
                value={siteFilter}
                onChange={(e) => setSiteFilter(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
              >
                <option value="">All Permitted Sites</option>
                {(data?.sites ?? []).map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
                Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as AssetStatus | '')}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
              >
                <option value="">All Channel Statuses</option>
                {assetStatuses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
                Search Channel / ID
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#627D98]" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="DAHUA-CH-01, Gate, Weighbridge..."
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2 pr-3 pl-8 text-xs text-[#0D243C] placeholder:text-[#94A3B8] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div>
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
                Mosaic Tiles
              </span>
              <div className="inline-flex rounded-xl border border-[#D8E4F0] bg-[#F1F5F9] p-1">
                {mosaicSizes.map((size) => {
                  const active = mosaicSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setMosaicSize(size)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 font-mono-telemetry text-xs font-semibold transition ${
                        active
                          ? 'bg-[#005B9F] text-white shadow-xs'
                          : 'text-[#334E68] hover:bg-white hover:text-[#005B9F]'
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>

            {totalPages > 1 && (
              <div>
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
                  Page
                </span>
                <div className="inline-flex items-center gap-1 rounded-xl border border-[#D8E4F0] bg-[#F1F5F9] px-2 py-1">
                  <button
                    type="button"
                    disabled={safePageIndex === 0}
                    onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                    className="cursor-pointer rounded p-1 text-[#334E68] hover:bg-white disabled:opacity-40"
                    aria-label="Previous mosaic page"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-1.5 font-mono-telemetry text-xs font-semibold text-[#0D243C]">
                    {safePageIndex + 1}/{totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePageIndex >= totalPages - 1}
                    onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                    className="cursor-pointer rounded p-1 text-[#334E68] hover:bg-white disabled:opacity-40"
                    aria-label="Next mosaic page"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </GlassCard>

      {/* Channel Mosaic Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              aria-hidden="true"
              className="flex flex-col overflow-hidden rounded-2xl border border-[#D8E4F0] bg-white shadow-xs animate-pulse"
            >
              <div className="flex items-center justify-between border-b border-[#D8E4F0] px-3.5 py-2.5">
                <div className="h-3 w-32 rounded bg-slate-200" />
                <div className="h-4 w-14 rounded-full bg-slate-200" />
              </div>
              <div className="aspect-video w-full bg-slate-200/85" />
              <div className="flex items-center justify-between border-t border-[#D8E4F0] bg-[#F8FAFC] px-3.5 py-2">
                <div className="h-2.5 w-28 rounded bg-slate-200" />
                <div className="h-2.5 w-12 rounded bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleChannels.length === 0 ? (
        <EmptyState
          title="No CCTV channels match the selected filters"
          description="Adjust the site, status, or search filters to view active recorder feeds."
          icon={Camera}
        />
      ) : (
        <motion.div layout className={`grid gap-4 ${gridClass}`}>
          {visibleChannels.map((channel) => {
            const badge = mapStatusBadge(channel.status);
            const isCriticalTile = channel.status === 'Offline';

            return (
              <motion.button
                key={channel.id}
                layout
                type="button"
                whileHover={{ y: -2 }}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                onClick={() => handleOpenChannel(channel)}
                className={`group glass-panel flex cursor-pointer flex-col overflow-hidden rounded-2xl border text-left transition-colors hover:border-[#005B9F]/60 hover:ring-1 hover:ring-[#005B9F]/70 ${
                  isCriticalTile
                    ? 'border-rose-300 bg-rose-50/40'
                    : channel.isStale
                      ? 'border-amber-300'
                      : 'border-[#D8E4F0]'
                }`}
              >
                {/* Light Porcelain Tile Header */}
                <div className="flex items-center justify-between gap-2 border-b border-[#D8E4F0] bg-white px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <PulseIndicator variant={mapPulseVariant(channel.status)} size="sm" />
                    <span className="truncate text-xs font-semibold text-[#0D243C]">
                      {channel.name}
                    </span>
                  </div>
                  <StatusBadge state={badge.state} text={badge.text} showPulse={false} />
                </div>

                {/* Inner CCTV Video Viewport Surface (intentionally dark Deep Navy for live camera feeds) */}
                <CctvMosaicTileViewport channel={channel} />

                {/* Light Tile Footer Telemetry */}
                <div className="flex items-center justify-between gap-2 border-t border-[#D8E4F0] bg-[#F8FAFC] px-3.5 py-2 text-[11px] text-[#627D98]">
                  <span className="truncate font-mono-telemetry">
                    HB: {formatIstDateTime(channel.lastHeartbeat)}
                  </span>
                  {channel.heartbeatAgeMinutes !== null && (
                    <span
                      className={`shrink-0 font-mono-telemetry font-semibold ${
                        channel.isStale ? 'text-amber-700' : 'text-[#334E68]'
                      }`}
                    >
                      {Math.round(channel.heartbeatAgeMinutes)}m ago
                    </span>
                  )}
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      )}

      {/* True Full-Wall Camera Takeover */}
      <CameraFullWallOverlay
        cameras={fullWallCameras}
        activeCameraId={selectedChannel?.id ?? null}
        backLabel="Back to grid"
        isFullscreen={isBrowserFullscreen}
        onToggleFullscreen={() => void toggleBrowserFullscreen()}
        onClose={handleCloseFocus}
        onSelectCamera={(id) => {
          const matched = channels.find((c) => c.id === id);
          if (matched) {
            handleOpenChannel(matched);
          }
        }}
        fallbackHint={
          sessionLoading
            ? 'Requesting audited stream session from Control API...'
            : streamSession
              ? streamSession.message
              : canOperate
                ? 'Select Session & Diagnostics in the top bar to re-request stream session or run a health check.'
                : 'Read-only clearance (Auditor): live stream sessions can be initiated by CCTV Engineers or Supervisors.'
        }
        topBarActions={
          <button
            type="button"
            onClick={() => setDiagnosticsOpen((prev) => !prev)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
              diagnosticsOpen
                ? 'border-[#C59648] bg-[#C59648]/25 text-[#DFB86E]'
                : 'border-slate-700 bg-[#122D4A] text-slate-100 hover:border-[#005B9F] hover:bg-[#005B9F]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Session &amp; Diagnostics</span>
          </button>
        }
        sideDrawer={
          diagnosticsOpen && selectedChannel ? (
            <aside className="absolute top-3 right-3 bottom-3 z-20 flex w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-[#D8E4F0] bg-white/96 text-[#0D243C] shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#005B9F]">
                    Session &amp; Diagnostics
                  </h4>
                  <p className="font-mono-telemetry text-[11px] text-[#627D98]">
                    {selectedChannel.sourceIdentifier} &bull; Owner: {selectedChannel.ownerName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDiagnosticsOpen(false)}
                  aria-label="Close diagnostics panel"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#627D98] hover:bg-[#EBF3FB] hover:text-[#005B9F]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3 text-[11px]">
                  <div>
                    <span className="text-[#627D98]">Last Heartbeat</span>
                    <p className="font-mono-telemetry font-semibold text-[#0D243C]">
                      {formatIstDateTime(selectedChannel.lastHeartbeat)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#627D98]">Support Contact</span>
                    <p className="truncate font-mono-telemetry text-[#334E68]">
                      {selectedChannel.supportContact}
                    </p>
                  </div>
                </div>

                {sessionError && (
                  <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    {sessionError}
                  </div>
                )}

                {streamSession && (
                  <div className="rounded-xl border border-[#005B9F]/25 bg-[#EBF3FB] p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold uppercase tracking-wider text-[#005B9F]">
                        Audited Stream Session
                      </span>
                      <span className="rounded-md border border-[#005B9F]/30 bg-white px-2 py-0.5 font-mono-telemetry text-[10px] font-semibold text-[#005B9F]">
                        {streamSession.gatewayStatus}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1 font-mono-telemetry text-[11px] text-[#334E68]">
                      <div>
                        <span className="text-[#627D98]">Session: </span>
                        <span className="break-all font-semibold text-[#0D243C]">
                          {streamSession.sessionId}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#627D98]">Issued: </span>
                        <span>{formatIstDateTime(streamSession.issuedAt)}</span>
                      </div>
                      <div>
                        <span className="text-[#627D98]">Expires: </span>
                        <span>{formatIstDateTime(streamSession.expiresAt)}</span>
                      </div>
                      {streamSession.whepUrl && (
                        <div>
                          <span className="text-[#627D98]">WHEP: </span>
                          <span className="break-all font-semibold text-[#005B9F]">
                            {streamSession.whepUrl}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {canOperate && (
                  <form
                    onSubmit={handleRunHealthCheck}
                    className="space-y-3 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h5 className="text-[11px] font-semibold uppercase tracking-wider text-[#9A6D22]">
                        Health Check
                      </h5>
                      <CommandButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={Radio}
                        loading={sessionLoading}
                        onClick={() => void initiateStreamSession(selectedChannel)}
                      >
                        Re-request Session
                      </CommandButton>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#334E68]">
                        Update Channel Status (optional)
                      </label>
                      <select
                        value={healthStatus}
                        onChange={(e) => setHealthStatus(e.target.value as AssetStatus | '')}
                        className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
                      >
                        <option value="">Keep Current ({selectedChannel.status})</option>
                        {assetStatuses.map((s) => (
                          <option key={s} value={s}>
                            Set {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#334E68]">
                        Diagnostic Note (optional)
                      </label>
                      <input
                        type="text"
                        value={healthNote}
                        onChange={(e) => setHealthNote(e.target.value)}
                        placeholder="PoE link verified / RTSP handshake OK"
                        className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] placeholder:text-[#94A3B8] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
                      />
                    </div>

                    <div className="flex justify-end pt-1">
                      <CommandButton
                        type="submit"
                        variant="primary"
                        size="sm"
                        icon={ShieldCheck}
                        loading={checkingHealth}
                      >
                        Run Health Check
                      </CommandButton>
                    </div>
                  </form>
                )}
              </div>
            </aside>
          ) : null
        }
      />
    </PageTransition>
  );
}
