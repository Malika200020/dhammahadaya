import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSenasanayaSession } from '../../hooks/useSenasanayaSession';

// Client-side gate only — the server enforces the same thing independently
// on every /api/senasanaya/* route (requireSenasanayaMonastery/
// requireSenasanayaAdmin + blockUntilSenasanayaPasswordChanged). `type`
// picks which session kind this branch of the route tree needs — a
// monastery session doesn't satisfy the admin branch and vice versa, so
// one logged-in monastery can never land on the admin dashboard by
// guessing the URL, or the reverse.
export function RequireSenasanayaAuth({ type }) {
  const { session, loading } = useSenasanayaSession();
  const location = useLocation();
  if (loading) return null;
  if (!session || session.type !== type) return <Navigate to="/senasanaya/login" replace />;
  if (session.mustChangePassword && location.pathname !== '/senasanaya/change-password') {
    return <Navigate to="/senasanaya/change-password" replace />;
  }
  return <Outlet />;
}
