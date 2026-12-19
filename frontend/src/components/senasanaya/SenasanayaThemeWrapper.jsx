import { Outlet } from 'react-router-dom';
import './SenasanayaThemeWrapper.css';
import './senasanayaPrint.css';

// Wraps the whole /senasanaya/* route tree (login page included) in the
// client-requested maroon/saffron/ivory palette (2026-12,
// Fix_Print_Functionality.html) — a deliberately different theme from
// the main site's own orange/cream brand, so a user can tell at a glance
// they've left the public site and are in the separate monastery
// registry. See SenasanayaThemeWrapper.css for how the override works.
export function SenasanayaThemeWrapper() {
  return (
    <div className="senasanaya-theme">
      <Outlet />
    </div>
  );
}
