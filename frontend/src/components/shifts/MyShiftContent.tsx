import {
  BarChart3,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  MapPin,
  Siren,
  Truck,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import type { DutyType, HandoverStatus, MyShiftResponse } from '../../types/shifts';
import type { AssetStatus } from '../../types/admin';
import { formatIstDateTime, formatIstWindow } from '../../utils/dateTime';
import { AnimatedCounter } from '../motion/AnimatedCounter';
import { StaggerContainer } from '../motion/StaggerContainer';
import { StaggerItem } from '../motion/StaggerItem';
import { CommandButton } from '../ui/CommandButton';
import { EmptyState } from '../ui/EmptyState';
import { GlassCard } from '../ui/GlassCard';
import { StatusBadge, type StatusState } from '../ui/StatusBadge';

interface MyShiftContentProps {
  data: MyShiftResponse;
  isPreview?: boolean;
  onSelectIncident?: (incidentId: string) => void;
  onAcceptHandover?: (dutyId: string) => Promise<void>;
  acceptingDutyId?: string | null;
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

function mapAssetBadge(status: AssetStatus): StatusState {
  return status === 'Maintenance' ? 'Warning' : status;
}

function getDutyMeta(dutyType: DutyType): {
  title: string;
  Icon: LucideIcon;
  accent: 'gold' | 'cyan';
} {
  switch (dutyType) {
    case 'CCTV':
      return { title: 'CCTV Camera Group', Icon: Camera, accent: 'cyan' };
    case 'Fleet':
      return { title: 'Fleet Truck Group', Icon: Truck, accent: 'gold' };
    case 'Dashboard':
      return { title: 'Dispatch & BI Reports', Icon: BarChart3, accent: 'cyan' };
  }
}

export function MyShiftContent({
  data,
  isPreview = false,
  onSelectIncident,
  onAcceptHandover,
  acceptingDutyId = null,
}: MyShiftContentProps) {
  if (!data.hasActiveShift || !data.shift) {
    return (
      <EmptyState
        icon={ClipboardCheck}
        title="No active shift duties assigned right now."
        description={
          isPreview
            ? `${data.targetUserName} has no primary duties assigned on the selected shift.`
            : 'When a Shift Supervisor or Admin assigns you as primary engineer on an active or upcoming shift, your camera groups, fleet assets, reports, and urgent alerts will appear here.'
        }
      />
    );
  }

  const { shift, urgentIncidents, dutyGroups } = data;
  const acceptedCount = dutyGroups.filter((d) => d.handoverStatus === 'Accepted').length;
  const handoverSummary =
    acceptedCount === dutyGroups.length
      ? 'All Duties Accepted'
      : `${acceptedCount}/${dutyGroups.length} Accepted`;

  return (
    <div className="space-y-6">
      {/* Active Shift Banner */}
      <GlassCard accent="gold" className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                state={shift.status === 'Active' ? 'Online' : 'Warning'}
                text={shift.status}
              />
              <span className="rounded-md border border-[#D8E4F0] bg-[#F8FAFC] px-2.5 py-0.5 text-xs font-medium text-[#334E68]">
                {shift.siteName}
              </span>
              {isPreview && (
                <span className="rounded-md border border-[#005B9F]/30 bg-[#EBF3FB] px-2 py-0.5 text-[11px] font-semibold text-[#005B9F]">
                  Previewing: {data.targetUserName}
                </span>
              )}
            </div>
            <h3 className="text-xl font-bold text-[#0D243C]">{shift.name}</h3>
            <p className="font-mono-telemetry flex items-center gap-2 text-xs text-[#627D98]">
              <Clock3 className="h-3.5 w-3.5 text-[#9A6D22]" />
              {formatIstWindow(shift.startTime, shift.endTime)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-[#D8E4F0] bg-[#FDF7E8] px-4 py-2.5 text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
                Handover Status
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[#8B5E1A]">{handoverSummary}</p>
            </div>
            <div className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-4 py-2.5 text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#627D98]">
                Assigned Duties
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#0D243C]">
                <AnimatedCounter value={dutyGroups.length} />
              </p>
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Urgent Exceptions Panel (Pinned at Top) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#334E68]">
            <Siren className="h-4 w-4 text-rose-600" />
            Urgent Open Exceptions ({urgentIncidents.length})
          </h3>
          <span className="text-xs text-[#627D98]">
            {onSelectIncident
              ? 'Click a case to acknowledge, note, or resolve'
              : 'Sorted by severity & ack status'}
          </span>
        </div>

        {urgentIncidents.length === 0 ? (
          <GlassCard className="p-4">
            <p className="text-xs text-[#627D98]">
              No open or unacknowledged incidents within your assigned shift scope.
            </p>
          </GlassCard>
        ) : (
          <div className="space-y-3">
            {urgentIncidents.map((incident) => (
              <div
                key={incident.id}
                role={onSelectIncident ? 'button' : undefined}
                tabIndex={onSelectIncident ? 0 : undefined}
                onClick={onSelectIncident ? () => onSelectIncident(incident.id) : undefined}
                onKeyDown={
                  onSelectIncident
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectIncident(incident.id);
                        }
                      }
                    : undefined
                }
                className={onSelectIncident ? 'cursor-pointer' : undefined}
              >
                <GlassCard
                  interactive={Boolean(onSelectIncident)}
                  accent={incident.severity === 'Critical' ? 'critical' : 'default'}
                  className="p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge state={incident.severity} />
                        <span className="rounded-md border border-[#D8E4F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#334E68]">
                          {incident.status}
                        </span>
                        {!incident.acknowledgedAt && (
                          <span className="rounded-md border border-rose-300 bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                            Unacknowledged
                          </span>
                        )}
                        <span className="text-xs text-[#627D98]">{incident.siteName}</span>
                      </div>

                      <p className="text-sm font-bold text-[#0D243C]">{incident.title}</p>

                      {incident.assetName && (
                        <p className="text-xs font-medium text-[#005B9F]">
                          Asset: {incident.assetName}
                        </p>
                      )}
                      {incident.nextAction && (
                        <p className="text-xs text-[#627D98]">
                          Next Action:{' '}
                          <span className="font-medium text-[#0D243C]">{incident.nextAction}</span>
                        </p>
                      )}
                    </div>

                    <div className="font-mono-telemetry text-right text-[11px] text-[#627D98]">
                      <p>Raised: {formatIstDateTime(incident.createdAt)}</p>
                      {incident.ackDueAt && <p>Ack Due: {formatIstDateTime(incident.ackDueAt)}</p>}
                      {onSelectIncident && (
                        <p className="mt-1.5 font-sans text-xs font-semibold text-[#005B9F]">
                          Inspect &amp; Act &rarr;
                        </p>
                      )}
                    </div>
                  </div>
                </GlassCard>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Assigned Duties Grid */}
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#334E68]">
          Assigned Responsibilities &amp; Scoped Assets
        </h3>

        <StaggerContainer className="grid gap-5 lg:grid-cols-2">
          {dutyGroups.map((group) => {
            const { title, Icon, accent } = getDutyMeta(group.dutyType);
            const canAcceptHandover =
              !isPreview && group.handoverStatus === 'Pending' && Boolean(onAcceptHandover);

            return (
              <StaggerItem key={group.dutyId}>
                <GlassCard accent={accent} className="flex h-full flex-col p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D8E4F0] pb-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C59648]/35 bg-[#FDF7E8] text-[#9A6D22]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
                          {title}
                        </p>
                        <h4 className="text-base font-bold text-[#0D243C]">
                          {group.assetGroupName}
                        </h4>
                        {group.backupUserName && (
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#627D98]">
                            <UserCheck className="h-3.5 w-3.5 text-[#005B9F]" />
                            Backup:{' '}
                            <span className="font-medium text-[#0D243C]">
                              {group.backupUserName}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <StatusBadge
                        state={mapHandoverBadge(group.handoverStatus)}
                        showPulse={false}
                        text={`Handover: ${group.handoverStatus}`}
                      />
                      {canAcceptHandover && (
                        <CommandButton
                          variant="primary"
                          size="sm"
                          icon={CheckCircle2}
                          loading={acceptingDutyId === group.dutyId}
                          onClick={() => void onAcceptHandover?.(group.dutyId)}
                        >
                          Accept Shift Handover
                        </CommandButton>
                      )}
                    </div>
                  </div>

                  {/* Health Summary */}
                  <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] py-2">
                      <p className="text-base font-bold text-[#0D243C]">
                        <AnimatedCounter value={group.assetCount} />
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-[#627D98]">
                        Total Assets
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 py-2">
                      <p className="text-base font-bold text-emerald-700">
                        <AnimatedCounter value={group.healthyAssetCount} />
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-emerald-700/80">
                        Online
                      </p>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 py-2">
                      <p className="text-base font-bold text-amber-700">
                        <AnimatedCounter value={group.attentionAssetCount} />
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-amber-700/80">
                        Attention
                      </p>
                    </div>
                  </div>

                  {/* Scoped Assets List */}
                  <div className="mt-4 max-h-60 space-y-2 overflow-y-auto pr-1">
                    {group.assets.length === 0 ? (
                      <p className="text-xs text-[#627D98]">
                        No matching assets configured in PostgreSQL for this group.
                      </p>
                    ) : (
                      group.assets.map((asset) => (
                        <div
                          key={asset.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#0D243C]">
                              {asset.name}
                            </p>
                            <p className="font-mono-telemetry truncate text-[11px] text-[#627D98]">
                              {asset.sourceIdentifier} &bull; {asset.siteName}
                            </p>
                          </div>
                          <StatusBadge
                            state={mapAssetBadge(asset.status)}
                            showPulse={asset.status !== 'Online'}
                            text={asset.status}
                          />
                        </div>
                      ))
                    )}
                  </div>

                  {/* Scoped Fleet Trips (when duty is Fleet) */}
                  {group.trips.length > 0 && (
                    <div className="mt-4 border-t border-[#D8E4F0] pt-3">
                      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9A6D22]">
                        <MapPin className="h-3.5 w-3.5" />
                        Active Fleet Trips ({group.trips.length})
                      </p>
                      <div className="space-y-1.5">
                        {group.trips.map((trip) => (
                          <div
                            key={trip.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-mono-telemetry font-semibold text-[#0D243C]">
                                {trip.vehicleNumber}
                              </span>{' '}
                              <span className="text-[#627D98]">({trip.tripReference})</span>
                            </div>
                            <div className="font-mono-telemetry text-[11px] font-medium text-[#005B9F]">
                              {trip.loadStatus} &bull; Dwell {trip.dwellMinutes}m
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </GlassCard>
              </StaggerItem>
            );
          })}
        </StaggerContainer>
      </section>
    </div>
  );
}
