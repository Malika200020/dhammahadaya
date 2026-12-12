const { pool } = require('../db');

// Guards the council-level (root super admin / super admin) routes —
// managing monasteries and other admins. Re-reads the role from the DB on
// every call (same reasoning as requireSuperAdmin for the main site):
// deleting or demoting an admin takes effect on their very next request,
// not whenever their session cookie happens to expire. Sets
// req.senasanayaAdminRole so routes that are root-only (e.g. managing
// other admins) can check it without a second query.
async function requireSenasanayaAdmin(req, res, next) {
  try {
    if (!req.session || !req.session.senasanayaAdminId) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const result = await pool.query('SELECT role FROM senasanaya_admins WHERE id = $1;', [req.session.senasanayaAdminId]);
    const role = result.rows[0]?.role;
    if (!role) {
      // The account was deleted after this session was issued.
      req.session.destroy(() => {});
      return res.status(401).json({ error: 'Authentication required' });
    }
    req.senasanayaAdminRole = role;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { requireSenasanayaAdmin };
