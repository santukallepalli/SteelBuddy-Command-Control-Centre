import type { ReactNode } from 'react';
import { Database, type LucideIcon } from 'lucide-react';
import { GlassCard } from './GlassCard';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon: Icon = Database,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <GlassCard accent="gold" className={`p-6 ${className}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#C59648]/40 bg-[#FDF7E8] text-[#9A6D22]">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#0D243C]">{title}</h3>
            {description && (
              <p className="mt-1 text-xs leading-relaxed text-[#627D98]">{description}</p>
            )}
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </GlassCard>
  );
}
