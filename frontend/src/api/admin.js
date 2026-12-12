import { API_BASE } from './base';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, { credentials: 'include', ...options });
  if (res.status === 204) return null;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const message = body?.error || `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return body;
}

function jsonBody(data) {
  return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) };
}

// --- auth ---
// identifier is an email (super admins) or a username (normal admins) —
// one field, the backend figures out which kind of account it is.
export const login = (identifier, password) =>
  request('/api/admin/auth/login', { method: 'POST', ...jsonBody({ identifier, password }) });

export const verifyOtp = (code) => request('/api/admin/auth/verify-otp', { method: 'POST', ...jsonBody({ code }) });

export const logout = () => request('/api/admin/auth/logout', { method: 'POST' });

export const getSession = () => request('/api/admin/auth/me');

// Normal-admin forced first-login change (also reachable any time after,
// though the only UI entry point is the forced redirect).
export const changePassword = (newPassword) =>
  request('/api/admin/auth/change-password', { method: 'POST', ...jsonBody({ newPassword }) });

// Super-admin self-service password recovery (client request, 2026-12) —
// normal admins have no email on file, so this can never apply to them;
// their reset still goes through a super admin via the Admin Users page.
export const forgotPassword = (email) =>
  request('/api/admin/auth/forgot-password', { method: 'POST', ...jsonBody({ email }) });

export const resetForgottenPassword = (code, newPassword) =>
  request('/api/admin/auth/forgot-password/verify', { method: 'POST', ...jsonBody({ code, newPassword }) });

// Super-admin self-service change, OTP-protected — two steps.
export const requestOwnPasswordChange = (currentPassword, newPassword) =>
  request('/api/admin/auth/change-own-password/request', { method: 'POST', ...jsonBody({ currentPassword, newPassword }) });

export const verifyOwnPasswordChange = (code) =>
  request('/api/admin/auth/change-own-password/verify', { method: 'POST', ...jsonBody({ code }) });

// --- admin-user management (super admin only) ---
export const listAdminUsers = () => request('/api/admin/admin-users');

export const createAdminUser = (username, password) =>
  request('/api/admin/admin-users', { method: 'POST', ...jsonBody({ username, password }) });

export const resetAdminUserPassword = (id, newPassword) =>
  request(`/api/admin/admin-users/${id}/reset-password`, { method: 'POST', ...jsonBody({ newPassword }) });

export const deleteAdminUser = (id) =>
  request(`/api/admin/admin-users/${id}`, { method: 'DELETE' });

// --- youtube live ---
export const getAdminYoutubeLive = () => request('/api/admin/youtube-live');

export const setYoutubeLive = (url) =>
  request('/api/admin/youtube-live', { method: 'PUT', ...jsonBody({ url }) });

export const clearYoutubeLive = () => request('/api/admin/youtube-live', { method: 'DELETE' });

// --- entries CRUD ---
export const listAdminEntries = (type) =>
  request(`/api/admin/entries?type=${encodeURIComponent(type)}`);

export const getAdminEntry = (id) => request(`/api/admin/entries/${id}`);

export const createEntry = (entry) =>
  request('/api/admin/entries', { method: 'POST', ...jsonBody(entry) });

export const updateEntry = (id, entry) =>
  request(`/api/admin/entries/${id}`, { method: 'PUT', ...jsonBody(entry) });

export const deleteEntry = (id) =>
  request(`/api/admin/entries/${id}`, { method: 'DELETE' });

// --- pdf-books CRUD ---
export const listAdminPdfBooks = (category) =>
  request(`/api/admin/pdf-books?category=${encodeURIComponent(category)}`);

export const getAdminPdfBook = (id) => request(`/api/admin/pdf-books/${id}`);

export const createPdfBook = (entry) =>
  request('/api/admin/pdf-books', { method: 'POST', ...jsonBody(entry) });

export const updatePdfBook = (id, entry) =>
  request(`/api/admin/pdf-books/${id}`, { method: 'PUT', ...jsonBody(entry) });

export const deletePdfBook = (id) =>
  request(`/api/admin/pdf-books/${id}`, { method: 'DELETE' });

// --- video series CRUD ---
export const listAdminVideoSeries = () => request('/api/admin/video-series');

export const createVideoSeries = (series) =>
  request('/api/admin/video-series', { method: 'POST', ...jsonBody(series) });

export const updateVideoSeries = (slug, series) =>
  request(`/api/admin/video-series/${slug}`, { method: 'PUT', ...jsonBody(series) });

export const deleteVideoSeries = (slug) =>
  request(`/api/admin/video-series/${slug}`, { method: 'DELETE' });

// --- videos CRUD ---
export const listAdminVideos = (section, seriesSlug) =>
  request(`/api/admin/videos?section=${encodeURIComponent(section)}${seriesSlug ? `&seriesSlug=${encodeURIComponent(seriesSlug)}` : ''}`);

export const getAdminVideo = (id) => request(`/api/admin/videos/${id}`);

export const createVideo = (video) =>
  request('/api/admin/videos', { method: 'POST', ...jsonBody(video) });

export const updateVideo = (id, video) =>
  request(`/api/admin/videos/${id}`, { method: 'PUT', ...jsonBody(video) });

export const deleteVideo = (id) =>
  request(`/api/admin/videos/${id}`, { method: 'DELETE' });

// --- gallery images CRUD ---
export const listAdminGalleryImages = (gallery, key) =>
  request(`/api/admin/galleries?gallery=${encodeURIComponent(gallery)}${key ? `&key=${encodeURIComponent(key)}` : ''}`);

export const createGalleryImage = (image) =>
  request('/api/admin/galleries', { method: 'POST', ...jsonBody(image) });

export const updateGalleryImage = (id, image) =>
  request(`/api/admin/galleries/${id}`, { method: 'PUT', ...jsonBody(image) });

export const deleteGalleryImage = (id) =>
  request(`/api/admin/galleries/${id}`, { method: 'DELETE' });

// --- sponsorship bookings ---
export const listAdminBookings = (status) =>
  request(`/api/admin/sponsorship${status ? `?status=${encodeURIComponent(status)}` : ''}`);

export const confirmBooking = (id) =>
  request(`/api/admin/sponsorship/${id}/confirm`, { method: 'POST' });

export const declineBooking = (id) =>
  request(`/api/admin/sponsorship/${id}/decline`, { method: 'POST' });

export const cancelBooking = (id) =>
  request(`/api/admin/sponsorship/${id}/cancel`, { method: 'POST' });

export const updateBooking = (id, data) =>
  request(`/api/admin/sponsorship/${id}`, { method: 'PATCH', ...jsonBody(data) });

export const sendBookingReminder = (id) =>
  request(`/api/admin/sponsorship/${id}/send-reminder`, { method: 'POST' });

export const toggleBookingAutoRemind = (id, autoRemind) =>
  request(`/api/admin/sponsorship/${id}/auto-remind`, { method: 'PUT', ...jsonBody({ autoRemind }) });

export const deleteBooking = (id) =>
  request(`/api/admin/sponsorship/${id}`, { method: 'DELETE' });

// --- meditation applications ---
export const listAdminMeditationApplications = () => request('/api/admin/meditation-applications');

export const deleteMeditationApplication = (id) =>
  request(`/api/admin/meditation-applications/${id}`, { method: 'DELETE' });

// --- katina years ---
export const listAdminKatinaYears = () => request('/api/admin/katina');

export const getAdminKatinaYear = (year) => request(`/api/admin/katina/${year}`);

export const createKatinaYear = (year) =>
  request('/api/admin/katina', { method: 'POST', ...jsonBody(year) });

export const updateKatinaYear = (year, data) =>
  request(`/api/admin/katina/${year}`, { method: 'PUT', ...jsonBody(data) });

export const deleteKatinaYear = (year) =>
  request(`/api/admin/katina/${year}`, { method: 'DELETE' });

// --- pohoya calendar years ---
export const listAdminPohoyaCalendarYears = () => request('/api/admin/pohoya-calendar');

export const getAdminPohoyaCalendarYear = (year) => request(`/api/admin/pohoya-calendar/${year}`);

export const createPohoyaCalendarYear = (data) =>
  request('/api/admin/pohoya-calendar', { method: 'POST', ...jsonBody(data) });

export const updatePohoyaCalendarYear = (year, data) =>
  request(`/api/admin/pohoya-calendar/${year}`, { method: 'PUT', ...jsonBody(data) });

export const deletePohoyaCalendarYear = (year) =>
  request(`/api/admin/pohoya-calendar/${year}`, { method: 'DELETE' });

// --- special thanks ---
export const listAdminSpecialThanks = () => request('/api/admin/special-thanks');

export const getAdminSpecialThanks = (id) => request(`/api/admin/special-thanks/${id}`);

export const createSpecialThanks = (section) =>
  request('/api/admin/special-thanks', { method: 'POST', ...jsonBody(section) });

export const updateSpecialThanks = (id, section) =>
  request(`/api/admin/special-thanks/${id}`, { method: 'PUT', ...jsonBody(section) });

export const deleteSpecialThanks = (id) =>
  request(`/api/admin/special-thanks/${id}`, { method: 'DELETE' });

// --- static documents ---
export const getAdminStaticDocument = (slug) => request(`/api/admin/static-documents/${slug}`);

export const updateStaticDocument = (slug, doc) =>
  request(`/api/admin/static-documents/${slug}`, { method: 'PUT', ...jsonBody(doc) });

// --- inquiries ---
export const listAdminInquiries = () => request('/api/admin/inquiries');

export const deleteInquiry = (id) => request(`/api/admin/inquiries/${id}`, { method: 'DELETE' });

// --- newsletter subscribers ---
export const listAdminNewsletterSubscribers = () => request('/api/admin/newsletter-subscribers');

export const deleteNewsletterSubscriber = (id) =>
  request(`/api/admin/newsletter-subscribers/${id}`, { method: 'DELETE' });

// --- tripitaka catalogue ---
export const listAdminCatalogueRows = (q, page = 1, pageSize = 20) => {
  const params = new URLSearchParams({ page, pageSize });
  if (q) params.set('q', q);
  return request(`/api/admin/tripitaka-catalogue?${params.toString()}`);
};

export const getAdminCatalogueRow = (id) => request(`/api/admin/tripitaka-catalogue/${id}`);

export const createCatalogueRow = (row) =>
  request('/api/admin/tripitaka-catalogue', { method: 'POST', ...jsonBody(row) });

export const updateCatalogueRow = (id, row) =>
  request(`/api/admin/tripitaka-catalogue/${id}`, { method: 'PUT', ...jsonBody(row) });

export const deleteCatalogueRow = (id) =>
  request(`/api/admin/tripitaka-catalogue/${id}`, { method: 'DELETE' });

// --- whatsapp ---
export const getWhatsappStatus = () => request('/api/admin/whatsapp/status');

// --- greetings (wishes) ---
export const listAdminGreetings = () => request('/api/admin/greetings');

export const createGreeting = (recipient) =>
  request('/api/admin/greetings', { method: 'POST', ...jsonBody(recipient) });

export const updateGreeting = (id, recipient) =>
  request(`/api/admin/greetings/${id}`, { method: 'PUT', ...jsonBody(recipient) });

export const toggleGreetingAutoSend = (id, autoSend) =>
  request(`/api/admin/greetings/${id}/auto-send`, { method: 'PUT', ...jsonBody({ autoSend }) });

export const deleteGreeting = (id) => request(`/api/admin/greetings/${id}`, { method: 'DELETE' });

export const sendGreetingEmail = (id) => request(`/api/admin/greetings/${id}/send-email`, { method: 'POST' });

// --- uploads ---
export async function uploadImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_BASE}/api/admin/uploads`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || `Upload failed (${res.status})`);
  return body; // { url, key }
}
