import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

export type GlassCardAccent = 'default' | 'gold' | 'cyan' | 'emerald' | 'yellow' | 'critical';

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  accent?: GlassCardAccent;
  interactive?: boolean;
}

const accentBorders: Record<GlassCardAccent, string> = {
  default: 'border-[#D8E4F0]',
  gold: 'border-[#C59648]/45 bg-gradient-to-br from-white via-white to-[#FDF9F0]',
  cyan: 'border-[#005B9F]/30 bg-gradient-to-br from-white via-white to-[#F2F7FD]',
  emerald: 'border-green-300 bg-gradient-to-br from-white via-white to-green-50/55',
  yellow: 'border-yellow-400 bg-gradient-to-br from-white via-white to-yellow-50/60',
  critical: 'border-red-300 bg-red-50/85',
};

export function GlassCard({
  children,
  className = '',
  accent = 'default',
  interactive = false,
}: GlassCardProps) {
  const baseClass = `glass-panel rounded-2xl border transition-colors duration-200 ${accentBorders[accent]} ${
    interactive ? 'glass-panel-hover' : ''
  } ${className}`;

  if (interactive) {
    return (
      <motion.div
        whileHover={{ y: -2 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className={baseClass}
      >
        {children}
      </motion.div>
    );
  }

  return <div className={baseClass}>{children}</div>;
}
