import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertOctagon,
  Clock3,
  Plus,
  RefreshCw,
  Siren,
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import {
  createIncident,
  getIncidentContext,
  getIncidents,
} from '../../api/incidentsApi';
import { useAuth } from '../../context/AuthContext';
import type { IncidentFormContext, IncidentItem } from '../../types/incidents';
import type { IncidentSeverity, IncidentStatus } from '../../types/shifts';
import { formatIstDateTime } from '../../utils/dateTime';
import { PageTransition } from '../../components/motion/PageTransition';
import { IncidentDetailModal } from '../../components/incidents/IncidentDetailModal';
import { CommandButton } from '../../components/ui/CommandButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { GlassCard } from '../../components/ui/GlassCard';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { SkeletonCard } from '../../components/ui/SkeletonCard';
import { StatusBadge } from '../../components/ui/StatusBadge';

const severities: IncidentSeverity[] = ['Critical', 'High', 'Medium', 'Low'];
const statuses: IncidentStatus[] = ['Open', 'Acknowledged', 'Investigating', 'Resolved', 'Closed'];

const mutatingRoles = [
  'PlatformAdmin',
  'ShiftSupervisor',
  'CctvEngineer',
  'FleetEngineer',
  'DashboardEngineer',
  'IntegrationSupport',
];

const inputClass =
  'w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15';

export function IncidentsPage() {
  const { hasRole } = useAuth();
  const canMutate = mutatingRoles.some((r) => hasRole(r));

  const [context, setContext] = useState<IncidentFormContext>({ sites: [], assets: [] });
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [siteFilter, setSiteFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState<IncidentSeverity | ''>('');
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | ''>('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  // Detail modal
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);

  // Raise Incident modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createSiteId, setCreateSiteId] = useState('');
  const [createAssetId, setCreateAssetId] = useState('');
  const [createTitle, setCreateTitle] = useState('');
  const [createSeverity, setCreateSeverity] = useState<IncidentSeverity>('High');
  const [createNextAction, setCreateNextAction] = useState('');
  const [createAckDueAt, setCreateAckDueAt] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ctx, list] = await Promise.all([
        getIncidentContext(),
        getIncidents({
          siteId: siteFilter || undefined,
          severity: severityFilter,
          status: statusFilter,
          overdueOnly,
        }),
      ]);
      setContext(ctx);
      setIncidents(list);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load incidents feed.'));
    } finally {
      setLoading(false);
    }
  }, [siteFilter, severityFilter, statusFilter, overdueOnly]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateModal = () => {
    const defaultSite = siteFilter || context.sites[0]?.id || '';
    setCreateSiteId(defaultSite);
    setCreateAssetId('');
    setCreateTitle('');
    setCreateSeverity('High');
    setCreateNextAction('');
    setCreateAckDueAt('');
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!createSiteId || !createTitle.trim()) {
      setCreateError('Site and incident title are required.');
      return;
    }

    setCreating(true);
    try {
      const created = await createIncident({
        siteId: createSiteId,
        assetId: createAssetId || null,
        title: createTitle.trim(),
        severity: createSeverity,
        nextAction: createNextAction.trim() || null,
        ackDueAt: createAckDueAt ? new Date(createAckDueAt).toISOString() : null,
      });
      setCreateOpen(false);
      await loadData();
      setSelectedIncidentId(created.incident.id);
    } catch (err) {
      setCreateError(extractApiErrorMessage(err, 'Unable to raise incident.'));
    } finally {
      setCreating(false);
    }
  };

  const siteAssets = context.assets.filter((a) => a.siteId === createSiteId);

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#005B9F]">
            Exception Lifecycle &bull; SLA Tracking
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0D243C]">
            Alerts &amp; Incidents
          </h2>
          <p className="mt-1 text-sm text-[#627D98]">
            Track live operational alerts, acknowledge SLA timers, escalate overdue issues, and audit case resolution.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <CommandButton
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            loading={loading}
            onClick={() => void loadData()}
          >
            Refresh
          </CommandButton>
          {canMutate && (
            <CommandButton variant="primary" size="md" icon={Plus} onClick={openCreateModal}>
              Raise Incident
            </CommandButton>
          )}
        </div>
      </div>

      {error && (
        <GlassCard accent="critical" className="p-4">
          <div className="flex items-center gap-3 text-xs text-rose-800">
            <AlertOctagon className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        </GlassCard>
      )}

      {/* Filter Bar */}
      <GlassCard className="p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
          >
            <option value="">All Accessible Sites</option>
            {context.sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as IncidentSeverity | '')}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
          >
            <option value="">All Severities</option>
            {severities.map((sev) => (
              <option key={sev} value={sev}>
                {sev}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as IncidentStatus | '')}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
          >
            <option value="">All Statuses</option>
            {statuses.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#334E68]">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
              className="h-4 w-4 accent-[#005B9F]"
            />
            <span>Overdue Acks Only</span>
          </label>
        </div>
      </GlassCard>

      {loading ? (
        <SkeletonCard variant="panel" />
      ) : incidents.length === 0 ? (
        <EmptyState
          icon={Siren}
          title="No incidents match the selected filters."
          description="Clear filters or raise a new operational incident if an exception occurs."
        />
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#D8E4F0] bg-[#F1F5F9] text-[11px] font-semibold uppercase tracking-[0.14em] text-[#627D98]">
                  <th className="px-5 py-3.5">Severity &amp; Status</th>
                  <th className="px-5 py-3.5">Incident &amp; Asset</th>
                  <th className="px-5 py-3.5">Owner</th>
                  <th className="px-5 py-3.5">SLA / Raised (IST)</th>
                  <th className="px-5 py-3.5 text-right">Case</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {incidents.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedIncidentId(item.id)}
                    className="cursor-pointer transition hover:bg-[#F8FAFC]"
                  >
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge state={item.severity} />
                        <span className="rounded-md border border-[#D8E4F0] bg-[#F8FAFC] px-2 py-0.5 text-xs font-medium text-[#334E68]">
                          {item.status}
                        </span>
                        {item.isOverdueAck && (
                          <span className="rounded-md border border-rose-300 bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                            Overdue
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#0D243C]">{item.title}</p>
                      <p className="mt-0.5 text-xs text-[#627D98]">
                        {item.siteName}
                        {item.assetName && (
                          <span className="font-medium text-[#005B9F]">
                            {' '}
                            &bull; {item.assetName}
                          </span>
                        )}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-xs text-[#334E68]">
                      {item.assignedUserName ?? <span className="text-[#627D98]">Unassigned</span>}
                    </td>
                    <td className="font-mono-telemetry px-5 py-4 text-xs text-[#334E68]">
                      <p>{formatIstDateTime(item.createdAt)}</p>
                      {item.ackDueAt && (
                        <p
                          className={`mt-0.5 flex items-center gap-1 text-[11px] ${
                            item.isOverdueAck ? 'font-semibold text-rose-700' : 'text-[#627D98]'
                          }`}
                        >
                          <Clock3 className="h-3 w-3" />
                          Due: {formatIstDateTime(item.ackDueAt)}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <CommandButton
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedIncidentId(item.id)}
                      >
                        Inspect Case
                      </CommandButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {/* Raise Incident Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Raise Operational Incident"
        subtitle="Auto-routes to the active on-duty primary engineer or Shift Supervisor."
      >
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          {createError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{createError}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">Site</label>
              <select
                value={createSiteId}
                onChange={(e) => {
                  setCreateSiteId(e.target.value);
                  setCreateAssetId('');
                }}
                className={inputClass}
                required
              >
                {context.sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">Severity</label>
              <select
                value={createSeverity}
                onChange={(e) => setCreateSeverity(e.target.value as IncidentSeverity)}
                className={inputClass}
              >
                {severities.map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#334E68]">
              Linked Asset (optional)
            </label>
            <select
              value={createAssetId}
              onChange={(e) => setCreateAssetId(e.target.value)}
              className={inputClass}
            >
              <option value="">Site-wide / No specific asset</option>
              {siteAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.sourceIdentifier} • {a.assetType})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#334E68]">Incident Title</label>
            <input
              type="text"
              value={createTitle}
              onChange={(e) => setCreateTitle(e.target.value)}
              placeholder="e.g. Weighbridge Feed Delay Exceeding Threshold"
              className={inputClass}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                Initial Next Action (optional)
              </label>
              <input
                type="text"
                value={createNextAction}
                onChange={(e) => setCreateNextAction(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                Ack Due Override (optional)
              </label>
              <input
                type="datetime-local"
                value={createAckDueAt}
                onChange={(e) => setCreateAckDueAt(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <CommandButton variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </CommandButton>
            <CommandButton type="submit" variant="primary" size="sm" loading={creating}>
              Log Incident
            </CommandButton>
          </div>
        </form>
      </ModalDialog>

      <IncidentDetailModal
        incidentId={selectedIncidentId}
        onClose={() => setSelectedIncidentId(null)}
        onUpdated={() => void loadData()}
      />
    </PageTransition>
  );
}
