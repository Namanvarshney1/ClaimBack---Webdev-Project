import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getDashboardPathForRole, useAuth } from '../../context/AuthContext';
import { AppShell } from './AppShell';
import { Button } from '../ui/Button';
import { LoadingState, PermissionDeniedState } from '../ui/States';

export function ProtectedRoute({ allowedRoles = [], children }) {
  const { isAuthenticated, initializing, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (initializing) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <LoadingState label="Verifying your session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    return (
      <AppShell breadcrumb="Access Restricted">
        <PermissionDeniedState
          title="Insufficient role permissions"
          message="Your account role does not have access to this workspace route."
          action={
            <Button
              variant="secondary"
              onClick={() => navigate(getDashboardPathForRole(user?.role), { replace: true })}
            >
              Return to your dashboard
            </Button>
          }
        />
      </AppShell>
    );
  }

  return children;
}
