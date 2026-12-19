import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { SenasanayaPrintModal } from './SenasanayaPrintModal';
import './SenasanayaMonasteryNav.css';

export function SenasanayaMonasteryNav() {
  const [printOpen, setPrintOpen] = useState(false);

  return (
    <>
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
        <button type="button" className="senasanaya-monastery-nav__print-btn" onClick={() => setPrintOpen(true)}>
          මුද්‍රණය
        </button>
      </nav>
      {printOpen ? <SenasanayaPrintModal onClose={() => setPrintOpen(false)} /> : null}
    </>
  );
}
