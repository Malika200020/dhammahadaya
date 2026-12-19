const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const { logAudit } = require('../senasanayaAudit');

const router = express.Router();

function clearSenasanayaSession(sess) {
  delete sess.senasanayaMonasteryId;
  delete sess.senasanayaMonasteryName;
  delete sess.senasanayaAdminId;
  delete sess.senasanayaAdminUsername;
  delete sess.senasanayaAdminRole;
  delete sess.senasanayaMustChangePassword;
}

// POST /login — a monastery's own account. Separate from /admin-login
// below (the prototype's two login tabs) rather than one combined
// identifier field like the main site's admin login: a monastery logs in
// by its registered name, an admin by a username, and there's no
// ambiguity worth collapsing the two into one lookup here.
router.post('/login', async (req, res, next) => {
  try {
    const { name, password } = req.body || {};
    if (!name || !password) {
      return res.status(400).json({ error: 'name and password are required' });
    }
    const result = await pool.query('SELECT id, name, password_hash, must_change_password FROM senasanaya_monasteries WHERE name = $1;', [
      String(name).trim(),
    ]);
    const monastery = result.rows[0];
    // Compare against a dummy hash when not found, same as the main
    // site's login — keeps response time from leaking whether the name matches.
    const hashToCheck = monastery ? monastery.password_hash : '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinval';
    const matches = await bcrypt.compare(password, hashToCheck);
    if (!monastery || !matches) {
      return res.status(401).json({ error: 'Invalid monastery name or password' });
    }

    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.senasanayaMonasteryId = monastery.id;
      req.session.senasanayaMonasteryName = monastery.name;
      req.session.senasanayaMustChangePassword = monastery.must_change_password;
      logAudit(req, 'monastery.login', {});
      res.json({ name: monastery.name, mustChangePassword: monastery.must_change_password });
    });
  } catch (err) {
    next(err);
  }
});

router.post('/admin-login', async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'username and password are required' });
    }
    const normalized = String(username).toLowerCase().trim();
    const result = await pool.query(
      'SELECT id, username, password_hash, role, must_change_password FROM senasanaya_admins WHERE LOWER(username) = $1;',
      [normalized]
    );
    const admin = result.rows[0];
    const hashToCheck = admin ? admin.password_hash : '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinval';
    const matches = await bcrypt.compare(password, hashToCheck);
    if (!admin || !matches) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.senasanayaAdminId = admin.id;
      req.session.senasanayaAdminUsername = admin.username;
      req.session.senasanayaAdminRole = admin.role;
      req.session.senasanayaMustChangePassword = admin.must_change_password;
      logAudit(req, 'admin.login', { role: admin.role });
      res.json({ username: admin.username, role: admin.role, mustChangePassword: admin.must_change_password });
    });
  } catch (err) {
    next(err);
  }
});

// POST /change-password — the forced first-login (or post-reset) change,
// for whichever kind of account is currently in session. Deliberately
// reachable without blockUntilSenasanayaPasswordChanged (mounted in
// app.js alongside /login, /admin-login, /logout, /me) — otherwise an
// account could never clear its own flag.
router.post('/change-password', async (req, res, next) => {
  try {
    const { newPassword } = req.body || {};
    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);

    if (req.session.senasanayaMonasteryId) {
      await pool.query('UPDATE senasanaya_monasteries SET password_hash = $1, must_change_password = false WHERE id = $2;', [
        passwordHash,
        req.session.senasanayaMonasteryId,
      ]);
    } else if (req.session.senasanayaAdminId) {
      await pool.query('UPDATE senasanaya_admins SET password_hash = $1, must_change_password = false WHERE id = $2;', [
        passwordHash,
        req.session.senasanayaAdminId,
      ]);
    } else {
      return res.status(401).json({ error: 'Authentication required' });
    }

    req.session.senasanayaMustChangePassword = false;
    await logAudit(req, 'password.forced_change', {});
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res, next) => {
  if (!req.session) return res.json({ ok: true });
  clearSenasanayaSession(req.session);
  req.session.save((err) => {
    if (err) return next(err);
    res.json({ ok: true });
  });
});

router.get('/me', async (req, res, next) => {
  try {
    if (req.session?.senasanayaMonasteryId) {
      const result = await pool.query('SELECT name FROM senasanaya_monasteries WHERE id = $1;', [req.session.senasanayaMonasteryId]);
      if (!result.rows[0]) {
        return req.session.destroy(() => res.status(401).json({ error: 'Not authenticated' }));
      }
      return res.json({
        type: 'monastery',
        name: result.rows[0].name,
        mustChangePassword: !!req.session.senasanayaMustChangePassword,
      });
    }
    if (req.session?.senasanayaAdminId) {
      const result = await pool.query('SELECT username, role FROM senasanaya_admins WHERE id = $1;', [req.session.senasanayaAdminId]);
      if (!result.rows[0]) {
        return req.session.destroy(() => res.status(401).json({ error: 'Not authenticated' }));
      }
      return res.json({
        type: 'admin',
        username: result.rows[0].username,
        role: result.rows[0].role,
        mustChangePassword: !!req.session.senasanayaMustChangePassword,
      });
    }
    res.status(401).json({ error: 'Not authenticated' });
  } catch (err) {
    next(err);
  }
});

// GET /monastery-names — public, unauthenticated: the login page's
// monastery dropdown (prototype's usernameSelect, populated from
// getMonasteries()) needs the list of registered names before anyone
// signs in. Names only — never password_hash or any of the monastery's
// own info fields. Sorting is left to the frontend (Intl Sinhala
// collation via localeCompare), not Postgres's own locale-dependent
// ORDER BY, matching how province/district lists are already sorted in
// SenasanayaAdminReportsPage.jsx.
router.get('/monastery-names', async (req, res, next) => {
  try {
    const result = await pool.query('SELECT name FROM senasanaya_monasteries;');
    res.json({ names: result.rows.map((r) => r.name) });
  } catch (err) {
    next(err);
  }
});

// GET /announcements — public, unauthenticated (this router is mounted
// without any auth middleware): shown on the login page before anyone
// signs in, and again inside the authenticated monastery dashboard, so
// it needs to work in both states rather than living only under /admin
// or /monastery.
router.get('/announcements', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id, title, message, is_urgent, created_by, created_at FROM senasanaya_announcements ORDER BY created_at DESC;'
    );
    res.json({ announcements: result.rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
