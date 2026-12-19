import { Navigate, Outlet } from 'react-router-dom';
import { useSenasanayaSession } from '../../hooks/useSenasanayaSession';

// Phase 11: a 'directory_admin' ("Authorized Admin") session can only
// manage the monastery directory — this mirrors, client-side, the same
// block senasanaya-admin.js's blockDirectoryAdmin already enforces on
// every reports/requests/announcements API, so navigating straight to
// one of those URLs bounces back to the directory page instead of
// rendering a page full of 403 errors.
export function RequireSenasanayaFullAdmin() {
  const { session } = useSenasanayaSession();
  if (session?.role === 'directory_admin') return <Navigate to="/senasanaya/admin" replace />;
  return <Outlet />;
}
