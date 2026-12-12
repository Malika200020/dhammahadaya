const express = require('express');
const cors = require('cors');
const sessionMiddleware = require('./session');
const { requireAdminAuth } = require('./middleware/requireAdminAuth');
const { requireSuperAdmin } = require('./middleware/requireSuperAdmin');
const { blockUntilPasswordChanged } = require('./middleware/blockUntilPasswordChanged');
const { requireSenasanayaMonastery } = require('./middleware/requireSenasanayaMonastery');
const { requireSenasanayaAdmin } = require('./middleware/requireSenasanayaAdmin');
const { blockUntilSenasanayaPasswordChanged } = require('./middleware/blockUntilSenasanayaPasswordChanged');

const dictionariesRouter = require('./routes/dictionaries');
const tripitakaCatalogueRouter = require('./routes/tripitaka-catalogue');
const entriesRouter = require('./routes/entries');
const pdfBooksRouter = require('./routes/pdf-books');
const videosRouter = require('./routes/videos');
const galleriesRouter = require('./routes/galleries');
const adminAuthRouter = require('./routes/admin-auth');
const adminEntriesRouter = require('./routes/admin-entries');
const adminUploadsRouter = require('./routes/admin-uploads');
const adminPdfBooksRouter = require('./routes/admin-pdf-books');
const adminVideoSeriesRouter = require('./routes/admin-video-series');
const adminVideosRouter = require('./routes/admin-videos');
const adminGalleriesRouter = require('./routes/admin-galleries');
const sponsorshipRouter = require('./routes/sponsorship');
const adminSponsorshipRouter = require('./routes/admin-sponsorship');
const meditationRouter = require('./routes/meditation');
const adminMeditationRouter = require('./routes/admin-meditation');
const katinaRouter = require('./routes/katina');
const adminKatinaRouter = require('./routes/admin-katina');
const pohoyaCalendarRouter = require('./routes/pohoya-calendar');
const adminPohoyaCalendarRouter = require('./routes/admin-pohoya-calendar');
const specialThanksRouter = require('./routes/special-thanks');
const adminSpecialThanksRouter = require('./routes/admin-special-thanks');
const staticDocumentsRouter = require('./routes/static-documents');
const adminStaticDocumentsRouter = require('./routes/admin-static-documents');
const inquiriesRouter = require('./routes/inquiries');
const adminInquiriesRouter = require('./routes/admin-inquiries');
const newsletterRouter = require('./routes/newsletter');
const adminNewsletterRouter = require('./routes/admin-newsletter');
const adminTripitakaCatalogueRouter = require('./routes/admin-tripitaka-catalogue');
const adminWhatsappRouter = require('./routes/admin-whatsapp');
const youtubeLiveRouter = require('./routes/youtube-live');
const adminYoutubeLiveRouter = require('./routes/admin-youtube-live');
const adminAdminUsersRouter = require('./routes/admin-admin-users');
const adminGreetingsRouter = require('./routes/admin-greetings');
const senasanayaAuthRouter = require('./routes/senasanaya-auth');
const senasanayaAdminRouter = require('./routes/senasanaya-admin');
const senasanayaMonasteryRouter = require('./routes/senasanaya-monastery');

const app = express();
// Render (and its own edge/CDN layer) terminates TLS and forwards to this
// app over plain HTTP internally — without trusting the proxy, Express has
// no way to know the original request was HTTPS, so the session cookie's
// `secure: true` (required for SameSite=None in production — see
// session.js) makes express-session silently refuse to ever set the
// cookie at all, breaking every login. `1` trusts exactly one hop, which
// matches Render's setup.
app.set('trust proxy', 1);
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(sessionMiddleware);

// Always mounted, regardless of the active STORAGE_DRIVER: switching away
// from "local" doesn't retroactively move files already saved under the
// old driver, and DB rows can still hold /uploads/... URLs from before the
// switch. Serving this directory costs nothing when it's empty.
{
  const { UPLOAD_DIR } = require('./storage/localStorage');
  app.use('/uploads', express.static(UPLOAD_DIR));
}

app.use('/api/dictionaries', dictionariesRouter);
app.use('/api/tripitaka-catalogue', tripitakaCatalogueRouter);
app.use('/api/entries', entriesRouter);
app.use('/api/pdf-books', pdfBooksRouter);
app.use('/api/videos', videosRouter);
app.use('/api/galleries', galleriesRouter);
app.use('/api/sponsorship', sponsorshipRouter);
app.use('/api/meditation-applications', meditationRouter);
app.use('/api/katina', katinaRouter);
app.use('/api/pohoya-calendar', pohoyaCalendarRouter);
app.use('/api/special-thanks', specialThanksRouter);
app.use('/api/static-documents', staticDocumentsRouter);
app.use('/api/inquiries', inquiriesRouter);
app.use('/api/newsletter-subscribers', newsletterRouter);
app.use('/api/youtube-live', youtubeLiveRouter);

app.use('/api/admin/auth', adminAuthRouter);

// Content-tier — both admin roles (requireAdminAuth only, plus
// blockUntilPasswordChanged so a normal admin mid-forced-change can't use
// these either).
app.use('/api/admin/entries', requireAdminAuth, blockUntilPasswordChanged, adminEntriesRouter);
app.use('/api/admin/uploads', requireAdminAuth, blockUntilPasswordChanged, adminUploadsRouter);
app.use('/api/admin/pdf-books', requireAdminAuth, blockUntilPasswordChanged, adminPdfBooksRouter);
app.use('/api/admin/video-series', requireAdminAuth, blockUntilPasswordChanged, adminVideoSeriesRouter);
app.use('/api/admin/videos', requireAdminAuth, blockUntilPasswordChanged, adminVideosRouter);
app.use('/api/admin/galleries', requireAdminAuth, blockUntilPasswordChanged, adminGalleriesRouter);
app.use('/api/admin/katina', requireAdminAuth, blockUntilPasswordChanged, adminKatinaRouter);
app.use('/api/admin/pohoya-calendar', requireAdminAuth, blockUntilPasswordChanged, adminPohoyaCalendarRouter);
app.use('/api/admin/special-thanks', requireAdminAuth, blockUntilPasswordChanged, adminSpecialThanksRouter);
app.use('/api/admin/static-documents', requireAdminAuth, blockUntilPasswordChanged, adminStaticDocumentsRouter);
app.use('/api/admin/tripitaka-catalogue', requireAdminAuth, blockUntilPasswordChanged, adminTripitakaCatalogueRouter);
app.use('/api/admin/youtube-live', requireAdminAuth, blockUntilPasswordChanged, adminYoutubeLiveRouter);

// Super-admin-only — booking/sponsorship management, submission-data access
// (inquiries, newsletter subscribers, meditation applications), the
// WhatsApp integration panel, and admin-account management itself.
app.use('/api/admin/sponsorship', requireAdminAuth, blockUntilPasswordChanged, requireSuperAdmin, adminSponsorshipRouter);
app.use('/api/admin/meditation-applications', requireAdminAuth, blockUntilPasswordChanged, requireSuperAdmin, adminMeditationRouter);
app.use('/api/admin/inquiries', requireAdminAuth, blockUntilPasswordChanged, requireSuperAdmin, adminInquiriesRouter);
app.use('/api/admin/newsletter-subscribers', requireAdminAuth, blockUntilPasswordChanged, requireSuperAdmin, adminNewsletterRouter);
app.use('/api/admin/whatsapp', requireAdminAuth, blockUntilPasswordChanged, requireSuperAdmin, adminWhatsappRouter);
app.use('/api/admin/admin-users', requireAdminAuth, blockUntilPasswordChanged, requireSuperAdmin, adminAdminUsersRouter);
app.use('/api/admin/greetings', requireAdminAuth, blockUntilPasswordChanged, requireSuperAdmin, adminGreetingsRouter);

// Senasanaya registry (client request, 2026-12, Phase 1) — entirely
// separate from the admin_users-based auth above; see migrate.js's
// senasanaya_admins/senasanaya_monasteries comment for why.
app.use('/api/senasanaya/auth', senasanayaAuthRouter);
app.use('/api/senasanaya/admin', requireSenasanayaAdmin, blockUntilSenasanayaPasswordChanged, senasanayaAdminRouter);
app.use('/api/senasanaya/monastery', requireSenasanayaMonastery, blockUntilSenasanayaPasswordChanged, senasanayaMonasteryRouter);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
