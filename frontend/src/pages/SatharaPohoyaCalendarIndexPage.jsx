import { Navigate } from 'react-router-dom';

// Used to list a card per published year; now redirects straight to the
// current year's calendar (client request, 2026-12: "rather than having
// multiple years just have the current year") — computed from today's
// real date, not stored anywhere, so this keeps pointing at the right
// year on its own as the calendar turns over each year, with no further
// change needed. See PohoyaCalendarYearPage.jsx for the matching rule
// that also blocks a direct link to any other year.
export function SatharaPohoyaCalendarIndexPage() {
  const currentYear = new Date().getFullYear();
  return <Navigate to={`/sathara-pohoya-calendar-${currentYear}/`} replace />;
}
