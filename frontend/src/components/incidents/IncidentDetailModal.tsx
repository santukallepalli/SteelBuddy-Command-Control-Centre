import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertOctagon,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  FileText,
  Lock,
  MessageSquarePlus,
  ShieldCheck,
  UserCheck,
  UserCog,
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import {
  acknowledgeIncident,
  addIncidentNote,
  closeIncident,
  escalateIncident,
  getIncidentDetail,
  reassignIncident,
  resolveIncident,
} from '../../api/incidentsApi';
import { getEligibleEngineers } from '../../api/shiftsApi';
import { useAuth } from '../../context/AuthContext';
import type { IncidentDetail } from '../../types/incidents';
import type { EligibleEngineer } from '../../types/shifts';
import { formatIstDateTime } from '../../utils/dateTime';
import { CommandButton } from '../ui/CommandButton';
import { ModalDialog } from '../ui/ModalDialog';
import { SkeletonCard } from '../ui/SkeletonCard';
import { StatusBadge } from '../ui/StatusBadge';

interface IncidentDetailModalProps {
  incidentId: string | null;
  onClose: () => void;
  onUpdated?: () => void;
}

const mutatingRoles = [
  'PlatformAdmin',
  'ShiftSupervisor',
  'CctvEngineer',
  'FleetEngineer',
  'DashboardEngineer',
  'IntegrationSupport',
];

const modalInputClass =
  'w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15';

export function IncidentDetailModal({
  incidentId,
  onClose,
  onUpdated,
}: IncidentDetailModalProps) {
  const { hasRole } = useAuth();
  const isSupervisorOrAdmin = hasRole('PlatformAdmin') || hasRole('ShiftSupervisor');
  const canMutate = mutatingRoles.some((r) => hasRole(r));

  const [detail, setDetail] = useState<IncidentDetail | null>(null);
  const [engineers, setEngineers] = useState<EligibleEngineer[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Action sub-panels
  const [activePanel, setActivePanel] = useState<'none' | 'note' | 'reassign' | 'resolve' | 'close'>('none');
  const [noteMessage, setNoteMessage] = useState('');
  const [noteEvidence, setNoteEvidence] = useState('');
  const [noteNextAction, setNoteNextAction] = useState('');
  const [reassignTargetId, setReassignTargetId] = useState('');
  const [reassignReason, setReassignReason] = useState('');
  const [resolutionSummary, setResolutionSummary] = useState('');
  const [resolutionEvidence, setResolutionEvidence] = useState('');
  const [closureNotes, setClosureNotes] = useState('');

  const loadDetail = useCallback(async () => {
    if (!incidentId) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const fetched = await getIncidentDetail(incidentId);
      setDetail(fetched);
      setNoteNextAction(fetched.incident.nextAction ?? '');

      if (isSupervisorOrAdmin) {
        const engList = await getEligibleEngineers();
        setEngineers(engList);
        setReassignTargetId(
          fetched.incident.assignedUserId ?? engList[0]?.id ?? ''
        );
      }
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load incident details.'));
    } finally {
      setLoading(false);
    }
  }, [incidentId, isSupervisorOrAdmin]);

  useEffect(() => {
    setActivePanel('none');
    setFeedback(null);
    setError(null);
    if (incidentId) {
      void loadDetail();
    } else {
      setDetail(null);
    }
  }, [incidentId, loadDetail]);

  const applyMutation = async (fn: () => Promise<IncidentDetail>, successMsg: string) => {
    setActionLoading(true);
    setError(null);
    setFeedback(null);
    try {
      const updated = await fn();
      setDetail(updated);
      setActivePanel('none');
      setFeedback(successMsg);
      onUpdated?.();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Operation failed.'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleAcknowledge = async () => {
    if (!detail) return;
    await applyMutation(
      () => acknowledgeIncident(detail.incident.id),
      'Alert acknowledged and claimed.'
    );
  };

  const handleEscalate = async () => {
    if (!detail) return;
    await applyMutation(
      () => escalateIncident(detail.incident.id, 'Escalated from Incident Case View'),
      'Incident escalated to backup / Shift Supervisor.'
    );
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    await applyMutation(
      () =>
        addIncidentNote(detail.incident.id, {
          message: noteMessage,
          evidenceRef: noteEvidence.trim() || null,
          nextAction: noteNextAction.trim() || null,
          startInvestigation: true,
        }),
      'Investigation note appended to timeline.'
    );
    setNoteMessage('');
    setNoteEvidence('');
  };

  const handleReassign = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || !reassignTargetId) return;
    await applyMutation(
      () =>
        reassignIncident(detail.incident.id, {
          targetUserId: reassignTargetId,
          reason: reassignReason.trim() || null,
        }),
      'Incident ownership reassigned.'
    );
    setReassignReason('');
  };

  const handleResolve = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    await applyMutation(
      () =>
        resolveIncident(detail.incident.id, {
          resolutionSummary,
          evidenceRef: resolutionEvidence.trim() || null,
        }),
      'Incident marked Resolved.'
    );
    setResolutionSummary('');
    setResolutionEvidence('');
  };

  const handleClose = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    await applyMutation(
      () => closeIncident(detail.incident.id, closureNotes.trim() || undefined),
      'Incident closed.'
    );
    setClosureNotes('');
  };

  const inc = detail?.incident;
  const criticalClosureBlocked =
    inc?.severity === 'Critical' && !isSupervisorOrAdmin;

  return (
    <ModalDialog
      open={incidentId !== null}
      onClose={onClose}
      title={inc ? inc.title : 'Incident Case Detail'}
      subtitle={
        inc
          ? `${inc.siteName}${inc.assetName ? ` • ${inc.assetName} (${inc.assetSourceIdentifier})` : ''}`
          : 'Loading case timeline...'
      }
      maxWidthClass="max-w-3xl"
    >
      {loading ? (
        <SkeletonCard variant="panel" />
      ) : !detail || !inc ? (
        error ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        ) : null
      ) : (
        <div className="space-y-5">
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {feedback && (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{feedback}</span>
            </div>
          )}

          {/* Status & SLA Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge state={inc.severity} />
              <span className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#0D243C]">
                {inc.status}
              </span>
              {inc.isOverdueAck && <StatusBadge state="Critical" text="Ack Overdue" />}
            </div>

            <div className="flex items-center gap-2 text-xs text-[#334E68]">
              <UserCheck className="h-3.5 w-3.5 text-[#9A6D22]" />
              <span>
                Owner:{' '}
                <strong className="text-[#0D243C]">{inc.assignedUserName ?? 'Unassigned'}</strong>
              </span>
            </div>
          </div>

          <div className="grid gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3">
              <p className="text-[#627D98]">Created</p>
              <p className="font-mono-telemetry mt-1 font-medium text-[#0D243C]">
                {formatIstDateTime(inc.createdAt)}
              </p>
            </div>
            <div className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3">
              <p className="text-[#627D98]">Ack Due</p>
              <p
                className={`font-mono-telemetry mt-1 font-medium ${
                  inc.isOverdueAck ? 'font-semibold text-rose-700' : 'text-[#0D243C]'
                }`}
              >
                {formatIstDateTime(inc.ackDueAt)}
              </p>
            </div>
            <div className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3">
              <p className="text-[#627D98]">Ack SLA</p>
              <p className="font-mono-telemetry mt-1 font-medium text-[#0D243C]">
                {inc.ackDurationMinutes !== null ? `${inc.ackDurationMinutes} min` : 'Pending'}
              </p>
            </div>
            <div className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3">
              <p className="text-[#627D98]">Resolution SLA</p>
              <p className="font-mono-telemetry mt-1 font-medium text-[#0D243C]">
                {inc.resolutionDurationMinutes !== null
                  ? `${inc.resolutionDurationMinutes} min`
                  : 'In Progress'}
              </p>
            </div>
          </div>

          {inc.nextAction && (
            <div className="rounded-xl border border-[#005B9F]/25 bg-[#EBF3FB] px-4 py-3 text-xs">
              <span className="font-semibold uppercase tracking-wider text-[#005B9F]">
                Next Action:{' '}
              </span>
              <span className="font-medium text-[#0D243C]">{inc.nextAction}</span>
            </div>
          )}

          {/* Action Toolbar */}
          {canMutate && inc.status !== 'Closed' && (
            <div className="flex flex-wrap items-center gap-2 border-y border-[#D8E4F0] py-3">
              {inc.status === 'Open' && (
                <CommandButton
                  variant="primary"
                  size="sm"
                  icon={CheckCircle2}
                  loading={actionLoading}
                  onClick={() => void handleAcknowledge()}
                >
                  Acknowledge Alert
                </CommandButton>
              )}

              <CommandButton
                variant="secondary"
                size="sm"
                icon={MessageSquarePlus}
                onClick={() => setActivePanel(activePanel === 'note' ? 'none' : 'note')}
              >
                Add Note / Next Action
              </CommandButton>

              {isSupervisorOrAdmin && (
                <CommandButton
                  variant="secondary"
                  size="sm"
                  icon={UserCog}
                  onClick={() => setActivePanel(activePanel === 'reassign' ? 'none' : 'reassign')}
                >
                  Reassign
                </CommandButton>
              )}

              {inc.status !== 'Resolved' && (
                <>
                  <CommandButton
                    variant="secondary"
                    size="sm"
                    icon={ArrowUpRight}
                    loading={actionLoading}
                    onClick={() => void handleEscalate()}
                  >
                    Escalate
                  </CommandButton>
                  <CommandButton
                    variant="primary"
                    size="sm"
                    icon={ShieldCheck}
                    onClick={() => setActivePanel(activePanel === 'resolve' ? 'none' : 'resolve')}
                  >
                    Mark Resolved
                  </CommandButton>
                </>
              )}

              {inc.status === 'Resolved' &&
                (criticalClosureBlocked ? (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                    <Lock className="h-3.5 w-3.5" />
                    Supervisor Closure Review Required (Critical)
                  </span>
                ) : (
                  <CommandButton
                    variant="primary"
                    size="sm"
                    icon={ShieldCheck}
                    onClick={() => setActivePanel(activePanel === 'close' ? 'none' : 'close')}
                  >
                    {inc.severity === 'Critical' ? 'Review & Close (Supervisor)' : 'Close Case'}
                  </CommandButton>
                ))}
            </div>
          )}

          {/* Inline Action Panels */}
          {activePanel === 'note' && (
            <form
              onSubmit={(e) => void handleAddNote(e)}
              className="space-y-3 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-4"
            >
              <textarea
                rows={2}
                value={noteMessage}
                onChange={(e) => setNoteMessage(e.target.value)}
                placeholder="Investigation note or field findings..."
                className={modalInputClass}
                required
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={noteEvidence}
                  onChange={(e) => setNoteEvidence(e.target.value)}
                  placeholder="Evidence Ref (optional, e.g. DVR-LOG-44)"
                  className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
                />
                <input
                  type="text"
                  value={noteNextAction}
                  onChange={(e) => setNoteNextAction(e.target.value)}
                  placeholder="Updated Next Action (optional)"
                  className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
                />
              </div>
              <div className="flex justify-end gap-2">
                <CommandButton variant="ghost" size="sm" onClick={() => setActivePanel('none')}>
                  Cancel
                </CommandButton>
                <CommandButton type="submit" variant="primary" size="sm" loading={actionLoading}>
                  Append Note
                </CommandButton>
              </div>
            </form>
          )}

          {activePanel === 'reassign' && (
            <form
              onSubmit={(e) => void handleReassign(e)}
              className="space-y-3 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={reassignTargetId}
                  onChange={(e) => setReassignTargetId(e.target.value)}
                  className={modalInputClass}
                  required
                >
                  {engineers.map((eng) => (
                    <option key={eng.id} value={eng.id}>
                      {eng.fullName} ({eng.roles.join(', ')})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  placeholder="Reassignment reason (optional)"
                  className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
                />
              </div>
              <div className="flex justify-end gap-2">
                <CommandButton variant="ghost" size="sm" onClick={() => setActivePanel('none')}>
                  Cancel
                </CommandButton>
                <CommandButton type="submit" variant="primary" size="sm" loading={actionLoading}>
                  Confirm Reassign
                </CommandButton>
              </div>
            </form>
          )}

          {activePanel === 'resolve' && (
            <form
              onSubmit={(e) => void handleResolve(e)}
              className="space-y-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4"
            >
              <textarea
                rows={2}
                value={resolutionSummary}
                onChange={(e) => setResolutionSummary(e.target.value)}
                placeholder="Resolution summary and verification checks performed..."
                className={modalInputClass}
                required
              />
              <input
                type="text"
                value={resolutionEvidence}
                onChange={(e) => setResolutionEvidence(e.target.value)}
                placeholder="Verification Evidence Ref (optional)"
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
              />
              <div className="flex justify-end gap-2">
                <CommandButton variant="ghost" size="sm" onClick={() => setActivePanel('none')}>
                  Cancel
                </CommandButton>
                <CommandButton type="submit" variant="primary" size="sm" loading={actionLoading}>
                  Confirm Resolution
                </CommandButton>
              </div>
            </form>
          )}

          {activePanel === 'close' && (
            <form
              onSubmit={(e) => void handleClose(e)}
              className="space-y-3 rounded-xl border border-[#C59648]/40 bg-[#FDF7E8] p-4"
            >
              <textarea
                rows={2}
                value={closureNotes}
                onChange={(e) => setClosureNotes(e.target.value)}
                placeholder={
                  inc.severity === 'Critical'
                    ? 'Supervisor closure review confirmation notes...'
                    : 'Final closure notes (optional)...'
                }
                className={modalInputClass}
              />
              <div className="flex justify-end gap-2">
                <CommandButton variant="ghost" size="sm" onClick={() => setActivePanel('none')}>
                  Cancel
                </CommandButton>
                <CommandButton type="submit" variant="primary" size="sm" loading={actionLoading}>
                  {inc.severity === 'Critical' ? 'Approve & Close Critical Case' : 'Close Case'}
                </CommandButton>
              </div>
            </form>
          )}

          {/* Append-only Chronological Timeline */}
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#334E68]">
              <Clock3 className="h-3.5 w-3.5 text-[#9A6D22]" />
              Append-Only Case Timeline ({detail.events.length})
            </h3>

            {detail.events.length === 0 ? (
              <p className="text-xs text-[#627D98]">No timeline events recorded yet.</p>
            ) : (
              <div className="space-y-2.5 border-l-2 border-[#D8E4F0] pl-4">
                {detail.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="relative rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3 text-xs"
                  >
                    <span className="absolute top-4 -left-[22px] h-2.5 w-2.5 rounded-full border-2 border-white bg-[#C59648] shadow-xs" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-[#C59648]/35 bg-[#FDF7E8] px-2 py-0.5 text-[11px] font-semibold text-[#8B5E1A]">
                          {ev.eventType}
                        </span>
                        <span className="font-semibold text-[#0D243C]">
                          {ev.actorUserName ?? 'System'}
                        </span>
                      </div>
                      <span className="font-mono-telemetry text-[11px] text-[#627D98]">
                        {formatIstDateTime(ev.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[#334E68]">{ev.message}</p>
                    {ev.evidenceRef && (
                      <p className="font-mono-telemetry mt-1.5 inline-flex items-center gap-1 rounded border border-[#005B9F]/25 bg-[#EBF3FB] px-2 py-0.5 text-[11px] font-medium text-[#005B9F]">
                        <FileText className="h-3 w-3" />
                        {ev.evidenceRef}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
