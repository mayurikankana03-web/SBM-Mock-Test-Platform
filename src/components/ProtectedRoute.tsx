import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { FullPageSpinner } from '@/components/ui/Spinner';
import type { UserRole } from '@/types/database';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
}

// Teacher routes that require approved status (content management)
const TEACHER_CONTENT_ROUTES = [
  '/teacher/questions',
  '/teacher/tests',
];

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, profile, teacherProfile, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner message="Loading..." />;

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!profile) {
    return <FullPageSpinner message="Loading profile..." />;
  }

  // Suspended accounts: only allow access to their own profile page
  if (profile.account_status === 'suspended') {
    const isProfileRoute = location.pathname.endsWith('/profile');
    if (!isProfileRoute) {
      const profilePath = profile.role === 'admin' ? '/admin/settings' : `/${profile.role}/profile`;
      return <Navigate to={profilePath} replace />;
    }
  }

  if (!allowedRoles.includes(profile.role)) {
    const redirect = profile.role === 'admin' ? '/admin' : profile.role === 'teacher' ? '/teacher' : '/student';
    return <Navigate to={redirect} replace />;
  }

  // Teacher content management routes require approved status
  // Pending/rejected/suspended teachers can still see their dashboard and profile
  if (profile.role === 'teacher' && teacherProfile) {
    const isContentRoute = TEACHER_CONTENT_ROUTES.some((route) =>
      location.pathname.startsWith(route),
    );
    if (isContentRoute && teacherProfile.status !== 'approved') {
      return <Navigate to="/teacher" replace />;
    }
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { user, profile, loading } = useAuth();

  if (loading) return <FullPageSpinner message="Loading..." />;

  // If user exists but profile hasn't loaded yet, keep showing the spinner
  // instead of flashing the login page before the redirect kicks in.
  if (user && !profile) return <FullPageSpinner message="Loading profile..." />;

  if (user && profile) {
    const redirect = profile.role === 'admin' ? '/admin' : profile.role === 'teacher' ? '/teacher' : '/student';
    return <Navigate to={redirect} replace />;
  }

  return <Outlet />;
}
