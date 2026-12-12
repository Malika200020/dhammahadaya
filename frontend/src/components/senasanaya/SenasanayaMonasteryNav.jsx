import { NavLink } from 'react-router-dom';
import './SenasanayaMonasteryNav.css';

export function SenasanayaMonasteryNav() {
  return (
    <nav className="senasanaya-monastery-nav">
      <NavLink to="/senasanaya/dashboard" className={({ isActive }) => (isActive ? 'senasanaya-monastery-nav__link--active' : '')}>
        සේනාසන තොරතුරු
      </NavLink>
      <NavLink to="/senasanaya/advisors" className={({ isActive }) => (isActive ? 'senasanaya-monastery-nav__link--active' : '')}>
        අනුශාසක ස්වාමීන් වහන්සේලා
      </NavLink>
      <NavLink to="/senasanaya/residents" className={({ isActive }) => (isActive ? 'senasanaya-monastery-nav__link--active' : '')}>
        නේවාසික ස්වාමීන් වහන්සේලා
      </NavLink>
    </nav>
  );
}
