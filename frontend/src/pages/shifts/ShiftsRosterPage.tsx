import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeftRight,
  CalendarClock,
  CheckCircle2,
  Copy,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { getSites } from '../../api/adminApi';
import { extractApiErrorMessage } from '../../api/client';
import {
  addShiftDuty,
  copyShift,
  createShift,
  getEligibleEngineers,
  getShiftDuties,
  getShifts,
  previewShiftForUser,
  transferDuty,
  updateShift,
  updateShiftDuty,
} from '../../api/shiftsApi';
import type { SiteRecord } from '../../types/admin';
import type {
  DutyType,
  EligibleEngineer,
  HandoverStatus,
  MyShiftResponse,
  ShiftDuty,
  ShiftStatus,
  ShiftSummary,
} from '../../types/shifts';
import { formatIstWindow, toLocalDateTimeInputValue } from '../../utils/dateTime';
import { PageTransition } from '../../components/motion/PageTransition';
import { MyShiftContent } from '../../components/shifts/MyShiftContent';
import { CommandButton } from '../../components/ui/CommandButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { GlassCard } from '../../components/ui/GlassCard';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { SkeletonCard } from '../../components/ui/SkeletonCard';
import { StatusBadge, type StatusState } from '../../components/ui/StatusBadge';

const shiftStatuses: ShiftStatus[] = ['Scheduled', 'Active', 'Completed', 'Cancelled'];
const dutyTypes: DutyType[] = ['CCTV', 'Fleet', 'Dashboard'];
const handoverStatuses: HandoverStatus[] = ['Pending', 'Accepted', 'Rejected', 'Escalated'];

function mapShiftStatusBadge(status: ShiftStatus): StatusState {
  switch (status) {
    case 'Active':
      return 'Online';
    case 'Scheduled':
      return 'Warning';
    case 'Completed':
      return 'Low';
    case 'Cancelled':
      return 'Offline';
  }
}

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

const inputClass =
  'w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15';

export function ShiftsRosterPage() {
  const [sites, setSites] = useState<SiteRecord[]>([]);
  const [shifts, setShifts] = useState<ShiftSummary[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState<string>('');
  const [duties, setDuties] = useState<ShiftDuty[]>([]);
  const [engineers, setEngineers] = useState<EligibleEngineer[]>([]);

  const [siteFilter, setSiteFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<ShiftStatus | ''>('');
  const [loading, setLoading] = useState(true);
  const [dutiesLoading, setDutiesLoading] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Create / Edit Shift Modal
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<ShiftSummary | null>(null);
  const [shiftSiteId, setShiftSiteId] = useState('');
  const [shiftName, setShiftName] = useState('');
  const [shiftStart, setShiftStart] = useState(() => toLocalDateTimeInputValue(new Date()));
  const [shiftEnd, setShiftEnd] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() + 8 * 3600 * 1000))
  );
  const [shiftStatus, setShiftStatus] = useState<ShiftStatus>('Scheduled');
  const [shiftModalError, setShiftModalError] = useState<string | null>(null);
  const [shiftSaving, setShiftSaving] = useState(false);

  // Copy Roster Modal
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [copyName, setCopyName] = useState('');
  const [copySiteId, setCopySiteId] = useState('');
  const [copyStart, setCopyStart] = useState(() => toLocalDateTimeInputValue(new Date()));
  const [copyEnd, setCopyEnd] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() + 8 * 3600 * 1000))
  );
  const [copyStatus, setCopyStatus] = useState<ShiftStatus>('Scheduled');
  const [copyError, setCopyError] = useState<string | null>(null);
  const [copySaving, setCopySaving] = useState(false);

  // Add / Edit Duty Modal
  const [dutyModalOpen, setDutyModalOpen] = useState(false);
  const [editingDuty, setEditingDuty] = useState<ShiftDuty | null>(null);
  const [dutyType, setDutyType] = useState<DutyType>('CCTV');
  const [dutyGroupName, setDutyGroupName] = useState('');
  const [dutyPrimaryId, setDutyPrimaryId] = useState('');
  const [dutyBackupId, setDutyBackupId] = useState('');
  const [dutyHandover, setDutyHandover] = useState<HandoverStatus>('Pending');
  const [dutyModalError, setDutyModalError] = useState<string | null>(null);
  const [dutySaving, setDutySaving] = useState(false);

  // Transfer Cover Modal
  const [transferModalDuty, setTransferModalDuty] = useState<ShiftDuty | null>(null);
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferSaving, setTransferSaving] = useState(false);

  // Preview My Shift Modal
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<MyShiftResponse | null>(null);

  const loadShiftsAndLookups = useCallback(async () => {
    setLoading(true);
    setBannerError(null);
    try {
      const [fetchedSites, fetchedShifts, fetchedEngineers] = await Promise.all([
        getSites(),
        getShifts({
          siteId: siteFilter || undefined,
          status: statusFilter,
        }),
        getEligibleEngineers(),
      ]);
      setSites(fetchedSites);
      setShifts(fetchedShifts);
      setEngineers(fetchedEngineers);

      setSelectedShiftId((prev) => {
        if (prev && fetchedShifts.some((s) => s.id === prev)) {
          return prev;
        }
        return fetchedShifts[0]?.id ?? '';
      });
    } catch (err) {
      setBannerError(extractApiErrorMessage(err, 'Failed to load shift rosters.'));
    } finally {
      setLoading(false);
    }
  }, [siteFilter, statusFilter]);

  const loadDutiesForSelected = useCallback(async (shiftId: string) => {
    if (!shiftId) {
      setDuties([]);
      return;
    }
    setDutiesLoading(true);
    try {
      const fetchedDuties = await getShiftDuties(shiftId);
      setDuties(fetchedDuties);
    } catch (err) {
      setBannerError(extractApiErrorMessage(err, 'Failed to load shift duties.'));
    } finally {
      setDutiesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShiftsAndLookups();
  }, [loadShiftsAndLookups]);

  useEffect(() => {
    void loadDutiesForSelected(selectedShiftId);
  }, [selectedShiftId, loadDutiesForSelected]);

  const selectedShift = shifts.find((s) => s.id === selectedShiftId) ?? null;

  const openCreateShift = () => {
    setEditingShift(null);
    setShiftSiteId(siteFilter || sites[0]?.id || '');
    setShiftName('');
    setShiftStart(toLocalDateTimeInputValue(new Date()));
    setShiftEnd(toLocalDateTimeInputValue(new Date(Date.now() + 8 * 3600 * 1000)));
    setShiftStatus('Scheduled');
    setShiftModalError(null);
    setShiftModalOpen(true);
  };

  const openEditShift = (shift: ShiftSummary) => {
    setEditingShift(shift);
    setShiftSiteId(shift.siteId);
    setShiftName(shift.name);
    setShiftStart(toLocalDateTimeInputValue(new Date(shift.startTime)));
    setShiftEnd(toLocalDateTimeInputValue(new Date(shift.endTime)));
    setShiftStatus(shift.status);
    setShiftModalError(null);
    setShiftModalOpen(true);
  };

  const handleSaveShift = async (event: FormEvent) => {
    event.preventDefault();
    setShiftModalError(null);
    setBannerSuccess(null);

    if (!shiftName.trim() || (!editingShift && !shiftSiteId)) {
      setShiftModalError('Site and shift name are required.');
      return;
    }

    setShiftSaving(true);
    try {
      if (editingShift) {
        await updateShift(editingShift.id, {
          name: shiftName.trim(),
          startTime: new Date(shiftStart).toISOString(),
          endTime: new Date(shiftEnd).toISOString(),
          status: shiftStatus,
        });
        setBannerSuccess(`Updated shift '${shiftName.trim()}'.`);
      } else {
        const created = await createShift({
          siteId: shiftSiteId,
          name: shiftName.trim(),
          startTime: new Date(shiftStart).toISOString(),
          endTime: new Date(shiftEnd).toISOString(),
          status: shiftStatus,
        });
        setSelectedShiftId(created.id);
        setBannerSuccess(`Created shift '${created.name}'.`);
      }
      setShiftModalOpen(false);
      await loadShiftsAndLookups();
    } catch (err) {
      setShiftModalError(extractApiErrorMessage(err, 'Unable to save shift.'));
    } finally {
      setShiftSaving(false);
    }
  };

  const openCopyModal = () => {
    if (!selectedShift) {
      return;
    }
    const nextStart = new Date(new Date(selectedShift.startTime).getTime() + 24 * 3600 * 1000);
    const nextEnd = new Date(new Date(selectedShift.endTime).getTime() + 24 * 3600 * 1000);
    setCopyName(`${selectedShift.name} (Copy)`);
    setCopySiteId(selectedShift.siteId);
    setCopyStart(toLocalDateTimeInputValue(nextStart));
    setCopyEnd(toLocalDateTimeInputValue(nextEnd));
    setCopyStatus('Scheduled');
    setCopyError(null);
    setCopyModalOpen(true);
  };

  const handleCopyShift = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedShift) {
      return;
    }
    setCopyError(null);
    setBannerSuccess(null);

    if (!copyName.trim()) {
      setCopyError('New shift name is required.');
      return;
    }

    setCopySaving(true);
    try {
      const copied = await copyShift(selectedShift.id, {
        name: copyName.trim(),
        startTime: new Date(copyStart).toISOString(),
        endTime: new Date(copyEnd).toISOString(),
        targetSiteId: copySiteId || selectedShift.siteId,
        status: copyStatus,
      });
      setCopyModalOpen(false);
      setSelectedShiftId(copied.id);
      setBannerSuccess(
        `Cloned ${copied.dutyCount} duty assignment(s) into '${copied.name}'.`
      );
      await loadShiftsAndLookups();
    } catch (err) {
      setCopyError(extractApiErrorMessage(err, 'Unable to copy shift roster.'));
    } finally {
      setCopySaving(false);
    }
  };

  const openAddDuty = () => {
    setEditingDuty(null);
    setDutyType('CCTV');
    setDutyGroupName('');
    setDutyPrimaryId(engineers[0]?.id ?? '');
    setDutyBackupId('');
    setDutyHandover('Pending');
    setDutyModalError(null);
    setDutyModalOpen(true);
  };

  const openEditDuty = (duty: ShiftDuty) => {
    setEditingDuty(duty);
    setDutyType(duty.dutyType);
    setDutyGroupName(duty.assetGroupName);
    setDutyPrimaryId(duty.primaryUserId);
    setDutyBackupId(duty.backupUserId ?? '');
    setDutyHandover(duty.handoverStatus);
    setDutyModalError(null);
    setDutyModalOpen(true);
  };

  const handleSaveDuty = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedShift) {
      return;
    }
    setDutyModalError(null);
    setBannerSuccess(null);

    if (!dutyGroupName.trim() || !dutyPrimaryId) {
      setDutyModalError('Asset group name and primary engineer are required.');
      return;
    }

    setDutySaving(true);
    try {
      if (editingDuty) {
        await updateShiftDuty(editingDuty.id, {
          dutyType,
          assetGroupName: dutyGroupName.trim(),
          primaryUserId: dutyPrimaryId,
          backupUserId: dutyBackupId || null,
          clearBackupUser: !dutyBackupId,
          handoverStatus: dutyHandover,
        });
        setBannerSuccess(`Updated duty '${dutyGroupName.trim()}'.`);
      } else {
        await addShiftDuty(selectedShift.id, {
          dutyType,
          assetGroupName: dutyGroupName.trim(),
          primaryUserId: dutyPrimaryId,
          backupUserId: dutyBackupId || null,
          handoverStatus: dutyHandover,
        });
        setBannerSuccess(`Added duty '${dutyGroupName.trim()}'.`);
      }
      setDutyModalOpen(false);
      await Promise.all([loadShiftsAndLookups(), loadDutiesForSelected(selectedShift.id)]);
    } catch (err) {
      setDutyModalError(extractApiErrorMessage(err, 'Unable to save duty assignment.'));
    } finally {
      setDutySaving(false);
    }
  };

  const openTransferModal = (duty: ShiftDuty) => {
    setTransferModalDuty(duty);
    const defaultTarget =
      duty.backupUserId ||
      engineers.find((e) => e.id !== duty.primaryUserId)?.id ||
      '';
    setTransferTargetId(defaultTarget);
    setTransferReason('');
    setTransferError(null);
  };

  const handleTransferDuty = async (event: FormEvent) => {
    event.preventDefault();
    if (!transferModalDuty || !selectedShift) {
      return;
    }
    setTransferError(null);
    setBannerSuccess(null);

    if (!transferTargetId) {
      setTransferError('Select a target engineer to receive temporary cover.');
      return;
    }

    setTransferSaving(true);
    try {
      const result = await transferDuty(transferModalDuty.id, {
        targetUserId: transferTargetId,
        reason: transferReason.trim() || undefined,
      });
      setTransferModalDuty(null);
      setBannerSuccess(
        `Transferred '${result.duty.assetGroupName}' to ${result.duty.primaryUserName} (${result.reassignedIncidentCount} open incident(s) reassigned).`
      );
      await Promise.all([loadShiftsAndLookups(), loadDutiesForSelected(selectedShift.id)]);
    } catch (err) {
      setTransferError(extractApiErrorMessage(err, 'Unable to transfer duty cover.'));
    } finally {
      setTransferSaving(false);
    }
  };

  const handlePreviewMyShift = async (userId: string) => {
    if (!selectedShift) {
      return;
    }
    setPreviewOpen(true);
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewData(null);
    try {
      const result = await previewShiftForUser(selectedShift.id, userId);
      setPreviewData(result);
    } catch (err) {
      setPreviewError(extractApiErrorMessage(err, 'Failed to generate My Shift preview.'));
    } finally {
      setPreviewLoading(false);
    }
  };

  const uncoveredDuties = duties.filter((d) => d.isUncovered);
  const conflictingDuties = duties.filter((d) => d.hasPrimaryConflict);

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#005B9F]">
            Supervisor Control &bull; Roster &amp; Handover
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0D243C]">
            Shifts &amp; Duty Roster
          </h2>
          <p className="mt-1 text-sm text-[#627D98]">
            Schedule shifts, manage primary/backup responsibilities, detect conflicts, and transfer cover.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {selectedShift && (
            <>
              <CommandButton variant="secondary" size="sm" icon={Copy} onClick={openCopyModal}>
                Copy Roster
              </CommandButton>
              <CommandButton variant="secondary" size="sm" icon={Plus} onClick={openAddDuty}>
                Add Duty
              </CommandButton>
            </>
          )}
          <CommandButton variant="primary" size="md" icon={Plus} onClick={openCreateShift}>
            Create Shift
          </CommandButton>
        </div>
      </div>

      {bannerError && (
        <GlassCard accent="critical" className="p-4">
          <div className="flex items-center gap-3 text-xs text-rose-800">
            <AlertOctagon className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{bannerError}</span>
          </div>
        </GlassCard>
      )}

      {bannerSuccess && (
        <GlassCard className="border-emerald-300 bg-emerald-50 p-4">
          <div className="flex items-center gap-3 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{bannerSuccess}</span>
          </div>
        </GlassCard>
      )}

      {/* Filter Bar */}
      <GlassCard className="p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
              Site
            </label>
            <select
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
            >
              <option value="">All Sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
              Shift Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ShiftStatus | '')}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
            >
              <option value="">All Statuses</option>
              {shiftStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
              Active / Selected Shift Window
            </label>
            <div className="flex items-center gap-2">
              <select
                value={selectedShiftId}
                onChange={(e) => setSelectedShiftId(e.target.value)}
                disabled={shifts.length === 0}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15 disabled:opacity-50"
              >
                {shifts.length === 0 ? (
                  <option value="">No shifts found</option>
                ) : (
                  shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.siteName} ({s.status})
                    </option>
                  ))
                )}
              </select>
              <CommandButton
                variant="secondary"
                size="sm"
                icon={RefreshCw}
                loading={loading}
                onClick={() => void loadShiftsAndLookups()}
                title="Refresh roster"
              >
                Sync
              </CommandButton>
            </div>
          </div>
        </div>
      </GlassCard>

      {loading ? (
        <SkeletonCard variant="panel" />
      ) : !selectedShift ? (
        <EmptyState
          icon={CalendarClock}
          title="No shifts match the selected filters."
          description="Create a new shift window or clear the site/status filter."
        />
      ) : (
        <div className="space-y-5">
          {/* Selected Shift Summary */}
          <GlassCard accent="gold" className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    state={mapShiftStatusBadge(selectedShift.status)}
                    text={selectedShift.status}
                  />
                  <span className="rounded-md border border-[#D8E4F0] bg-[#F8FAFC] px-2.5 py-0.5 text-xs font-medium text-[#334E68]">
                    {selectedShift.siteName}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-[#0D243C]">{selectedShift.name}</h3>
                <p className="font-mono-telemetry text-xs text-[#627D98]">
                  {formatIstWindow(selectedShift.startTime, selectedShift.endTime)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <CommandButton
                  variant="ghost"
                  size="sm"
                  icon={Pencil}
                  onClick={() => openEditShift(selectedShift)}
                >
                  Edit Shift
                </CommandButton>
              </div>
            </div>
          </GlassCard>

          {/* Coverage & Conflict Banner */}
          {(uncoveredDuties.length > 0 || conflictingDuties.length > 0) && (
            <GlassCard accent="critical" className="p-5">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div className="space-y-1.5 text-xs">
                  <p className="font-bold uppercase tracking-wider text-rose-900">
                    Roster Coverage &amp; Conflict Alerts Detected
                  </p>
                  {uncoveredDuties.map((d) => (
                    <p key={`uncovered-${d.id}`} className="text-rose-800">
                      <span className="font-semibold text-[#0D243C]">
                        Uncovered ({d.assetGroupName}):
                      </span>{' '}
                      {d.uncoveredReason}
                    </p>
                  ))}
                  {conflictingDuties.map((d) => (
                    <p key={`conflict-${d.id}`} className="text-amber-800">
                      <span className="font-semibold text-[#0D243C]">
                        Primary Conflict ({d.assetGroupName}):
                      </span>{' '}
                      {d.conflictDetails}
                    </p>
                  ))}
                </div>
              </div>
            </GlassCard>
          )}

          {/* Duties Table */}
          {dutiesLoading ? (
            <SkeletonCard variant="panel" />
          ) : duties.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="This shift has no duties assigned yet."
              description="Click 'Add Duty' to assign CCTV, Fleet, or Dashboard responsibilities to primary and backup engineers."
            />
          ) : (
            <GlassCard className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#D8E4F0] bg-[#F1F5F9] text-[11px] font-semibold uppercase tracking-[0.14em] text-[#627D98]">
                      <th className="px-5 py-3.5">Duty &amp; Asset Group</th>
                      <th className="px-5 py-3.5">Primary Engineer</th>
                      <th className="px-5 py-3.5">Backup Engineer</th>
                      <th className="px-5 py-3.5">Handover &amp; Flags</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {duties.map((duty) => (
                      <tr key={duty.id} className="transition hover:bg-[#F8FAFC]">
                        <td className="px-5 py-4">
                          <span className="rounded-md border border-[#C59648]/35 bg-[#FDF7E8] px-2 py-0.5 text-xs font-semibold text-[#8B5E1A]">
                            {duty.dutyType}
                          </span>
                          <p className="mt-1.5 font-semibold text-[#0D243C]">
                            {duty.assetGroupName}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-medium text-[#0D243C]">{duty.primaryUserName}</p>
                          <p className="font-mono-telemetry text-xs text-[#627D98]">
                            {duty.primaryUserEmail}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          {duty.backupUserName ? (
                            <>
                              <p className="font-medium text-[#334E68]">{duty.backupUserName}</p>
                              <p className="font-mono-telemetry text-xs text-[#627D98]">
                                {duty.backupUserEmail}
                              </p>
                            </>
                          ) : (
                            <span className="text-xs text-[#627D98]">Unassigned</span>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge
                              state={mapHandoverBadge(duty.handoverStatus)}
                              showPulse={false}
                              text={duty.handoverStatus}
                            />
                            {duty.isUncovered && (
                              <StatusBadge state="Critical" showPulse={false} text="Uncovered" />
                            )}
                            {duty.hasPrimaryConflict && (
                              <span
                                title={duty.conflictDetails ?? undefined}
                                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                Conflict
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <CommandButton
                              variant="secondary"
                              size="sm"
                              icon={ArrowLeftRight}
                              onClick={() => openTransferModal(duty)}
                              title="Transfer temporary cover to another engineer"
                            >
                              Transfer Cover
                            </CommandButton>
                            <CommandButton
                              variant="ghost"
                              size="sm"
                              icon={Pencil}
                              onClick={() => openEditDuty(duty)}
                            >
                              Edit
                            </CommandButton>
                            <CommandButton
                              variant="ghost"
                              size="sm"
                              icon={Eye}
                              onClick={() => void handlePreviewMyShift(duty.primaryUserId)}
                              title={`Preview My Shift for ${duty.primaryUserName}`}
                            >
                              Preview
                            </CommandButton>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassCard>
          )}
        </div>
      )}

      {/* Create / Edit Shift Modal */}
      <ModalDialog
        open={shiftModalOpen}
        onClose={() => setShiftModalOpen(false)}
        title={editingShift ? `Edit Shift — ${editingShift.name}` : 'Create Operational Shift'}
        subtitle="Times entered in local browser time are stored in UTC and displayed in IST."
      >
        <form onSubmit={(e) => void handleSaveShift(e)} className="space-y-4">
          {shiftModalError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{shiftModalError}</span>
            </div>
          )}

          {!editingShift && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Site</label>
              <select
                value={shiftSiteId}
                onChange={(e) => setShiftSiteId(e.target.value)}
                className={inputClass}
                required
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.siteType})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Shift Name</label>
            <input
              type="text"
              value={shiftName}
              onChange={(e) => setShiftName(e.target.value)}
              placeholder="e.g. Afternoon Shift (14:00-22:00 IST)"
              className={inputClass}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Start Time</label>
              <input
                type="datetime-local"
                value={shiftStart}
                onChange={(e) => setShiftStart(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2.5 text-xs text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">End Time</label>
              <input
                type="datetime-local"
                value={shiftEnd}
                onChange={(e) => setShiftEnd(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2.5 text-xs text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Status</label>
            <select
              value={shiftStatus}
              onChange={(e) => setShiftStatus(e.target.value as ShiftStatus)}
              className={inputClass}
            >
              {shiftStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <CommandButton variant="ghost" size="sm" onClick={() => setShiftModalOpen(false)}>
              Cancel
            </CommandButton>
            <CommandButton type="submit" variant="primary" size="sm" loading={shiftSaving}>
              {editingShift ? 'Save Shift' : 'Create Shift'}
            </CommandButton>
          </div>
        </form>
      </ModalDialog>

      {/* Copy Roster Modal */}
      <ModalDialog
        open={copyModalOpen}
        onClose={() => setCopyModalOpen(false)}
        title="Copy Shift Roster"
        subtitle={
          selectedShift
            ? `Clone all ${selectedShift.dutyCount} duty assignment(s) from '${selectedShift.name}'.`
            : undefined
        }
      >
        <form onSubmit={(e) => void handleCopyShift(e)} className="space-y-4">
          {copyError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{copyError}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
              New Shift Name
            </label>
            <input
              type="text"
              value={copyName}
              onChange={(e) => setCopyName(e.target.value)}
              className={inputClass}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Target Site</label>
            <select
              value={copySiteId}
              onChange={(e) => setCopySiteId(e.target.value)}
              className={inputClass}
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Start Time</label>
              <input
                type="datetime-local"
                value={copyStart}
                onChange={(e) => setCopyStart(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2.5 text-xs text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">End Time</label>
              <input
                type="datetime-local"
                value={copyEnd}
                onChange={(e) => setCopyEnd(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2.5 text-xs text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
              Initial Status
            </label>
            <select
              value={copyStatus}
              onChange={(e) => setCopyStatus(e.target.value as ShiftStatus)}
              className={inputClass}
            >
              {shiftStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <CommandButton variant="ghost" size="sm" onClick={() => setCopyModalOpen(false)}>
              Cancel
            </CommandButton>
            <CommandButton type="submit" variant="primary" size="sm" icon={Copy} loading={copySaving}>
              Clone Roster
            </CommandButton>
          </div>
        </form>
      </ModalDialog>

      {/* Add / Edit Duty Modal */}
      <ModalDialog
        open={dutyModalOpen}
        onClose={() => setDutyModalOpen(false)}
        title={editingDuty ? `Edit Duty — ${editingDuty.assetGroupName}` : 'Assign Shift Duty'}
        subtitle="Backup engineer must be distinct from the primary engineer."
      >
        <form onSubmit={(e) => void handleSaveDuty(e)} className="space-y-4">
          {dutyModalError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{dutyModalError}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Duty Type</label>
              <select
                value={dutyType}
                onChange={(e) => setDutyType(e.target.value as DutyType)}
                className={inputClass}
              >
                {dutyTypes.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
                Handover Status
              </label>
              <select
                value={dutyHandover}
                onChange={(e) => setDutyHandover(e.target.value as HandoverStatus)}
                className={inputClass}
              >
                {handoverStatuses.map((hs) => (
                  <option key={hs} value={hs}>
                    {hs}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
              Asset Group Name
            </label>
            <input
              type="text"
              value={dutyGroupName}
              onChange={(e) => setDutyGroupName(e.target.value)}
              placeholder="e.g. Vizag Office Dahua 16-Channel Grid"
              className={inputClass}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
              Primary Engineer
            </label>
            <select
              value={dutyPrimaryId}
              onChange={(e) => setDutyPrimaryId(e.target.value)}
              className={inputClass}
              required
            >
              {engineers.map((eng) => (
                <option key={eng.id} value={eng.id}>
                  {eng.fullName} ({eng.roles.join(', ')})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
              Backup Engineer (optional)
            </label>
            <select
              value={dutyBackupId}
              onChange={(e) => setDutyBackupId(e.target.value)}
              className={inputClass}
            >
              <option value="">None assigned</option>
              {engineers.map((eng) => (
                <option key={eng.id} value={eng.id}>
                  {eng.fullName} ({eng.roles.join(', ')})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <CommandButton variant="ghost" size="sm" onClick={() => setDutyModalOpen(false)}>
              Cancel
            </CommandButton>
            <CommandButton type="submit" variant="primary" size="sm" loading={dutySaving}>
              {editingDuty ? 'Save Duty' : 'Assign Duty'}
            </CommandButton>
          </div>
        </form>
      </ModalDialog>

      {/* Transfer Temporary Cover Modal */}
      <ModalDialog
        open={transferModalDuty !== null}
        onClose={() => setTransferModalDuty(null)}
        title={
          transferModalDuty
            ? `Transfer Temporary Cover — ${transferModalDuty.assetGroupName}`
            : 'Transfer Temporary Cover'
        }
        subtitle="Outgoing engineer immediately loses My Shift access to this duty and open incidents are reassigned."
      >
        {transferModalDuty && (
          <form onSubmit={(e) => void handleTransferDuty(e)} className="space-y-4">
            {transferError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{transferError}</span>
              </div>
            )}

            <div className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3.5 text-xs">
              <p className="text-[#627D98]">
                Current Primary:{' '}
                <span className="font-semibold text-[#0D243C]">
                  {transferModalDuty.primaryUserName}
                </span>
              </p>
              {transferModalDuty.backupUserName && (
                <p className="mt-1 text-[#627D98]">
                  Designated Backup:{' '}
                  <span className="font-semibold text-[#005B9F]">
                    {transferModalDuty.backupUserName}
                  </span>
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
                Transfer Ownership To
              </label>
              <select
                value={transferTargetId}
                onChange={(e) => setTransferTargetId(e.target.value)}
                className={inputClass}
                required
              >
                <option value="">Select eligible engineer...</option>
                {engineers
                  .filter((e) => e.id !== transferModalDuty.primaryUserId)
                  .map((eng) => (
                    <option key={eng.id} value={eng.id}>
                      {eng.fullName}
                      {eng.id === transferModalDuty.backupUserId ? ' (Designated Backup)' : ''} —{' '}
                      {eng.roles.join(', ')}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
                Handover / Cover Reason (audited)
              </label>
              <textarea
                rows={2}
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
                placeholder="e.g. Temporary cover during field inspection"
                className={inputClass}
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <CommandButton
                variant="ghost"
                size="sm"
                onClick={() => setTransferModalDuty(null)}
              >
                Cancel
              </CommandButton>
              <CommandButton
                type="submit"
                variant="primary"
                size="sm"
                icon={ArrowLeftRight}
                loading={transferSaving}
              >
                Confirm Cover Transfer
              </CommandButton>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Preview Engineer's My Shift Modal */}
      <ModalDialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Engineer My Shift Preview"
        subtitle="Exact scoped view returned by the server for the selected engineer."
        maxWidthClass="max-w-5xl"
      >
        {previewLoading ? (
          <SkeletonCard variant="panel" />
        ) : previewError ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{previewError}</span>
          </div>
        ) : (
          previewData && <MyShiftContent data={previewData} isPreview />
        )}
      </ModalDialog>
    </PageTransition>
  );
}
