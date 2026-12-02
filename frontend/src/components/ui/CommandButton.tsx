import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Loader2, type LucideIcon } from 'lucide-react';

interface CommandButtonProps {
  children: ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  variant?: 'primary' | 'secondary' | 'ghost' | 'gold';
  size?: 'sm' | 'md';
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  title?: string;
}

const variantClasses: Record<NonNullable<CommandButtonProps['variant']>, string> = {
  primary:
    'border border-[#004A85] bg-gradient-to-b from-[#0066B2] to-[#005B9F] text-white font-semibold shadow-[0_6px_18px_-4px_rgba(0,91,159,0.38)] hover:brightness-105',
  gold:
    'border border-[#A97B2C] bg-[linear-gradient(135deg,#9A6D22_0%,#DFB86E_50%,#A97B2C_100%)] text-[#0D243C] font-semibold shadow-[0_6px_18px_-4px_rgba(184,134,53,0.35)] hover:brightness-105',
  secondary:
    'border border-[#CBD5E1] bg-white text-[#0D243C] shadow-xs hover:border-[#005B9F]/45 hover:bg-[#EBF3FB]/60 hover:text-[#005B9F]',
  ghost:
    'border border-transparent bg-transparent text-[#334E68] hover:bg-[#EBF3FB] hover:text-[#005B9F]',
};

const sizeClasses: Record<NonNullable<CommandButtonProps['size']>, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'px-4 py-2 text-sm rounded-xl gap-2',
};

export function CommandButton({
  children,
  onClick,
  type = 'button',
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  loading = false,
  disabled = false,
  className = '',
  title,
}: CommandButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <motion.button
      type={type}
      title={title}
      onClick={onClick}
      disabled={isDisabled}
      whileHover={isDisabled ? undefined : { scale: 1.015 }}
      whileTap={isDisabled ? undefined : { scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
      className={`inline-flex cursor-pointer items-center justify-center font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : Icon ? (
        <Icon className="h-4 w-4" />
      ) : null}
      <span>{children}</span>
    </motion.button>
  );
}
