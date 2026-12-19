import { Navigate, Outlet } from 'react-router-dom';
import { useSenasanayaSession } from '../../hooks/useSenasanayaSession';

// Phase 12: the audit log is root-only, stricter than
// RequireSenasanayaFullAdmin (which only blocks the directory_admin
// tier) — a regular super_admin can use reports/requests/announcements
// but still can't see this, mirroring senasanaya-admin.js's GET
// /audit-log, which is gated with requireRoot rather than
// blockDirectoryAdmin.
export function RequireSenasanayaRootAdmin() {
  const { session } = useSenasanayaSession();
  if (session?.role !== 'root_super_admin') return <Navigate to="/senasanaya/admin" replace />;
  return <Outlet />;
}
