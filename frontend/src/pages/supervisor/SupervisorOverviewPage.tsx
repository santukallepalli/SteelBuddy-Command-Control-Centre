import { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Radio,
  RefreshCw,
  ShieldCheck,
  Siren,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getSites } from '../../api/adminApi';
import { extractApiErrorMessage } from '../../api/client';
import { escalateIncident, getSupervisorOverview } from '../../api/incidentsApi';
import { getShifts } from '../../api/shiftsApi';
import type { SiteRecord } from '../../types/admin';
import type { SupervisorOverview } from '../../types/incidents';
import type { HandoverStatus, ShiftSummary } from '../../types/shifts';
import { formatIstDateTime } from '../../utils/dateTime';
import { PageTransition } from '../../components/motion/PageTransition';
import { StaggerContainer } from '../../components/motion/StaggerContainer';
import { StaggerItem } from '../../components/motion/StaggerItem';
import { IncidentDetailModal } from '../../components/incidents/IncidentDetailModal';
import { CommandButton } from '../../components/ui/CommandButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { GlassCard } from '../../components/ui/GlassCard';
import { MetricCard } from '../../components/ui/MetricCard';
import { SkeletonCard } from '../../components/ui/SkeletonCard';
import { StatusBadge, type StatusState } from '../../components/ui/StatusBadge';

function mapHandoverBadge(status: HandoverStatus): StatusState {
  switch (status) {
    case 'Accepted':
      return 'Online';
    case 'Pending':
      return 'Warning';
    case 'Escalated':
      return 'High';
    case 'Rejected':
      return 'Offline';
  }
}

export function SupervisorOverviewPage() {
  const [sites, setSites] = useState<SiteRecord[]>([]);
  const [shifts, setShifts] = useState<ShiftSummary[]>([]);
  const [siteFilter, setSiteFilter] = useState('');
  const [shiftFilter, setShiftFilter] = useState('');

  const [overview, setOverview] = useState<SupervisorOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [escalatingId, setEscalatingId] = useState<string | null>(null);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [fetchedSites, fetchedShifts, fetchedOverview] = await Promise.all([
        getSites(),
        getShifts({ siteId: siteFilter || undefined }),
        getSupervisorOverview({
          siteId: siteFilter || undefined,
          shiftId: shiftFilter || undefined,
        }),
      ]);
      setSites(fetchedSites);
      setShifts(fetchedShifts);
      setOverview(fetchedOverview);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load Supervisor Control Panel.'));
    } finally {
      setLoading(false);
    }
  }, [siteFilter, shiftFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleQuickEscalate = async (incidentId: string) => {
    setEscalatingId(incidentId);
    setFeedback(null);
    setError(null);
    try {
      await escalateIncident(incidentId, 'Quick escalation from Supervisor Overview');
      setFeedback('Incident escalated to backup / supervisor.');
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to escalate incident.'));
    } finally {
      setEscalatingId(null);
    }
  };

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#005B9F]">
            Shift Command &bull; Live Operational Summary
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0D243C]">
            Supervisor Control Panel
          </h2>
          <p className="mt-1 text-sm text-[#627D98]">
            Real-time duty coverage, critical alerts awaiting acknowledgement, SLA overdues, and stale sources.
          </p>
        </div>

        <CommandButton
          variant="primary"
          size="md"
          icon={RefreshCw}
          loading={loading}
          onClick={() => void loadData()}
        >
          Refresh Overview
        </CommandButton>
      </div>

      {error && (
        <GlassCard accent="critical" className="p-4">
          <div className="flex items-center gap-3 text-xs text-rose-800">
            <AlertOctagon className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        </GlassCard>
      )}

      {feedback && (
        <GlassCard className="border-emerald-300 bg-emerald-50 p-4">
          <div className="flex items-center gap-3 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{feedback}</span>
          </div>
        </GlassCard>
      )}

      {/* Site & Shift Filter Bar */}
      <GlassCard className="p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
              Filter by Site
            </label>
            <select
              value={siteFilter}
              onChange={(e) => {
                setSiteFilter(e.target.value);
                setShiftFilter('');
              }}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
            >
              <option value="">All Sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.siteType})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
              Filter by Shift
            </label>
            <select
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
            >
              <option value="">All Active / Upcoming Shifts</option>
              {shifts.map((sh) => (
                <option key={sh.id} value={sh.id}>
                  {sh.name} — {sh.siteName} ({sh.status})
                </option>
              ))}
            </select>
          </div>
        </div>
      </GlassCard>

      {loading && !overview ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <SkeletonCard key={i} variant="metric" />
            ))}
          </div>
          <SkeletonCard variant="panel" />
        </div>
      ) : (
        overview && (
          <>
            {/* Top KPI Row */}
            <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <StaggerItem>
                <MetricCard
                  label="Active Duties"
                  value={overview.kpis.activeDuties}
                  icon={ShieldCheck}
                  accent="gold"
                  subtitle="In selected shift scope"
                />
              </StaggerItem>
              <StaggerItem>
                <MetricCard
                  label="Uncovered Duties"
                  value={overview.kpis.uncoveredDuties}
                  icon={AlertTriangle}
                  highlightAlert
                  subtitle="Missing or inactive primary"
                />
              </StaggerItem>
              <StaggerItem>
                <MetricCard
                  label="Critical Awaiting Ack"
                  value={overview.kpis.criticalAwaitingAck}
                  icon={Siren}
                  highlightAlert
                  subtitle="Open unacknowledged"
                />
              </StaggerItem>
              <StaggerItem>
                <MetricCard
                  label="Overdue Cases"
                  value={overview.kpis.overdueCases}
                  icon={Clock3}
                  highlightAlert
                  subtitle="Exceeded ack deadline"
                />
              </StaggerItem>
              <StaggerItem>
                <MetricCard
                  label="Unhealthy / Stale"
                  value={overview.kpis.unhealthyOrStaleSources}
                  icon={Radio}
                  highlightAlert
                  subtitle={`Offline or > ${overview.staleThresholdMinutes}m stale`}
                />
              </StaggerItem>
            </StaggerContainer>

            {/* Panel 1: Critical & Overdue Alerts Queue */}
            <GlassCard accent="critical" className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-200 pb-3">
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-rose-800">
                  <Siren className="h-4 w-4 text-rose-600" />
                  Critical &amp; Overdue Alerts Queue ({overview.criticalAndOverdueAlerts.length})
                </h3>
                <Link
                  to="/incidents"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#005B9F] hover:underline"
                >
                  Open Full Incidents Feed <ExternalLink className="h-3 w-3" />
                </Link>
              </div>

              {overview.criticalAndOverdueAlerts.length === 0 ? (
                <p className="mt-4 text-xs text-[#627D98]">
                  No critical or overdue alerts currently open.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {overview.criticalAndOverdueAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-white p-4 shadow-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge state={alert.severity} />
                          <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium text-[#334E68]">
                            {alert.status}
                          </span>
                          {alert.isOverdueAck && (
                            <span className="rounded border border-rose-300 bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                              Ack Overdue
                            </span>
                          )}
                          <span className="text-xs text-[#627D98]">{alert.siteName}</span>
                        </div>
                        <p className="text-sm font-bold text-[#0D243C]">{alert.title}</p>
                        <p className="text-xs text-[#627D98]">
                          Owner:{' '}
                          <span className="font-medium text-[#0D243C]">
                            {alert.assignedUserName ?? 'Unassigned'}
                          </span>
                          {alert.assetName && (
                            <>
                              {' '}&bull; Asset:{' '}
                              <span className="font-medium text-[#005B9F]">{alert.assetName}</span>
                            </>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <CommandButton
                          variant="secondary"
                          size="sm"
                          icon={ArrowUpRight}
                          loading={escalatingId === alert.id}
                          onClick={() => void handleQuickEscalate(alert.id)}
                        >
                          Escalate
                        </CommandButton>
                        <CommandButton
                          variant="primary"
                          size="sm"
                          onClick={() => setSelectedIncidentId(alert.id)}
                        >
                          Open Case
                        </CommandButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>

            {/* Panel 2 & 3 Grid */}
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Panel 2: Shift Coverage & Handover Status */}
              <GlassCard accent="gold" className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8E4F0] pb-3">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6D22]">
                    Shift Coverage &amp; Handover ({overview.coverageSummary.length})
                  </h3>
                  <Link
                    to="/shifts"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#005B9F] hover:underline"
                  >
                    Manage Roster <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                {overview.coverageSummary.length === 0 ? (
                  <div className="mt-4">
                    <EmptyState
                      title="No shift duties in scope."
                      description="Select another shift filter or assign duties under Shifts & Roster."
                    />
                  </div>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {overview.coverageSummary.map((cov) => (
                      <div
                        key={cov.dutyId}
                        className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="rounded border border-[#C59648]/35 bg-[#FDF7E8] px-2 py-0.5 text-[11px] font-semibold text-[#8B5E1A]">
                              {cov.dutyType}
                            </span>{' '}
                            <span className="font-semibold text-[#0D243C]">
                              {cov.assetGroupName}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <StatusBadge
                              state={mapHandoverBadge(cov.handoverStatus)}
                              showPulse={false}
                              text={cov.handoverStatus}
                            />
                            {cov.isUncovered && (
                              <StatusBadge state="Critical" showPulse={false} text="Uncovered" />
                            )}
                          </div>
                        </div>
                        <p className="mt-2 text-[#627D98]">
                          Primary:{' '}
                          <span className="font-medium text-[#0D243C]">{cov.primaryUserName}</span>
                          {' '}&bull; Backup:{' '}
                          <span className="font-medium text-[#334E68]">
                            {cov.backupUserName ?? 'Unassigned'}
                          </span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#627D98]">
                          {cov.shiftName} ({cov.siteName})
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>

              {/* Panel 3: Unhealthy / Stale Data Sources */}
              <GlassCard accent="cyan" className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8E4F0] pb-3">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#005B9F]">
                    Unhealthy / Stale Sources ({overview.unhealthySources.length})
                  </h3>
                  <span className="font-mono-telemetry text-[11px] text-[#627D98]">
                    Threshold &gt; {overview.staleThresholdMinutes}m
                  </span>
                </div>

                {overview.unhealthySources.length === 0 ? (
                  <p className="mt-4 text-xs text-[#627D98]">
                    All active data sources are Online and reporting within threshold.
                  </p>
                ) : (
                  <div className="mt-4 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                    {overview.unhealthySources.map((src) => (
                      <div
                        key={src.assetId}
                        className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[#0D243C]">{src.name}</p>
                            <p className="font-mono-telemetry text-[11px] font-medium text-[#005B9F]">
                              {src.sourceIdentifier} &bull; {src.siteName}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <StatusBadge
                              state={src.status === 'Maintenance' ? 'Warning' : src.status}
                              text={src.status}
                            />
                            {src.isStale && (
                              <StatusBadge
                                state="Stale"
                                showPulse={false}
                                text={
                                  src.minutesSinceValidData !== null
                                    ? `Stale (${Math.round(src.minutesSinceValidData)}m)`
                                    : 'Stale'
                                }
                              />
                            )}
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#627D98]">
                          <span>
                            Owner: {src.ownerName} ({src.supportContact})
                          </span>
                          <span className="font-mono-telemetry">
                            Last Valid: {formatIstDateTime(src.lastValidDataAt)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>
            </div>
          </>
        )
      )}

      <IncidentDetailModal
        incidentId={selectedIncidentId}
        onClose={() => setSelectedIncidentId(null)}
        onUpdated={() => void loadData()}
      />
    </PageTransition>
  );
}
