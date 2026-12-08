import type { ReactNode } from 'react';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { SYSTEM_DIAGNOSTICS_PATH } from '../../utils/authRouting';
import { PageTransition } from '../motion/PageTransition';
import { GlassCard } from '../ui/GlassCard';
import { CommandButton } from '../ui/CommandButton';
import { SessionVerificationView } from './SessionVerificationView';

interface ProtectedRouteProps {
  children: ReactNode;
  requiredRoles?: string[];
}

export function ProtectedRoute({ children, requiredRoles }: ProtectedRouteProps) {
  const { isAuthenticated, initializing, hasRole } = useAuth();
  const location = useLocation();

  if (initializing) {
    return <SessionVerificationView />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requiredRoles && requiredRoles.length > 0 && !requiredRoles.some((r) => hasRole(r))) {
    return (
      <PageTransition className="mx-auto max-w-xl py-12">
        <GlassCard accent="critical" className="p-7">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-300 bg-rose-100 text-rose-700">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-rose-700">
                HTTP 403 &bull; Access Restricted
              </p>
              <h2 className="mt-1 text-lg font-bold text-[#0D243C]">
                Insufficient Clearance for This Module
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#334E68]">
                Your active role grants do not include{' '}
                <span className="font-mono-telemetry rounded bg-rose-100 px-1.5 py-0.5 font-semibold text-[#0D243C]">
                  {requiredRoles.join(' / ')}
                </span>
                . Contact a Platform Administrator if operational clearance is required.
              </p>
              <div className="mt-5">
                <Link to={SYSTEM_DIAGNOSTICS_PATH}>
                  <CommandButton variant="secondary" size="sm" icon={ArrowLeft}>
                    Return to System Diagnostics
                  </CommandButton>
                </Link>
              </div>
            </div>
          </div>
        </GlassCard>
      </PageTransition>
    );
  }

  return <>{children}</>;
}
