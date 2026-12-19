const { pool } = require('./db');

// Phase 12: a best-effort audit-log writer, called from every mutating
// senasanaya route. Best-effort on purpose — a logging failure must
// never fail (or even slow down noticeably) the real request that
// already succeeded; it's caught and reported to the server log
// instead, same reasoning as senasanaya-monastery.js's
// deletePhotoBestEffort.
//
// Actor is derived from the session already on req, not passed in: a
// monastery's own session only ever has senasanayaMonasteryId/Name, an
// admin's only senasanayaAdminId/Username, so whichever is present
// identifies who actually did this.
async function logAudit(req, action, details = {}) {
  try {
    let actorType = 'unknown';
    let actorLabel = 'unknown';
    if (req.session?.senasanayaAdminId) {
      actorType = 'admin';
      actorLabel = req.session.senasanayaAdminUsername || `admin#${req.session.senasanayaAdminId}`;
    } else if (req.session?.senasanayaMonasteryId) {
      actorType = 'monastery';
      actorLabel = req.session.senasanayaMonasteryName || `monastery#${req.session.senasanayaMonasteryId}`;
    }
    await pool.query(
      `INSERT INTO senasanaya_audit_log (actor_type, actor_label, action, details) VALUES ($1, $2, $3, $4);`,
      [actorType, actorLabel, action, JSON.stringify(details)]
    );
  } catch (err) {
    console.error('Failed to write senasanaya audit log entry:', action, err);
  }
}

module.exports = { logAudit };
