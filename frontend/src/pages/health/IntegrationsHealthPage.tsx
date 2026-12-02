import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock3,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { getHealthSources, retryHealthSource } from '../../api/wallHealthAuditApi';
import type { AssetStatus } from '../../types/admin';
import type { HealthSourcesResponse, IntegrationSourceHealth } from '../../types/wallHealthAudit';
import { formatIstDateTime } from '../../utils/dateTime';
import { PageTransition } from '../../components/motion/PageTransition';
import { StaggerContainer } from '../../components/motion/StaggerContainer';
import { StaggerItem } from '../../components/motion/StaggerItem';
import { CommandButton } from '../../components/ui/CommandButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { GlassCard } from '../../components/ui/GlassCard';
import { MetricCard } from '../../components/ui/MetricCard';
import { SkeletonCard } from '../../components/ui/SkeletonCard';
import { StatusBadge, type StatusState } from '../../components/ui/StatusBadge';

const assetStatuses: AssetStatus[] = ['Online', 'Degraded', 'Offline', 'Maintenance'];

function mapStatusBadge(status: AssetStatus): { state: StatusState; text?: string } {
  if (status === 'Maintenance') {
    return { state: 'Warning', text: 'Maintenance' };
  }
  return { state: status };
}

const filterClass =
  'w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] placeholder:text-[#94A3B8] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15';

export function IntegrationsHealthPage() {
  const [data, setData] = useState<HealthSourcesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<AssetStatus | ''>('');
  const [staleOnly, setStaleOnly] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const loadSources = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getHealthSources({
        siteId: siteFilter || undefined,
        status: statusFilter,
        staleOnly,
        search: searchTerm,
      });
      setData(response);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load Integrations & Source Health.'));
    } finally {
      setLoading(false);
    }
  }, [siteFilter, statusFilter, staleOnly, searchTerm]);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const handleRetrySource = async (source: IntegrationSourceHealth) => {
    setRetryingId(source.id);
    setError(null);
    setFeedback(null);
    try {
      const result = await retryHealthSource(
        source.id,
        'Manual test connection / retry sync from Integrations Health'
      );
      setFeedback(
        `Connection verified for ${result.source.name} (${result.source.sourceIdentifier}) by ${result.retriedByName} (${result.retriedByEmail}) at ${formatIstDateTime(result.retriedAtUtc)}.`
      );
      await loadSources();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to test/retry source connection.'));
    } finally {
      setRetryingId(null);
    }
  };

  const sources = data?.sources ?? [];

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#005B9F]">
            Connectors &amp; Telemetry Pipelines
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0D243C]">
            Integrations &amp; Source Health
          </h2>
          <p className="mt-1 text-sm text-[#627D98]">
            End-to-end connector heartbeats, last valid payload timestamps, staleness alerts, and audited sync retries.
          </p>
        </div>

        <CommandButton
          variant="primary"
          size="md"
          icon={RefreshCw}
          loading={loading}
          onClick={() => void loadSources()}
        >
          Refresh Health
        </CommandButton>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {feedback && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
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
            <MetricCard label="Total Sources" value={data.summary.totalSources} icon={Server} />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Online Sources"
              value={data.summary.onlineSources}
              icon={ShieldCheck}
              accent="cyan"
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Degraded / Offline"
              value={data.summary.degradedOrOfflineSources}
              icon={ShieldAlert}
              highlightAlert
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Stale Sources"
              value={data.summary.staleSources}
              icon={Clock3}
              highlightAlert
              subtitle={`Threshold > ${data.staleThresholdMinutes}m`}
            />
          </StaggerItem>
        </StaggerContainer>
      ) : null}

      {/* Filter Bar */}
      <GlassCard className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
              Site
            </label>
            <select
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              className={filterClass}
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
              className={filterClass}
            >
              <option value="">All Statuses</option>
              {assetStatuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
              Search Source / ID / Owner
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#627D98]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="DVR, DAHUA, GPS-VIZ, RPT..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2 pr-3 pl-8 text-xs text-[#0D243C] placeholder:text-[#94A3B8] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
              />
            </div>
          </div>

          <div className="flex items-end">
            <label className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#334E68]">
              <span>Stale Sources Only</span>
              <input
                type="checkbox"
                checked={staleOnly}
                onChange={(e) => setStaleOnly(e.target.checked)}
                className="h-4 w-4 accent-[#005B9F]"
              />
            </label>
          </div>
        </div>
      </GlassCard>

      {/* Sources Table */}
      {loading && !data ? (
        <SkeletonCard variant="panel" />
      ) : sources.length === 0 ? (
        <EmptyState
          title="No integration sources match your filters"
          description="Clear search or status filters to inspect all live monitored endpoints."
          icon={Activity}
        />
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#D8E4F0] bg-[#F1F5F9] text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Type / Site</th>
                  <th className="px-4 py-3">Health</th>
                  <th className="px-4 py-3">Last Heartbeat (IST)</th>
                  <th className="px-4 py-3">Last Valid Data (IST)</th>
                  <th className="px-4 py-3">Owner / Support</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {sources.map((src) => {
                  const badge = mapStatusBadge(src.status);
                  return (
                    <tr key={src.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0D243C]">{src.name}</p>
                        <p className="font-mono-telemetry text-[11px] font-semibold text-[#005B9F]">
                          {src.sourceIdentifier}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded border border-[#C59648]/35 bg-[#FDF7E8] px-2 py-0.5 font-mono-telemetry text-[10px] font-semibold text-[#8B5E1A]">
                          {src.assetType}
                        </span>
                        <p className="mt-1 text-[#627D98]">{src.siteName}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge state={badge.state} text={badge.text} />
                          {src.isStale && <StatusBadge state="Stale" text="Stale" />}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono-telemetry text-[#334E68]">
                        {formatIstDateTime(src.lastHeartbeat)}
                      </td>
                      <td className="px-4 py-3 font-mono-telemetry text-[#334E68]">
                        <div>{formatIstDateTime(src.lastValidDataAt)}</div>
                        {src.dataAgeMinutes !== null && (
                          <span
                            className={`text-[10px] font-semibold ${
                              src.isStale ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {Math.round(src.dataAgeMinutes)}m ago
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#334E68]">
                        <p className="font-medium text-[#0D243C]">{src.ownerName}</p>
                        <p className="font-mono-telemetry text-[10px] text-[#627D98]">
                          {src.supportContact}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <CommandButton
                          variant="secondary"
                          size="sm"
                          icon={RefreshCw}
                          loading={retryingId === src.id}
                          onClick={() => void handleRetrySource(src)}
                        >
                          Test / Retry Sync
                        </CommandButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}
    </PageTransition>
  );
}
