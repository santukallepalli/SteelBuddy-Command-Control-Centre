import { useReducedMotion } from 'framer-motion';

export type PulseVariant =
  | 'online'
  | 'connected'
  | 'degraded'
  | 'stale'
  | 'warning'
  | 'critical'
  | 'offline';

interface PulseIndicatorProps {
  variant?: PulseVariant;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const colorMap: Record<PulseVariant, { core: string; ring: string }> = {
  online: { core: 'bg-emerald-500', ring: 'bg-emerald-400' },
  connected: { core: 'bg-emerald-500', ring: 'bg-emerald-400' },
  degraded: { core: 'bg-amber-500', ring: 'bg-amber-400' },
  stale: { core: 'bg-amber-500', ring: 'bg-amber-400' },
  warning: { core: 'bg-amber-500', ring: 'bg-amber-400' },
  critical: { core: 'bg-rose-600', ring: 'bg-rose-500' },
  offline: { core: 'bg-rose-500', ring: 'bg-rose-400' },
};

const sizeMap: Record<NonNullable<PulseIndicatorProps['size']>, string> = {
  xs: 'h-1.5 w-1.5',
  sm: 'h-2 w-2',
  md: 'h-2.5 w-2.5',
};

export function PulseIndicator({
  variant = 'online',
  size = 'sm',
  className = '',
}: PulseIndicatorProps) {
  const prefersReducedMotion = useReducedMotion();
  const colors = colorMap[variant];
  const dimensions = sizeMap[size];

  return (
    <span className={`relative flex shrink-0 items-center justify-center ${dimensions} ${className}`}>
      {!prefersReducedMotion && (
        <span
          aria-hidden="true"
          className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 motion-reduce:animate-none ${colors.ring}`}
        />
      )}
      <span className={`relative inline-flex rounded-full ${dimensions} ${colors.core}`} />
    </span>
  );
}
