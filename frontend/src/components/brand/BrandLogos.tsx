interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const steelBuddySizes: Record<NonNullable<LogoProps['size']>, { height: number; width: number }> = {
  sm: { width: 146, height: 34 },
  md: { width: 184, height: 42 },
  lg: { width: 220, height: 50 },
};

/**
 * Official Steel Buddy corporate logo image rendered cleanly with preserved sizing.
 */
export function SteelBuddyLogo({ size = 'md', className = '' }: LogoProps) {
  const { width, height } = steelBuddySizes[size];

  return (
    <img
      src="/brand/steel-buddy-logo.png"
      alt="Steel Buddy"
      width={width}
      height={height}
      style={{ height: `${height}px`, width: 'auto', maxWidth: `${width}px` }}
      className={`object-contain select-none mix-blend-multiply ${className}`}
      draggable={false}
    />
  );
}

const emblemSizes: Record<NonNullable<LogoProps['size']>, number> = {
  sm: 38,
  md: 64,
  lg: 86,
};

/**
 * Official Vizag Profiles Group emblem rendered with multiply blend for seamless Porcelain integration.
 */
export function VizagProfilesEmblem({ size = 'md', className = '' }: LogoProps) {
  const px = emblemSizes[size];

  return (
    <img
      src="/brand/vizag-profiles-logo.png"
      alt="Vizag Profiles Group"
      width={px}
      height={px}
      style={{ width: `${px}px`, height: `${px}px` }}
      className={`object-contain select-none mix-blend-multiply ${className}`}
      draggable={false}
    />
  );
}

interface WordmarkProps {
  variant?: 'topbar' | 'hero' | 'idle';
  className?: string;
  align?: 'left' | 'center';
}

/**
 * Signature metallic champagne gold italic "Buddy" wordmark paired with
 * crisp Deep Navy Ink "Command Control Centre" title.
 */
export function BuddyCommandWordmark({
  variant = 'hero',
  className = '',
  align = 'center',
}: WordmarkProps) {
  if (variant === 'topbar') {
    return (
      <div className={`flex items-baseline gap-1.5 select-none ${className}`}>
        <span className="text-buddy-gold-gradient font-extrabold italic tracking-tight text-lg leading-none">
          Buddy
        </span>
        <span className="text-[13px] font-bold tracking-tight text-[#0D243C]">
          Command Control Centre
        </span>
      </div>
    );
  }

  const isIdle = variant === 'idle';
  const alignClass = align === 'left' ? 'items-start text-left' : 'items-center text-center';

  return (
    <div className={`flex flex-col ${alignClass} select-none ${className}`}>
      <h1
        className={`text-buddy-gold-gradient font-extrabold italic tracking-[-0.03em] leading-[1.02] pr-2 drop-shadow-[0_6px_18px_rgba(184,134,53,0.18)] ${
          isIdle ? 'text-6xl sm:text-7xl md:text-8xl' : 'text-5xl sm:text-6xl'
        }`}
      >
        Buddy
      </h1>
      <p
        className={`mt-1.5 font-bold tracking-[-0.02em] text-[#0D243C] ${
          isIdle ? 'text-2xl sm:text-3xl md:text-4xl' : 'text-xl sm:text-2xl'
        }`}
      >
        Command Control Centre
      </p>
    </div>
  );
}
