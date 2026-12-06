const express = require('express');
const { pool } = require('../db');
const { extractYoutubeId } = require('../youtubeId');

const router = express.Router();

const VIDEO_TYPES = new Set(['full_moon', 'gilanpasa']);

function validatePayload(body) {
  const { section, series_slug, title_si, youtube_id, video_type } = body || {};
  if (section !== 'dhamma_sermon' && section !== 'buddha_puja') {
    return 'section must be "dhamma_sermon" or "buddha_puja"';
  }
  if (section === 'dhamma_sermon' && !series_slug) {
    return 'series_slug is required for dhamma_sermon videos';
  }
  if (section === 'buddha_puja' && series_slug) {
    return 'series_slug must not be set for buddha_puja videos';
  }
  if (!title_si) return 'title_si is required';
  if (!youtube_id) return 'youtube_id is required';
  if (video_type && !VIDEO_TYPES.has(video_type)) {
    return `video_type must be one of: ${[...VIDEO_TYPES].join(', ')}`;
  }
  return null;
}

// GET /api/admin/videos?section=dhamma_sermon&seriesSlug=... or ?section=buddha_puja
// Newest-added-first (client request, 2026-12) — "order" DESC, since order
// is now auto-assigned on create as (highest existing + 1), so the most
// recently added video always has the highest number.
router.get('/', async (req, res, next) => {
  try {
    const { section, seriesSlug } = req.query;
    if (section !== 'dhamma_sermon' && section !== 'buddha_puja') {
      return res.status(400).json({ error: 'section must be "dhamma_sermon" or "buddha_puja"' });
    }
    if (section === 'dhamma_sermon' && !seriesSlug) {
      return res.status(400).json({ error: 'seriesSlug is required when section=dhamma_sermon' });
    }
    const result = await pool.query(
      section === 'dhamma_sermon'
        ? `SELECT * FROM videos WHERE section = $1 AND series_slug = $2 ORDER BY "order" DESC, id DESC;`
        : `SELECT * FROM videos WHERE section = $1 ORDER BY "order" DESC, id DESC;`,
      section === 'dhamma_sermon' ? [section, seriesSlug] : [section]
    );
    res.json({ videos: result.rows });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const result = await pool.query('SELECT * FROM videos WHERE id = $1;', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ video: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// "order" is always auto-assigned on create (client request, 2026-12: "make
// this number automate rather than typing in") — one past the highest
// existing order within the same scope (series for Dhamma Sermon, section
// alone for Buddha Puja), computed in the same INSERT so two near-
// simultaneous creates can't race onto the same number. Any client-
// supplied order on create is ignored; editing an existing video (the PUT
// route below) still accepts an explicit order, for deliberate
// repositioning later.
router.post('/', async (req, res, next) => {
  try {
    const validationError = validatePayload(req.body);
    if (validationError) return res.status(400).json({ error: validationError });

    const { section, series_slug, title_si, title_en, youtube_id, year, speaker, video_type } = req.body;
    const scopedSeriesSlug = section === 'dhamma_sermon' ? series_slug : null;
    const result = await pool.query(
      `INSERT INTO videos (section, series_slug, title_si, title_en, youtube_id, "order", year, speaker, video_type)
       VALUES (
         $1, $2, $3, $4, $5,
         (SELECT COALESCE(MAX("order"), 0) + 1 FROM videos
          WHERE section = $1 AND (series_slug = $2 OR ($2 IS NULL AND series_slug IS NULL))),
         $6, $7, $8
       )
       RETURNING *;`,
      [
        section,
        scopedSeriesSlug,
        title_si,
        title_en || null,
        extractYoutubeId(youtube_id),
        year || null,
        section === 'dhamma_sermon' ? speaker || null : null,
        section === 'buddha_puja' ? video_type || null : null,
      ]
    );
    res.status(201).json({ video: result.rows[0] });
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ error: 'Unknown series_slug' });
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const validationError = validatePayload(req.body);
    if (validationError) return res.status(400).json({ error: validationError });

    const { section, series_slug, title_si, title_en, youtube_id, order, year, speaker, video_type } = req.body;
    const result = await pool.query(
      `UPDATE videos SET
         section = $1, series_slug = $2, title_si = $3, title_en = $4, youtube_id = $5,
         "order" = COALESCE($6, "order"), year = $7, speaker = $8, video_type = $9
       WHERE id = $10
       RETURNING *;`,
      [
        section,
        section === 'dhamma_sermon' ? series_slug : null,
        title_si,
        title_en || null,
        extractYoutubeId(youtube_id),
        order ?? null,
        year || null,
        section === 'dhamma_sermon' ? speaker || null : null,
        section === 'buddha_puja' ? video_type || null : null,
        req.params.id,
      ]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ video: result.rows[0] });
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ error: 'Unknown series_slug' });
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const result = await pool.query('DELETE FROM videos WHERE id = $1 RETURNING id;', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
