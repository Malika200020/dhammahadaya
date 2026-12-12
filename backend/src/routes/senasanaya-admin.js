const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');

const router = express.Router();

// Mounted behind requireSenasanayaAdmin in app.js, which also sets
// req.senasanayaAdminRole — used below to gate the admin-management
// routes (create/reset-password/delete another admin) to root only. The
// prototype's own rule: only the one seeded root account manages other
// admins; a regular super admin can manage monasteries but not admins.
function requireRoot(req, res, next) {
  if (req.senasanayaAdminRole !== 'root_super_admin') {
    return res.status(403).json({ error: 'Root super admin access required' });
  }
  next();
}

// --- monasteries ---

router.get('/monasteries', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, name, must_change_password, created_at FROM senasanaya_monasteries ORDER BY name ASC;`
    );
    res.json({ monasteries: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/monasteries', async (req, res, next) => {
  try {
    const { name, password } = req.body || {};
    if (!name || !name.trim()) return res.status(400).json({ error: 'name is required' });
    if (!password || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO senasanaya_monasteries (name, password_hash, must_change_password)
       VALUES ($1, $2, true)
       RETURNING id, name, must_change_password, created_at;`,
      [name.trim(), passwordHash]
    );
    res.status(201).json({ monastery: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A monastery with that name already exists.' });
    }
    next(err);
  }
});

router.post('/monasteries/:id/reset-password', async (req, res, next) => {
  try {
    const { newPassword } = req.body || {};
    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    // Forces a change again on next login, same reasoning as the main
    // site's admin-admin-users.js reset-password route.
    const result = await pool.query(
      `UPDATE senasanaya_monasteries SET password_hash = $1, must_change_password = true WHERE id = $2 RETURNING id;`,
      [passwordHash, req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/monasteries/:id', async (req, res, next) => {
  try {
    const result = await pool.query('DELETE FROM senasanaya_monasteries WHERE id = $1 RETURNING id;', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    // Kills any session the deleted monastery is currently using,
    // immediately rather than waiting out the cookie's max age — same
    // safety measure as deleting a normal admin on the main site.
    await pool.query(`DELETE FROM session WHERE sess::jsonb ->> 'senasanayaMonasteryId' = $1;`, [String(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- other admins (root only) ---

// Root is included but filtered out of the list for a non-root caller
// (the prototype's own rule), rather than hidden from root itself.
router.get('/admins', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, username, role, must_change_password, created_at FROM senasanaya_admins ORDER BY created_at DESC;`
    );
    const admins = req.senasanayaAdminRole === 'root_super_admin' ? result.rows : result.rows.filter((a) => a.role !== 'root_super_admin');
    res.json({ admins });
  } catch (err) {
    next(err);
  }
});

router.post('/admins', requireRoot, async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !username.trim()) return res.status(400).json({ error: 'username is required' });
    if (!password || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO senasanaya_admins (username, password_hash, role, must_change_password)
       VALUES ($1, $2, 'super_admin', true)
       RETURNING id, username, role, must_change_password, created_at;`,
      [username.trim(), passwordHash]
    );
    res.status(201).json({ admin: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'That username is already taken.' });
    }
    next(err);
  }
});

async function findNonRootAdmin(id) {
  const result = await pool.query('SELECT id, role FROM senasanaya_admins WHERE id = $1;', [id]);
  const row = result.rows[0];
  return row && row.role !== 'root_super_admin' ? row : null;
}

router.post('/admins/:id/reset-password', requireRoot, async (req, res, next) => {
  try {
    // findNonRootAdmin, not a plain lookup — root's own password change
    // goes through /change-own-password below, never this route, so root
    // can't be reset by "itself" via a stray request the same way another
    // admin's own session could target its own id.
    const target = await findNonRootAdmin(req.params.id);
    if (!target) return res.status(404).json({ error: 'Not found' });
    const { newPassword } = req.body || {};
    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await pool.query('UPDATE senasanaya_admins SET password_hash = $1, must_change_password = true WHERE id = $2;', [
      passwordHash,
      req.params.id,
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/admins/:id', requireRoot, async (req, res, next) => {
  try {
    const target = await findNonRootAdmin(req.params.id);
    if (!target) return res.status(404).json({ error: 'Not found' });
    await pool.query('DELETE FROM senasanaya_admins WHERE id = $1;', [req.params.id]);
    await pool.query(`DELETE FROM session WHERE sess::jsonb ->> 'senasanayaAdminId' = $1;`, [String(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// POST /change-own-password — any logged-in admin (root or regular)
// changing their own password deliberately, same shape as the main
// site's forced-change but reachable any time, not just on first login.
router.post('/change-own-password', async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: 'Current password and a new password (min. 8 characters) are required.' });
    }
    const result = await pool.query('SELECT password_hash FROM senasanaya_admins WHERE id = $1;', [req.session.senasanayaAdminId]);
    const admin = result.rows[0];
    const matches = admin && (await bcrypt.compare(currentPassword, admin.password_hash));
    if (!matches) return res.status(401).json({ error: 'Current password is incorrect.' });

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await pool.query('UPDATE senasanaya_admins SET password_hash = $1 WHERE id = $2;', [passwordHash, req.session.senasanayaAdminId]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- Phase 4: aggregate reports (read-only, any admin — root or regular,
// matching the prototype's super admin dashboard, which doesn't gate
// these tabs to root only the way it gates admin management) ---

// Explicit column list, never mo.* — this is the one place a
// monastery's password_hash could otherwise leak across the whole
// council. current_advisor mirrors the prototype's
// data.senasana.currentAdvisor: derived from the newest advisor_monks
// row per monastery, not its own stored column.
router.get('/reports/monasteries', async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT
        mo.id, mo.name, mo.must_change_password, mo.province, mo.district,
        mo.divisional_sec, mo.gn_division, mo.shasanarakshaka, mo.start_date,
        mo.dayaka_families, mo.buddhist_affairs_reg, mo.dayaka_sabha_reg,
        mo.has_daham_pasala, mo.daham_pasala_name, mo.daham_pasala_reg,
        mo.founder_monk, mo.current_kruthyadhikari, mo.route_notes,
        mo.important_info, mo.hq_route, mo.land_extent, mo.deed_types,
        mo.legal_docs, mo.ownership_letters, mo.created_at, mo.updated_at,
        (SELECT a.advisor_name FROM senasanaya_advisor_monks a
          WHERE a.monastery_id = mo.id ORDER BY a.created_at DESC LIMIT 1) AS current_advisor
      FROM senasanaya_monasteries mo
      ORDER BY mo.name ASC;
    `);
    res.json({ monasteries: result.rows });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/advisors', async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT a.*, m.name AS monastery_name,
        a.id = (SELECT a2.id FROM senasanaya_advisor_monks a2
          WHERE a2.monastery_id = a.monastery_id ORDER BY a2.created_at DESC LIMIT 1) AS is_current
      FROM senasanaya_advisor_monks a
      JOIN senasanaya_monasteries m ON m.id = a.monastery_id
      ORDER BY m.name ASC, a.created_at DESC;
    `);
    res.json({ advisors: result.rows });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/residents', async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT r.*, m.name AS monastery_name
      FROM senasanaya_resident_monks r
      JOIN senasanaya_monasteries m ON m.id = r.monastery_id
      ORDER BY m.name ASC, r.created_at DESC;
    `);
    res.json({ residents: result.rows });
  } catch (err) {
    next(err);
  }
});

// --- Phase 5a: announcements management (any admin — root or regular,
// same reasoning as the reports routes above). GET /announcements is
// also exposed publicly on senasanaya-auth.js for the login page and the
// monastery dashboard; this is the admin-only write side plus its own
// read (so the admin UI doesn't need the public route at all). ---

router.get('/announcements', async (req, res, next) => {
  try {
    const result = await pool.query('SELECT * FROM senasanaya_announcements ORDER BY created_at DESC;');
    res.json({ announcements: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/announcements', async (req, res, next) => {
  try {
    const { title, message, is_urgent } = req.body || {};
    if (!title?.trim() || !message?.trim()) {
      return res.status(400).json({ error: 'Title and message are required.' });
    }
    const result = await pool.query(
      `INSERT INTO senasanaya_announcements (title, message, is_urgent, created_by)
       VALUES ($1, $2, $3, $4) RETURNING *;`,
      [title.trim(), message.trim(), Boolean(is_urgent), req.session.senasanayaAdminUsername]
    );
    res.status(201).json({ announcement: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/announcements/:id', async (req, res, next) => {
  try {
    const { title, message, is_urgent } = req.body || {};
    if (!title?.trim() || !message?.trim()) {
      return res.status(400).json({ error: 'Title and message are required.' });
    }
    const result = await pool.query(
      `UPDATE senasanaya_announcements SET title = $1, message = $2, is_urgent = $3, updated_at = now()
       WHERE id = $4 RETURNING *;`,
      [title.trim(), message.trim(), Boolean(is_urgent), req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ announcement: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/announcements/:id', async (req, res, next) => {
  try {
    const result = await pool.query('DELETE FROM senasanaya_announcements WHERE id = $1 RETURNING id;', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- Phase 5b: deletion requests from monasteries (any admin can
// review — again, not root-gated). Approving performs the actual
// deletion/clear: a monastery_info request resets that monastery's own
// info columns to null (there's no separate row to delete, matching the
// prototype's `data.senasana = null`); advisor/resident requests just
// delete that row. If the underlying record is already gone for any
// reason, approving still just removes the request — same "nothing left
// to do but clear the request" fallback the prototype's button label
// switches to. ---

const DELETE_REQUEST_TYPE_LABELS = {
  monastery_info: 'සේනාසනය / විහාරස්ථානය පිළිබඳ තොරතුරු',
  advisor: 'අනුශාසක ස්වාමීන් වහන්සේලා',
  resident: 'නේවාසික ස්වාමීන් වහන්සේලාගේ තොරතුරු',
};

router.get('/delete-requests', async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT dr.*, m.name AS monastery_name
      FROM senasanaya_delete_requests dr
      JOIN senasanaya_monasteries m ON m.id = dr.monastery_id
      ORDER BY dr.requested_at DESC;
    `);
    res.json({
      requests: result.rows.map((r) => ({ ...r, target_type_label: DELETE_REQUEST_TYPE_LABELS[r.target_type] })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/delete-requests/:id/approve', async (req, res, next) => {
  try {
    const result = await pool.query('SELECT * FROM senasanaya_delete_requests WHERE id = $1;', [req.params.id]);
    const request = result.rows[0];
    if (!request) return res.status(404).json({ error: 'Not found' });

    if (request.target_type === 'monastery_info') {
      await pool.query(
        `UPDATE senasanaya_monasteries SET
          province = NULL, district = NULL, divisional_sec = NULL, gn_division = NULL,
          shasanarakshaka = NULL, start_date = NULL, dayaka_families = NULL,
          buddhist_affairs_reg = NULL, dayaka_sabha_reg = NULL, has_daham_pasala = NULL,
          daham_pasala_name = NULL, daham_pasala_reg = NULL, founder_monk = NULL,
          current_kruthyadhikari = NULL, route_notes = '{}', important_info = '{}',
          hq_route = '{}', land_extent = NULL, deed_types = '{}', legal_docs = NULL,
          ownership_letters = NULL, updated_at = now()
         WHERE id = $1;`,
        [request.monastery_id]
      );
    } else if (request.target_type === 'advisor') {
      await pool.query('DELETE FROM senasanaya_advisor_monks WHERE id = $1 AND monastery_id = $2;', [request.target_id, request.monastery_id]);
    } else if (request.target_type === 'resident') {
      await pool.query('DELETE FROM senasanaya_resident_monks WHERE id = $1 AND monastery_id = $2;', [request.target_id, request.monastery_id]);
    }

    await pool.query('DELETE FROM senasanaya_delete_requests WHERE id = $1;', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/delete-requests/:id/reject', async (req, res, next) => {
  try {
    const result = await pool.query('DELETE FROM senasanaya_delete_requests WHERE id = $1 RETURNING id;', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
