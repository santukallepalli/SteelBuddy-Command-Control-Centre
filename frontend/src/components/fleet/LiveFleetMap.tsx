import 'leaflet/dist/leaflet.css';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { Crosshair, MapPin } from 'lucide-react';
import type { LoadStatus } from '../../types/operations';
import { formatIstDateTime } from '../../utils/dateTime';
import { getLiveTruckVisualMeta, LIVE_TRUCK_LEGEND_ITEMS } from '../../utils/fleetStatus';
import { CommandButton } from '../ui/CommandButton';
import { EmptyState } from '../ui/EmptyState';

export interface LiveFleetMapVehicle {
  id: string;
  vehicleNumber: string;
  trackerId: string;
  tripReference: string;
  lat: number | null;
  lng: number | null;
  loadStatus: LoadStatus;
  isStale: boolean;
  signalAgeMinutes: number | null;
  eta: string | null;
  dwellMinutes: number;
  siteName?: string;
  telemetryStatus?: string | null;
  speedKmh?: number | null;
  headingDegrees?: number | null;
  ignitionOn?: boolean | null;
  powerOn?: boolean | null;
  gpsFixOn?: boolean | null;
  satelliteCount?: number | null;
  fuelLevel?: number | null;
  odometerKm?: number | null;
  externalVoltage?: number | null;
  location?: string | null;
  vehicleType?: string | null;
  deviceModel?: string | null;
  gpsActualTimeUtc?: string | null;
}

interface LiveFleetMapProps {
  vehicles: LiveFleetMapVehicle[];
  selectedVehicleId?: string | null;
  onSelectVehicle?: (id: string) => void;
  readOnly?: boolean;
  disableMarkerPopup?: boolean;
  heightClass?: string;
  className?: string;
  resetPlacement?: 'top-right' | 'below-zoom';
  invalidateTrigger?: unknown;
}

type MappableVehicle = LiveFleetMapVehicle & { lat: number; lng: number };

const DEFAULT_VIZAG_CENTER: [number, number] = [17.686815, 83.218482];
const POPUP_AUTO_PAN_TOP_LEFT: [number, number] = [16, 56];
const POPUP_AUTO_PAN_BOTTOM_RIGHT: [number, number] = [16, 16];

function getPopupMaxHeight(map: L.Map): number | undefined {
  const mapHeight = map.getSize().y;
  if (mapHeight <= 0 || mapHeight >= 360) {
    return undefined;
  }
  return Math.max(108, mapHeight - 128);
}

function getPopupOptions(map: L.Map): L.PopupOptions {
  return {
    maxWidth: 280,
    maxHeight: getPopupMaxHeight(map),
    autoPan: true,
    autoPanPaddingTopLeft: POPUP_AUTO_PAN_TOP_LEFT,
    autoPanPaddingBottomRight: POPUP_AUTO_PAN_BOTTOM_RIGHT,
  };
}

function syncMarkerPopup(map: L.Map, marker: L.Marker): void {
  const popup = marker.getPopup();
  if (popup) {
    popup.options.maxHeight = getPopupMaxHeight(map);
  }
  if (!marker.isPopupOpen()) {
    marker.openPopup();
  } else {
    popup?.update();
  }
}

interface TruckMarkerPalette {
  accentHex: string;
  haloRgba: string;
  pulseRgba: string;
  borderHex: string;
}

function getTruckMarkerPalette(
  vehicle: Pick<LiveFleetMapVehicle, 'isStale' | 'loadStatus' | 'telemetryStatus'>
): TruckMarkerPalette {
  if (vehicle.telemetryStatus) {
    const meta = getLiveTruckVisualMeta(vehicle.telemetryStatus);
    return {
      accentHex: meta.accentHex,
      haloRgba: meta.haloRgba,
      pulseRgba: meta.pulseRgba,
      borderHex: meta.borderHex,
    };
  }
  if (vehicle.isStale) {
    return {
      accentHex: '#D97706',
      haloRgba: 'rgba(217, 119, 6, 0.22)',
      pulseRgba: 'rgba(217, 119, 6, 0.48)',
      borderHex: '#D97706',
    };
  }
  if (vehicle.loadStatus === 'Loaded') {
    return {
      accentHex: '#059669',
      haloRgba: 'rgba(5, 150, 105, 0.20)',
      pulseRgba: 'rgba(5, 150, 105, 0.45)',
      borderHex: '#059669',
    };
  }
  if (vehicle.loadStatus === 'Empty') {
    return {
      accentHex: '#005B9F',
      haloRgba: 'rgba(0, 91, 159, 0.18)',
      pulseRgba: 'rgba(0, 91, 159, 0.45)',
      borderHex: '#005B9F',
    };
  }
  return {
    accentHex: '#64748B',
    haloRgba: 'rgba(100, 116, 139, 0.16)',
    pulseRgba: 'rgba(100, 116, 139, 0.35)',
    borderHex: '#64748B',
  };
}

function createTruckSvgElement(fillHex: string, sizePx: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(sizePx));
  svg.setAttribute('height', String(sizePx));
  svg.setAttribute('fill', 'none');
  svg.style.display = 'block';

  // Heavy cargo trailer body
  const cargo = document.createElementNS(ns, 'path');
  cargo.setAttribute('d', 'M2 6.5A1.5 1.5 0 0 1 3.5 5H14a1 1 0 0 1 1 1v9H2V6.5Z');
  cargo.setAttribute('fill', fillHex);
  svg.appendChild(cargo);

  // Cab body
  const cab = document.createElementNS(ns, 'path');
  cab.setAttribute(
    'd',
    'M15 8.5h3.2a1.5 1.5 0 0 1 1.24.66l2.18 3.24c.25.37.38.8.38 1.24V15H15V8.5Z'
  );
  cab.setAttribute('fill', fillHex);
  svg.appendChild(cab);

  // Cab windshield cutout
  const windshield = document.createElementNS(ns, 'path');
  windshield.setAttribute('d', 'M16.3 9.8h1.65l1.55 2.3H16.3V9.8Z');
  windshield.setAttribute('fill', '#FFFFFF');
  windshield.setAttribute('fill-opacity', '0.92');
  svg.appendChild(windshield);

  // Lower chassis rail
  const chassis = document.createElementNS(ns, 'rect');
  chassis.setAttribute('x', '2');
  chassis.setAttribute('y', '14.5');
  chassis.setAttribute('width', '20');
  chassis.setAttribute('height', '1.9');
  chassis.setAttribute('rx', '0.8');
  chassis.setAttribute('fill', '#0D243C');
  svg.appendChild(chassis);

  // Front and rear wheels
  for (const cx of ['6.75', '17.75']) {
    const tire = document.createElementNS(ns, 'circle');
    tire.setAttribute('cx', cx);
    tire.setAttribute('cy', '17.25');
    tire.setAttribute('r', '2.35');
    tire.setAttribute('fill', '#0D243C');
    tire.setAttribute('stroke', '#FFFFFF');
    tire.setAttribute('stroke-width', '0.9');
    svg.appendChild(tire);

    const hub = document.createElementNS(ns, 'circle');
    hub.setAttribute('cx', cx);
    hub.setAttribute('cy', '17.25');
    hub.setAttribute('r', '0.8');
    hub.setAttribute('fill', '#FFFFFF');
    svg.appendChild(hub);
  }

  return svg;
}

function TruckLegendIcon({
  colorHex,
  borderHex,
  showWarningDot = false,
}: {
  colorHex: string;
  borderHex?: string;
  showWarningDot?: boolean;
}) {
  const strokeProps =
    borderHex && borderHex !== colorHex
      ? { stroke: borderHex, strokeWidth: 0.65 }
      : {};
  return (
    <span className="relative inline-flex h-4 w-4 shrink-0 items-center justify-center">
      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
        <path
          d="M2 6.5A1.5 1.5 0 0 1 3.5 5H14a1 1 0 0 1 1 1v9H2V6.5Z"
          fill={colorHex}
          {...strokeProps}
        />
        <path
          d="M15 8.5h3.2a1.5 1.5 0 0 1 1.24.66l2.18 3.24c.25.37.38.8.38 1.24V15H15V8.5Z"
          fill={colorHex}
          {...strokeProps}
        />
        <path d="M16.3 9.8h1.65l1.55 2.3H16.3V9.8Z" fill="#FFFFFF" fillOpacity="0.92" />
        <rect x="2" y="14.5" width="20" height="1.9" rx="0.8" fill="#0D243C" />
        <circle cx="6.75" cy="17.25" r="2.35" fill="#0D243C" stroke="#FFFFFF" strokeWidth="0.9" />
        <circle cx="6.75" cy="17.25" r="0.8" fill="#FFFFFF" />
        <circle cx="17.75" cy="17.25" r="2.35" fill="#0D243C" stroke="#FFFFFF" strokeWidth="0.9" />
        <circle cx="17.75" cy="17.25" r="0.8" fill="#FFFFFF" />
      </svg>
      {showWarningDot && (
        <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full border border-white bg-amber-500 shadow-xs" />
      )}
    </span>
  );
}

function createVehicleMarkerIcon(
  vehicle: MappableVehicle,
  isSelected: boolean
): L.DivIcon {
  const palette = getTruckMarkerPalette(vehicle);

  const wrapper = document.createElement('div');
  wrapper.style.display = 'flex';
  wrapper.style.flexDirection = 'column';
  wrapper.style.alignItems = 'center';
  wrapper.style.width = '104px';
  wrapper.style.overflow = 'visible';
  wrapper.style.userSelect = 'none';

  const iconSlot = document.createElement('div');
  iconSlot.style.position = 'relative';
  iconSlot.style.width = '38px';
  iconSlot.style.height = '38px';
  iconSlot.style.display = 'flex';
  iconSlot.style.alignItems = 'center';
  iconSlot.style.justifyContent = 'center';
  iconSlot.style.overflow = 'visible';

  // Soft colour-coded outer halo
  const halo = document.createElement('span');
  halo.style.position = 'absolute';
  halo.style.inset = isSelected ? '0px' : '2px';
  halo.style.borderRadius = '9999px';
  halo.style.backgroundColor = isSelected ? 'rgba(0, 91, 159, 0.24)' : palette.haloRgba;
  iconSlot.appendChild(halo);

  // Selected CSS radar pulse ring (plus subtle pulse for stale vehicles)
  if (isSelected) {
    const pulse = document.createElement('span');
    pulse.className = 'buddy-marker-pulse-ring';
    pulse.style.position = 'absolute';
    pulse.style.inset = '1px';
    pulse.style.borderRadius = '9999px';
    pulse.style.border = `2px solid ${palette.accentHex}`;
    pulse.style.backgroundColor = palette.pulseRgba;
    iconSlot.appendChild(pulse);
  }

  // Crisp Porcelain medallion carrying the colour-coded truck SVG
  const badge = document.createElement('span');
  badge.style.position = 'relative';
  badge.style.width = isSelected ? '32px' : '30px';
  badge.style.height = isSelected ? '32px' : '30px';
  badge.style.borderRadius = '9999px';
  badge.style.backgroundColor = '#FFFFFF';
  badge.style.border = isSelected
    ? `2.5px solid #C59648`
    : `2px solid ${palette.borderHex}`;
  badge.style.boxShadow = isSelected
    ? '0 4px 14px rgba(13, 36, 60, 0.28), 0 0 0 2px rgba(197, 150, 72, 0.35)'
    : '0 3px 10px rgba(13, 36, 60, 0.22)';
  badge.style.display = 'flex';
  badge.style.alignItems = 'center';
  badge.style.justifyContent = 'center';
  badge.appendChild(createTruckSvgElement(palette.accentHex, isSelected ? 19 : 18));
  iconSlot.appendChild(badge);

  // Subtle amber warning dot only for legacy non-telemetry stale trackers
  if (!vehicle.telemetryStatus && vehicle.isStale) {
    const warnDot = document.createElement('span');
    warnDot.style.position = 'absolute';
    warnDot.style.top = '2px';
    warnDot.style.right = '2px';
    warnDot.style.width = '9px';
    warnDot.style.height = '9px';
    warnDot.style.borderRadius = '9999px';
    warnDot.style.backgroundColor = '#F59E0B';
    warnDot.style.border = '1.5px solid #FFFFFF';
    warnDot.style.boxShadow = '0 0 6px rgba(217, 119, 6, 0.75)';
    iconSlot.appendChild(warnDot);
  }

  wrapper.appendChild(iconSlot);

  // Compact plate pill anchored below the truck icon
  const platePill = document.createElement('span');
  platePill.className = `mt-0.5 whitespace-nowrap rounded border px-1.5 py-[1px] font-mono text-[10px] font-semibold leading-tight shadow-sm ${
    isSelected
      ? 'border-[#005B9F] bg-[#EBF3FB] text-[#0D243C]'
      : 'border-[#CBD5E1] bg-white/95 text-[#0D243C]'
  }`;
  platePill.textContent = vehicle.vehicleNumber;
  wrapper.appendChild(platePill);

  return L.divIcon({
    html: wrapper,
    className: '',
    iconSize: [104, 58],
    iconAnchor: [52, 19],
    popupAnchor: [0, -18],
  });
}

function buildPopupElement(
  vehicle: MappableVehicle,
  readOnly: boolean
): HTMLElement {
  const root = document.createElement('div');
  root.style.minWidth = '215px';
  root.style.fontSize = '12px';
  root.style.lineHeight = '1.45';

  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.alignItems = 'center';
  header.style.justifyContent = 'space-between';
  header.style.gap = '8px';
  header.style.marginBottom = '6px';

  const title = document.createElement('strong');
  title.style.fontFamily = 'var(--font-mono)';
  title.style.fontSize = '13px';
  title.style.color = '#0D243C';
  title.textContent = vehicle.vehicleNumber;
  header.appendChild(title);

  const badge = document.createElement('span');
  badge.style.padding = '1px 7px';
  badge.style.borderRadius = '9999px';
  badge.style.fontSize = '10px';
  badge.style.fontWeight = '600';
  if (vehicle.telemetryStatus) {
    const meta = getLiveTruckVisualMeta(vehicle.telemetryStatus);
    badge.style.border = `1px solid ${meta.badgeBorderHex}`;
    badge.style.backgroundColor = meta.badgeBgHex;
    badge.style.color = meta.badgeTextHex;
    badge.textContent = meta.label;
  } else {
    badge.style.border = vehicle.isStale
      ? '1px solid #FCD34D'
      : '1px solid #BFDBFE';
    badge.style.backgroundColor = vehicle.isStale ? '#FFFBEB' : '#EBF3FB';
    badge.style.color = vehicle.isStale ? '#92400E' : '#005B9F';
    badge.textContent = vehicle.isStale ? 'Stale Tracker' : vehicle.loadStatus;
  }
  header.appendChild(badge);
  root.appendChild(header);

  const appendRow = (label: string, value: string, valueColor = '#0D243C') => {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.justifyContent = 'space-between';
    row.style.gap = '10px';
    row.style.marginTop = '2px';

    const labelEl = document.createElement('span');
    labelEl.style.color = '#627D98';
    labelEl.textContent = label;

    const valEl = document.createElement('span');
    valEl.style.color = valueColor;
    valEl.style.fontFamily = 'var(--font-mono)';
    valEl.style.fontSize = '11px';
    valEl.style.fontWeight = '600';
    valEl.textContent = value;

    row.appendChild(labelEl);
    row.appendChild(valEl);
    root.appendChild(row);
  };

  appendRow('Trip / Feed', vehicle.tripReference, '#0D243C');
  appendRow('Tracker / IMEI', vehicle.trackerId, '#005B9F');
  if (vehicle.vehicleType || vehicle.deviceModel) {
    appendRow(
      'Unit',
      [vehicle.vehicleType, vehicle.deviceModel].filter(Boolean).join(' • '),
      '#334E68'
    );
  }
  if (!readOnly && vehicle.siteName) {
    appendRow('Site', vehicle.siteName, '#334E68');
  }
  if (vehicle.speedKmh !== null && vehicle.speedKmh !== undefined) {
    const headingSuffix =
      vehicle.headingDegrees !== null && vehicle.headingDegrees !== undefined
        ? ` • ${Math.round(vehicle.headingDegrees)}°`
        : '';
    appendRow('Speed / Heading', `${vehicle.speedKmh} km/h${headingSuffix}`, '#0D243C');
  }
  if (
    vehicle.ignitionOn !== null &&
    vehicle.ignitionOn !== undefined
  ) {
    const powerPart =
      vehicle.powerOn !== null && vehicle.powerOn !== undefined
        ? ` • Power ${vehicle.powerOn ? 'ON' : 'OFF'}`
        : '';
    appendRow(
      'IGN / Power',
      `${vehicle.ignitionOn ? 'ON' : 'OFF'}${powerPart}`,
      vehicle.ignitionOn ? '#047857' : '#475569'
    );
  }
  if (vehicle.gpsFixOn !== null && vehicle.gpsFixOn !== undefined) {
    const satsPart =
      vehicle.satelliteCount !== null && vehicle.satelliteCount !== undefined
        ? ` (${vehicle.satelliteCount} sats)`
        : '';
    appendRow('GPS Fix', `${vehicle.gpsFixOn ? 'ON' : 'OFF'}${satsPart}`, '#0D243C');
  }
  if (vehicle.fuelLevel !== null && vehicle.fuelLevel !== undefined) {
    appendRow('Fuel Level', `${vehicle.fuelLevel}`, '#005B9F');
  }
  if (vehicle.odometerKm !== null && vehicle.odometerKm !== undefined) {
    appendRow('Odometer', `${vehicle.odometerKm.toLocaleString('en-IN')} km`, '#0D243C');
  }
  if (vehicle.externalVoltage !== null && vehicle.externalVoltage !== undefined) {
    appendRow('Ext. Voltage', `${vehicle.externalVoltage.toFixed(2)} V`, '#0D243C');
  }
  if (!vehicle.telemetryStatus || vehicle.loadStatus !== 'Unknown') {
    appendRow('Load State', vehicle.loadStatus, '#0D243C');
  }
  appendRow(
    'Signal Age',
    vehicle.signalAgeMinutes !== null
      ? `${Math.round(vehicle.signalAgeMinutes)}m ago`
      : 'Unknown',
    vehicle.isStale ? '#B45309' : '#047857'
  );
  if (vehicle.gpsActualTimeUtc) {
    appendRow('GPS Time (IST)', formatIstDateTime(vehicle.gpsActualTimeUtc), '#334E68');
  } else {
    appendRow('Dwell', `${vehicle.dwellMinutes} min`);
    appendRow('ETA', formatIstDateTime(vehicle.eta));
  }
  appendRow('Coords', `${vehicle.lat.toFixed(5)}, ${vehicle.lng.toFixed(5)}`);

  if (vehicle.location) {
    const locBox = document.createElement('div');
    locBox.style.marginTop = '5px';
    locBox.style.paddingTop = '4px';
    locBox.style.borderTop = '1px solid #E2E8F0';
    locBox.style.fontSize = '11px';
    locBox.style.color = '#334E68';
    locBox.textContent = vehicle.location;
    root.appendChild(locBox);
  }

  if (readOnly) {
    const foot = document.createElement('div');
    foot.style.marginTop = '6px';
    foot.style.paddingTop = '5px';
    foot.style.borderTop = '1px solid #E2E8F0';
    foot.style.fontSize = '10px';
    foot.style.color = '#627D98';
    foot.textContent = 'Read-only touchscreen wall telemetry';
    root.appendChild(foot);
  }

  return root;
}

export function LiveFleetMap({
  vehicles,
  selectedVehicleId = null,
  onSelectVehicle,
  readOnly = false,
  disableMarkerPopup = false,
  heightClass = 'h-[400px]',
  className = 'rounded-2xl border border-[#D8E4F0] shadow-xs',
  resetPlacement = 'top-right',
  invalidateTrigger,
}: LiveFleetMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const lastAutoFittedKeyRef = useRef<string>('');
  const pendingFlySelectionRef = useRef<string | null>(null);
  const completedFlySelectionRef = useRef<string | null>(null);
  const onSelectRef = useRef(onSelectVehicle);
  const selectedIdRef = useRef(selectedVehicleId);
  const disableMarkerPopupRef = useRef(disableMarkerPopup);

  useEffect(() => {
    onSelectRef.current = onSelectVehicle;
  }, [onSelectVehicle]);

  useEffect(() => {
    selectedIdRef.current = selectedVehicleId;
  }, [selectedVehicleId]);

  useEffect(() => {
    disableMarkerPopupRef.current = disableMarkerPopup;
  }, [disableMarkerPopup]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    map.invalidateSize({ animate: false });
    const rafId = window.requestAnimationFrame(() => {
      mapRef.current?.invalidateSize({ animate: false });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [invalidateTrigger]);

  const mappableVehicles = useMemo(
    () =>
      vehicles.filter(
        (v): v is MappableVehicle =>
          v.lat !== null &&
          v.lng !== null &&
          Number.isFinite(v.lat) &&
          Number.isFinite(v.lng) &&
          v.lat >= -90 &&
          v.lat <= 90 &&
          v.lng >= -180 &&
          v.lng <= 180
      ),
    [vehicles]
  );

  const mappableVehiclesKey = useMemo(
    () => mappableVehicles.map((v) => v.id).sort().join('|'),
    [mappableVehicles]
  );

  const hasTelemetryStatuses = useMemo(
    () => mappableVehicles.some((v) => Boolean(v.telemetryStatus)),
    [mappableVehicles]
  );

  const fitAllVehicles = useCallback(
    (animate = true) => {
      const map = mapRef.current;
      if (!map || mappableVehicles.length === 0) {
        return;
      }

      pendingFlySelectionRef.current = null;

      if (mappableVehicles.length === 1) {
        map.setView(
          [mappableVehicles[0].lat, mappableVehicles[0].lng],
          14,
          { animate }
        );
        return;
      }

      const bounds = L.latLngBounds(
        mappableVehicles.map((v) => [v.lat, v.lng] as [number, number])
      );
      map.fitBounds(bounds, {
        paddingTopLeft: [24, 60],
        paddingBottomRight: [24, 28],
        maxZoom: 15,
        animate,
      });
    },
    [mappableVehicles]
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const map = L.map(container, {
      center: DEFAULT_VIZAG_CENTER,
      zoom: 12,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const markerLayer = L.layerGroup().addTo(map);

    const handlePopupOpen = (event: L.PopupEvent) => {
      const nextMaxHeight = getPopupMaxHeight(map);
      if (event.popup.options.maxHeight !== nextMaxHeight) {
        event.popup.options.maxHeight = nextMaxHeight;
        event.popup.update();
      }
    };

    const handleMoveEnd = () => {
      const targetId = pendingFlySelectionRef.current;
      if (!targetId) {
        return;
      }
      pendingFlySelectionRef.current = null;
      if (disableMarkerPopupRef.current) {
        return;
      }
      const targetMarker = markersRef.current.get(targetId);
      if (targetMarker) {
        syncMarkerPopup(map, targetMarker);
      }
    };

    map.on('popupopen', handlePopupOpen);
    map.on('moveend', handleMoveEnd);

    mapRef.current = map;
    markerLayerRef.current = markerLayer;
    lastAutoFittedKeyRef.current = '';

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.off('popupopen', handlePopupOpen);
      map.off('moveend', handleMoveEnd);
      pendingFlySelectionRef.current = null;
      completedFlySelectionRef.current = null;
      markerLayer.clearLayers();
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
      lastAutoFittedKeyRef.current = '';
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) {
      return;
    }

    const nextIds = new Set(mappableVehicles.map((v) => v.id));
    for (const [existingId, existingMarker] of markersRef.current.entries()) {
      if (!nextIds.has(existingId)) {
        layer.removeLayer(existingMarker);
        markersRef.current.delete(existingId);
      }
    }

    for (const vehicle of mappableVehicles) {
      const isSelected = selectedIdRef.current === vehicle.id;
      const existingMarker = markersRef.current.get(vehicle.id);

      if (existingMarker) {
        existingMarker.setLatLng([vehicle.lat, vehicle.lng]);
        existingMarker.setIcon(createVehicleMarkerIcon(vehicle, isSelected));
        existingMarker.setZIndexOffset(isSelected ? 600 : vehicle.isStale ? 200 : 0);
        const existingPopup = existingMarker.getPopup();
        if (disableMarkerPopup) {
          if (existingPopup) {
            existingMarker.closePopup();
            existingMarker.unbindPopup();
          }
        } else if (existingPopup) {
          existingPopup.options.maxHeight = getPopupMaxHeight(map);
          existingMarker.setPopupContent(buildPopupElement(vehicle, readOnly));
        } else {
          existingMarker.bindPopup(buildPopupElement(vehicle, readOnly), getPopupOptions(map));
        }
        continue;
      }

      const marker = L.marker([vehicle.lat, vehicle.lng], {
        icon: createVehicleMarkerIcon(vehicle, isSelected),
        zIndexOffset: isSelected ? 600 : vehicle.isStale ? 200 : 0,
      });

      if (!disableMarkerPopup) {
        marker.bindPopup(buildPopupElement(vehicle, readOnly), getPopupOptions(map));
      }

      marker.on('click', () => {
        onSelectRef.current?.(vehicle.id);
      });

      marker.addTo(layer);
      markersRef.current.set(vehicle.id, marker);
    }

    if (mappableVehicles.length > 0 && lastAutoFittedKeyRef.current !== mappableVehiclesKey) {
      if (!selectedIdRef.current) {
        fitAllVehicles(false);
      }
      lastAutoFittedKeyRef.current = mappableVehiclesKey;
    } else if (mappableVehicles.length === 0) {
      lastAutoFittedKeyRef.current = '';
    }
  }, [mappableVehicles, mappableVehiclesKey, readOnly, disableMarkerPopup, fitAllVehicles]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    for (const vehicle of mappableVehicles) {
      const marker = markersRef.current.get(vehicle.id);
      if (!marker) {
        continue;
      }
      const isSelected = selectedVehicleId === vehicle.id;
      marker.setIcon(createVehicleMarkerIcon(vehicle, isSelected));
      marker.setZIndexOffset(isSelected ? 600 : vehicle.isStale ? 200 : 0);
    }

    if (!selectedVehicleId) {
      pendingFlySelectionRef.current = null;
      completedFlySelectionRef.current = null;
      return;
    }

    const target = mappableVehicles.find((v) => v.id === selectedVehicleId);
    const marker = markersRef.current.get(selectedVehicleId);
    if (!target || !marker) {
      return;
    }

    if (completedFlySelectionRef.current === selectedVehicleId) {
      return;
    }
    completedFlySelectionRef.current = selectedVehicleId;

    const targetZoom = Math.max(map.getZoom(), 14);
    const size = map.getSize();
    const verticalHeadroomPx = disableMarkerPopup
      ? 0
      : size.y > 0
        ? Math.min(108, Math.round(size.y * 0.25))
        : 80;
    const markerPoint = map.project([target.lat, target.lng], targetZoom);
    const adjustedCenter = map.unproject(
      L.point(markerPoint.x, markerPoint.y - verticalHeadroomPx),
      targetZoom
    );

    if (size.x <= 0 || size.y <= 0) {
      pendingFlySelectionRef.current = null;
      map.setView(adjustedCenter, targetZoom, { animate: false });
      if (!disableMarkerPopup) {
        syncMarkerPopup(map, marker);
      }
      return;
    }

    const alreadyAligned =
      map.getCenter().distanceTo(adjustedCenter) < 1 &&
      Math.abs(map.getZoom() - targetZoom) < 0.01;

    if (alreadyAligned) {
      pendingFlySelectionRef.current = null;
      if (!disableMarkerPopup) {
        syncMarkerPopup(map, marker);
      }
      return;
    }

    pendingFlySelectionRef.current = null;
    map.flyTo(adjustedCenter, targetZoom, {
      duration: 0.6,
    });
    pendingFlySelectionRef.current = disableMarkerPopup ? null : selectedVehicleId;
  }, [selectedVehicleId, mappableVehicles, disableMarkerPopup]);

  return (
    <div
      className={`relative isolate z-0 w-full overflow-hidden bg-[#EBF3FB] ${className} ${heightClass}`}
    >
      <div
        ref={containerRef}
        className="buddy-leaflet-container h-full w-full"
        aria-label="Live Fleet GPS Map"
      />

      {mappableVehicles.length > 0 ? (
        <>
          <div
            className={`pointer-events-none absolute top-3 left-14 z-[400] hidden flex-wrap items-center gap-3 rounded-xl border border-[#D8E4F0] bg-white/92 px-3 py-1.5 text-[11px] font-medium text-[#0D243C] shadow-md backdrop-blur-md sm:flex ${
              resetPlacement === 'below-zoom' ? 'max-w-[calc(100%-18.5rem)]' : ''
            }`}
          >
            {hasTelemetryStatuses ? (
              LIVE_TRUCK_LEGEND_ITEMS.map((item) => (
                <span key={item.state} className="inline-flex items-center gap-1.5">
                  <TruckLegendIcon colorHex={item.accentHex} borderHex={item.borderHex} />
                  {item.label}
                </span>
              ))
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <TruckLegendIcon colorHex="#059669" />
                  Loaded
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <TruckLegendIcon colorHex="#005B9F" />
                  Empty
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <TruckLegendIcon colorHex="#64748B" />
                  Unknown
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <TruckLegendIcon colorHex="#D97706" showWarningDot />
                  Stale Tracker
                </span>
              </>
            )}
          </div>

          {resetPlacement === 'below-zoom' ? (
            <button
              type="button"
              onClick={() => fitAllVehicles(true)}
              title="Re-center map to fit all active vehicles"
              aria-label="Reset View"
              className="absolute top-[78px] left-[10px] z-[400] flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-lg border border-[#D8E4F0] bg-white/95 text-[#0D243C] shadow-[0_8px_20px_-6px_rgba(13,36,60,0.18)] transition hover:border-[#005B9F] hover:bg-[#EBF3FB] hover:text-[#005B9F]"
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>
          ) : (
            <div className="absolute top-3 right-3 z-[400]">
              <CommandButton
                type="button"
                variant="secondary"
                size="sm"
                icon={Crosshair}
                onClick={() => fitAllVehicles(true)}
                title="Re-center map to fit all active vehicles"
              >
                Reset View
              </CommandButton>
            </div>
          )}
        </>
      ) : (
        <div className="absolute inset-0 z-[410] flex items-center justify-center bg-white/88 p-6 backdrop-blur-xs">
          <EmptyState
            title="No live GPS coordinates available for the current filter."
            description="Record a GPS fix or adjust filters to visualize vehicle positions on the live map."
            icon={MapPin}
            className="max-w-md"
          />
        </div>
      )}
    </div>
  );
}
