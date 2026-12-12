import { NavLink } from 'react-router-dom';
import './SenasanayaAdminNav.css';

export function SenasanayaAdminNav() {
  return (
    <nav className="senasanaya-admin-nav">
      <NavLink to="/senasanaya/admin" className={({ isActive }) => (isActive ? 'senasanaya-admin-nav__link--active' : '')}>
        පරිපාලනය
      </NavLink>
      <NavLink to="/senasanaya/admin/reports" className={({ isActive }) => (isActive ? 'senasanaya-admin-nav__link--active' : '')}>
        සමස්ත වාර්තා
      </NavLink>
      <NavLink to="/senasanaya/admin/requests" className={({ isActive }) => (isActive ? 'senasanaya-admin-nav__link--active' : '')}>
        ඉල්ලීම්
      </NavLink>
      <NavLink to="/senasanaya/admin/announcements" className={({ isActive }) => (isActive ? 'senasanaya-admin-nav__link--active' : '')}>
        දැනුම් දීම්
      </NavLink>
    </nav>
  );
}
