const express = require('express');
const { pool } = require('../db');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query('SELECT * FROM special_thanks ORDER BY "order" ASC, id ASC;');
    res.json({ sections: result.rows });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const result = await pool.query('SELECT * FROM special_thanks WHERE id = $1;', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ section: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// "order" is always auto-assigned on create (client request, 2026-12) —
// same reasoning as admin-video-series.js: this list's order is a curated
// sequence, not recency, so a new section is appended at the end rather
// than needing a typed-in number, and isn't shown newest-first.
router.post('/', async (req, res, next) => {
  try {
    const { section_en, section_si, purpose, donors } = req.body || {};
    if (!section_si || !section_si.trim()) return res.status(400).json({ error: 'section_si is required' });
    const result = await pool.query(
      `INSERT INTO special_thanks (section_en, section_si, purpose, donors, "order")
       VALUES ($1, $2, $3, $4, (SELECT COALESCE(MAX("order"), 0) + 1 FROM special_thanks))
       RETURNING *;`,
      [section_en || null, section_si.trim(), purpose || null, Array.isArray(donors) ? donors : []]
    );
    res.status(201).json({ section: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { section_en, section_si, purpose, donors, order } = req.body || {};
    if (!section_si || !section_si.trim()) return res.status(400).json({ error: 'section_si is required' });
    const result = await pool.query(
      `UPDATE special_thanks SET
         section_en = $1, section_si = $2, purpose = $3, donors = $4, "order" = COALESCE($5, "order")
       WHERE id = $6
       RETURNING *;`,
      [section_en || null, section_si.trim(), purpose || null, Array.isArray(donors) ? donors : [], order ?? null, req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ section: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const result = await pool.query('DELETE FROM special_thanks WHERE id = $1 RETURNING id;', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
