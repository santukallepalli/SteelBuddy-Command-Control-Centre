import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock3,
  Mail,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Siren,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { extractApiErrorMessage } from '../../api/client';
import { createIncident } from '../../api/incidentsApi';
import { getDashboards, runDashboardRefreshCheck } from '../../api/operationsApi';
import { useAuth } from '../../context/AuthContext';
import type { AssetStatus } from '../../types/admin';
import type { DashboardReport, DashboardsCatalogueResponse } from '../../types/operations';
import type { IncidentSeverity } from '../../types/shifts';
import { formatIstDateTime } from '../../utils/dateTime';
import { PageTransition } from '../../components/motion/PageTransition';
import { StaggerContainer } from '../../components/motion/StaggerContainer';
import { StaggerItem } from '../../components/motion/StaggerItem';
import { CommandButton } from '../../components/ui/CommandButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { GlassCard } from '../../components/ui/GlassCard';
import { MetricCard } from '../../components/ui/MetricCard';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { SkeletonCard } from '../../components/ui/SkeletonCard';
import { StatusBadge, type StatusState } from '../../components/ui/StatusBadge';

const assetStatuses: AssetStatus[] = ['Online', 'Degraded', 'Offline', 'Maintenance'];
const refreshOperateRoles = [
  'PlatformAdmin',
  'ShiftSupervisor',
  'DashboardEngineer',
  'IntegrationSupport',
];
const incidentRaiseRoles = [
  'PlatformAdmin',
  'ShiftSupervisor',
  'CctvEngineer',
  'FleetEngineer',
  'DashboardEngineer',
  'IntegrationSupport',
];

function mapStatusBadge(status: AssetStatus): { state: StatusState; text?: string } {
  if (status === 'Maintenance') {
    return { state: 'Warning', text: 'Maintenance' };
  }
  return { state: status };
}

export function DashboardsPage() {
  const { hasRole } = useAuth();
  const canVerifyRefresh = refreshOperateRoles.some((r) => hasRole(r));
  const canRaiseIncident = incidentRaiseRoles.some((r) => hasRole(r));

  const [data, setData] = useState<DashboardsCatalogueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; incidentLink?: boolean } | null>(null);

  // Filters
  const [siteFilter, setSiteFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Verify refresh modal
  const [verifyTarget, setVerifyTarget] = useState<DashboardReport | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<AssetStatus | ''>('Online');
  const [verifyNote, setVerifyNote] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  // Raise stale incident modal
  const [incidentTarget, setIncidentTarget] = useState<DashboardReport | null>(null);
  const [incidentTitle, setIncidentTitle] = useState('');
  const [incidentSeverity, setIncidentSeverity] = useState<IncidentSeverity>('High');
  const [incidentNextAction, setIncidentNextAction] = useState('');
  const [incidentError, setIncidentError] = useState<string | null>(null);
  const [creatingIncident, setCreatingIncident] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getDashboards({
        siteId: siteFilter || undefined,
        search: searchTerm,
      });
      setData(response);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load Application Dashboards catalogue.'));
    } finally {
      setLoading(false);
    }
  }, [siteFilter, searchTerm]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const openVerifyModal = (report: DashboardReport) => {
    setVerifyTarget(report);
    setVerifyStatus('Online');
    setVerifyNote('');
    setVerifyError(null);
  };

  const handleConfirmRefreshCheck = async (e: FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) {
      return;
    }
    setVerifying(true);
    setVerifyError(null);
    try {
      const updated = await runDashboardRefreshCheck(verifyTarget.id, {
        status: verifyStatus || null,
        note: verifyNote.trim() || null,
      });
      setVerifyTarget(null);
      setFeedback({
        text: `Refresh verified for '${updated.name}' (${updated.sourceIdentifier}) • Status: ${updated.status}.`,
      });
      await loadReports();
    } catch (err) {
      setVerifyError(extractApiErrorMessage(err, 'Failed to verify dashboard refresh.'));
    } finally {
      setVerifying(false);
    }
  };

  const openFlagIncidentModal = (report: DashboardReport) => {
    setIncidentTarget(report);
    setIncidentTitle(
      `Stale Data Alert: ${report.name} (${report.sourceIdentifier})`
    );
    setIncidentSeverity(report.status === 'Offline' ? 'Critical' : 'High');
    setIncidentNextAction(
      `Verify BI sync connector and notify ${report.ownerName} (${report.supportContact}).`
    );
    setIncidentError(null);
  };

  const handleConfirmRaiseIncident = async (e: FormEvent) => {
    e.preventDefault();
    if (!incidentTarget) {
      return;
    }
    if (!incidentTitle.trim()) {
      setIncidentError('Incident title is required.');
      return;
    }

    setCreatingIncident(true);
    setIncidentError(null);
    try {
      const detail = await createIncident({
        siteId: incidentTarget.siteId,
        assetId: incidentTarget.id,
        title: incidentTitle.trim(),
        severity: incidentSeverity,
        nextAction: incidentNextAction.trim() || null,
        ackDueAt: null,
      });
      setIncidentTarget(null);
      setFeedback({
        text: `Incident raised for '${incidentTarget.name}' (${detail.incident.severity}) and routed to ${
          detail.incident.assignedUserName ?? 'on-duty operator'
        }.`,
        incidentLink: true,
      });
    } catch (err) {
      setIncidentError(extractApiErrorMessage(err, 'Failed to create stale source incident.'));
    } finally {
      setCreatingIncident(false);
    }
  };

  const reports = data?.reports ?? [];

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#005B9F]">
            Business Intelligence &amp; Weighbridge Reports
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0D243C]">
            Application Dashboards Catalogue
          </h2>
          <p className="mt-1 text-sm text-[#627D98]">
            Site-scoped operational BI reports with ownership, freshness age, and one-click stale incident escalation.
          </p>
        </div>

        <CommandButton
          variant="primary"
          size="md"
          icon={RefreshCw}
          loading={loading}
          onClick={() => void loadReports()}
        >
          Refresh Catalogue
        </CommandButton>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {feedback && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{feedback.text}</span>
          </div>
          <div className="flex items-center gap-3">
            {feedback.incidentLink && (
              <Link
                to="/incidents"
                className="font-semibold text-[#005B9F] underline-offset-2 hover:underline"
              >
                Open Alerts &amp; Incidents &rarr;
              </Link>
            )}
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-900"
            >
              Dismiss
            </button>
          </div>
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
              label="Catalogued Reports"
              value={data.summary.totalReports}
              icon={BarChart3}
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Online Feeds"
              value={data.summary.onlineReports}
              icon={ShieldCheck}
              accent="cyan"
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Degraded / Offline"
              value={data.summary.degradedOrOfflineReports}
              icon={ShieldAlert}
              highlightAlert
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Stale Sources"
              value={data.summary.staleReports}
              icon={Clock3}
              highlightAlert
              subtitle={`Threshold > ${data.staleThresholdMinutes}m`}
            />
          </StaggerItem>
        </StaggerContainer>
      ) : null}

      {/* Filter Bar */}
      <GlassCard className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              Search Report / Source ID / Owner
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#627D98]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Weighbridge, RPT-VIZAG, Arjun..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2 pr-3 pl-8 text-xs text-[#0D243C] placeholder:text-[#94A3B8] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
              />
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Report Cards */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SkeletonCard variant="panel" />
        </div>
      ) : reports.length === 0 ? (
        <EmptyState
          title="No application dashboards match your filters"
          description="Try clearing the site or search filter to inspect all permitted BI feeds."
          icon={BarChart3}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {reports.map((report) => {
            const badge = mapStatusBadge(report.status);
            return (
              <GlassCard
                key={report.id}
                interactive
                accent={report.isStale || report.status !== 'Online' ? 'gold' : 'cyan'}
                className="flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-telemetry rounded border border-[#005B9F]/25 bg-[#EBF3FB] px-2 py-0.5 text-[11px] font-semibold text-[#005B9F]">
                          {report.sourceIdentifier}
                        </span>
                        {report.isStale && <StatusBadge state="Stale" text="Stale Data" />}
                      </div>
                      <h3 className="mt-2 text-base font-bold text-[#0D243C]">{report.name}</h3>
                      <p className="mt-0.5 text-xs text-[#627D98]">{report.siteName}</p>
                    </div>
                    <StatusBadge state={badge.state} text={badge.text} />
                  </div>

                  <div className="mt-4 grid gap-3 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
                    <div className="flex items-start gap-2">
                      <UserCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9A6D22]" />
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                          Report Owner
                        </span>
                        <span className="font-medium text-[#0D243C]">{report.ownerName}</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#005B9F]" />
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                          Support Contact
                        </span>
                        <span className="font-mono-telemetry text-[#334E68]">
                          {report.supportContact}
                        </span>
                      </div>
                    </div>

                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                        Last Valid Data (IST)
                      </span>
                      <span className="mt-0.5 block font-mono-telemetry font-medium text-[#0D243C]">
                        {formatIstDateTime(report.lastValidDataAt)}
                      </span>
                      {report.dataAgeMinutes !== null && (
                        <span
                          className={`font-mono-telemetry text-[10px] font-semibold ${
                            report.isStale ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          Age: {Math.round(report.dataAgeMinutes)}m (limit {data?.staleThresholdMinutes ?? 15}m)
                        </span>
                      )}
                    </div>

                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                        Connector Heartbeat (IST)
                      </span>
                      <span className="mt-0.5 block font-mono-telemetry text-[#334E68]">
                        {formatIstDateTime(report.lastHeartbeat)}
                      </span>
                    </div>
                  </div>
                </div>

                {(canVerifyRefresh || canRaiseIncident) && (
                  <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#D8E4F0] pt-3">
                    {canVerifyRefresh && (
                      <CommandButton
                        variant="secondary"
                        size="sm"
                        icon={ShieldCheck}
                        onClick={() => openVerifyModal(report)}
                      >
                        Verify / Mark Refreshed
                      </CommandButton>
                    )}
                    {canRaiseIncident && (
                      <CommandButton
                        variant="primary"
                        size="sm"
                        icon={Siren}
                        onClick={() => openFlagIncidentModal(report)}
                      >
                        Flag Stale Source
                      </CommandButton>
                    )}
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* Verify Refresh Modal */}
      <ModalDialog
        open={verifyTarget !== null}
        onClose={() => setVerifyTarget(null)}
        title="Verify Report Refresh"
        subtitle={
          verifyTarget ? `${verifyTarget.name} (${verifyTarget.sourceIdentifier})` : undefined
        }
      >
        {verifyTarget && (
          <form onSubmit={handleConfirmRefreshCheck} className="space-y-4">
            {verifyError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {verifyError}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                Updated Asset Status
              </label>
              <select
                value={verifyStatus}
                onChange={(e) => setVerifyStatus(e.target.value as AssetStatus | '')}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
              >
                <option value="">Keep Current ({verifyTarget.status})</option>
                {assetStatuses.map((s) => (
                  <option key={s} value={s}>
                    Set {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                Verification Note (optional)
              </label>
              <input
                type="text"
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="Confirmed ERP batch sync & weighbridge totals up to date"
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] placeholder:text-[#94A3B8] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <CommandButton variant="ghost" size="sm" onClick={() => setVerifyTarget(null)}>
                Cancel
              </CommandButton>
              <CommandButton
                type="submit"
                variant="primary"
                size="sm"
                icon={ShieldCheck}
                loading={verifying}
              >
                Confirm Refresh Check
              </CommandButton>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Flag Stale Source -> Raise Real Incident Modal */}
      <ModalDialog
        open={incidentTarget !== null}
        onClose={() => setIncidentTarget(null)}
        title="Flag Stale Report & Raise Incident"
        subtitle={
          incidentTarget
            ? `${incidentTarget.name} • ${incidentTarget.siteName}`
            : undefined
        }
      >
        {incidentTarget && (
          <form onSubmit={handleConfirmRaiseIncident} className="space-y-4">
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                This creates a live incident record in PostgreSQL via{' '}
                <span className="font-mono-telemetry font-semibold">POST /api/v1/incidents</span> and auto-routes to the on-duty owner.
              </span>
            </div>

            {incidentError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {incidentError}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                Incident Title
              </label>
              <input
                type="text"
                required
                value={incidentTitle}
                onChange={(e) => setIncidentTitle(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">Severity</label>
              <select
                value={incidentSeverity}
                onChange={(e) => setIncidentSeverity(e.target.value as IncidentSeverity)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
              >
                <option value="Critical">Critical (15m SLA)</option>
                <option value="High">High (30m SLA)</option>
                <option value="Medium">Medium (60m SLA)</option>
                <option value="Low">Low (240m SLA)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                Next Recommended Action
              </label>
              <textarea
                rows={2}
                value={incidentNextAction}
                onChange={(e) => setIncidentNextAction(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <CommandButton variant="ghost" size="sm" onClick={() => setIncidentTarget(null)}>
                Cancel
              </CommandButton>
              <CommandButton
                type="submit"
                variant="primary"
                size="sm"
                icon={Siren}
                loading={creatingIncident}
              >
                Raise Incident
              </CommandButton>
            </div>
          </form>
        )}
      </ModalDialog>
    </PageTransition>
  );
}
