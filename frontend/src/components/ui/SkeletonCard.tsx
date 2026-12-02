interface SkeletonCardProps {
  variant?: 'metric' | 'panel';
  className?: string;
}

export function SkeletonCard({ variant = 'metric', className = '' }: SkeletonCardProps) {
  if (variant === 'panel') {
    return (
      <div
        aria-hidden="true"
        className={`glass-panel skeleton-shimmer rounded-2xl border border-[#D8E4F0] p-5 ${className}`}
      >
        <div className="h-3.5 w-44 rounded bg-[#E2E8F0]" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-10 rounded-xl bg-[#EDF2F7]" />
          ))}
        </div>
        <div className="mt-4 h-3 w-72 rounded bg-[#E2E8F0]" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`glass-panel skeleton-shimmer rounded-2xl border border-[#D8E4F0] p-5 ${className}`}
    >
      <div className="flex items-start justify-between">
        <div className="h-3 w-20 rounded bg-[#E2E8F0]" />
        <div className="h-9 w-9 rounded-xl bg-[#EDF2F7]" />
      </div>
      <div className="mt-4 h-8 w-16 rounded bg-[#E2E8F0]" />
      <div className="mt-3 h-3 w-28 rounded bg-[#EDF2F7]" />
    </div>
  );
}
