import { useState, type FormEvent } from 'react';
import axios from 'axios';
import { AlertOctagon, ArrowRight, Eye, EyeOff, Lock, Mail, Activity } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { extractApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { AuthenticatedUser } from '../types/auth';
import {
  BuddyCommandWordmark,
  SteelBuddyLogo,
  VizagProfilesEmblem,
} from '../components/brand/BrandLogos';
import { BuddySilkWaveBackdrop } from '../components/brand/BuddySilkWaveBackdrop';
import { PageTransition } from '../components/motion/PageTransition';
import { CommandButton } from '../components/ui/CommandButton';
import { GlassCard } from '../components/ui/GlassCard';

interface LocationState {
  from?: { pathname: string };
}

const engineerLandingRoles = [
  'CctvEngineer',
  'FleetEngineer',
  'DashboardEngineer',
  'IntegrationSupport',
];

function resolvePostLoginPath(user: AuthenticatedUser | null, explicitFrom?: string): string {
  if (explicitFrom) {
    return explicitFrom;
  }
  if (!user) {
    return '/';
  }
  if (user.roles.includes('WallDisplay')) {
    return '/wall';
  }
  if (user.roles.includes('PlatformAdmin')) {
    return '/';
  }
  if (user.roles.includes('ShiftSupervisor')) {
    return '/supervisor';
  }
  if (user.roles.some((r) => engineerLandingRoles.includes(r))) {
    return '/my-shift';
  }
  if (user.roles.includes('Auditor')) {
    return '/audit';
  }
  return '/';
}

export function LoginPage() {
  const { isAuthenticated, user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorTitle, setErrorTitle] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  const explicitFrom = (location.state as LocationState | null)?.from?.pathname;

  if (isAuthenticated) {
    return <Navigate to={resolvePostLoginPath(user, explicitFrom)} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorTitle(null);
    setErrorDetail(null);

    if (!email.trim() || !password) {
      setErrorTitle('Missing Credentials');
      setErrorDetail('Enter both your operator email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login(email.trim(), password);
      navigate(resolvePostLoginPath(signedInUser, explicitFrom), { replace: true });
    } catch (err) {
      if (axios.isAxiosError(err) && !err.response) {
        setErrorTitle('Command API Offline');
        setErrorDetail('Unable to reach the authentication service. Verify the backend server is running.');
      } else {
        setErrorTitle('Authentication Failed');
        setErrorDetail(extractApiErrorMessage(err, 'Invalid operator credentials.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-white px-6 py-6 text-[#0D243C]">
      <BuddySilkWaveBackdrop variant="hero" />

      {/* Top Corner Brand Seals matching reference corporate canvas */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
        <SteelBuddyLogo size="md" />
        <VizagProfilesEmblem size="md" />
      </div>

      {/* Centered Hero Wordmark & Elevated Porcelain Login Card */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center py-8">
        <PageTransition className="w-full max-w-md space-y-6">
          <div className="text-center">
            <BuddyCommandWordmark variant="hero" />
            <p className="mt-2.5 text-xs font-medium tracking-wide text-[#627D98]">
              Named Operator Sign-In &bull; Vizag Profiles Group
            </p>
          </div>

          <GlassCard
            accent="gold"
            className="border-[#D8E4F0] bg-white/95 p-6 shadow-[0_20px_50px_-14px_rgba(13,36,60,0.14)] sm:p-7"
          >
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {errorDetail && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800"
                >
                  <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold text-rose-900">{errorTitle}</p>
                    <p className="mt-0.5 text-rose-700">{errorDetail}</p>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#334E68]"
                >
                  Operator Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#627D98]" />
                  <input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    placeholder="operator@steelbuddy.local"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2.5 pr-4 pl-10 text-sm text-[#0D243C] placeholder-[#94A3B8] transition focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#334E68]"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#627D98]" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2.5 pr-11 pl-10 text-sm text-[#0D243C] placeholder-[#94A3B8] transition focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-[#627D98] transition hover:text-[#005B9F]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <CommandButton
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={submitting}
                  icon={ArrowRight}
                  className="w-full"
                >
                  {submitting ? 'Authenticating...' : 'Sign In to Command Ops'}
                </CommandButton>
              </div>
            </form>
          </GlassCard>

          <div className="text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D8E4F0] bg-white/85 px-3.5 py-1.5 text-xs font-medium text-[#334E68] shadow-xs transition hover:border-[#005B9F]/40 hover:text-[#005B9F]"
            >
              <Activity className="h-3.5 w-3.5 text-[#005B9F]" />
              View Live System Diagnostics
            </Link>
          </div>
        </PageTransition>
      </div>

      <div className="relative z-10 text-center text-[11px] font-medium text-[#627D98]">
        Buddy Command Control Centre &bull; Vizag Profiles Group
      </div>
    </div>
  );
}
