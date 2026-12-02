import type { LucideIcon } from 'lucide-react';
import { AnimatedNumber } from '../common/AnimatedNumber';
import { GlassCard } from './GlassCard';

interface MetricCardProps {
  label: string;
  value: number | null;
  icon: LucideIcon;
  subtitle?: string;
  highlightAlert?: boolean;
  accent?: 'gold' | 'cyan';
}

export function MetricCard({
  label,
  value,
  icon: Icon,
  subtitle,
  highlightAlert = false,
  accent = 'gold',
}: MetricCardProps) {
  const hasAlert = highlightAlert && value !== null && value > 0;

  const iconContainerClass = hasAlert
    ? 'border-rose-300 bg-rose-100 text-rose-700'
    : accent === 'cyan'
      ? 'border-[#005B9F]/25 bg-[#EBF3FB] text-[#005B9F]'
      : 'border-[#C59648]/35 bg-[#FDF7E8] text-[#9A6D22]';

  return (
    <GlassCard
      interactive
      accent={hasAlert ? 'critical' : accent === 'cyan' ? 'cyan' : 'default'}
      className="p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#627D98]">
          {label}
        </span>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${iconContainerClass}`}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2">
        <p
          className={`text-3xl font-bold tracking-tight ${
            hasAlert ? 'text-rose-700' : 'text-[#0D243C]'
          }`}
        >
          <AnimatedNumber value={value} />
        </p>
        {hasAlert && (
          <span className="rounded-full border border-rose-300 bg-rose-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-700">
            Attention
          </span>
        )}
      </div>

      {subtitle && (
        <p className="mt-2 text-xs text-[#627D98]">{subtitle}</p>
      )}
    </GlassCard>
  );
}
