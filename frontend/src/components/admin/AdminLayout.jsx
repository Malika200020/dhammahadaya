import { useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useAdminSession } from '../../hooks/useAdminSession';
import { listAdminBookings, sendBookingReminder } from '../../api/admin';
import { ENTRY_TYPES } from '../../config/entryTypes';
import { PDF_BOOK_CATEGORIES } from '../../config/pdfBookCategories';
import './AdminLayout.css';

function navLinkClass({ isActive }) {
  return `admin-layout__link${isActive ? ' admin-layout__link--active' : ''}`;
}

function isoDatePlusDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function AdminLayout() {
  const { session, logout } = useAdminSession();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const isSuperAdmin = session?.role === 'super_admin';
  const reminderCheckedRef = useRef(false);

  // Close the drawer automatically on navigation — otherwise picking a
  // section from the mobile menu would leave it covering the new page.
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // Sponsorship reminders (client request, 2026-12): checked here, in the
  // layout every admin page renders inside, rather than only on the
  // Sponsorship Bookings page itself — that page defaults to its "Pending"
  // tab and only fetches "booked" rows when that tab is picked, which would
  // make a reminder depend on the admin happening to click that specific
  // tab. There's no server-side scheduler (Render free tier sleeps when
  // idle — same reason the wishes feature polls on page load instead), so
  // this is the best-effort stand-in: it runs once per login, for any
  // super admin, on whichever admin page they land on first. "Due" means
  // the date is within the next 14 days (changed from an initial 7, per
  // later client feedback) and no reminder has gone out yet — not an exact
  // 14-days-out match — so a booking still gets reminded even if no super
  // admin happened to log in on that exact day. auto_remind lets an admin
  // opt a specific booking out of this automatic check entirely (client
  // request, 2026-12) — it has no effect on the manual send-reminder button.
  useEffect(() => {
    if (!isSuperAdmin || reminderCheckedRef.current) return;
    reminderCheckedRef.current = true;
    const from = isoDatePlusDays(0);
    const to = isoDatePlusDays(14);
    listAdminBookings('booked')
      .then((d) => {
        const due = (d.bookings || []).filter(
          (b) => b.auto_remind && !b.reminder_sent_at && b.date >= from && b.date <= to
        );
        due.forEach((b) => {
          sendBookingReminder(b.id).catch(() => {});
        });
      })
      .catch(() => {});
  }, [isSuperAdmin]);

  return (
    <div className="admin-layout">
      <header className="admin-layout__topbar">
        <span className="admin-layout__topbar-title">Admin</span>
        <button
          type="button"
          className="admin-layout__hamburger"
          aria-label={sidebarOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen((v) => !v)}
        >
          <span />
          <span />
          <span />
        </button>
      </header>

      {sidebarOpen ? (
        <button
          type="button"
          className="admin-layout__backdrop"
          aria-label="Close menu"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      <aside className={`admin-layout__sidebar${sidebarOpen ? ' admin-layout__sidebar--open' : ''}`}>
        <h2>Admin</h2>
        <nav className="admin-layout__nav">
          {ENTRY_TYPES.map((t) => (
            <NavLink key={t.type} to={`/admin/entries/${t.type}`} className={navLinkClass}>
              {t.label}
            </NavLink>
          ))}
          <hr />
          {PDF_BOOK_CATEGORIES.map((c) => (
            <NavLink key={c.slug} to={`/admin/pdf-books/${c.slug}`} className={navLinkClass}>
              {c.titleEn}
            </NavLink>
          ))}
          <NavLink to="/admin/tripitaka-catalogue" className={navLinkClass}>
            Tripitaka Catalogue
          </NavLink>
          <hr />
          <NavLink to="/admin/video-series" className={navLinkClass}>
            Dhamma Sermon Series
          </NavLink>
          <NavLink to="/admin/videos/buddha-puja" className={navLinkClass}>
            Buddha Puja Videos
          </NavLink>
          <NavLink to="/admin/galleries/buddha-puja" className={navLinkClass}>
            Buddha Puja Gallery
          </NavLink>
          <NavLink to="/admin/youtube-live" className={navLinkClass}>
            YouTube Live
          </NavLink>
          <hr />
          {isSuperAdmin ? (
            <>
              <NavLink to="/admin/sponsorship" className={navLinkClass}>
                Sponsorship Bookings
              </NavLink>
              <NavLink to="/admin/whatsapp" className={navLinkClass}>
                WhatsApp
              </NavLink>
              <NavLink to="/admin/greetings" className={navLinkClass}>
                Wishes
              </NavLink>
              <hr />
            </>
          ) : null}
          {isSuperAdmin ? (
            <NavLink to="/admin/meditation-applications" className={navLinkClass}>
              Meditation Applications
            </NavLink>
          ) : null}
          <NavLink to="/admin/katina" className={navLinkClass}>
            Katina Ceremony Years
          </NavLink>
          <NavLink to="/admin/pohoya-calendar" className={navLinkClass}>
            Pohoya Calendars
          </NavLink>
          <hr />
          <NavLink to="/admin/galleries/about" className={navLinkClass}>
            About Gallery
          </NavLink>
          <NavLink to="/admin/special-thanks" className={navLinkClass}>
            Special Thanks
          </NavLink>
          <NavLink to="/admin/honorable-tribute" className={navLinkClass}>
            Honorable Tribute
          </NavLink>
          <NavLink to="/admin/galleries/honorable-tribute" className={navLinkClass}>
            Honorable Tribute Gallery
          </NavLink>
          <NavLink to="/admin/siri-sugatha-sasana-bandumathi" className={navLinkClass}>
            Siri Sugatha Sasana Bandumathi
          </NavLink>
          <NavLink to="/admin/galleries/siri-sugatha-sasana-bandumathi" className={navLinkClass}>
            Siri Sugatha Sasana Bandumathi Gallery
          </NavLink>
          {isSuperAdmin ? (
            <>
              <NavLink to="/admin/inquiries" className={navLinkClass}>
                Inquiries
              </NavLink>
              <NavLink to="/admin/newsletter-subscribers" className={navLinkClass}>
                Newsletter Subscribers
              </NavLink>
              <hr />
              <NavLink to="/admin/admin-users" className={navLinkClass}>
                Admin Users
              </NavLink>
              <NavLink to="/admin/change-my-password" className={navLinkClass}>
                Change My Password
              </NavLink>
            </>
          ) : null}
        </nav>
        <div className="admin-layout__account">
          <span className="admin-layout__email">{session?.email || session?.username}</span>
          <button type="button" className="btn btn--primary btn--sm" onClick={logout}>
            Log out
          </button>
        </div>
      </aside>
      <main className="admin-layout__content">
        <Outlet />
      </main>
    </div>
  );
}
