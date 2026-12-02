import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Edit3,
  MapPin,
  Navigation,
  Package,
  Plus,
  RefreshCw,
  Search,
  Truck,
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import {
  createFleetTrip,
  getFleetTrips,
  recordGpsFix,
  updateFleetTrip,
} from '../../api/operationsApi';
import { useAuth } from '../../context/AuthContext';
import type { FleetTrip, FleetTripsResponse, LoadStatus } from '../../types/operations';
import { formatIstDateTime, toLocalDateTimeInputValue } from '../../utils/dateTime';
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

const fieldClass =
  'w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] placeholder:text-[#94A3B8] outline-none focus:border-[#005B9F] focus:ring-2 focus:ring-[#005B9F]/15';

export function FleetPage() {
  const { hasRole } = useAuth();
  const canEditTrips = editTripRoles.some((r) => hasRole(r));
  const canRecordGps = gpsFixRoles.some((r) => hasRole(r));

  const [data, setData] = useState<FleetTripsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'warning'; text: string } | null>(
    null
  );

  // Filters
  const [siteFilter, setSiteFilter] = useState('');
  const [loadStatusFilter, setLoadStatusFilter] = useState<LoadStatus | ''>('');
  const [staleOnly, setStaleOnly] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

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

  const loadTrips = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getFleetTrips({
        siteId: siteFilter || undefined,
        loadStatus: loadStatusFilter,
        staleOnly,
        search: searchTerm,
      });
      setData(response);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load Fleet GPS monitoring board.'));
    } finally {
      setLoading(false);
    }
  }, [siteFilter, loadStatusFilter, staleOnly, searchTerm]);

  useEffect(() => {
    void loadTrips();
  }, [loadTrips]);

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
  const availableVehicles = (data?.vehicleAssets ?? []).filter(
    (v) => !tripSiteId || v.siteId === tripSiteId
  );

  const mapVehicles = useMemo<LiveFleetMapVehicle[]>(
    () =>
      trips.map((t) => ({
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
      })),
    [trips]
  );

  useEffect(() => {
    if (selectedTripId && !trips.some((t) => t.id === selectedTripId)) {
      setSelectedTripId(null);
    }
  }, [trips, selectedTripId]);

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
            loading={loading}
            onClick={() => void loadTrips()}
          >
            Refresh Fleet
          </CommandButton>
        </div>
      </div>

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
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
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

      {/* Live Fleet Board */}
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
      ) : trips.length === 0 ? (
        <EmptyState
          title="No fleet trips match your filters"
          description="Clear search or stale filters, or register a new haulage trip."
          icon={Truck}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {trips.map((trip) => {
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
