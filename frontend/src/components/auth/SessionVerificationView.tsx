import { BuddySilkWaveBackdrop } from '../brand/BuddySilkWaveBackdrop';
import { GlassCard } from '../ui/GlassCard';

interface SessionVerificationViewProps {
  fullScreen?: boolean;
}

/**
 * Displays a consistent loading indicator while validating a stored operator session.
 */
export function SessionVerificationView({ fullScreen = false }: SessionVerificationViewProps) {
  const card = (
    <GlassCard className="px-6 py-5 text-center">
      <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-[#005B9F] border-t-transparent" />
      <p className="mt-3 text-xs font-medium uppercase tracking-widest text-[#334E68]">
        Verifying Operator Session
      </p>
    </GlassCard>
  );

  if (fullScreen) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-white px-6 text-[#0D243C]">
        <BuddySilkWaveBackdrop variant="hero" />
        <div className="relative z-10">{card}</div>
      </div>
    );
  }

  return <div className="flex min-h-[60vh] items-center justify-center">{card}</div>;
}
