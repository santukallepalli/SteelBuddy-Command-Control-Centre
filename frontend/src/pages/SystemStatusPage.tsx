import {
  AlertCircle,
  AlertOctagon,
  Building2,
  Clock3,
  Database,
  FileClock,
  LayoutGrid,
  RefreshCw,
  Server,
  Shield,
  Siren,
  Truck,
  Users,
} from 'lucide-react';
import { useSystemStatus } from '../context/SystemStatusContext';
import { AnimatedNumber } from '../components/common/AnimatedNumber';
import { PageTransition } from '../components/motion/PageTransition';
import { StaggerContainer } from '../components/motion/StaggerContainer';
import { StaggerItem } from '../components/motion/StaggerItem';
import { CommandButton } from '../components/ui/CommandButton';
import { EmptyState } from '../components/ui/EmptyState';
import { GlassCard } from '../components/ui/GlassCard';
import { MetricCard } from '../components/ui/MetricCard';
import { SkeletonCard } from '../components/ui/SkeletonCard';
import { StatusBadge } from '../components/ui/StatusBadge';

function formatIstTimestamp(isoDate: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(isoDate));
}

export function SystemStatusPage() {
  const {
    statusData,
    loading,
    errorMessage,
    apiReachable,
    apiBadgeState,
    dbBadgeState,
    dbStateLabel,
    refresh,
  } = useSystemStatus();

  const counts = statusData?.counts ?? null;
  const isInitialLoading = loading && statusData === null;
  const isDatabaseEmpty =
    counts !== null &&
    counts.sites === 0 &&
    counts.users === 0 &&
    counts.shifts === 0 &&
    counts.assets === 0 &&
    counts.activeAlerts === 0;

  return (
    <PageTransition className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#005B9F]">
            Control Room Diagnostics
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0D243C]">
            Live System Connectivity &amp; Telemetry
          </h2>
          <p className="mt-1 text-sm text-[#627D98]">
            Real-time health verification across React &rarr; .NET 10 Web API &rarr; PostgreSQL.
          </p>
        </div>

        <CommandButton
          variant="primary"
          size="md"
          icon={RefreshCw}
          loading={loading}
          onClick={() => void refresh()}
        >
          {loading ? 'Querying PostgreSQL...' : 'Refresh Status'}
        </CommandButton>
      </div>

      {/* Upgraded Error Banner (API Offline or 503 DB Unreachable) */}
      {errorMessage && (
        <GlassCard accent="critical" className="p-5">
          <div role="alert" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-300 bg-rose-100 text-rose-700">
                <AlertOctagon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-rose-900">
                  {apiReachable ? 'PostgreSQL Database Unreachable' : 'Backend API Offline'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-rose-800">
                  {errorMessage}
                </p>
              </div>
            </div>
            <CommandButton
              variant="primary"
              size="sm"
              icon={RefreshCw}
              loading={loading}
              onClick={() => void refresh()}
              className="shrink-0"
            >
              Retry Connection
            </CommandButton>
          </div>
        </GlassCard>
      )}

      {/* Connection Health Tiles */}
      <div className="grid gap-4 sm:grid-cols-2">
        <StatusBadge
          variant="tile"
          label="Backend API (.NET 10)"
          state={apiBadgeState}
          text={loading ? 'Checking...' : apiReachable ? 'Connected' : 'Offline'}
        />
        <StatusBadge
          variant="tile"
          label="PostgreSQL Database"
          state={dbBadgeState}
          text={loading ? 'Checking...' : dbStateLabel}
        />
      </div>

      {/* Empty Database State */}
      {isDatabaseEmpty && (
        <EmptyState
          icon={Database}
          title="Database connected. No records found yet."
          description="Run database/seed.sql manually against PostgreSQL to populate the Visakhapatnam operations dataset."
        />
      )}

      {/* Primary Live Database Row Counts */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#627D98]">
            Live Database Row Counts
          </h3>
          {statusData && (
            <span className="font-mono-telemetry text-xs text-[#627D98]">
              Last Checked: {formatIstTimestamp(statusData.checkedAt)} IST
            </span>
          )}
        </div>

        {isInitialLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <SkeletonCard key={index} variant="metric" />
            ))}
          </div>
        ) : (
          <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StaggerItem>
              <MetricCard
                label="Sites"
                value={counts?.sites ?? null}
                icon={Building2}
                accent="gold"
                subtitle="Configured active facilities"
              />
            </StaggerItem>
            <StaggerItem>
              <MetricCard
                label="Users"
                value={counts?.users ?? null}
                icon={Users}
                accent="cyan"
                subtitle="Registered operator accounts"
              />
            </StaggerItem>
            <StaggerItem>
              <MetricCard
                label="Shifts"
                value={counts?.shifts ?? null}
                icon={Clock3}
                accent="gold"
                subtitle="Scheduled & active windows"
              />
            </StaggerItem>
            <StaggerItem>
              <MetricCard
                label="Assets"
                value={counts?.assets ?? null}
                icon={Server}
                accent="cyan"
                subtitle="CCTV, fleet, NVR & BI"
              />
            </StaggerItem>
            <StaggerItem>
              <MetricCard
                label="Active Alerts"
                value={counts?.activeAlerts ?? null}
                icon={Siren}
                highlightAlert
                subtitle="Unresolved incident feed"
              />
            </StaggerItem>
          </StaggerContainer>
        )}
      </section>

      {/* Additional Telemetry & Schema Tables */}
      {isInitialLoading ? (
        <SkeletonCard variant="panel" />
      ) : (
        statusData && (
          <GlassCard accent="cyan" className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0D243C]">
                Schema Telemetry Breakdown
              </h3>
              <StatusBadge
                state="Low"
                showPulse={false}
                text="Live PostgreSQL Query"
              />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="flex items-center justify-between rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-[#334E68]">
                  <Shield className="h-3.5 w-3.5 text-[#9A6D22]" />
                  Roles
                </span>
                <span className="text-base font-bold text-[#0D243C]">
                  <AnimatedNumber value={statusData.counts.roles} />
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-[#334E68]">
                  <Truck className="h-3.5 w-3.5 text-[#005B9F]" />
                  Vehicles / Trips
                </span>
                <span className="text-base font-bold text-[#0D243C]">
                  <AnimatedNumber value={statusData.counts.vehiclesTrips} />
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-[#334E68]">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                  Total Incidents
                </span>
                <span className="text-base font-bold text-[#0D243C]">
                  <AnimatedNumber value={statusData.counts.totalIncidents} />
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-[#334E68]">
                  <LayoutGrid className="h-3.5 w-3.5 text-[#9A6D22]" />
                  Wall Layouts
                </span>
                <span className="text-base font-bold text-[#0D243C]">
                  <AnimatedNumber value={statusData.counts.wallLayouts} />
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-[#334E68]">
                  <FileClock className="h-3.5 w-3.5 text-[#005B9F]" />
                  Audit Logs
                </span>
                <span className="text-base font-bold text-[#0D243C]">
                  <AnimatedNumber value={statusData.counts.auditLogs} />
                </span>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#D8E4F0] pt-4 text-xs text-[#627D98]">
              <span className="font-mono-telemetry">
                Engine: {statusData.databaseVersion ?? 'PostgreSQL'}
              </span>
              <span className="font-mono-telemetry">
                UTC: {new Date(statusData.checkedAt).toISOString()}
              </span>
            </div>
          </GlassCard>
        )
      )}
    </PageTransition>
  );
}
