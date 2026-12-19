import { API_BASE } from './base';

// Same request/jsonBody shape as api/admin.js, kept as its own copy
// rather than imported from there — this is a deliberately separate
// system (see backend/src/app.js's senasanaya routes), and importing
// across that boundary would blur it back together for no real benefit.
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

// No Content-Type header here on purpose — the browser sets
// multipart/form-data with the correct boundary itself; setting it
// manually breaks the boundary and the upload silently fails.
function photoBody(file) {
  const formData = new FormData();
  formData.append('photo', file);
  return { body: formData };
}

// --- auth ---
export const monasteryLogin = (name, password) =>
  request('/api/senasanaya/auth/login', { method: 'POST', ...jsonBody({ name, password }) });

export const adminLogin = (username, password) =>
  request('/api/senasanaya/auth/admin-login', { method: 'POST', ...jsonBody({ username, password }) });

export const senasanayaChangePassword = (newPassword) =>
  request('/api/senasanaya/auth/change-password', { method: 'POST', ...jsonBody({ newPassword }) });

export const senasanayaLogout = () => request('/api/senasanaya/auth/logout', { method: 'POST' });

export const getSenasanayaSession = () => request('/api/senasanaya/auth/me');

// Public, unauthenticated — shown on the login page before anyone signs
// in, and again (same data) inside the monastery dashboard.
export const getPublicAnnouncements = () => request('/api/senasanaya/auth/announcements');

// Public, unauthenticated — populates the login page's monastery
// dropdown (prototype's usernameSelect), names only.
export const listMonasteryNames = () => request('/api/senasanaya/auth/monastery-names');

// --- monastery's own data ---
export const getMyMonastery = () => request('/api/senasanaya/monastery/me');

export const updateMyMonastery = (data) =>
  request('/api/senasanaya/monastery/me', { method: 'PUT', ...jsonBody(data) });

export const changeMonasteryOwnPassword = (currentPassword, newPassword) =>
  request('/api/senasanaya/monastery/change-own-password', { method: 'POST', ...jsonBody({ currentPassword, newPassword }) });

export const clearMyMonasteryInfo = () => request('/api/senasanaya/monastery/me/info', { method: 'DELETE' });

// --- monastery's own deletion requests (Phase 5b) ---
export const listMyDeleteRequests = () => request('/api/senasanaya/monastery/delete-requests');

export const createMyDeleteRequest = (data) =>
  request('/api/senasanaya/monastery/delete-requests', { method: 'POST', ...jsonBody(data) });

// --- monastery's own advisor-monk roster ---
export const listMyAdvisors = () => request('/api/senasanaya/monastery/advisors');

export const createAdvisor = (data) =>
  request('/api/senasanaya/monastery/advisors', { method: 'POST', ...jsonBody(data) });

export const updateAdvisor = (id, data) =>
  request(`/api/senasanaya/monastery/advisors/${id}`, { method: 'PUT', ...jsonBody(data) });

export const deleteAdvisor = (id) => request(`/api/senasanaya/monastery/advisors/${id}`, { method: 'DELETE' });

export const uploadAdvisorPhoto = (id, file) =>
  request(`/api/senasanaya/monastery/advisors/${id}/photo`, { method: 'POST', ...photoBody(file) });

export const deleteAdvisorPhoto = (id) =>
  request(`/api/senasanaya/monastery/advisors/${id}/photo`, { method: 'DELETE' });

// --- monastery's own resident-monk roster ---
export const listMyResidents = () => request('/api/senasanaya/monastery/residents');

export const createResident = (data) =>
  request('/api/senasanaya/monastery/residents', { method: 'POST', ...jsonBody(data) });

export const updateResident = (id, data) =>
  request(`/api/senasanaya/monastery/residents/${id}`, { method: 'PUT', ...jsonBody(data) });

export const deleteResident = (id) => request(`/api/senasanaya/monastery/residents/${id}`, { method: 'DELETE' });

export const uploadResidentPhoto = (id, file) =>
  request(`/api/senasanaya/monastery/residents/${id}/photo`, { method: 'POST', ...photoBody(file) });

export const deleteResidentPhoto = (id) =>
  request(`/api/senasanaya/monastery/residents/${id}/photo`, { method: 'DELETE' });

// --- admin: monasteries ---
export const listSenasanayaMonasteries = () => request('/api/senasanaya/admin/monasteries');

export const createSenasanayaMonastery = (name, password) =>
  request('/api/senasanaya/admin/monasteries', { method: 'POST', ...jsonBody({ name, password }) });

export const resetMonasteryPassword = (id, newPassword) =>
  request(`/api/senasanaya/admin/monasteries/${id}/reset-password`, { method: 'POST', ...jsonBody({ newPassword }) });

export const deleteSenasanayaMonastery = (id) =>
  request(`/api/senasanaya/admin/monasteries/${id}`, { method: 'DELETE' });

export const renameSenasanayaMonastery = (id, name) =>
  request(`/api/senasanaya/admin/monasteries/${id}/rename`, { method: 'PUT', ...jsonBody({ name }) });

// --- admin: other admins (root only on the backend) ---
export const listSenasanayaAdmins = () => request('/api/senasanaya/admin/admins');

// role: 'super_admin' (default) or 'directory_admin' (Phase 11's
// "Authorized Admin" tier).
export const createSenasanayaAdmin = (username, password, role) =>
  request('/api/senasanaya/admin/admins', { method: 'POST', ...jsonBody({ username, password, role }) });

export const resetSenasanayaAdminPassword = (id, newPassword) =>
  request(`/api/senasanaya/admin/admins/${id}/reset-password`, { method: 'POST', ...jsonBody({ newPassword }) });

export const deleteSenasanayaAdmin = (id) => request(`/api/senasanaya/admin/admins/${id}`, { method: 'DELETE' });

export const changeSenasanayaAdminOwnPassword = (currentPassword, newPassword) =>
  request('/api/senasanaya/admin/change-own-password', { method: 'POST', ...jsonBody({ currentPassword, newPassword }) });

// --- admin: aggregate reports across every monastery (read-only) ---
export const listAllMonasteriesReport = () => request('/api/senasanaya/admin/reports/monasteries');

export const listAllAdvisorsReport = () => request('/api/senasanaya/admin/reports/advisors');

export const listAllResidentsReport = () => request('/api/senasanaya/admin/reports/residents');

// --- admin: cross-tenant resident actions (Phase 8) ---
export const transferResident = (id, targetMonasteryId) =>
  request(`/api/senasanaya/admin/residents/${id}/transfer`, { method: 'POST', ...jsonBody({ target_monastery_id: targetMonasteryId }) });

export const promoteResidentToAdvisor = (id) =>
  request(`/api/senasanaya/admin/residents/${id}/promote-to-advisor`, { method: 'POST' });

// --- admin: private note on a resident (Phase 10) — never exposed on
// any monastery-facing route, see senasanaya-monastery.js's omitAdminNote ---
export const updateResidentAdminNote = (id, note) =>
  request(`/api/senasanaya/admin/residents/${id}/admin-note`, { method: 'PUT', ...jsonBody({ note }) });

// --- admin: deletion requests (Phase 5b, any admin — not root-gated) ---
export const listSenasanayaDeleteRequests = () => request('/api/senasanaya/admin/delete-requests');

export const approveDeleteRequest = (id) => request(`/api/senasanaya/admin/delete-requests/${id}/approve`, { method: 'POST' });

export const rejectDeleteRequest = (id) => request(`/api/senasanaya/admin/delete-requests/${id}/reject`, { method: 'POST' });

// --- admin: announcements (Phase 5a, any admin — not root-gated) ---
export const listSenasanayaAnnouncements = () => request('/api/senasanaya/admin/announcements');

export const createSenasanayaAnnouncement = (data) =>
  request('/api/senasanaya/admin/announcements', { method: 'POST', ...jsonBody(data) });

export const updateSenasanayaAnnouncement = (id, data) =>
  request(`/api/senasanaya/admin/announcements/${id}`, { method: 'PUT', ...jsonBody(data) });

export const deleteSenasanayaAnnouncement = (id) => request(`/api/senasanaya/admin/announcements/${id}`, { method: 'DELETE' });

// --- admin: audit log (Phase 12, root only on the backend) ---
export const listSenasanayaAuditLog = (limit) =>
  request(`/api/senasanaya/admin/audit-log${limit ? `?limit=${limit}` : ''}`);
