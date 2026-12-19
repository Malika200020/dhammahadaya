const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const { logAudit } = require('../senasanayaAudit');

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

// Phase 11: the "Authorized Admin" tier (role 'directory_admin') can
// only manage the monastery directory below (list/create/rename/
// reset-password/delete a monastery, plus its own change-own-password)
// — applied to every reports/requests/announcements/admin-note route,
// none of which that tier has any business reaching even read-only.
function blockDirectoryAdmin(req, res, next) {
  if (req.senasanayaAdminRole === 'directory_admin') {
    return res.status(403).json({ error: 'Authorized Admin accounts can only manage the monastery directory.' });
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
    await logAudit(req, 'monastery.create', { monasteryId: result.rows[0].id, name: result.rows[0].name });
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
    await logAudit(req, 'monastery.reset_password', { monasteryId: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// PUT /monasteries/:id/rename — Phase 8. Trivial compared to the
// prototype's own renameMonasteryEverywhere(): that had to walk every
// other monastery's residents to fix up prevResidences/departure/
// return/passed-away location strings that had stored the old name as
// plain text. Here, advisor/resident rows reference monastery_id, never
// the name, so renaming is just this one UPDATE — nothing else in the
// schema needs to change. No session is killed: req.session stores
// senasanayaMonasteryId, not the name, so an active session is
// unaffected; the monastery just needs its new name on its next login.
router.put('/monasteries/:id/rename', async (req, res, next) => {
  try {
    const { name } = req.body || {};
    if (!name || !name.trim()) return res.status(400).json({ error: 'name is required' });
    const result = await pool.query(
      'UPDATE senasanaya_monasteries SET name = $1, updated_at = now() WHERE id = $2 RETURNING id, name, must_change_password, created_at;',
      [name.trim(), req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    await logAudit(req, 'monastery.rename', { monasteryId: req.params.id, newName: result.rows[0].name });
    res.json({ monastery: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A monastery with that name already exists.' });
    }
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
    await logAudit(req, 'monastery.delete', { monasteryId: req.params.id });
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

// role defaults to 'super_admin' (the only option before Phase 11);
// 'directory_admin' is the new, lower "Authorized Admin" tier. Root
// itself is never creatable here — there is exactly one, seeded via
// scripts/create-senasanaya-root-admin.js, same as before this phase.
const CREATABLE_ADMIN_ROLES = ['super_admin', 'directory_admin'];

router.post('/admins', requireRoot, async (req, res, next) => {
  try {
    const { username, password, role } = req.body || {};
    if (!username || !username.trim()) return res.status(400).json({ error: 'username is required' });
    if (!password || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const resolvedRole = role || 'super_admin';
    if (!CREATABLE_ADMIN_ROLES.includes(resolvedRole)) {
      return res.status(400).json({ error: `role must be one of: ${CREATABLE_ADMIN_ROLES.join(', ')}` });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO senasanaya_admins (username, password_hash, role, must_change_password)
       VALUES ($1, $2, $3, true)
       RETURNING id, username, role, must_change_password, created_at;`,
      [username.trim(), passwordHash, resolvedRole]
    );
    await logAudit(req, 'admin.create', { adminId: result.rows[0].id, username: result.rows[0].username, role: resolvedRole });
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
    await logAudit(req, 'admin.reset_password', { adminId: req.params.id });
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
    await logAudit(req, 'admin.delete', { adminId: req.params.id });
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
    await logAudit(req, 'password.change_own', {});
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
router.get('/reports/monasteries', blockDirectoryAdmin, async (req, res, next) => {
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

router.get('/reports/advisors', blockDirectoryAdmin, async (req, res, next) => {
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

router.get('/reports/residents', blockDirectoryAdmin, async (req, res, next) => {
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

// Phase 10: a private note on a resident, visible and editable only
// here — senasanaya-monastery.js strips admin_note from every response
// it sends a branch, so this is the only route that ever reads or
// writes it. note may be '' (cleared) but not undefined.
router.put('/residents/:id/admin-note', blockDirectoryAdmin, async (req, res, next) => {
  try {
    const { note } = req.body || {};
    if (typeof note !== 'string') return res.status(400).json({ error: 'note is required (use an empty string to clear it).' });
    const result = await pool.query(
      `UPDATE senasanaya_resident_monks SET admin_note = $1, updated_at = now() WHERE id = $2 RETURNING *;`,
      [note, req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    await logAudit(req, 'resident.admin_note.update', { residentId: req.params.id });
    res.json({ resident: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// --- Phase 8: cross-tenant resident actions, super admin only — a
// monastery can never move or promote a record across tenants itself,
// so these deliberately have no monastery-side equivalent. ---

// POST /residents/:id/transfer — moves a resident's whole record to a
// different monastery in one step, matching the prototype's
// transferMonkModal (same-size move, nothing split or duplicated).
// arrival_year resets to today, same reasoning as the prototype: a
// transfer is treated as a fresh arrival at the receiving monastery.
router.post('/residents/:id/transfer', blockDirectoryAdmin, async (req, res, next) => {
  try {
    const { target_monastery_id } = req.body || {};
    if (!target_monastery_id) return res.status(400).json({ error: 'target_monastery_id is required.' });

    const existing = await pool.query('SELECT monastery_id FROM senasanaya_resident_monks WHERE id = $1;', [req.params.id]);
    const row = existing.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });
    if (String(row.monastery_id) === String(target_monastery_id)) {
      return res.status(400).json({ error: 'That resident is already at that monastery.' });
    }

    const targetCheck = await pool.query('SELECT id FROM senasanaya_monasteries WHERE id = $1;', [target_monastery_id]);
    if (!targetCheck.rows[0]) return res.status(400).json({ error: 'Target monastery not found.' });

    const result = await pool.query(
      `UPDATE senasanaya_resident_monks
       SET monastery_id = $1, arrival_year = CURRENT_DATE, updated_at = now()
       WHERE id = $2 RETURNING *;`,
      [target_monastery_id, req.params.id]
    );
    await logAudit(req, 'resident.transfer', { residentId: req.params.id, fromMonasteryId: row.monastery_id, toMonasteryId: target_monastery_id });
    res.json({ resident: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// POST /residents/:id/promote-to-advisor — a data-entry shortcut, not a
// move: pre-fills a brand-new advisor_monks row from the resident's own
// vitals (so the admin doesn't retype a name/NIC/ordination history
// that's already on file) and makes it current (newest created_at).
// The resident row is untouched — they stay a resident AND become the
// advisor, matching the prototype's own "appoint as current advisor"
// action exactly.
router.post('/residents/:id/promote-to-advisor', blockDirectoryAdmin, async (req, res, next) => {
  try {
    const residentResult = await pool.query('SELECT * FROM senasanaya_resident_monks WHERE id = $1;', [req.params.id]);
    const resident = residentResult.rows[0];
    if (!resident) return res.status(404).json({ error: 'Not found' });

    // photo_url only, not photo_key: the new advisor row just displays
    // the resident's existing photo for now, but does not take over
    // "ownership" of that Cloudinary asset — otherwise deleting or
    // replacing the photo from either record would delete the asset
    // out from under the other, since they'd share one storage key.
    const result = await pool.query(
      `INSERT INTO senasanaya_advisor_monks
        (monastery_id, advisor_name, nic, mobile, whatsapp, ordination_date, ordination_place,
         samanera_cert_no, upasampada_date, edu_qual, advisor_year, nikaya, photo_url)
       VALUES ($1, $2, $3, $4, $4, $5, $6, $7, $8, $9, CURRENT_DATE, $10, $11)
       RETURNING *;`,
      [
        resident.monastery_id,
        resident.full_name,
        resident.nic,
        resident.phone,
        resident.ordination_date,
        resident.ordination_place,
        resident.samanera_cert_no,
        resident.upasampada_date,
        resident.education || [],
        'ශ්‍යාමෝපාලි මහා නිකායේ රෝහණ පාර්ශවය',
        resident.photo_url,
      ]
    );
    await logAudit(req, 'resident.promote_to_advisor', { residentId: req.params.id, newAdvisorId: result.rows[0].id, monasteryId: resident.monastery_id });
    res.status(201).json({ advisor: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// --- Phase 5a: announcements management (any admin — root or regular,
// same reasoning as the reports routes above). GET /announcements is
// also exposed publicly on senasanaya-auth.js for the login page and the
// monastery dashboard; this is the admin-only write side plus its own
// read (so the admin UI doesn't need the public route at all). ---

router.get('/announcements', blockDirectoryAdmin, async (req, res, next) => {
  try {
    const result = await pool.query('SELECT * FROM senasanaya_announcements ORDER BY created_at DESC;');
    res.json({ announcements: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/announcements', blockDirectoryAdmin, async (req, res, next) => {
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
    await logAudit(req, 'announcement.create', { announcementId: result.rows[0].id, title: result.rows[0].title });
    res.status(201).json({ announcement: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/announcements/:id', blockDirectoryAdmin, async (req, res, next) => {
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
    await logAudit(req, 'announcement.update', { announcementId: req.params.id });
    res.json({ announcement: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/announcements/:id', blockDirectoryAdmin, async (req, res, next) => {
  try {
    const result = await pool.query('DELETE FROM senasanaya_announcements WHERE id = $1 RETURNING id;', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    await logAudit(req, 'announcement.delete', { announcementId: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- Phase 5b (delete) / Phase 7 (edit): requests from monasteries
// (any admin can review — again, not root-gated). Resolved requests
// are kept with a status, not deleted — so GET below returns the full
// history (pending, approved, rejected), and the frontend decides what
// to show. Approving a DELETE request performs the actual
// deletion/clear directly: a monastery_info request resets that
// monastery's own info columns to null (there's no separate row to
// delete, matching the prototype's `data.senasana = null`);
// advisor/resident requests just delete that row. Approving an EDIT
// request does NOT touch the underlying record at all — it only marks
// the request APPROVED with a resolved_at timestamp, which is what
// senasanaya-monastery.js's hasApprovedEditUnlock() checks to grant the
// monastery a fresh self-service window to go make the edit itself. ---

const DELETE_REQUEST_TYPE_LABELS = {
  monastery_info: 'සේනාසනය / විහාරස්ථානය පිළිබඳ තොරතුරු',
  advisor: 'අනුශාසක ස්වාමීන් වහන්සේලා',
  resident: 'නේවාසික ස්වාමීන් වහන්සේලාගේ තොරතුරු',
};

router.get('/delete-requests', blockDirectoryAdmin, async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT dr.*, m.name AS monastery_name
      FROM senasanaya_delete_requests dr
      JOIN senasanaya_monasteries m ON m.id = dr.monastery_id
      ORDER BY (dr.status = 'PENDING') DESC, dr.requested_at DESC;
    `);
    res.json({
      requests: result.rows.map((r) => ({ ...r, target_type_label: DELETE_REQUEST_TYPE_LABELS[r.target_type] })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/delete-requests/:id/approve', blockDirectoryAdmin, async (req, res, next) => {
  try {
    const result = await pool.query('SELECT * FROM senasanaya_delete_requests WHERE id = $1;', [req.params.id]);
    const request = result.rows[0];
    if (!request) return res.status(404).json({ error: 'Not found' });
    if (request.status !== 'PENDING') return res.status(409).json({ error: 'This request has already been resolved.' });

    if (request.request_kind === 'DELETE') {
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
    }
    // request_kind === 'EDIT': nothing to change here — resolved_at
    // below is itself the "temporary edit window" grant.

    const updated = await pool.query(
      `UPDATE senasanaya_delete_requests SET status = 'APPROVED', resolved_at = now() WHERE id = $1 RETURNING *;`,
      [req.params.id]
    );
    await logAudit(req, 'request.approve', { requestId: req.params.id, targetType: request.target_type, requestKind: request.request_kind });
    res.json({ request: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/delete-requests/:id/reject', blockDirectoryAdmin, async (req, res, next) => {
  try {
    const existing = await pool.query('SELECT status FROM senasanaya_delete_requests WHERE id = $1;', [req.params.id]);
    if (!existing.rows[0]) return res.status(404).json({ error: 'Not found' });
    if (existing.rows[0].status !== 'PENDING') return res.status(409).json({ error: 'This request has already been resolved.' });

    const result = await pool.query(
      `UPDATE senasanaya_delete_requests SET status = 'REJECTED', resolved_at = now() WHERE id = $1 RETURNING *;`,
      [req.params.id]
    );
    await logAudit(req, 'request.reject', { requestId: req.params.id });
    res.json({ request: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// --- Phase 12: the audit log itself — root only (matching the
// prototype's isSudassiMaster()-only visibility), read-only, newest
// first. No pruning (see migrate.js's comment on senasanaya_audit_log),
// so this always returns the most recent `limit` rows rather than
// everything ever logged. ---
router.get('/audit-log', requireRoot, async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 500);
    const result = await pool.query(
      'SELECT * FROM senasanaya_audit_log ORDER BY created_at DESC LIMIT $1;',
      [limit]
    );
    res.json({ entries: result.rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
