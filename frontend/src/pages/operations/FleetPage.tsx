import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Edit3,
  Fuel,
  Gauge,
  MapPin,
  Navigation,
  Package,
  Plus,
  Radio,
  RefreshCw,
  Satellite,
  Search,
  Truck,
  Zap,
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import {
  createFleetTrip,
  getFleetTrips,
  getLiveFleet,
  recordGpsFix,
  refreshLiveFleet,
  updateFleetTrip,
} from '../../api/operationsApi';
import { useAuth } from '../../context/AuthContext';
import type {
  FleetTrip,
  FleetTripsResponse,
  LiveFleetResponse,
  LoadStatus,
  Way4TrackStatus,
  Way4TrackVehicle,
} from '../../types/operations';
import { formatIstDateTime, toLocalDateTimeInputValue } from '../../utils/dateTime';
import { getLiveTruckVisualMeta } from '../../utils/fleetStatus';
import { LiveFleetMap, type LiveFleetMapVehicle } from '../../components/fleet/LiveFleetMap';
import { PageTransition } from '../../components/motion/PageTransition';
import { StaggerContainer } from '../../components/motion/StaggerContainer';
import { StaggerItem } from '../../components/motion/StaggerItem';
import { CommandButton } from '../../components/ui/CommandButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { GlassCard } from '../../components/ui/GlassCard';
import { MetricCard } from '../../components/ui/MetricCard';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { SkeletonCard } from '../../components/ui/SkeletonCard';
import { StatusBadge } from '../../components/ui/StatusBadge';

const loadStatuses: LoadStatus[] = ['Loaded', 'Empty', 'Unknown'];
const editTripRoles = ['PlatformAdmin', 'ShiftSupervisor', 'FleetEngineer'];
const gpsFixRoles = ['PlatformAdmin', 'ShiftSupervisor', 'FleetEngineer', 'IntegrationSupport'];

function loadStatusBadgeClass(status: LoadStatus): string {
  switch (status) {
    case 'Loaded':
      return 'border-emerald-300 bg-emerald-50 text-emerald-800';
    case 'Empty':
      return 'border-[#005B9F]/30 bg-[#EBF3FB] text-[#005B9F]';
    case 'Unknown':
      return 'border-slate-300 bg-slate-100 text-[#334E68]';
  }
}

function telemetryStatusBadgeClass(status: Way4TrackStatus): string {
  return getLiveTruckVisualMeta(status).pillClass;
}

function getLiveVehicleMapId(vehicle: Way4TrackVehicle): string {
  return vehicle.matchedTripId ?? `w4t:${vehicle.imei || vehicle.vehicleNo}`;
}

function formatBoolPillText(label: string, value: boolean | null, rawState: string | null): string {
  if (value === true) {
    return `${label}: ON`;
  }
  if (value === false) {
    return `${label}: OFF`;
  }
  return `${label}: ${rawState ?? '—'}`;
}

const fieldClass =
  'w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] placeholder:text-[#94A3B8] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15';

export function FleetPage() {
  const { hasRole } = useAuth();
  const canEditTrips = editTripRoles.some((r) => hasRole(r));
  const canRecordGps = gpsFixRoles.some((r) => hasRole(r));

  const [data, setData] = useState<FleetTripsResponse | null>(null);
  const [liveFleet, setLiveFleet] = useState<LiveFleetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshingLive, setRefreshingLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'warning'; text: string } | null>(
    null
  );

  // Filters
  const [siteFilter, setSiteFilter] = useState('');
  const [loadStatusFilter, setLoadStatusFilter] = useState<LoadStatus | ''>('');
  const [staleOnly, setStaleOnly] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [showAllRegisteredTrips, setShowAllRegisteredTrips] = useState(false);

  // Create / Edit Trip modal
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<FleetTrip | null>(null);
  const [tripSiteId, setTripSiteId] = useState('');
  const [tripAssetId, setTripAssetId] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [trackerId, setTrackerId] = useState('');
  const [tripReference, setTripReference] = useState('');
  const [tripLoadStatus, setTripLoadStatus] = useState<LoadStatus>('Loaded');
  const [tripEta, setTripEta] = useState('');
  const [tripDwellMinutes, setTripDwellMinutes] = useState('0');
  const [initialLat, setInitialLat] = useState('');
  const [initialLng, setInitialLng] = useState('');
  const [tripFormError, setTripFormError] = useState<string | null>(null);
  const [savingTrip, setSavingTrip] = useState(false);

  // GPS Fix modal
  const [gpsTrip, setGpsTrip] = useState<FleetTrip | null>(null);
  const [gpsLat, setGpsLat] = useState('');
  const [gpsLng, setGpsLng] = useState('');
  const [gpsObservedAt, setGpsObservedAt] = useState('');
  const [gpsLoadStatus, setGpsLoadStatus] = useState<LoadStatus | ''>('');
  const [gpsDwell, setGpsDwell] = useState('');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsLateNotice, setGpsLateNotice] = useState<string | null>(null);
  const [submittingGps, setSubmittingGps] = useState(false);

  const loadTrips = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }

      const [tripsResult, liveResult] = await Promise.allSettled([
        getFleetTrips({
          siteId: siteFilter || undefined,
          loadStatus: loadStatusFilter,
          staleOnly,
          search: searchTerm,
        }),
        getLiveFleet({
          staleOnly,
          search: searchTerm,
        }),
      ]);

      if (tripsResult.status === 'fulfilled') {
        setData(tripsResult.value);
        setError(null);
      } else if (!silent) {
        setError(
          extractApiErrorMessage(tripsResult.reason, 'Failed to load Fleet GPS monitoring board.')
        );
      }

      if (liveResult.status === 'fulfilled') {
        setLiveFleet(liveResult.value);
        setLiveError(null);
      } else if (!silent) {
        setLiveError(
          extractApiErrorMessage(liveResult.reason, 'Unable to load live Way4Track telemetry.')
        );
      }

      if (!silent) {
        setLoading(false);
      }
    },
    [siteFilter, loadStatusFilter, staleOnly, searchTerm]
  );

  useEffect(() => {
    void loadTrips(false);
  }, [loadTrips]);

  const uiPollIntervalMs = 20000;
  const backendSyncSeconds = liveFleet?.pollIntervalSeconds ?? 65;

  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadTrips(true);
    }, uiPollIntervalMs);
    return () => window.clearInterval(timer);
  }, [loadTrips, uiPollIntervalMs]);

  const handleManualRefresh = async () => {
    setRefreshingLive(true);
    setLiveError(null);
    try {
      if (canRecordGps) {
        await refreshLiveFleet();
      }
      await loadTrips(true);
    } catch (err) {
      setLiveError(
        extractApiErrorMessage(err, 'Failed to trigger live Way4Track GPS refresh.')
      );
      await loadTrips(true);
    } finally {
      setRefreshingLive(false);
    }
  };

  const openCreateTripModal = () => {
    setEditingTrip(null);
    const defaultSite = siteFilter || data?.sites[0]?.id || '';
    setTripSiteId(defaultSite);
    setTripAssetId('');
    setVehicleNumber('');
    setTrackerId('');
    setTripReference('');
    setTripLoadStatus('Loaded');
    setTripEta('');
    setTripDwellMinutes('0');
    setInitialLat('');
    setInitialLng('');
    setTripFormError(null);
    setTripModalOpen(true);
  };

  const openEditTripModal = (trip: FleetTrip) => {
    setEditingTrip(trip);
    setTripSiteId(trip.siteId);
    setTripAssetId(trip.assetId ?? '');
    setVehicleNumber(trip.vehicleNumber);
    setTrackerId(trip.trackerId);
    setTripReference(trip.tripReference);
    setTripLoadStatus(trip.loadStatus);
    setTripEta(trip.eta ? toLocalDateTimeInputValue(new Date(trip.eta)) : '');
    setTripDwellMinutes(String(trip.dwellMinutes));
    setInitialLat('');
    setInitialLng('');
    setTripFormError(null);
    setTripModalOpen(true);
  };

  const handleSaveTrip = async (e: FormEvent) => {
    e.preventDefault();
    setTripFormError(null);

    if (!tripSiteId || !vehicleNumber.trim() || !trackerId.trim() || !tripReference.trim()) {
      setTripFormError('Site, vehicle number, tracker ID, and trip reference are required.');
      return;
    }

    const dwell = Number(tripDwellMinutes);
    if (!Number.isInteger(dwell) || dwell < 0) {
      setTripFormError('Dwell minutes must be a non-negative whole number.');
      return;
    }

    const parsedLat = initialLat.trim() !== '' ? Number(initialLat) : null;
    const parsedLng = initialLng.trim() !== '' ? Number(initialLng) : null;
    if ((parsedLat !== null && Number.isNaN(parsedLat)) || (parsedLng !== null && Number.isNaN(parsedLng))) {
      setTripFormError('Initial coordinates must be valid decimal numbers.');
      return;
    }

    setSavingTrip(true);
    try {
      const isoEta = tripEta ? new Date(tripEta).toISOString() : null;
      if (editingTrip) {
        const updated = await updateFleetTrip(editingTrip.id, {
          siteId: tripSiteId,
          assetId: tripAssetId || null,
          clearAssetLink: !tripAssetId,
          vehicleNumber: vehicleNumber.trim(),
          trackerId: trackerId.trim(),
          tripReference: tripReference.trim(),
          loadStatus: tripLoadStatus,
          eta: isoEta,
          clearEta: !tripEta,
          dwellMinutes: dwell,
        });
        setFeedback({
          kind: 'success',
          text: `Updated trip ${updated.tripReference} (${updated.vehicleNumber}).`,
        });
      } else {
        const created = await createFleetTrip({
          siteId: tripSiteId,
          assetId: tripAssetId || null,
          vehicleNumber: vehicleNumber.trim(),
          trackerId: trackerId.trim(),
          tripReference: tripReference.trim(),
          loadStatus: tripLoadStatus,
          eta: isoEta,
          dwellMinutes: dwell,
          lastLat: parsedLat,
          lastLng: parsedLng,
        });
        setFeedback({
          kind: 'success',
          text: `Registered new trip ${created.tripReference} (${created.vehicleNumber}).`,
        });
      }
      setTripModalOpen(false);
      await loadTrips();
    } catch (err) {
      setTripFormError(extractApiErrorMessage(err, 'Unable to save fleet trip.'));
    } finally {
      setSavingTrip(false);
    }
  };

  const openGpsModal = (trip: FleetTrip) => {
    setGpsTrip(trip);
    setGpsLat(trip.lastLat !== null ? String(trip.lastLat) : '17.686815');
    setGpsLng(trip.lastLng !== null ? String(trip.lastLng) : '83.218482');
    setGpsObservedAt(toLocalDateTimeInputValue(new Date()));
    setGpsLoadStatus(trip.loadStatus);
    setGpsDwell(String(trip.dwellMinutes));
    setGpsError(null);
    setGpsLateNotice(null);
  };

  const handleRecordGps = async (e: FormEvent) => {
    e.preventDefault();
    if (!gpsTrip) {
      return;
    }
    setGpsError(null);
    setGpsLateNotice(null);

    const lat = Number(gpsLat);
    const lng = Number(gpsLng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      setGpsError('Latitude and longitude must be valid numbers.');
      return;
    }

    const dwell = gpsDwell.trim() !== '' ? Number(gpsDwell) : null;
    if (dwell !== null && (!Number.isInteger(dwell) || dwell < 0)) {
      setGpsError('Dwell minutes must be a non-negative integer.');
      return;
    }

    setSubmittingGps(true);
    try {
      const result = await recordGpsFix(gpsTrip.id, {
        lat,
        lng,
        observedAt: gpsObservedAt ? new Date(gpsObservedAt).toISOString() : null,
        loadStatus: gpsLoadStatus || null,
        dwellMinutes: dwell,
      });

      setGpsTrip(result.trip);
      await loadTrips();

      if (result.ignoredAsLateFix) {
        const notice =
          result.reason ??
          'Late GPS fix ignored (TRIP-04): newer coordinates preserved.';
        setGpsLateNotice(notice);
        setFeedback({ kind: 'warning', text: `${result.trip.vehicleNumber}: ${notice}` });
      } else {
        setSelectedTripId(result.trip.id);
        setFeedback({
          kind: 'success',
          text: `Recorded fresh GPS fix for ${result.trip.vehicleNumber} (${result.trip.lastLat}, ${result.trip.lastLng}).`,
        });
        setGpsTrip(null);
      }
    } catch (err) {
      setGpsError(extractApiErrorMessage(err, 'Failed to record GPS fix.'));
    } finally {
      setSubmittingGps(false);
    }
  };

  const trips = data?.trips ?? [];
  const isWay4TrackConfigured =
    liveFleet !== null && liveFleet.providerStatus !== 'unconfigured';

  const liveVehicles = useMemo(
    () =>
      (liveFleet?.vehicles ?? []).filter(
        (v) => !siteFilter || !v.matchedSiteId || v.matchedSiteId === siteFilter
      ),
    [liveFleet?.vehicles, siteFilter]
  );

  const availableVehicles = (data?.vehicleAssets ?? []).filter(
    (v) => !tripSiteId || v.siteId === tripSiteId
  );

  const tripLookup = useMemo(() => {
    const byId = new Map<string, FleetTrip>();
    const byVehicleNo = new Map<string, FleetTrip>();
    for (const trip of trips) {
      byId.set(trip.id, trip);
      if (trip.vehicleNumber) {
        byVehicleNo.set(trip.vehicleNumber.toUpperCase(), trip);
      }
    }
    return { byId, byVehicleNo };
  }, [trips]);

  const displayedTrips = useMemo(() => {
    if (!isWay4TrackConfigured || showAllRegisteredTrips) {
      return trips;
    }

    const liveVehicleNos = new Set(liveVehicles.map((v) => v.vehicleNo.toUpperCase()));
    const liveTripIds = new Set(
      liveVehicles.map((v) => v.matchedTripId).filter((id): id is string => Boolean(id))
    );

    return trips.filter(
      (t) => liveTripIds.has(t.id) || liveVehicleNos.has(t.vehicleNumber.toUpperCase())
    );
  }, [isWay4TrackConfigured, showAllRegisteredTrips, trips, liveVehicles]);

  const mapVehicles = useMemo<LiveFleetMapVehicle[]>(() => {
    if (isWay4TrackConfigured) {
      return liveVehicles.map((v) => {
        const matchedTrip =
          (v.matchedTripId ? tripLookup.byId.get(v.matchedTripId) : undefined) ??
          tripLookup.byVehicleNo.get(v.vehicleNo.toUpperCase());

        return {
          id: getLiveVehicleMapId(v),
          vehicleNumber: v.vehicleNo,
          trackerId: v.imei || matchedTrip?.trackerId || v.vehicleNo,
          tripReference:
            matchedTrip?.tripReference ?? v.tripReference ?? v.branch ?? 'Way4Track Live Feed',
          lat: v.latitude,
          lng: v.longitude,
          loadStatus: matchedTrip?.loadStatus ?? v.loadStatus ?? 'Unknown',
          isStale: v.isStale,
          signalAgeMinutes: v.signalAgeMinutes,
          eta: matchedTrip?.eta ?? null,
          dwellMinutes: matchedTrip?.dwellMinutes ?? 0,
          siteName: matchedTrip?.siteName ?? v.matchedSiteName ?? v.branch ?? undefined,
          telemetryStatus: v.normalizedStatus,
          speedKmh: v.speedKmh,
          headingDegrees: v.headingDegrees,
          ignitionOn: v.ignitionOn,
          powerOn: v.powerOn,
          gpsFixOn: v.gpsFixOn,
          satelliteCount: v.satelliteCount,
          fuelLevel: v.fuelLevel,
          odometerKm: v.odometerKm,
          externalVoltage: v.externalVoltage,
          location: v.location,
          vehicleType: v.vehicleType,
          deviceModel: v.deviceModel,
          gpsActualTimeUtc: v.gpsActualTimeUtc,
        };
      });
    }

    return trips.map((t) => ({
      id: t.id,
      vehicleNumber: t.vehicleNumber,
      trackerId: t.trackerId,
      tripReference: t.tripReference,
      lat: t.lastLat,
      lng: t.lastLng,
      loadStatus: t.loadStatus,
      isStale: t.isStale,
      signalAgeMinutes: t.signalAgeMinutes,
      eta: t.eta,
      dwellMinutes: t.dwellMinutes,
      siteName: t.siteName,
    }));
  }, [isWay4TrackConfigured, liveVehicles, tripLookup, trips]);

  useEffect(() => {
    if (
      selectedTripId &&
      !mapVehicles.some((m) => m.id === selectedTripId) &&
      !displayedTrips.some((t) => t.id === selectedTripId)
    ) {
      setSelectedTripId(null);
    }
  }, [mapVehicles, displayedTrips, selectedTripId]);

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#005B9F]">
            Stockyard Haulage &amp; GPS Telemetry
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0D243C]">
            Fleet GPS Monitoring
          </h2>
          <p className="mt-1 text-sm text-[#627D98]">
            Tracker-to-trip assignments, load states, ETA &amp; dwell telemetry, stale tracker flags, and out-of-order GPS protection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEditTrips && (
            <CommandButton
              variant="secondary"
              size="md"
              icon={Plus}
              onClick={openCreateTripModal}
            >
              Register Trip
            </CommandButton>
          )}
          <CommandButton
            variant="primary"
            size="md"
            icon={RefreshCw}
            loading={loading || refreshingLive}
            onClick={() => void handleManualRefresh()}
          >
            {refreshingLive ? 'Syncing GPS...' : 'Refresh Fleet'}
          </CommandButton>
        </div>
      </div>

      {/* Live Way4Track Sync Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D8E4F0] bg-white px-4 py-2.5 text-xs shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0D243C]">
            <Radio className="h-3.5 w-3.5 text-[#005B9F]" />
            Way4Track Telematics
          </span>
          {liveFleet?.providerStatus === 'ok' ? (
            <StatusBadge state="Online" text={`Connected • ${liveFleet.summary.totalVehicles} unit(s)`} />
          ) : liveFleet?.providerStatus === 'degraded' ? (
            <StatusBadge state="Warning" text="Degraded (Cached Positions)" />
          ) : (
            <StatusBadge state="Degraded" text="Unconfigured" />
          )}
          <span className="text-[11px] text-[#627D98]">
            {isWay4TrackConfigured
              ? `Upstream GPS sync every ${backendSyncSeconds}s • UI refresh every ${uiPollIntervalMs / 1000}s`
              : `Auto-refresh every ${uiPollIntervalMs / 1000}s`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono-telemetry text-[11px] text-[#334E68]">
          <span>
            Last Synced:{' '}
            <strong className="text-[#0D243C]">
              {liveFleet?.lastSyncedAtUtc ? formatIstDateTime(liveFleet.lastSyncedAtUtc) : 'Pending'}
            </strong>
          </span>
        </div>
      </div>

      {(liveError || liveFleet?.providerStatus === 'degraded') && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Way4Track Live Sync Warning:</strong>{' '}
              {liveError ?? liveFleet?.lastError ?? 'Upstream GPS API is temporarily unreachable.'}{' '}
              Showing last known vehicle telemetry.
            </span>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.kind === 'warning'
              ? 'border-amber-300 bg-amber-50 text-amber-800'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.kind === 'warning' ? (
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      {loading && !data && !liveFleet ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : isWay4TrackConfigured && liveFleet ? (
        <StaggerContainer className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StaggerItem>
            <MetricCard label="Live Units" value={liveFleet.summary.totalVehicles} icon={Truck} />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Moving"
              value={liveFleet.summary.movingCount}
              icon={Navigation}
              accent="cyan"
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard label="Idle" value={liveFleet.summary.idleCount} icon={Radio} />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Ignition On"
              value={liveFleet.summary.ignitionOnCount}
              icon={Zap}
              accent="gold"
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Stale Signals"
              value={liveFleet.summary.staleCount}
              icon={Clock3}
              highlightAlert
              subtitle={`GPS age > ${liveFleet.staleThresholdMinutes}m`}
            />
          </StaggerItem>
        </StaggerContainer>
      ) : data ? (
        <StaggerContainer className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StaggerItem>
            <MetricCard label="Active Trips" value={data.summary.totalTrips} icon={Truck} />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Loaded"
              value={data.summary.loadedCount}
              icon={Package}
              accent="cyan"
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard label="Empty" value={data.summary.emptyCount} icon={Navigation} />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Unknown Load"
              value={data.summary.unknownLoadCount}
              icon={AlertTriangle}
              highlightAlert
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Stale Trackers"
              value={data.summary.staleTrackersCount}
              icon={Clock3}
              highlightAlert
              subtitle={`GPS age > ${data.staleThresholdMinutes}m`}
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
              className={fieldClass}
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
              Load Status
            </label>
            <select
              value={loadStatusFilter}
              onChange={(e) => setLoadStatusFilter(e.target.value as LoadStatus | '')}
              className={fieldClass}
            >
              <option value="">All Load States</option>
              {loadStatuses.map((ls) => (
                <option key={ls} value={ls}>
                  {ls}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#627D98]">
              Search Vehicle / Tracker / Trip
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#627D98]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="AP39TK4412, GPS-VIZ-001, TRIP..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2 pr-3 pl-8 text-xs text-[#0D243C] placeholder:text-[#94A3B8] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15"
              />
            </div>
          </div>

          <div className="flex items-end">
            <label className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#334E68]">
              <span>Stale Trackers Only</span>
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

      {/* Live Daylight OpenStreetMap Fleet Map */}
      {loading && !data ? (
        <GlassCard accent="cyan" className="space-y-3 p-4 sm:p-5">
          <div className="flex items-center justify-between animate-pulse">
            <div className="h-3.5 w-48 rounded bg-slate-200" />
            <div className="h-3 w-56 rounded bg-slate-200" />
          </div>
          <div
            aria-hidden="true"
            className="relative h-[380px] w-full overflow-hidden rounded-2xl border border-[#D8E4F0] bg-[#EBF3FB]/75 p-3 sm:h-[420px] animate-pulse"
          >
            <div className="h-7 w-56 rounded-xl border border-[#D8E4F0] bg-white/85" />
            <div className="absolute top-3 right-3 h-8 w-24 rounded-xl border border-[#D8E4F0] bg-white/85" />
          </div>
        </GlassCard>
      ) : (
        <GlassCard accent="cyan" className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#005B9F]" />
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D243C]">
                Live Fleet GPS Map ({mapVehicles.filter((v) => v.lat !== null && v.lng !== null).length}{' '}
                pinned)
              </h3>
            </div>
            <span className="text-[11px] text-[#627D98]">
              Click a truck pin or trip card to synchronize and fly to position
            </span>
          </div>

          <LiveFleetMap
            vehicles={mapVehicles}
            selectedVehicleId={selectedTripId}
            onSelectVehicle={(id) => setSelectedTripId(id)}
            heightClass="h-[380px] sm:h-[420px]"
          />
        </GlassCard>
      )}

      {/* Live Way4Track Telemetry Cards */}
      {isWay4TrackConfigured && liveVehicles.length === 0 && !loading ? (
        <EmptyState
          title="No live Way4Track vehicles match your filters"
          description="Clear search or stale filters, or click Refresh Fleet to sync the latest telemetry."
          icon={Truck}
        />
      ) : liveVehicles.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0D243C]">
              Live Way4Track Telematics ({liveVehicles.length})
            </h3>
            <span className="font-mono-telemetry text-[11px] text-[#627D98]">
              Moving: {liveFleet?.summary.movingCount ?? 0} &bull; Idle:{' '}
              {liveFleet?.summary.idleCount ?? 0} &bull; Stopped:{' '}
              {(liveFleet?.summary.stoppedCount ?? 0) + (liveFleet?.summary.offlineCount ?? 0)} &bull; IGN On:{' '}
              {liveFleet?.summary.ignitionOnCount ?? 0}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {liveVehicles.map((v) => {
              const mapId = getLiveVehicleMapId(v);
              const isSelected = selectedTripId === mapId;
              const statusMeta = getLiveTruckVisualMeta(v.normalizedStatus);
              const primaryFuelSensor = v.fuelSensors[0]?.portName ?? 'Fuel';

              return (
                <div
                  key={mapId}
                  onClick={() => setSelectedTripId(mapId)}
                  className="cursor-pointer rounded-2xl"
                >
                  <GlassCard
                    interactive
                    accent={statusMeta.cardAccent}
                    className={`p-5 ${
                      isSelected
                        ? 'ring-2 ring-[#C59648] shadow-[0_10px_28px_-8px_rgba(184,134,53,0.28)]'
                        : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-telemetry text-base font-bold text-[#0D243C]">
                            {v.vehicleNo}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${telemetryStatusBadgeClass(
                              v.normalizedStatus
                            )}`}
                          >
                            {statusMeta.label}
                          </span>
                          {v.isStale && <StatusBadge state="Stale" text="Stale Signal" />}
                          {isSelected && (
                            <span className="rounded-full border border-[#C59648]/45 bg-[#FDF7E8] px-2 py-0.5 text-[10px] font-semibold text-[#8B5E1A]">
                              Focused on Map
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[#334E68]">
                          {[v.vehicleType, v.deviceModel].filter(Boolean).join(' • ') || 'GPS Tracker Unit'}{' '}
                          &bull;{' '}
                          <span className="font-mono-telemetry text-[#005B9F]">
                            IMEI {v.imei || '—'}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono-telemetry font-semibold ${
                            v.ignitionOn
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'border-slate-300 bg-slate-100 text-[#475569]'
                          }`}
                        >
                          {formatBoolPillText('IGN', v.ignitionOn, v.ignitionState)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono-telemetry font-semibold ${
                            v.powerOn
                              ? 'border-sky-300 bg-sky-50 text-[#005B9F]'
                              : 'border-rose-300 bg-rose-50 text-rose-800'
                          }`}
                        >
                          {formatBoolPillText('PWR', v.powerOn, v.powerState)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg border border-[#D8E4F0] bg-[#F8FAFC] px-2 py-0.5 font-mono-telemetry text-[#334E68]">
                          <Satellite className="h-3 w-3 text-[#005B9F]" />
                          {v.gpsFixOn ? 'GPS ON' : v.gpsState ?? 'GPS'}
                          {v.satelliteCount !== null ? ` (${v.satelliteCount} sats)` : ''}
                        </span>
                      </div>
                    </div>

                    {v.location && (
                      <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0D243C]">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#005B9F]" />
                        <span className="leading-snug">{v.location}</span>
                      </div>
                    )}

                    <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3.5 text-xs sm:grid-cols-3">
                      <div>
                        <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#627D98]">
                          <Gauge className="h-3 w-3" />
                          Speed / Heading
                        </span>
                        <span className="mt-0.5 block font-mono-telemetry font-semibold text-[#0D243C]">
                          {v.speedKmh !== null ? `${v.speedKmh} km/h` : '—'}
                          {v.headingDegrees !== null ? ` • ${Math.round(v.headingDegrees)}°` : ''}
                        </span>
                      </div>

                      <div>
                        <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#627D98]">
                          <Fuel className="h-3 w-3" />
                          {primaryFuelSensor}
                        </span>
                        <span className="mt-0.5 block font-mono-telemetry font-semibold text-[#005B9F]">
                          {v.fuelLevel !== null ? `${v.fuelLevel}` : '—'}
                        </span>
                      </div>

                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                          Odometer
                        </span>
                        <span className="mt-0.5 block font-mono-telemetry font-semibold text-[#0D243C]">
                          {v.odometerKm !== null ? `${v.odometerKm.toLocaleString('en-IN')} km` : '—'}
                        </span>
                      </div>

                      <div>
                        <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#627D98]">
                          <Zap className="h-3 w-3" />
                          External Voltage
                        </span>
                        <span className="mt-0.5 block font-mono-telemetry font-medium text-[#0D243C]">
                          {v.externalVoltage !== null ? `${v.externalVoltage.toFixed(2)} V` : '—'}
                        </span>
                      </div>

                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                          GPS Time (IST)
                        </span>
                        <span className="mt-0.5 block font-mono-telemetry text-[#334E68]">
                          {formatIstDateTime(v.gpsActualTimeUtc ?? v.deviceDatetimeUtc)}
                        </span>
                        {v.signalAgeMinutes !== null && (
                          <span
                            className={`text-[10px] font-mono-telemetry font-semibold ${
                              v.isStale ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            Signal age: {Math.round(v.signalAgeMinutes)}m
                          </span>
                        )}
                      </div>

                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                          Coordinates (Lat, Lng)
                        </span>
                        <span className="mt-0.5 block font-mono-telemetry font-medium text-[#0D243C]">
                          {v.latitude !== null && v.longitude !== null
                            ? `${v.latitude.toFixed(5)}, ${v.longitude.toFixed(5)}`
                            : 'No Fix'}
                        </span>
                      </div>
                    </div>
                  </GlassCard>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Live Fleet Board (Registered Haulage Trips) */}
      {(displayedTrips.length > 0 || !isWay4TrackConfigured || trips.length > 0) && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#627D98]">
              Registered Haulage Trips ({displayedTrips.length})
            </h3>
            {isWay4TrackConfigured && trips.length > displayedTrips.length && (
              <button
                type="button"
                onClick={() => setShowAllRegisteredTrips((prev) => !prev)}
                className="cursor-pointer rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#334E68] transition hover:border-[#005B9F] hover:text-[#005B9F]"
              >
                {showAllRegisteredTrips
                  ? 'Hide Unmatched DB Trips'
                  : `Show Unmatched / Seeded Trips (${trips.length})`}
              </button>
            )}
            {isWay4TrackConfigured && showAllRegisteredTrips && (
              <button
                type="button"
                onClick={() => setShowAllRegisteredTrips(false)}
                className="cursor-pointer rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#334E68] transition hover:border-[#005B9F] hover:text-[#005B9F]"
              >
                Hide Unmatched Trips
              </button>
            )}
          </div>

          {loading && !data ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  aria-hidden="true"
                  className="rounded-2xl border border-[#D8E4F0] bg-white p-5 shadow-xs animate-pulse"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-4 w-32 rounded bg-slate-200" />
                    <div className="h-5 w-16 rounded-full bg-slate-200" />
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-3">
                    <div className="h-8 rounded-lg bg-slate-100" />
                    <div className="h-8 rounded-lg bg-slate-100" />
                    <div className="h-8 rounded-lg bg-slate-100" />
                  </div>
                  <div className="mt-4 flex justify-between border-t border-[#E2E8F0] pt-3">
                    <div className="h-3 w-28 rounded bg-slate-200" />
                    <div className="h-6 w-20 rounded-lg bg-slate-200" />
                  </div>
                </div>
              ))}
            </div>
          ) : displayedTrips.length === 0 ? (
            isWay4TrackConfigured ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white/70 px-4 py-3 text-xs text-[#627D98]">
                Active Way4Track units are shown in the live map and telemetry cards above. No
                matching PostgreSQL haulage trips are currently linked.
              </div>
            ) : (
              <EmptyState
                title="No fleet trips match your filters"
                description="Clear search or stale filters, or register a new haulage trip."
                icon={Truck}
              />
            )
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {displayedTrips.map((trip) => {
            const isSelected = selectedTripId === trip.id;
            return (
              <div
                key={trip.id}
                onClick={() => setSelectedTripId(trip.id)}
                className="cursor-pointer rounded-2xl"
              >
                <GlassCard
                  interactive
                  accent={isSelected ? 'gold' : trip.isStale ? 'gold' : 'cyan'}
                  className={`p-5 ${
                    isSelected
                      ? 'ring-2 ring-[#C59648] shadow-[0_10px_28px_-8px_rgba(184,134,53,0.28)]'
                      : ''
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-telemetry text-base font-bold text-[#0D243C]">
                          {trip.vehicleNumber}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${loadStatusBadgeClass(
                            trip.loadStatus
                          )}`}
                        >
                          {trip.loadStatus}
                        </span>
                        {trip.isStale && <StatusBadge state="Stale" text="Stale Tracker" />}
                        {isSelected && (
                          <span className="rounded-full border border-[#C59648]/45 bg-[#FDF7E8] px-2 py-0.5 text-[10px] font-semibold text-[#8B5E1A]">
                            Focused on Map
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#334E68]">
                        {trip.assetName ?? 'Unlinked Tracker Unit'} &bull;{' '}
                        <span className="text-[#627D98]">{trip.siteName}</span>
                      </p>
                    </div>

                    <div
                      className="flex items-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canRecordGps && (
                        <CommandButton
                          variant="primary"
                          size="sm"
                          icon={MapPin}
                          onClick={() => openGpsModal(trip)}
                        >
                          GPS Fix
                        </CommandButton>
                      )}
                      {canEditTrips && (
                        <CommandButton
                          variant="secondary"
                          size="sm"
                          icon={Edit3}
                          onClick={() => openEditTripModal(trip)}
                        >
                          Edit
                        </CommandButton>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3.5 text-xs sm:grid-cols-3">
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                        Trip Ref
                      </span>
                      <span className="mt-0.5 block font-mono-telemetry font-medium text-[#0D243C]">
                        {trip.tripReference}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                        Tracker ID
                      </span>
                      <span className="mt-0.5 block font-mono-telemetry font-semibold text-[#005B9F]">
                        {trip.trackerId}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                        Coordinates (Lat, Lng)
                      </span>
                      <span className="mt-0.5 block font-mono-telemetry font-medium text-[#0D243C]">
                        {trip.lastLat !== null && trip.lastLng !== null
                          ? `${trip.lastLat.toFixed(6)}, ${trip.lastLng.toFixed(6)}`
                          : 'No GPS Fix Yet'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                        Last GPS Fix (IST)
                      </span>
                      <span className="mt-0.5 block font-mono-telemetry text-[#334E68]">
                        {formatIstDateTime(trip.lastGpsAt)}
                      </span>
                      {trip.signalAgeMinutes !== null && (
                        <span
                          className={`text-[10px] font-mono-telemetry font-semibold ${
                            trip.isStale ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          Signal age: {Math.round(trip.signalAgeMinutes)}m
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                        ETA (IST)
                      </span>
                      <span className="mt-0.5 block font-mono-telemetry text-[#334E68]">
                        {formatIstDateTime(trip.eta)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-[#627D98]">
                        Dwell Time
                      </span>
                      <span className="mt-0.5 block font-mono-telemetry font-medium text-[#0D243C]">
                        {trip.dwellMinutes} min
                      </span>
                    </div>
                  </div>
                </GlassCard>
              </div>
            );
          })}
            </div>
          )}
        </div>
      )}

      {/* Register / Edit Trip Modal */}
      <ModalDialog
        open={tripModalOpen}
        onClose={() => setTripModalOpen(false)}
        title={editingTrip ? `Edit Trip • ${editingTrip.tripReference}` : 'Register Vehicle Trip'}
        subtitle="Persist live tracker-to-trip metadata in PostgreSQL."
      >
        <form onSubmit={handleSaveTrip} className="space-y-4">
          {tripFormError && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {tripFormError}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">Site</label>
              <select
                value={tripSiteId}
                onChange={(e) => {
                  setTripSiteId(e.target.value);
                  setTripAssetId('');
                }}
                required
                className={fieldClass}
              >
                <option value="">Select site...</option>
                {(data?.sites ?? []).map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                Linked Vehicle Asset (optional)
              </label>
              <select
                value={tripAssetId}
                onChange={(e) => setTripAssetId(e.target.value)}
                className={fieldClass}
              >
                <option value="">No linked asset</option>
                {availableVehicles.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.name} ({asset.sourceIdentifier})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                Vehicle Number
              </label>
              <input
                type="text"
                required
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
                placeholder="AP39TK4412"
                className={fieldClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                Tracker ID
              </label>
              <input
                type="text"
                required
                value={trackerId}
                onChange={(e) => setTrackerId(e.target.value)}
                placeholder="GPS-VIZ-004"
                className={fieldClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                Trip Reference
              </label>
              <input
                type="text"
                required
                value={tripReference}
                onChange={(e) => setTripReference(e.target.value)}
                placeholder="TRIP-VIZ-20261127-04"
                className={fieldClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                Load Status
              </label>
              <select
                value={tripLoadStatus}
                onChange={(e) => setTripLoadStatus(e.target.value as LoadStatus)}
                className={fieldClass}
              >
                {loadStatuses.map((ls) => (
                  <option key={ls} value={ls}>
                    {ls}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                ETA (Local / IST)
              </label>
              <input
                type="datetime-local"
                value={tripEta}
                onChange={(e) => setTripEta(e.target.value)}
                className={fieldClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#334E68]">
                Dwell Minutes
              </label>
              <input
                type="number"
                min={0}
                value={tripDwellMinutes}
                onChange={(e) => setTripDwellMinutes(e.target.value)}
                className={fieldClass}
              />
            </div>

            {!editingTrip && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334E68]">
                    Initial Latitude (optional)
                  </label>
                  <input
                    type="text"
                    value={initialLat}
                    onChange={(e) => setInitialLat(e.target.value)}
                    placeholder="17.686815"
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334E68]">
                    Initial Longitude (optional)
                  </label>
                  <input
                    type="text"
                    value={initialLng}
                    onChange={(e) => setInitialLng(e.target.value)}
                    placeholder="83.218482"
                    className={fieldClass}
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <CommandButton variant="ghost" size="sm" onClick={() => setTripModalOpen(false)}>
              Cancel
            </CommandButton>
            <CommandButton type="submit" variant="primary" size="sm" loading={savingTrip}>
              {editingTrip ? 'Save Changes' : 'Create Trip'}
            </CommandButton>
          </div>
        </form>
      </ModalDialog>

      {/* Record GPS Fix Modal */}
      <ModalDialog
        open={gpsTrip !== null}
        onClose={() => setGpsTrip(null)}
        title={gpsTrip ? `Log GPS Fix • ${gpsTrip.vehicleNumber}` : 'Log GPS Fix'}
        subtitle={
          gpsTrip
            ? `${gpsTrip.tripReference} • Tracker ${gpsTrip.trackerId} • Stored Last Fix: ${formatIstDateTime(
                gpsTrip.lastGpsAt
              )}`
            : undefined
        }
      >
        {gpsTrip && (
          <form onSubmit={handleRecordGps} className="space-y-4">
            <div className="rounded-xl border border-[#D8E4F0] bg-[#EBF3FB] px-3.5 py-2.5 text-xs text-[#334E68]">
              Late GPS timestamps earlier than{' '}
              <span className="font-mono-telemetry font-semibold text-[#005B9F]">
                {formatIstDateTime(gpsTrip.lastGpsAt)}
              </span>{' '}
              are automatically rejected backwards (<span className="font-mono-telemetry">ignoredAsLateFix: true</span>) to preserve live position integrity.
            </div>

            {gpsError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {gpsError}
              </div>
            )}

            {gpsLateNotice && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <strong>Late Fix Ignored:</strong> {gpsLateNotice}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334E68]">
                  Latitude (-90 to 90)
                </label>
                <input
                  type="text"
                  required
                  value={gpsLat}
                  onChange={(e) => setGpsLat(e.target.value)}
                  className={`${fieldClass} font-mono-telemetry`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#334E68]">
                  Longitude (-180 to 180)
                </label>
                <input
                  type="text"
                  required
                  value={gpsLng}
                  onChange={(e) => setGpsLng(e.target.value)}
                  className={`${fieldClass} font-mono-telemetry`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#334E68]">
                  Observed At (Local / IST)
                </label>
                <input
                  type="datetime-local"
                  value={gpsObservedAt}
                  onChange={(e) => setGpsObservedAt(e.target.value)}
                  className={fieldClass}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#334E68]">
                  Load Status Update
                </label>
                <select
                  value={gpsLoadStatus}
                  onChange={(e) => setGpsLoadStatus(e.target.value as LoadStatus | '')}
                  className={fieldClass}
                >
                  <option value="">Keep Current ({gpsTrip.loadStatus})</option>
                  {loadStatuses.map((ls) => (
                    <option key={ls} value={ls}>
                      {ls}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#334E68]">
                  Dwell Minutes
                </label>
                <input
                  type="number"
                  min={0}
                  value={gpsDwell}
                  onChange={(e) => setGpsDwell(e.target.value)}
                  className={fieldClass}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <CommandButton variant="ghost" size="sm" onClick={() => setGpsTrip(null)}>
                Close
              </CommandButton>
              <CommandButton
                type="submit"
                variant="primary"
                size="sm"
                icon={MapPin}
                loading={submittingGps}
              >
                Submit GPS Fix
              </CommandButton>
            </div>
          </form>
        )}
      </ModalDialog>
    </PageTransition>
  );
}
