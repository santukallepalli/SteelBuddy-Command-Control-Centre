import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { GlassCard } from './GlassCard';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  zIndexClass?: string;
  children: ReactNode;
}

export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-xl',
  zIndexClass = 'z-50',
  children,
}: ModalDialogProps) {
  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-4 sm:p-6`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0D243C]/35 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className={`relative z-10 w-full ${maxWidthClass}`}
          >
            <GlassCard className="flex max-h-[88vh] flex-col overflow-hidden border-[#D8E4F0] bg-white shadow-[0_24px_60px_-12px_rgba(13,36,60,0.22)]">
              <div className="h-1 w-full bg-gradient-to-r from-[#005B9F] via-[#C59648] to-[#005B9F]" />
              <div className="flex items-start justify-between gap-4 border-b border-[#D8E4F0] bg-[#F8FAFC]/80 px-6 py-4">
                <div>
                  <h2 className="text-base font-bold tracking-tight text-[#0D243C]">{title}</h2>
                  {subtitle && <p className="mt-0.5 text-xs text-[#627D98]">{subtitle}</p>}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close modal"
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent text-[#627D98] transition hover:border-[#D8E4F0] hover:bg-[#EBF3FB] hover:text-[#005B9F]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="overflow-y-auto bg-white px-6 py-5">{children}</div>
            </GlassCard>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
