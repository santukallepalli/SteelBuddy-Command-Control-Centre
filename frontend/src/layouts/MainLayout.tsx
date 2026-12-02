import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Building2,
  ClipboardCheck,
  FileText,
  HeartPulse,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  MonitorPlay,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  ShieldCheck,
  Siren,
  Truck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSystemStatus } from '../context/SystemStatusContext';
import { ChangePasswordModal } from '../components/auth/ChangePasswordModal';
import {
  BuddyCommandWordmark,
  SteelBuddyLogo,
  VizagProfilesEmblem,
} from '../components/brand/BrandLogos';
import { BuddySilkWaveBackdrop } from '../components/brand/BuddySilkWaveBackdrop';
import { CommandButton } from '../components/ui/CommandButton';
import { StatusBadge } from '../components/ui/StatusBadge';

interface NavItem {
  id: string;
  label: string;
  path?: string;
  icon: LucideIcon;
  phaseBadge?: string;
  enabled: boolean;
}

const operationalRoles = [
  'PlatformAdmin',
  'ShiftSupervisor',
  'CctvEngineer',
  'FleetEngineer',
  'DashboardEngineer',
  'IntegrationSupport',
];

const incidentReadRoles = [
  'PlatformAdmin',
  'ShiftSupervisor',
  'CctvEngineer',
  'FleetEngineer',
  'DashboardEngineer',
  'IntegrationSupport',
  'Auditor',
];

const cctvReadRoles = [
  'PlatformAdmin',
  'ShiftSupervisor',
  'CctvEngineer',
  'IntegrationSupport',
  'Auditor',
];

const fleetReadRoles = [
  'PlatformAdmin',
  'ShiftSupervisor',
  'FleetEngineer',
  'IntegrationSupport',
  'Auditor',
];

const dashboardsReadRoles = [
  'PlatformAdmin',
  'ShiftSupervisor',
  'DashboardEngineer',
  'IntegrationSupport',
  'Auditor',
];

const wallReadRoles = ['PlatformAdmin', 'ShiftSupervisor', 'WallDisplay'];
const healthReadRoles = ['PlatformAdmin', 'ShiftSupervisor', 'IntegrationSupport'];
const auditReadRoles = ['PlatformAdmin', 'ShiftSupervisor', 'Auditor'];

const routeTitles: Record<string, string> = {
  '/': 'System Diagnostics',
  '/status': 'System Diagnostics',
  '/supervisor': 'Supervisor Control Panel',
  '/my-shift': 'My Shift Workspace',
  '/shifts': 'Operations • Shifts & Roster',
  '/incidents': 'Alerts & Incidents',
  '/cctv': 'CCTV Management',
  '/fleet': 'Fleet GPS Monitoring',
  '/dashboards': 'Application Dashboards',
  '/wall': 'Shared Touchscreen Wall',
  '/health': 'Integrations & Source Health',
  '/audit': 'Reports & Audit Trail',
  '/admin/users': 'Admin • Users & Roles',
  '/admin/sites-assets': 'Admin • Sites & Assets',
};

function formatIstClock(date: Date): string {
  const datePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);

  const timePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);

  return `${datePart} • ${timePart} IST`;
}

const SIDEBAR_SCROLL_STORAGE_KEY = 'buddy_sidebar_scroll_top';
let cachedSidebarScrollTop = 0;

function readSavedSidebarScrollTop(): number {
  if (cachedSidebarScrollTop > 0) {
    return cachedSidebarScrollTop;
  }
  try {
    const raw = window.sessionStorage.getItem(SIDEBAR_SCROLL_STORAGE_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return cachedSidebarScrollTop;
  }
}

function saveSidebarScrollTop(scrollTop: number): void {
  cachedSidebarScrollTop = scrollTop;
  try {
    window.sessionStorage.setItem(SIDEBAR_SCROLL_STORAGE_KEY, String(scrollTop));
  } catch {
    // Ignore storage access failures in restricted environments
  }
}

export function MainLayout({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState<boolean>(false);
  const [istClock, setIstClock] = useState<string>(() => formatIstClock(new Date()));
  const navRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, hasRole, logout } = useAuth();
  const { apiBadgeState, dbBadgeState, dbStateLabel, loading, refresh } = useSystemStatus();

  const isPlatformAdmin = hasRole('PlatformAdmin');
  const isSupervisorOrAdmin = isPlatformAdmin || hasRole('ShiftSupervisor');
  const canAccessMyShift =
    isAuthenticated && operationalRoles.some((role) => hasRole(role));
  const canAccessIncidents =
    isAuthenticated && incidentReadRoles.some((role) => hasRole(role));
  const canAccessCctv =
    isAuthenticated && cctvReadRoles.some((role) => hasRole(role));
  const canAccessFleet =
    isAuthenticated && fleetReadRoles.some((role) => hasRole(role));
  const canAccessDashboards =
    isAuthenticated && dashboardsReadRoles.some((role) => hasRole(role));
  const canAccessWall =
    isAuthenticated && wallReadRoles.some((role) => hasRole(role));
  const canAccessHealth =
    isAuthenticated && healthReadRoles.some((role) => hasRole(role));
  const canAccessAudit =
    isAuthenticated && auditReadRoles.some((role) => hasRole(role));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIstClock(formatIstClock(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const primaryNavItems: NavItem[] = [
    {
      id: 'system-status',
      label: 'System Status',
      path: '/',
      icon: Activity,
      enabled: true,
    },
    ...(isSupervisorOrAdmin
      ? [
          {
            id: 'supervisor-panel',
            label: 'Supervisor Panel',
            path: '/supervisor',
            icon: ShieldCheck,
            enabled: true,
          },
        ]
      : []),
    ...(canAccessMyShift
      ? [
          {
            id: 'my-shift',
            label: 'My Shift',
            path: '/my-shift',
            icon: ClipboardCheck,
            enabled: true,
          },
        ]
      : []),
    ...(isSupervisorOrAdmin
      ? [
          {
            id: 'shifts-roster',
            label: 'Shifts & Roster',
            path: '/shifts',
            icon: ShieldCheck,
            enabled: true,
          },
        ]
      : []),
    ...(canAccessIncidents
      ? [
          {
            id: 'alerts-incidents',
            label: 'Alerts & Incidents',
            path: '/incidents',
            icon: Siren,
            enabled: true,
          },
        ]
      : []),
    ...(canAccessCctv
      ? [
          {
            id: 'cctv-management',
            label: 'CCTV Management',
            path: '/cctv',
            icon: MonitorPlay,
            enabled: true,
          },
        ]
      : []),
    ...(canAccessFleet
      ? [
          {
            id: 'fleet-gps',
            label: 'Fleet GPS',
            path: '/fleet',
            icon: Truck,
            enabled: true,
          },
        ]
      : []),
    ...(canAccessDashboards
      ? [
          {
            id: 'dashboards',
            label: 'Dashboards',
            path: '/dashboards',
            icon: BarChart3,
            enabled: true,
          },
        ]
      : []),
    ...(canAccessWall
      ? [
          {
            id: 'touchscreen-wall',
            label: 'Touchscreen Wall',
            path: '/wall',
            icon: MonitorPlay,
            enabled: true,
          },
        ]
      : []),
    ...(canAccessHealth
      ? [
          {
            id: 'integrations-health',
            label: 'Integrations Health',
            path: '/health',
            icon: HeartPulse,
            enabled: true,
          },
        ]
      : []),
    ...(canAccessAudit
      ? [
          {
            id: 'reports-audit',
            label: 'Reports & Audit',
            path: '/audit',
            icon: FileText,
            enabled: true,
          },
        ]
      : []),
  ];

  const adminNavItems: NavItem[] = isPlatformAdmin
    ? [
        {
          id: 'admin-users',
          label: 'Users & Roles',
          path: '/admin/users',
          icon: Users,
          enabled: true,
        },
        {
          id: 'admin-sites-assets',
          label: 'Sites & Assets',
          path: '/admin/sites-assets',
          icon: Building2,
          enabled: true,
        },
      ]
    : [];

  const activeTitle = routeTitles[location.pathname] ?? 'Command Console';

  // Restore sidebar scrollTop synchronously if MainLayout remounts (e.g., returning from /login)
  useLayoutEffect(() => {
    const navEl = navRef.current;
    if (!navEl) {
      return;
    }
    const saved = readSavedSidebarScrollTop();
    if (saved > 0) {
      navEl.scrollTop = saved;
    }
  }, [primaryNavItems.length, adminNavItems.length]);

  // Reset only main content / window scroll on route changes (never reset sidebar nav scroll)
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    window.scrollTo({ top: 0, left: 0 });
  }, [location.pathname]);

  // Smoothly keep the active sidebar item visible if it falls outside the scroll viewport
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const navEl = navRef.current;
      if (!navEl) {
        return;
      }
      const activeEl = navEl.querySelector<HTMLElement>('[data-nav-active="true"]');
      if (!activeEl) {
        return;
      }
      const navRect = navEl.getBoundingClientRect();
      const activeRect = activeEl.getBoundingClientRect();
      if (activeRect.top < navRect.top || activeRect.bottom > navRect.bottom) {
        activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [location.pathname, primaryNavItems.length, adminNavItems.length]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive =
      item.enabled &&
      (item.path === location.pathname ||
        (item.path === '/' && location.pathname === '/status'));

    const innerContent = (
      <>
        {isActive && (
          <motion.div
            layoutId="activeNavIndicator"
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#005B9F] to-[#004E8C] shadow-[0_6px_16px_-4px_rgba(0,91,159,0.42)]"
          >
            <span className="absolute top-2 bottom-2 left-0 w-[3.5px] rounded-r-full bg-[#DFB86E]" />
          </motion.div>
        )}

        <Icon
          className={`relative z-10 h-4 w-4 shrink-0 ${
            isActive
              ? 'text-[#DFB86E]'
              : item.enabled
                ? 'text-[#627D98] group-hover:text-[#005B9F]'
                : 'text-slate-400'
          }`}
        />

        {!collapsed && (
          <span className="relative z-10 flex flex-1 items-center justify-between gap-2 overflow-hidden">
            <span className="truncate">{item.label}</span>
            {!item.enabled && item.phaseBadge && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#D8E4F0] bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#627D98]">
                <Lock className="h-2.5 w-2.5" />
                {item.phaseBadge}
              </span>
            )}
          </span>
        )}
      </>
    );

    const itemClasses = `group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
      isActive
        ? 'cursor-pointer font-semibold text-white'
        : item.enabled
          ? 'cursor-pointer text-[#334E68] hover:bg-[#EBF3FB] hover:text-[#005B9F]'
          : 'cursor-not-allowed text-slate-400'
    } ${collapsed ? 'justify-center px-0' : ''}`;

    if (item.enabled && item.path) {
      return (
        <Link
          key={item.id}
          to={item.path}
          title={item.label}
          data-nav-active={isActive ? 'true' : undefined}
          className={itemClasses}
        >
          {innerContent}
        </Link>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        disabled
        aria-disabled="true"
        title={`${item.label} — Scheduled for ${item.phaseBadge}`}
        className={itemClasses}
      >
        {innerContent}
      </button>
    );
  };

  return (
    <div className="command-backdrop relative min-h-screen text-[#0D243C]">
      <BuddySilkWaveBackdrop variant="app" />

      <div className="relative z-10 flex min-h-screen">
        {/* Collapsible Light Corporate Command Sidebar */}
        <motion.aside
          initial={false}
          animate={{ width: collapsed ? 78 : 264 }}
          transition={{ type: 'spring', stiffness: 280, damping: 30 }}
          className="sticky top-0 z-30 flex h-screen shrink-0 flex-col border-r border-[#D8E4F0] bg-white/95 backdrop-blur-md shadow-[4px_0_24px_-12px_rgba(13,36,60,0.08)]"
        >
          {/* Brand Crest */}
          <div className="flex h-16 items-center justify-between border-b border-[#D8E4F0] px-3.5">
            <div className="flex items-center overflow-hidden">
              <AnimatePresence mode="wait" initial={false}>
                {!collapsed ? (
                  <motion.div
                    key="logo-expanded"
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.16 }}
                  >
                    <SteelBuddyLogo size="sm" />
                  </motion.div>
                ) : (
                  <motion.div
                    key="logo-collapsed"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#006BBF] to-[#004982] text-xs font-extrabold italic text-white shadow-xs"
                  >
                    SB
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent text-[#627D98] transition hover:border-[#D8E4F0] hover:bg-[#EBF3FB] hover:text-[#005B9F]"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Navigation Links */}
          <nav
            ref={navRef}
            onScroll={(e) => saveSidebarScrollTop(e.currentTarget.scrollTop)}
            aria-label="Primary Command Navigation"
            className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
          >
            {!collapsed && (
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#627D98]">
                Operations Console
              </p>
            )}

            {primaryNavItems.map(renderNavItem)}

            {adminNavItems.length > 0 && (
              <div className="pt-4">
                {!collapsed && (
                  <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A6D22]">
                    Admin Control Panel
                  </p>
                )}
                <div className="space-y-1">{adminNavItems.map(renderNavItem)}</div>
              </div>
            )}
          </nav>

          {/* Sidebar Operator Session Card */}
          <div className="border-t border-[#D8E4F0] px-3 py-3">
            {isAuthenticated && user ? (
              <div
                className={`rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-2.5 ${
                  collapsed ? 'flex flex-col items-center gap-2' : 'space-y-2.5'
                }`}
              >
                {!collapsed ? (
                  <>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#0D243C]">
                        {user.fullName}
                      </p>
                      <p className="truncate text-[11px] text-[#627D98]">
                        {user.roles[0] ?? 'Operator'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPasswordModalOpen(true)}
                        className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2 py-1.5 text-[11px] font-medium text-[#334E68] transition hover:border-[#005B9F]/45 hover:bg-[#EBF3FB] hover:text-[#005B9F]"
                      >
                        <KeyRound className="h-3 w-3" />
                        Password
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleLogout()}
                        className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 transition hover:bg-rose-100"
                      >
                        <LogOut className="h-3 w-3" />
                        Sign Out
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    title={`Sign out (${user.fullName})`}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                className={`flex items-center gap-2.5 rounded-xl border border-[#005B9F]/30 bg-[#EBF3FB] px-3 py-2 text-xs font-semibold text-[#005B9F] transition hover:bg-[#DCEAF8] ${
                  collapsed ? 'justify-center px-0' : ''
                }`}
              >
                <LogIn className="h-4 w-4 shrink-0" />
                {!collapsed && <span>Operator Sign In</span>}
              </Link>
            )}
          </div>
        </motion.aside>

        {/* Main Content Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Command Bar */}
          <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#D8E4F0] bg-white/92 px-6 backdrop-blur-md shadow-[0_2px_12px_-4px_rgba(13,36,60,0.06)]">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <BuddyCommandWordmark variant="topbar" className="shrink-0 whitespace-nowrap" />
              <span className="hidden shrink-0 text-[#CBD5E1] sm:inline">/</span>
              <span className="hidden truncate text-xs font-semibold text-[#9A6D22] sm:inline">
                {activeTitle}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div className="hidden items-center gap-2 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#0D243C] md:flex">
                <span className="font-mono-telemetry tracking-wide">{istClock}</span>
              </div>

              <div className="hidden items-center gap-2 lg:flex">
                <StatusBadge
                  state={apiBadgeState}
                  label="API"
                  text={loading ? 'Checking' : apiBadgeState}
                />
                <StatusBadge
                  state={dbBadgeState}
                  label="DB"
                  text={loading ? 'Checking' : dbStateLabel}
                />
              </div>

              {isAuthenticated && user ? (
                <div className="hidden items-center gap-2 xl:flex">
                  <span
                    title={`${user.fullName} • ${user.roles[0] ?? 'Operator'}`}
                    className="max-w-[180px] truncate rounded-full border border-[#C59648]/40 bg-[#FDF7E8] px-3 py-1 text-xs font-semibold text-[#8B5E1A]"
                  >
                    {user.fullName} &bull; {user.roles[0] ?? 'Operator'}
                  </span>
                  <div className="hidden 2xl:block">
                    <CommandButton
                      variant="ghost"
                      size="sm"
                      icon={LogOut}
                      onClick={() => void handleLogout()}
                    >
                      Sign Out
                    </CommandButton>
                  </div>
                </div>
              ) : (
                <Link to="/login">
                  <CommandButton variant="primary" size="sm" icon={LogIn}>
                    Sign In
                  </CommandButton>
                </Link>
              )}

              <CommandButton
                variant="secondary"
                size="sm"
                onClick={() => void refresh()}
                disabled={loading}
                aria-label="Refresh system status"
                title="Refresh live database telemetry"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-[#005B9F] ${loading ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">{loading ? 'Syncing...' : 'Refresh'}</span>
              </CommandButton>

              <div className="hidden pl-1 sm:block">
                <VizagProfilesEmblem size="sm" />
              </div>
            </div>
          </header>

          <main ref={mainRef} className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
            {children}
          </main>
        </div>
      </div>

      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
    </div>
  );
}
