export type LiveTruckState = 'MOVING' | 'IDLE' | 'STOPPED';

export interface LiveTruckVisualMeta {
  state: LiveTruckState;
  label: 'Moving' | 'Idle' | 'Stopped';
  accentHex: string;
  borderHex: string;
  haloRgba: string;
  pulseRgba: string;
  badgeBgHex: string;
  badgeBorderHex: string;
  badgeTextHex: string;
  dotClass: string;
  pillClass: string;
  topBarClass: string;
  headerTintClass: string;
  iconBoxClass: string;
  cardAccent: 'emerald' | 'yellow' | 'critical';
}

const MOVING_META: LiveTruckVisualMeta = {
  state: 'MOVING',
  label: 'Moving',
  accentHex: '#16A34A',
  borderHex: '#16A34A',
  haloRgba: 'rgba(22, 163, 74, 0.20)',
  pulseRgba: 'rgba(22, 163, 74, 0.45)',
  badgeBgHex: '#ECFDF5',
  badgeBorderHex: '#86EFAC',
  badgeTextHex: '#166534',
  dotClass: 'bg-green-600',
  pillClass: 'border-green-300 bg-green-50 text-green-800',
  topBarClass: 'bg-[#16A34A]',
  headerTintClass: 'border-green-200/80 bg-green-50/75',
  iconBoxClass: 'border-green-300 bg-green-100 text-green-700',
  cardAccent: 'emerald',
};

const IDLE_META: LiveTruckVisualMeta = {
  state: 'IDLE',
  label: 'Idle',
  accentHex: '#EAB308',
  borderHex: '#CA8A04',
  haloRgba: 'rgba(234, 179, 8, 0.22)',
  pulseRgba: 'rgba(234, 179, 8, 0.45)',
  badgeBgHex: '#FEFCE8',
  badgeBorderHex: '#FDE047',
  badgeTextHex: '#854D0E',
  dotClass: 'bg-yellow-500',
  pillClass: 'border-yellow-400 bg-yellow-50 text-yellow-900',
  topBarClass: 'bg-[#EAB308]',
  headerTintClass: 'border-yellow-200/90 bg-yellow-50/80',
  iconBoxClass: 'border-yellow-400 bg-yellow-100 text-yellow-800',
  cardAccent: 'yellow',
};

const STOPPED_META: LiveTruckVisualMeta = {
  state: 'STOPPED',
  label: 'Stopped',
  accentHex: '#DC2626',
  borderHex: '#DC2626',
  haloRgba: 'rgba(220, 38, 38, 0.20)',
  pulseRgba: 'rgba(220, 38, 38, 0.42)',
  badgeBgHex: '#FEF2F2',
  badgeBorderHex: '#FCA5A5',
  badgeTextHex: '#991B1B',
  dotClass: 'bg-red-600',
  pillClass: 'border-red-300 bg-red-50 text-red-800',
  topBarClass: 'bg-[#DC2626]',
  headerTintClass: 'border-red-200/80 bg-red-50/75',
  iconBoxClass: 'border-red-300 bg-red-100 text-red-700',
  cardAccent: 'critical',
};

/** Maps raw or normalized live telemetry statuses to the strict 3-colour fleet palette. */
export function getLiveTruckVisualMeta(telemetryStatus?: string | null): LiveTruckVisualMeta {
  const upper = telemetryStatus?.trim().toUpperCase();
  if (upper === 'MOVING' || upper === 'RUNNING' || upper === 'MOVE') {
    return MOVING_META;
  }
  if (upper === 'IDLE' || upper === 'IDLING') {
    return IDLE_META;
  }
  return STOPPED_META;
}

export const LIVE_TRUCK_LEGEND_ITEMS = [MOVING_META, IDLE_META, STOPPED_META] as const;
