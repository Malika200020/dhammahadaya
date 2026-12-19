// Shared self-service window logic (Phase 7) for advisor/resident
// records — mirrors backend/src/routes/senasanaya-monastery.js's
// SELF_SERVICE_WINDOW_MS/canEditRecord/hasApprovedEditUnlock exactly, so
// the UI shows the same edit/delete availability the server will
// actually enforce.
export const SELF_SERVICE_WINDOW_MS = 12 * 60 * 60 * 1000;

// `requests` is the monastery's full request list from
// listMyDeleteRequests() (pending AND resolved — resolved requests are
// kept, not deleted, per Phase 7). `targetType` is 'advisor' | 'resident'.
export function getModifyState(record, requests, targetType) {
  const now = Date.now();
  const createdMs = new Date(record.created_at).getTime();
  const ownWindowExpiresAt = createdMs + SELF_SERVICE_WINDOW_MS;
  const withinOwnWindow = now < ownWindowExpiresAt;

  const approvedEdit = requests.find(
    (r) => r.target_type === targetType && r.target_id === record.id && r.request_kind === 'EDIT' && r.status === 'APPROVED' && r.resolved_at
  );
  const editUnlockExpiresAt = approvedEdit ? new Date(approvedEdit.resolved_at).getTime() + SELF_SERVICE_WINDOW_MS : null;
  const editUnlockActive = editUnlockExpiresAt !== null && now < editUnlockExpiresAt;

  const canDelete = withinOwnWindow;
  const canEdit = withinOwnWindow || editUnlockActive;
  const countdownExpiresAt = canEdit ? Math.max(withinOwnWindow ? ownWindowExpiresAt : 0, editUnlockActive ? editUnlockExpiresAt : 0) : null;

  const editRequestPending = requests.some(
    (r) => r.target_type === targetType && r.target_id === record.id && r.request_kind === 'EDIT' && r.status === 'PENDING'
  );
  const deleteRequestPending = requests.some(
    (r) => r.target_type === targetType && r.target_id === record.id && r.request_kind === 'DELETE' && r.status === 'PENDING'
  );

  return { canDelete, canEdit, countdownExpiresAt, editRequestPending, deleteRequestPending };
}
