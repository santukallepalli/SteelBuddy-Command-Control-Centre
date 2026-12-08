import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { LOGIN_PATH, resolvePostLoginPath } from '../../utils/authRouting';
import { SessionVerificationView } from './SessionVerificationView';

/**
 * Handles the root `/` landing route: waits for session initialization, then
 * redirects unauthenticated visitors to `/login` and signed-in operators to their default home.
 */
export function RootRedirect() {
  const { isAuthenticated, initializing, user } = useAuth();

  if (initializing) {
    return <SessionVerificationView fullScreen />;
  }

  if (isAuthenticated && user) {
    return <Navigate to={resolvePostLoginPath(user)} replace />;
  }

  return <Navigate to={LOGIN_PATH} replace />;
}
