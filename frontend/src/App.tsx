import { AnimatePresence, MotionConfig } from 'framer-motion';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SystemStatusProvider } from './context/SystemStatusContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { RootRedirect } from './components/auth/RootRedirect';
import { MainLayout } from './layouts/MainLayout';
import { LoginPage } from './pages/LoginPage';
import { SystemStatusPage } from './pages/SystemStatusPage';
import { UsersRolesPage } from './pages/admin/UsersRolesPage';
import { SitesAssetsPage } from './pages/admin/SitesAssetsPage';
import { MyShiftPage } from './pages/shifts/MyShiftPage';
import { ShiftsRosterPage } from './pages/shifts/ShiftsRosterPage';
import { SupervisorOverviewPage } from './pages/supervisor/SupervisorOverviewPage';
import { IncidentsPage } from './pages/incidents/IncidentsPage';
import { CctvPage } from './pages/operations/CctvPage';
import { FleetPage } from './pages/operations/FleetPage';
import { DashboardsPage } from './pages/operations/DashboardsPage';
import { TouchscreenWallPage } from './pages/wall/TouchscreenWallPage';
import { IntegrationsHealthPage } from './pages/health/IntegrationsHealthPage';
import { ReportsAuditPage } from './pages/audit/ReportsAuditPage';

const operationalRoles = [
  'PlatformAdmin',
  'ShiftSupervisor',
  'CctvEngineer',
  'FleetEngineer',
  'DashboardEngineer',
  'IntegrationSupport',
];

const incidentReadRoles = [...operationalRoles, 'Auditor'];
const cctvReadRoles = ['PlatformAdmin', 'ShiftSupervisor', 'CctvEngineer', 'IntegrationSupport', 'Auditor'];
const fleetReadRoles = ['PlatformAdmin', 'ShiftSupervisor', 'FleetEngineer', 'IntegrationSupport', 'Auditor'];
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

function AnimatedRoutes() {
  const location = useLocation();

  if (location.pathname === '/') {
    return <RootRedirect />;
  }

  if (location.pathname === '/login') {
    return (
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </AnimatePresence>
    );
  }

  return (
    <MainLayout>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/status" element={<SystemStatusPage />} />
          <Route
            path="/supervisor"
            element={
              <ProtectedRoute requiredRoles={['PlatformAdmin', 'ShiftSupervisor']}>
                <SupervisorOverviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-shift"
            element={
              <ProtectedRoute requiredRoles={operationalRoles}>
                <MyShiftPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/shifts"
            element={
              <ProtectedRoute requiredRoles={['PlatformAdmin', 'ShiftSupervisor']}>
                <ShiftsRosterPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/incidents"
            element={
              <ProtectedRoute requiredRoles={incidentReadRoles}>
                <IncidentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cctv"
            element={
              <ProtectedRoute requiredRoles={cctvReadRoles}>
                <CctvPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/fleet"
            element={
              <ProtectedRoute requiredRoles={fleetReadRoles}>
                <FleetPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboards"
            element={
              <ProtectedRoute requiredRoles={dashboardsReadRoles}>
                <DashboardsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/wall"
            element={
              <ProtectedRoute requiredRoles={wallReadRoles}>
                <TouchscreenWallPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/health"
            element={
              <ProtectedRoute requiredRoles={healthReadRoles}>
                <IntegrationsHealthPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/audit"
            element={
              <ProtectedRoute requiredRoles={auditReadRoles}>
                <ReportsAuditPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute requiredRoles={['PlatformAdmin']}>
                <UsersRolesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/sites-assets"
            element={
              <ProtectedRoute requiredRoles={['PlatformAdmin']}>
                <SitesAssetsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </MainLayout>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AuthProvider>
          <SystemStatusProvider>
            <AnimatedRoutes />
          </SystemStatusProvider>
        </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
