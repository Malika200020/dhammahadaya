const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');

const router = express.Router();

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
    res.json({ monastery: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// DELETE /me/info — the prototype's `data.senasana = null`: clears this
// monastery's own info fields back to empty, within the same 24h
// self-delete window as advisor/resident rows below, measured from this
// row's own updated_at (every PUT /me above resets that clock, same as
// the prototype's savedAt resetting on every save of the info form).
// Past the window, the frontend should fall back to POST
// /delete-requests with target_type 'monastery_info' instead.
router.delete('/me/info', async (req, res, next) => {
  try {
    const existing = await pool.query('SELECT updated_at FROM senasanaya_monasteries WHERE id = $1;', [req.session.senasanayaMonasteryId]);
    const row = existing.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });

    const ageMs = Date.now() - new Date(row.updated_at).getTime();
    if (ageMs > SELF_DELETE_WINDOW_MS) {
      return res.status(403).json({
        error: 'The 24-hour self-delete window for this record has passed. Submit a deletion request to a super admin instead.',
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
// A monastery can self-delete an advisor/resident/own-info record only
// within this window of creation (prototype's canDeleteRecord); after
// that it must submit a deletion request instead (POST /delete-requests
// below), for a super admin to approve or reject.
const SELF_DELETE_WINDOW_MS = 24 * 60 * 60 * 1000;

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
    res.json({ advisors: result.rows });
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
    res.status(201).json({ advisor: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/advisors/:id', async (req, res, next) => {
  try {
    const values = toAdvisorRowValues(req.body);
    const fields = Object.keys(values);
    if (fields.length === 0) return res.status(400).json({ error: 'No editable fields provided' });

    const setClause = fields.map((f, i) => `${f} = $${i + 3}`).join(', ');
    const result = await pool.query(
      `UPDATE senasanaya_advisor_monks SET ${setClause}, updated_at = now()
       WHERE id = $1 AND monastery_id = $2 RETURNING *;`,
      [req.params.id, req.session.senasanayaMonasteryId, ...fields.map((f) => values[f])]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ advisor: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/advisors/:id', async (req, res, next) => {
  try {
    const existing = await pool.query(
      'SELECT created_at FROM senasanaya_advisor_monks WHERE id = $1 AND monastery_id = $2;',
      [req.params.id, req.session.senasanayaMonasteryId]
    );
    const row = existing.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });

    const ageMs = Date.now() - new Date(row.created_at).getTime();
    if (ageMs > SELF_DELETE_WINDOW_MS) {
      return res.status(403).json({
        error: 'The 24-hour self-delete window for this record has passed. Contact a super admin to have it removed.',
      });
    }

    await pool.query('DELETE FROM senasanaya_advisor_monks WHERE id = $1 AND monastery_id = $2;', [
      req.params.id,
      req.session.senasanayaMonasteryId,
    ]);
    res.json({ ok: true });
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

router.get('/residents', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT * FROM senasanaya_resident_monks WHERE monastery_id = $1 ORDER BY created_at DESC;',
      [req.session.senasanayaMonasteryId]
    );
    res.json({ residents: result.rows });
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
    res.status(201).json({ resident: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/residents/:id', async (req, res, next) => {
  try {
    const values = toResidentRowValues(req.body);
    const fields = Object.keys(values);
    if (fields.length === 0) return res.status(400).json({ error: 'No editable fields provided' });

    const setClause = fields.map((f, i) => `${f} = $${i + 3}`).join(', ');
    const result = await pool.query(
      `UPDATE senasanaya_resident_monks SET ${setClause}, updated_at = now()
       WHERE id = $1 AND monastery_id = $2 RETURNING *;`,
      [req.params.id, req.session.senasanayaMonasteryId, ...fields.map((f) => values[f])]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ resident: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/residents/:id', async (req, res, next) => {
  try {
    const existing = await pool.query(
      'SELECT created_at FROM senasanaya_resident_monks WHERE id = $1 AND monastery_id = $2;',
      [req.params.id, req.session.senasanayaMonasteryId]
    );
    const row = existing.rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });

    const ageMs = Date.now() - new Date(row.created_at).getTime();
    if (ageMs > SELF_DELETE_WINDOW_MS) {
      return res.status(403).json({
        error: 'The 24-hour self-delete window for this record has passed. Contact a super admin to have it removed.',
      });
    }

    await pool.query('DELETE FROM senasanaya_resident_monks WHERE id = $1 AND monastery_id = $2;', [
      req.params.id,
      req.session.senasanayaMonasteryId,
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Phase 5b: deletion requests, for a record whose 24h self-delete window
// has passed. VALID_TARGET_TYPES mirrors the DB's own CHECK constraint.
const VALID_TARGET_TYPES = ['monastery_info', 'advisor', 'resident'];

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
    const { target_type, target_id, target_label, reason } = req.body || {};
    if (!VALID_TARGET_TYPES.includes(target_type)) {
      return res.status(400).json({ error: 'Invalid target_type.' });
    }
    if (!target_label?.trim() || !reason?.trim()) {
      return res.status(400).json({ error: 'target_label and reason are required.' });
    }
    const result = await pool.query(
      `INSERT INTO senasanaya_delete_requests (monastery_id, target_type, target_id, target_label, reason)
       VALUES ($1, $2, $3, $4, $5) RETURNING *;`,
      [req.session.senasanayaMonasteryId, target_type, target_id ?? null, target_label.trim(), reason.trim()]
    );
    res.status(201).json({ request: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A deletion request for this record has already been sent to the super admin.' });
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
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
