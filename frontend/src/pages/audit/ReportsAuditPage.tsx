import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  RefreshCw,
  Search,
  ShieldCheck,
  Siren,
  Timer,
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { getAuditLogs, getOperationsReport } from '../../api/wallHealthAuditApi';
import type {
  OperationsReportResponse,
  PagedAuditLogsResponse,
} from '../../types/wallHealthAudit';
import { formatIstDateTime } from '../../utils/dateTime';
import { PageTransition } from '../../components/motion/PageTransition';
import { StaggerContainer } from '../../components/motion/StaggerContainer';
import { StaggerItem } from '../../components/motion/StaggerItem';
import { CommandButton } from '../../components/ui/CommandButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { GlassCard } from '../../components/ui/GlassCard';
import { MetricCard } from '../../components/ui/MetricCard';
import { SkeletonCard } from '../../components/ui/SkeletonCard';

function formatJsonDetails(rawJson: string): string {
  try {
    return JSON.stringify(JSON.parse(rawJson), null, 2);
  } catch {
    return rawJson;
  }
}

const filterClass =
  'w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15';

export function ReportsAuditPage() {
  const [siteFilter, setSiteFilter] = useState('');
  const [report, setReport] = useState<OperationsReportResponse | null>(null);
  const [logs, setLogs] = useState<PagedAuditLogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Audit filter & pagination state
  const [actionFilter, setActionFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [fromLocal, setFromLocal] = useState('');
  const [toLocal, setToLocal] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const fromUtc = fromLocal ? new Date(fromLocal).toISOString() : undefined;
      const toUtc = toLocal ? new Date(toLocal).toISOString() : undefined;

      const [reportRes, logsRes] = await Promise.all([
        getOperationsReport(siteFilter || undefined),
        getAuditLogs({
          action: actionFilter || undefined,
          resourceType: resourceFilter || undefined,
          search: searchTerm || undefined,
          fromUtc,
          toUtc,
          page,
          pageSize,
        }),
      ]);
      setReport(reportRes);
      setLogs(logsRes);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load Operational Reports and Audit Trail.'));
    } finally {
      setLoading(false);
    }
  }, [siteFilter, actionFilter, resourceFilter, searchTerm, fromLocal, toLocal, page, pageSize]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    setPage(1);
  }, [actionFilter, resourceFilter, searchTerm, fromLocal, toLocal, pageSize]);

  const kpis = report?.kpis;

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#005B9F]">
            Compliance, SLA &amp; Governance
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0D243C]">
            Operational Reports &amp; Audit Trail
          </h2>
          <p className="mt-1 text-sm text-[#627D98]">
            Live PostgreSQL operational metrics alongside the immutable operator action audit log.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0D243C] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
          >
            <option value="">All Permitted Sites</option>
            {(report?.sites ?? []).map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}
              </option>
            ))}
          </select>

          <CommandButton
            variant="primary"
            size="md"
            icon={RefreshCw}
            loading={loading}
            onClick={() => void loadAll()}
          >
            Refresh Reports
          </CommandButton>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Live Operational KPIs Strip */}
      {loading && !kpis ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : kpis ? (
        <StaggerContainer className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <StaggerItem>
            <MetricCard
              label="Shift Coverage %"
              value={Math.round(kpis.shiftCoveragePercent)}
              icon={ShieldCheck}
              subtitle={`${kpis.shiftCoveragePercent.toFixed(1)}% (${kpis.coveredDuties}/${kpis.totalDutiesInScope} duties)`}
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Handover Accept %"
              value={Math.round(kpis.handoverAcceptancePercent)}
              icon={CheckCircle2}
              accent="cyan"
              subtitle={`${kpis.handoverAcceptancePercent.toFixed(1)}% (${kpis.acceptedHandovers}/${kpis.totalDutiesInScope})`}
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Avg Ack (min)"
              value={kpis.avgAckMinutes !== null ? Math.round(kpis.avgAckMinutes) : null}
              icon={Timer}
              subtitle={
                kpis.avgAckMinutes !== null
                  ? `${kpis.avgAckMinutes.toFixed(1)} min mean`
                  : 'No acks yet'
              }
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Avg Resolve (min)"
              value={
                kpis.avgResolutionMinutes !== null ? Math.round(kpis.avgResolutionMinutes) : null
              }
              icon={Clock3}
              accent="cyan"
              subtitle={
                kpis.avgResolutionMinutes !== null
                  ? `${kpis.avgResolutionMinutes.toFixed(1)} min mean`
                  : 'No resolved cases yet'
              }
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Source Uptime %"
              value={Math.round(kpis.sourceUptimePercent)}
              icon={CheckCircle2}
              subtitle={`${kpis.sourceUptimePercent.toFixed(1)}% (${kpis.onlineSources}/${kpis.totalSources} online)`}
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Overdue Incidents"
              value={kpis.overdueIncidents}
              icon={Siren}
              highlightAlert
              subtitle={`${kpis.openIncidents} open • ${kpis.staleSources} stale sources`}
            />
          </StaggerItem>
        </StaggerContainer>
      ) : null}

      {/* Audit Log Filters */}
      <GlassCard className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#9A6D22]" />
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D243C]">
              Audit Log Viewer
            </h3>
          </div>
          {logs && (
            <span className="font-mono-telemetry text-[11px] text-[#627D98]">
              {logs.totalCount} total events &bull; Page {logs.page} of {logs.totalPages}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
              Action
            </label>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className={filterClass}
            >
              <option value="">All Actions</option>
              {(logs?.filters.actions ?? []).map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
              Resource Type
            </label>
            <select
              value={resourceFilter}
              onChange={(e) => setResourceFilter(e.target.value)}
              className={filterClass}
            >
              <option value="">All Resource Types</option>
              {(logs?.filters.resourceTypes ?? []).map((rt) => (
                <option key={rt} value={rt}>
                  {rt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
              Search Actor / Resource / JSON
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#627D98]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="email, ID, action..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2 pr-3 pl-8 text-xs text-[#0D243C] placeholder:text-[#94A3B8] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
              From (Local / IST)
            </label>
            <input
              type="datetime-local"
              value={fromLocal}
              onChange={(e) => setFromLocal(e.target.value)}
              className={filterClass}
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
              To (Local / IST)
            </label>
            <input
              type="datetime-local"
              value={toLocal}
              onChange={(e) => setToLocal(e.target.value)}
              className={filterClass}
            />
          </div>
        </div>
      </GlassCard>

      {/* Audit Log Table */}
      {loading && !logs ? (
        <SkeletonCard variant="panel" />
      ) : !logs || logs.items.length === 0 ? (
        <EmptyState
          title="No audit events match your filters"
          description="Adjust the action, resource type, or date range filters to inspect historical entries."
          icon={FileText}
        />
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#D8E4F0] bg-[#F1F5F9] text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
                  <th className="px-4 py-3">Timestamp (IST)</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {logs.items.map((entry) => {
                  const isExpanded = expandedRowId === entry.id;
                  return (
                    <tr key={entry.id} className="align-top hover:bg-[#F8FAFC]">
                      <td className="whitespace-nowrap px-4 py-3 font-mono-telemetry text-[#334E68]">
                        {formatIstDateTime(entry.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0D243C]">
                          {entry.actorName ?? 'System'}
                        </p>
                        {entry.actorEmail && (
                          <p className="font-mono-telemetry text-[10px] text-[#627D98]">
                            {entry.actorEmail}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono-telemetry rounded-md border border-[#C59648]/40 bg-[#FDF7E8] px-2 py-0.5 text-[11px] font-semibold text-[#8B5E1A]">
                          {entry.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono-telemetry text-[#334E68]">
                        <span className="font-semibold text-[#005B9F]">{entry.resourceType}</span>
                        <span className="text-[#94A3B8]"> / </span>
                        <span className="break-all text-[#334E68]">{entry.resourceId}</span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedRowId(isExpanded ? null : entry.id)
                          }
                          className="cursor-pointer rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#005B9F] transition hover:border-[#005B9F] hover:bg-[#EBF3FB]"
                        >
                          {isExpanded ? 'Hide JSON' : 'Inspect JSON'}
                        </button>
                        {isExpanded && (
                          <pre className="mt-2 max-w-md overflow-x-auto rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3 text-left font-mono-telemetry text-[10px] text-[#0D243C]">
                            {formatJsonDetails(entry.detailsJson)}
                          </pre>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3 text-xs">
            <div className="flex items-center gap-2 text-[#627D98]">
              <span>Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-xs text-[#0D243C] outline-none"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <CommandButton
                variant="secondary"
                size="sm"
                icon={ChevronLeft}
                disabled={logs.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </CommandButton>
              <span className="font-mono-telemetry font-medium text-[#334E68]">
                Page {logs.page} / {logs.totalPages}
              </span>
              <CommandButton
                variant="secondary"
                size="sm"
                icon={ChevronRight}
                disabled={logs.page >= logs.totalPages}
                onClick={() => setPage((p) => Math.min(logs.totalPages, p + 1))}
              >
                Next
              </CommandButton>
            </div>
          </div>
        </GlassCard>
      )}
    </PageTransition>
  );
}
