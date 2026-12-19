const express = require('express');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const { pool } = require('../db');
const storage = require('../storage');
const { logAudit } = require('../senasanayaAudit');

const router = express.Router();

// Phase 9: advisor/resident photo. Same multer setup (memory storage,
// image-only, 8MB cap) as the main site's admin-uploads route; the
// actual upload target (local disk in dev, Cloudinary in production)
// is decided entirely by STORAGE_DRIVER, so nothing here changes
// between environments.
const uploadPhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!/^image\//.test(file.mimetype)) {
      return cb(new Error('Only image uploads are allowed'));
    }
    cb(null, true);
  },
});

// Mounted behind requireSenasanayaMonastery in app.js — every route here
// acts on the logged-in monastery's own row (req.session.senasanayaMonasteryId),
// never an :id param, so one monastery can never read or edit another's.

const EDITABLE_FIELDS = [
  'province', 'district', 'divisional_sec', 'gn_division', 'shasanarakshaka',
  'start_date', 'dayaka_families', 'buddhist_affairs_reg', 'dayaka_sabha_reg',
  'has_daham_pasala', 'daham_pasala_name', 'daham_pasala_reg', 'founder_monk',
  'current_kruthyadhikari', 'route_notes', 'important_info', 'hq_route',
  'land_extent', 'deed_types', 'legal_docs', 'ownership_letters',
];

router.get('/me', async (req, res, next) => {
  try {
    const result = await pool.query('SELECT * FROM senasanaya_monasteries WHERE id = $1;', [req.session.senasanayaMonasteryId]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ monastery: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/me', async (req, res, next) => {
  try {
    const updates = {};
    for (const field of EDITABLE_FIELDS) {
      if (req.body?.[field] === undefined) continue;
      updates[field] = req.body[field];
    }
    const fields = Object.keys(updates);
    if (fields.length === 0) return res.status(400).json({ error: 'No editable fields provided' });

    const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
    const values = fields.map((f) => updates[f]);
    const result = await pool.query(
      `UPDATE senasanaya_monasteries SET ${setClause}, updated_at = now() WHERE id = $1 RETURNING *;`,
      [req.session.senasanayaMonasteryId, ...values]
    );
    await logAudit(req, 'monastery.info.update', { fields });
    res.json({ monastery: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// DELETE /me/info — the prototype's `data.senasana = null`: clears this
// monastery's own info fields back to empty, within the same
// self-service window as advisor/resident rows below, measured from
// this row's own updated_at (every PUT /me above resets that clock,
// same as the prototype's savedAt resetting on every save of the info
// form). Past the window, the frontend should fall back to POST
// /delete-requests with target_type 'monastery_info' instead. Editing
// your own info has no window at all — only deleting (clearing) it
// does, same as advisor/resident records below.
router.delete('/me/info', async (req, res, next) => {
  try {
    const existing = await pool.query('SELECT updated_at FROM senasanaya_monasteries WHERE id = $1;', [req.session.senasanayaMonasteryId]);
    const row = existing.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });

    const ageMs = Date.now() - new Date(row.updated_at).getTime();
    if (ageMs > SELF_SERVICE_WINDOW_MS) {
      return res.status(403).json({
        error: 'The self-service window for clearing this record has passed. Submit a deletion request to a super admin instead.',
      });
    }

    const result = await pool.query(
      `UPDATE senasanaya_monasteries SET
        province = NULL, district = NULL, divisional_sec = NULL, gn_division = NULL,
        shasanarakshaka = NULL, start_date = NULL, dayaka_families = NULL,
        buddhist_affairs_reg = NULL, dayaka_sabha_reg = NULL, has_daham_pasala = NULL,
        daham_pasala_name = NULL, daham_pasala_reg = NULL, founder_monk = NULL,
        current_kruthyadhikari = NULL, route_notes = '{}', important_info = '{}',
        hq_route = '{}', land_extent = NULL, deed_types = '{}', legal_docs = NULL,
        ownership_letters = NULL, updated_at = now()
       WHERE id = $1 RETURNING *;`,
      [req.session.senasanayaMonasteryId]
    );
    await logAudit(req, 'monastery.info.clear', {});
    res.json({ monastery: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Phase 2: advisor-monk roster. A monastery only ever acts on its own
// rows (monastery_id = req.session.senasanayaMonasteryId), never a
// cross-tenant :id. Ordered newest-first so rows[0] is "current" and the
// rest are history, matching the prototype's unshift-onto-a-list model.
const ADVISOR_FIELDS = [
  'address', 'advisor_name', 'nic', 'bhikku_id', 'landline', 'mobile',
  'whatsapp', 'postal_address', 'email', 'advisor_year', 'nikaya',
  'ordination_date', 'ordination_place', 'samanera_cert_no',
  'upasampada_date', 'upasampada_place', 'upasampada_cert_no', 'edu_qual',
  'has_special_title', 'special_titles', 'is_employed', 'workplace',
  'designation', 'services',
];
// A monastery can self-delete, or self-edit, an advisor/resident/
// own-info record only within this window of creation (prototype's
// DELETE_WINDOW_MS, shared by its canModifyRecord() for both actions).
// Past the window it must submit a request instead (POST
// /delete-requests below, request_kind DELETE or EDIT) for a super
// admin to approve or reject. Approving a DELETE request removes the
// record directly; approving an EDIT request instead grants a fresh
// window of this same length on that one record (see
// hasApprovedEditUnlock) — the monastery still does the actual editing.
const SELF_SERVICE_WINDOW_MS = 12 * 60 * 60 * 1000;

// Only consulted for EDIT: DELETE never gets a "temporary unlock" the
// way EDIT does (approving a delete request just deletes the record
// directly instead, matching the prototype's own asymmetry).
async function hasApprovedEditUnlock(monasteryId, targetType, targetId) {
  const result = await pool.query(
    `SELECT resolved_at FROM senasanaya_delete_requests
     WHERE monastery_id = $1 AND target_type = $2 AND target_id = $3
       AND request_kind = 'EDIT' AND status = 'APPROVED' AND resolved_at IS NOT NULL
     ORDER BY resolved_at DESC LIMIT 1;`,
    [monasteryId, targetType, targetId]
  );
  const row = result.rows[0];
  if (!row) return false;
  return Date.now() - new Date(row.resolved_at).getTime() <= SELF_SERVICE_WINDOW_MS;
}

async function canEditRecord(createdAt, monasteryId, targetType, targetId) {
  const ageMs = Date.now() - new Date(createdAt).getTime();
  if (ageMs <= SELF_SERVICE_WINDOW_MS) return true;
  return hasApprovedEditUnlock(monasteryId, targetType, targetId);
}

// A storage failure here (e.g. a transient Cloudinary error) should
// never fail the request that already succeeded in the DB — worst
// case is one orphaned asset, not a user-facing error on a
// successful upload/delete/replace.
async function deletePhotoBestEffort(key) {
  try {
    await storage.deleteFile(key);
  } catch (err) {
    console.error('Failed to delete old senasanaya photo from storage:', err);
  }
}

function toAdvisorRowValues(body) {
  const values = {};
  for (const field of ADVISOR_FIELDS) {
    if (body?.[field] === undefined) continue;
    values[field] = field === 'special_titles' ? JSON.stringify(body[field] || []) : body[field];
  }
  return values;
}

router.get('/advisors', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT * FROM senasanaya_advisor_monks WHERE monastery_id = $1 ORDER BY created_at DESC;',
      [req.session.senasanayaMonasteryId]
    );
    // is_current as an explicit field, not just "index 0 of this
    // ORDER BY" — the print modal (Phase 6) filters on it directly,
    // same shape as the admin aggregate /reports/advisors query.
    const advisors = result.rows.map((row, i) => ({ ...row, is_current: i === 0 }));
    res.json({ advisors });
  } catch (err) {
    next(err);
  }
});

router.post('/advisors', async (req, res, next) => {
  try {
    if (!req.body?.advisor_name?.trim()) {
      return res.status(400).json({ error: 'Advisor name is required.' });
    }
    const values = toAdvisorRowValues(req.body);
    const fields = Object.keys(values);
    const columns = ['monastery_id', ...fields].join(', ');
    const placeholders = ['$1', ...fields.map((_, i) => `$${i + 2}`)].join(', ');
    const result = await pool.query(
      `INSERT INTO senasanaya_advisor_monks (${columns}) VALUES (${placeholders}) RETURNING *;`,
      [req.session.senasanayaMonasteryId, ...fields.map((f) => values[f])]
    );
    await logAudit(req, 'advisor.create', { advisorId: result.rows[0].id, name: result.rows[0].advisor_name });
    res.status(201).json({ advisor: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/advisors/:id', async (req, res, next) => {
  try {
    const existing = await pool.query(
      'SELECT created_at FROM senasanaya_advisor_monks WHERE id = $1 AND monastery_id = $2;',
      [req.params.id, req.session.senasanayaMonasteryId]
    );
    if (!existing.rows[0]) return res.status(404).json({ error: 'Not found' });
    const eligible = await canEditRecord(existing.rows[0].created_at, req.session.senasanayaMonasteryId, 'advisor', req.params.id);
    if (!eligible) {
      return res.status(403).json({
        error: 'The self-service window for editing this record has passed. Submit an edit request to a super admin instead.',
      });
    }

    const values = toAdvisorRowValues(req.body);
    const fields = Object.keys(values);
    if (fields.length === 0) return res.status(400).json({ error: 'No editable fields provided' });

    const setClause = fields.map((f, i) => `${f} = $${i + 3}`).join(', ');
    const result = await pool.query(
      `UPDATE senasanaya_advisor_monks SET ${setClause}, updated_at = now()
       WHERE id = $1 AND monastery_id = $2 RETURNING *;`,
      [req.params.id, req.session.senasanayaMonasteryId, ...fields.map((f) => values[f])]
    );
    await logAudit(req, 'advisor.update', { advisorId: req.params.id, fields });
    res.json({ advisor: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/advisors/:id', async (req, res, next) => {
  try {
    const existing = await pool.query(
      'SELECT created_at, photo_key FROM senasanaya_advisor_monks WHERE id = $1 AND monastery_id = $2;',
      [req.params.id, req.session.senasanayaMonasteryId]
    );
    const row = existing.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });

    const ageMs = Date.now() - new Date(row.created_at).getTime();
    if (ageMs > SELF_SERVICE_WINDOW_MS) {
      return res.status(403).json({
        error: 'The self-service window for deleting this record has passed. Submit a deletion request to a super admin instead.',
      });
    }

    await pool.query('DELETE FROM senasanaya_advisor_monks WHERE id = $1 AND monastery_id = $2;', [
      req.params.id,
      req.session.senasanayaMonasteryId,
    ]);
    if (row.photo_key) await deletePhotoBestEffort(row.photo_key);
    await logAudit(req, 'advisor.delete', { advisorId: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Phase 9: upload (or replace) an advisor's photo. Gated by the same
// canEditRecord window as PUT /advisors/:id, since a photo is just
// another editable field on the record — only delivered via multipart
// instead of the JSON body. Replacing an existing photo deletes the
// old storage asset so it doesn't linger as an orphan.
router.post('/advisors/:id/photo', uploadPhoto.single('photo'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'photo is required' });
    const existing = await pool.query(
      'SELECT created_at, photo_key FROM senasanaya_advisor_monks WHERE id = $1 AND monastery_id = $2;',
      [req.params.id, req.session.senasanayaMonasteryId]
    );
    const row = existing.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });
    const eligible = await canEditRecord(row.created_at, req.session.senasanayaMonasteryId, 'advisor', req.params.id);
    if (!eligible) {
      return res.status(403).json({
        error: 'The self-service window for editing this record has passed. Submit an edit request to a super admin instead.',
      });
    }

    const { url, key } = await storage.saveFile(req.file.buffer, req.file.originalname, req.file.mimetype);
    const result = await pool.query(
      `UPDATE senasanaya_advisor_monks SET photo_url = $1, photo_key = $2, updated_at = now()
       WHERE id = $3 AND monastery_id = $4 RETURNING *;`,
      [url, key, req.params.id, req.session.senasanayaMonasteryId]
    );
    if (row.photo_key) await deletePhotoBestEffort(row.photo_key);
    await logAudit(req, 'advisor.photo.upload', { advisorId: req.params.id });
    res.json({ advisor: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/advisors/:id/photo', async (req, res, next) => {
  try {
    const existing = await pool.query(
      'SELECT created_at, photo_key FROM senasanaya_advisor_monks WHERE id = $1 AND monastery_id = $2;',
      [req.params.id, req.session.senasanayaMonasteryId]
    );
    const row = existing.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });
    const eligible = await canEditRecord(row.created_at, req.session.senasanayaMonasteryId, 'advisor', req.params.id);
    if (!eligible) {
      return res.status(403).json({
        error: 'The self-service window for editing this record has passed. Submit an edit request to a super admin instead.',
      });
    }

    const result = await pool.query(
      `UPDATE senasanaya_advisor_monks SET photo_url = NULL, photo_key = NULL, updated_at = now()
       WHERE id = $1 AND monastery_id = $2 RETURNING *;`,
      [req.params.id, req.session.senasanayaMonasteryId]
    );
    if (row.photo_key) await deletePhotoBestEffort(row.photo_key);
    await logAudit(req, 'advisor.photo.remove', { advisorId: req.params.id });
    res.json({ advisor: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Phase 3: resident-monk roster. Unlike advisors, every row here is an
// independent, permanent monk record — there is no current/history
// relationship, so rows are just listed newest-first for convenience.
// "Current status" (වැඩ සිටින / departed / disrobed / passed away /
// misconduct) is NOT a column: it's derived on the frontend from
// is_disrobed/is_passed_away/has_misconduct/dep_type, matching the
// prototype's getResidentStatusInfo().
const RESIDENT_FIELDS = [
  'full_name', 'samanera_name', 'lay_name', 'birth_place', 'dob', 'nic',
  'bhikku_id', 'father_name', 'mother_name', 'ordination_date',
  'ordination_place', 'is_ordination_affiliated', 'ordination_teacher',
  'samanera_cert_no', 'upasampada_date', 'upasampada_place',
  'karmacharya_monks', 'upadhyaya_monk', 'upasampada_cert_no',
  'arrival_year', 'phone', 'prev_residences', 'education', 'dep_type',
  'dep_date', 'dep_monastery', 'dep_permission', 'dep_approved_by',
  'dep_cert', 'dep_no_cert_reason', 'dep_reason', 'dep_extra',
  'has_returned', 'return_date', 'return_prev_monastery',
  'return_approved_by', 'is_disrobed', 'dis_date', 'dis_cert_info',
  'dis_sangha_cert', 'dis_no_cert_reason', 'dis_reason', 'dis_extra',
  'is_passed_away', 'pass_date', 'pass_current_monastery',
  'pass_prev_monastery', 'pass_reason', 'pass_death_cert', 'pass_extra',
  'has_misconduct', 'misconduct_details',
];

function toResidentRowValues(body) {
  const values = {};
  for (const field of RESIDENT_FIELDS) {
    if (body?.[field] === undefined) continue;
    values[field] = field === 'prev_residences' ? JSON.stringify(body[field] || []) : body[field];
  }
  return values;
}

// Phase 10: admin_note is a private, super-admin-only field (see
// senasanaya-admin.js's PUT /residents/:id/admin-note) — RESIDENT_FIELDS
// above already stops a monastery from ever writing it (it's simply not
// in that whitelist), but every read here uses SELECT * / RETURNING *,
// so it has to be stripped on the way out too, or a monastery could see
// it in a network tab even with no UI for it.
function omitAdminNote(resident) {
  if (!resident) return resident;
  const { admin_note, ...rest } = resident;
  return rest;
}

router.get('/residents', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT * FROM senasanaya_resident_monks WHERE monastery_id = $1 ORDER BY created_at DESC;',
      [req.session.senasanayaMonasteryId]
    );
    res.json({ residents: result.rows.map(omitAdminNote) });
  } catch (err) {
    next(err);
  }
});

router.post('/residents', async (req, res, next) => {
  try {
    if (!req.body?.full_name?.trim()) {
      return res.status(400).json({ error: 'Full name is required.' });
    }
    const values = toResidentRowValues(req.body);
    const fields = Object.keys(values);
    const columns = ['monastery_id', ...fields].join(', ');
    const placeholders = ['$1', ...fields.map((_, i) => `$${i + 2}`)].join(', ');
    const result = await pool.query(
      `INSERT INTO senasanaya_resident_monks (${columns}) VALUES (${placeholders}) RETURNING *;`,
      [req.session.senasanayaMonasteryId, ...fields.map((f) => values[f])]
    );
    await logAudit(req, 'resident.create', { residentId: result.rows[0].id, name: result.rows[0].full_name });
    res.status(201).json({ resident: omitAdminNote(result.rows[0]) });
  } catch (err) {
    next(err);
  }
});

router.put('/residents/:id', async (req, res, next) => {
  try {
    const existing = await pool.query(
      'SELECT created_at FROM senasanaya_resident_monks WHERE id = $1 AND monastery_id = $2;',
      [req.params.id, req.session.senasanayaMonasteryId]
    );
    if (!existing.rows[0]) return res.status(404).json({ error: 'Not found' });
    const eligible = await canEditRecord(existing.rows[0].created_at, req.session.senasanayaMonasteryId, 'resident', req.params.id);
    if (!eligible) {
      return res.status(403).json({
        error: 'The self-service window for editing this record has passed. Submit an edit request to a super admin instead.',
      });
    }

    const values = toResidentRowValues(req.body);
    const fields = Object.keys(values);
    if (fields.length === 0) return res.status(400).json({ error: 'No editable fields provided' });

    const setClause = fields.map((f, i) => `${f} = $${i + 3}`).join(', ');
    const result = await pool.query(
      `UPDATE senasanaya_resident_monks SET ${setClause}, updated_at = now()
       WHERE id = $1 AND monastery_id = $2 RETURNING *;`,
      [req.params.id, req.session.senasanayaMonasteryId, ...fields.map((f) => values[f])]
    );
    await logAudit(req, 'resident.update', { residentId: req.params.id, fields });
    res.json({ resident: omitAdminNote(result.rows[0]) });
  } catch (err) {
    next(err);
  }
});

router.delete('/residents/:id', async (req, res, next) => {
  try {
    const existing = await pool.query(
      'SELECT created_at, photo_key FROM senasanaya_resident_monks WHERE id = $1 AND monastery_id = $2;',
      [req.params.id, req.session.senasanayaMonasteryId]
    );
    const row = existing.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });

    const ageMs = Date.now() - new Date(row.created_at).getTime();
    if (ageMs > SELF_SERVICE_WINDOW_MS) {
      return res.status(403).json({
        error: 'The self-service window for deleting this record has passed. Submit a deletion request to a super admin instead.',
      });
    }

    await pool.query('DELETE FROM senasanaya_resident_monks WHERE id = $1 AND monastery_id = $2;', [
      req.params.id,
      req.session.senasanayaMonasteryId,
    ]);
    if (row.photo_key) await deletePhotoBestEffort(row.photo_key);
    await logAudit(req, 'resident.delete', { residentId: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Phase 9: same pattern as the advisor photo routes above.
router.post('/residents/:id/photo', uploadPhoto.single('photo'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'photo is required' });
    const existing = await pool.query(
      'SELECT created_at, photo_key FROM senasanaya_resident_monks WHERE id = $1 AND monastery_id = $2;',
      [req.params.id, req.session.senasanayaMonasteryId]
    );
    const row = existing.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });
    const eligible = await canEditRecord(row.created_at, req.session.senasanayaMonasteryId, 'resident', req.params.id);
    if (!eligible) {
      return res.status(403).json({
        error: 'The self-service window for editing this record has passed. Submit an edit request to a super admin instead.',
      });
    }

    const { url, key } = await storage.saveFile(req.file.buffer, req.file.originalname, req.file.mimetype);
    const result = await pool.query(
      `UPDATE senasanaya_resident_monks SET photo_url = $1, photo_key = $2, updated_at = now()
       WHERE id = $3 AND monastery_id = $4 RETURNING *;`,
      [url, key, req.params.id, req.session.senasanayaMonasteryId]
    );
    if (row.photo_key) await deletePhotoBestEffort(row.photo_key);
    await logAudit(req, 'resident.photo.upload', { residentId: req.params.id });
    res.json({ resident: omitAdminNote(result.rows[0]) });
  } catch (err) {
    next(err);
  }
});

router.delete('/residents/:id/photo', async (req, res, next) => {
  try {
    const existing = await pool.query(
      'SELECT created_at, photo_key FROM senasanaya_resident_monks WHERE id = $1 AND monastery_id = $2;',
      [req.params.id, req.session.senasanayaMonasteryId]
    );
    const row = existing.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });
    const eligible = await canEditRecord(row.created_at, req.session.senasanayaMonasteryId, 'resident', req.params.id);
    if (!eligible) {
      return res.status(403).json({
        error: 'The self-service window for editing this record has passed. Submit an edit request to a super admin instead.',
      });
    }

    const result = await pool.query(
      `UPDATE senasanaya_resident_monks SET photo_url = NULL, photo_key = NULL, updated_at = now()
       WHERE id = $1 AND monastery_id = $2 RETURNING *;`,
      [req.params.id, req.session.senasanayaMonasteryId]
    );
    if (row.photo_key) await deletePhotoBestEffort(row.photo_key);
    await logAudit(req, 'resident.photo.remove', { residentId: req.params.id });
    res.json({ resident: omitAdminNote(result.rows[0]) });
  } catch (err) {
    next(err);
  }
});

// Phase 5b (delete) / Phase 7 (edit): requests for a record whose
// self-service window has passed. Both kinds share this one table —
// VALID_TARGET_TYPES/VALID_REQUEST_KINDS mirror the DB's own CHECK
// constraints. Resolved requests (approved/rejected) are kept, not
// deleted, so this also doubles as the monastery's own request history.
const VALID_TARGET_TYPES = ['monastery_info', 'advisor', 'resident'];
const VALID_REQUEST_KINDS = ['DELETE', 'EDIT'];

router.get('/delete-requests', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT * FROM senasanaya_delete_requests WHERE monastery_id = $1 ORDER BY requested_at DESC;',
      [req.session.senasanayaMonasteryId]
    );
    res.json({ requests: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/delete-requests', async (req, res, next) => {
  try {
    const { target_type, target_id, target_label, reason, request_kind } = req.body || {};
    if (!VALID_TARGET_TYPES.includes(target_type)) {
      return res.status(400).json({ error: 'Invalid target_type.' });
    }
    const requestKind = request_kind || 'DELETE';
    if (!VALID_REQUEST_KINDS.includes(requestKind)) {
      return res.status(400).json({ error: 'Invalid request_kind.' });
    }
    if (!target_label?.trim() || !reason?.trim()) {
      return res.status(400).json({ error: 'target_label and reason are required.' });
    }
    const result = await pool.query(
      `INSERT INTO senasanaya_delete_requests (monastery_id, target_type, target_id, target_label, reason, request_kind)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *;`,
      [req.session.senasanayaMonasteryId, target_type, target_id ?? null, target_label.trim(), reason.trim(), requestKind]
    );
    await logAudit(req, 'request.create', { requestId: result.rows[0].id, targetType: target_type, targetId: target_id ?? null, requestKind });
    res.status(201).json({ request: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A request for this record has already been sent to the super admin.' });
    }
    next(err);
  }
});

// Same shape as senasanaya-admin.js's /change-own-password — a monastery
// deliberately changing its own password any time, not just the forced
// first-login one.
router.post('/change-own-password', async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: 'Current password and a new password (min. 8 characters) are required.' });
    }
    const result = await pool.query('SELECT password_hash FROM senasanaya_monasteries WHERE id = $1;', [
      req.session.senasanayaMonasteryId,
    ]);
    const monastery = result.rows[0];
    const matches = monastery && (await bcrypt.compare(currentPassword, monastery.password_hash));
    if (!matches) return res.status(401).json({ error: 'Current password is incorrect.' });

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await pool.query('UPDATE senasanaya_monasteries SET password_hash = $1 WHERE id = $2;', [
      passwordHash,
      req.session.senasanayaMonasteryId,
    ]);
    await logAudit(req, 'password.change_own', {});
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
