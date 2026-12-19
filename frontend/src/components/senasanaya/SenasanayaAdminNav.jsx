import { NavLink } from 'react-router-dom';
import { useSenasanayaSession } from '../../hooks/useSenasanayaSession';
import './SenasanayaAdminNav.css';

// Phase 11: an 'directory_admin' ("Authorized Admin") session only ever
// sees the directory link — the other three pages' own APIs already
// 403 it server-side (senasanaya-admin.js's blockDirectoryAdmin), so
// this just keeps it from seeing dead-end links to pages it can't use.
export function SenasanayaAdminNav() {
  const { session } = useSenasanayaSession();
  const isDirectoryAdmin = session?.role === 'directory_admin';
  const isRoot = session?.role === 'root_super_admin';

  return (
    <nav className="senasanaya-admin-nav">
      <NavLink to="/senasanaya/admin" className={({ isActive }) => (isActive ? 'senasanaya-admin-nav__link--active' : '')}>
        පරිපාලනය
      </NavLink>
      {isDirectoryAdmin ? null : (
        <>
          <NavLink to="/senasanaya/admin/reports" className={({ isActive }) => (isActive ? 'senasanaya-admin-nav__link--active' : '')}>
            සමස්ත වාර්තා
          </NavLink>
          <NavLink to="/senasanaya/admin/requests" className={({ isActive }) => (isActive ? 'senasanaya-admin-nav__link--active' : '')}>
            ඉල්ලීම්
          </NavLink>
          <NavLink to="/senasanaya/admin/announcements" className={({ isActive }) => (isActive ? 'senasanaya-admin-nav__link--active' : '')}>
            දැනුම් දීම්
          </NavLink>
          {/* Phase 12: root-only, matching GET /audit-log's own
              requireRoot gate — a regular super_admin sees every other
              link above but not this one. */}
          {isRoot ? (
            <NavLink to="/senasanaya/admin/audit-log" className={({ isActive }) => (isActive ? 'senasanaya-admin-nav__link--active' : '')}>
              විගණන ලොගය
            </NavLink>
          ) : null}
        </>
      )}
    </nav>
  );
}
