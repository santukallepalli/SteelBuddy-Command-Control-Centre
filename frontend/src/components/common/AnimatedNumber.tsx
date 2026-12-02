import { useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number | null;
  durationMs?: number;
  className?: string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function AnimatedNumber({
  value,
  durationMs = 450,
  className = '',
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState<number>(() =>
    value === null || prefersReducedMotion() ? (value ?? 0) : 0
  );
  const currentRef = useRef<number>(
    value === null || prefersReducedMotion() ? (value ?? 0) : 0
  );

  useEffect(() => {
    if (value === null) {
      currentRef.current = 0;
      setDisplayValue(0);
      return;
    }

    if (prefersReducedMotion() || durationMs <= 0) {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const from = currentRef.current;
    const to = value;
    if (from === to) {
      return;
    }

    let frameId = 0;
    let startTime: number | null = null;

    const step = (timestamp: number) => {
      if (startTime === null) {
        startTime = timestamp;
      }
      const elapsed = timestamp - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Cubic ease-out curve for crisp, natural deceleration
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (to - from) * eased;

      currentRef.current = next;
      setDisplayValue(next);

      if (progress < 1) {
        frameId = window.requestAnimationFrame(step);
      } else {
        currentRef.current = to;
        setDisplayValue(to);
      }
    };

    frameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frameId);
  }, [value, durationMs]);

  if (value === null) {
    return <span className={`font-mono-telemetry ${className}`}>&mdash;</span>;
  }

  return (
    <span className={`font-mono-telemetry ${className}`}>
      {Math.round(displayValue).toLocaleString('en-IN')}
    </span>
  );
}
