import { useEffect, useState } from 'react';
import './SenasanayaCountdown.css';

function formatRemaining(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

// Live-ticking countdown (Phase 7) — the prototype's
// getCountdownBadgeHTML()/formatRemainingCountdown(), which updates
// every second rather than only showing a static value computed once
// at render time.
export function SenasanayaCountdown({ expiresAt }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const remainingMs = expiresAt - now;
  if (!expiresAt || remainingMs <= 0) return null;

  return (
    <span className="senasanaya-countdown">
      <span>⏳ සංස්කරණය / මැකීමට ඉතිරි කාලය:</span>
      <span className="senasanaya-countdown__clock">{formatRemaining(remainingMs)}</span>
    </span>
  );
}
