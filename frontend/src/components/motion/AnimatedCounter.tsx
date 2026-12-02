import { useEffect } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';

interface AnimatedCounterProps {
  value: number | null;
  className?: string;
}

export function AnimatedCounter({ value, className = '' }: AnimatedCounterProps) {
  const prefersReducedMotion = useReducedMotion();
  const motionValue = useMotionValue(0);
  const spring = useSpring(motionValue, {
    stiffness: 95,
    damping: 22,
    mass: 0.8,
  });
  const formatted = useTransform(spring, (latest) =>
    Math.round(latest).toLocaleString('en-IN')
  );

  useEffect(() => {
    if (value !== null) {
      motionValue.set(value);
    }
  }, [value, motionValue]);

  if (value === null) {
    return <span className={`font-mono-telemetry ${className}`}>—</span>;
  }

  if (prefersReducedMotion) {
    return (
      <span className={`font-mono-telemetry ${className}`}>
        {value.toLocaleString('en-IN')}
      </span>
    );
  }

  return <motion.span className={`font-mono-telemetry ${className}`}>{formatted}</motion.span>;
}
