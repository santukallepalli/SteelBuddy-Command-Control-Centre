import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

interface StaggerItemProps {
  children: ReactNode;
  className?: string;
}

export function StaggerItem({ children, className = '' }: StaggerItemProps) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 14 },
        visible: {
          opacity: 1,
          y: 0,
          transition: {
            type: 'spring',
            stiffness: 280,
            damping: 28,
            mass: 0.9,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
