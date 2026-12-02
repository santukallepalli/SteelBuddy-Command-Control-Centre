import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  ShieldAlert,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { PulseIndicator, type PulseVariant } from '../motion/PulseIndicator';

export type StatusState =
  | 'Online'
  | 'Connected'
  | 'Degraded'
  | 'Stale'
  | 'Warning'
  | 'Offline'
  | 'Critical'
  | 'High'
  | 'Medium'
  | 'Low'
  | 'Checking';

interface StatusBadgeProps {
  state: StatusState;
  label?: string;
  text?: string;
  showPulse?: boolean;
  variant?: 'pill' | 'tile';
  className?: string;
}

interface StateConfig {
  badgeClass: string;
  iconBoxClass: string;
  iconClass: string;
  Icon: LucideIcon;
  pulse?: PulseVariant;
  spin?: boolean;
}

const stateConfigs: Record<StatusState, StateConfig> = {
  Online: {
    badgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    iconBoxClass: 'border-emerald-200 bg-emerald-100/70',
    iconClass: 'text-emerald-600',
    Icon: CheckCircle2,
    pulse: 'online',
  },
  Connected: {
    badgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    iconBoxClass: 'border-emerald-200 bg-emerald-100/70',
    iconClass: 'text-emerald-600',
    Icon: CheckCircle2,
    pulse: 'connected',
  },
  Degraded: {
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-800',
    iconBoxClass: 'border-amber-200 bg-amber-100/70',
    iconClass: 'text-amber-600',
    Icon: AlertTriangle,
    pulse: 'degraded',
  },
  Stale: {
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-800',
    iconBoxClass: 'border-amber-200 bg-amber-100/70',
    iconClass: 'text-amber-600',
    Icon: Clock,
    pulse: 'stale',
  },
  Warning: {
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-800',
    iconBoxClass: 'border-amber-200 bg-amber-100/70',
    iconClass: 'text-amber-600',
    Icon: AlertTriangle,
    pulse: 'warning',
  },
  Offline: {
    badgeClass: 'border-rose-300 bg-rose-50 text-rose-800',
    iconBoxClass: 'border-rose-200 bg-rose-100/80',
    iconClass: 'text-rose-600',
    Icon: XCircle,
    pulse: 'offline',
  },
  Critical: {
    badgeClass: 'border-rose-400 bg-rose-100 text-rose-900',
    iconBoxClass: 'border-rose-300 bg-rose-200/70',
    iconClass: 'text-rose-700',
    Icon: ShieldAlert,
    pulse: 'critical',
  },
  High: {
    badgeClass: 'border-orange-300 bg-orange-50 text-orange-800',
    iconBoxClass: 'border-orange-200 bg-orange-100/70',
    iconClass: 'text-orange-600',
    Icon: AlertTriangle,
    pulse: 'warning',
  },
  Medium: {
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-800',
    iconBoxClass: 'border-amber-200 bg-amber-100/70',
    iconClass: 'text-amber-600',
    Icon: AlertTriangle,
  },
  Low: {
    badgeClass: 'border-[#005B9F]/30 bg-[#EBF3FB] text-[#005B9F]',
    iconBoxClass: 'border-[#005B9F]/20 bg-[#DCEAF8]',
    iconClass: 'text-[#005B9F]',
    Icon: Info,
  },
  Checking: {
    badgeClass: 'border-[#C59648]/45 bg-[#FDF7E8] text-[#8B5E1A]',
    iconBoxClass: 'border-[#C59648]/30 bg-[#FAF0D7]',
    iconClass: 'text-[#9A6D22]',
    Icon: Loader2,
    spin: true,
  },
};

export function StatusBadge({
  state,
  label,
  text,
  showPulse = true,
  variant = 'pill',
  className = '',
}: StatusBadgeProps) {
  const cfg = stateConfigs[state];
  const { Icon } = cfg;
  const displayValue = text ?? state;

  if (variant === 'tile') {
    return (
      <div
        className={`glass-panel flex items-center justify-between gap-4 rounded-2xl border px-5 py-4 transition-colors ${cfg.badgeClass} ${className}`}
      >
        <div className="flex items-center gap-3">
          <div className={`flex h-9 w-9 items-center justify-center rounded-xl border ${cfg.iconBoxClass}`}>
            <Icon className={`h-4 w-4 ${cfg.iconClass} ${cfg.spin ? 'animate-spin' : ''}`} />
          </div>
          {label && (
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#334E68]">
              {label}
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-2.5 text-sm font-semibold">
          {showPulse && cfg.pulse && <PulseIndicator variant={cfg.pulse} size="sm" />}
          <span>{displayValue}</span>
        </span>
      </div>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide ${cfg.badgeClass} ${className}`}
    >
      {showPulse && cfg.pulse ? (
        <PulseIndicator variant={cfg.pulse} size="sm" />
      ) : (
        <Icon className={`h-3.5 w-3.5 ${cfg.iconClass} ${cfg.spin ? 'animate-spin' : ''}`} />
      )}
      {label ? <span className="opacity-80">{label}:</span> : null}
      <span>{displayValue}</span>
    </span>
  );
}
