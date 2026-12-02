const express = require('express');
const { pool } = require('../db');
const { sendEmail } = require('../email');
const { buildGreetingEmailHtml } = require('../email/greetingEmailTemplate');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, name, honorific, occasion_label, month, day, email, message_text,
              auto_send, last_sent_year, created_at, updated_at
       FROM greeting_recipient ORDER BY month ASC, day ASC, name ASC;`
    );
    res.json({ recipients: result.rows });
  } catch (err) {
    next(err);
  }
});

function validateBody(body) {
  const { name, month, day, email, messageText } = body || {};
  if (!name || !String(name).trim()) return 'name is required';
  if (!Number.isInteger(Number(month)) || month < 1 || month > 12) return 'A valid month (1-12) is required';
  if (!Number.isInteger(Number(day)) || day < 1 || day > 31) return 'A valid day (1-31) is required';
  if (!email || !String(email).trim()) return 'email is required';
  if (!messageText || !String(messageText).trim()) return 'messageText is required';
  return null;
}

router.post('/', async (req, res, next) => {
  try {
    const error = validateBody(req.body);
    if (error) return res.status(400).json({ error });
    const { name, honorific, occasionLabel, month, day, email, messageText, autoSend } = req.body;
    const result = await pool.query(
      `INSERT INTO greeting_recipient (name, honorific, occasion_label, month, day, email, message_text, auto_send)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *;`,
      [
        String(name).trim(),
        honorific || null,
        occasionLabel || 'උපන්දිනය',
        Number(month),
        Number(day),
        String(email).trim(),
        String(messageText).trim(),
        autoSend !== false,
      ]
    );
    res.status(201).json({ recipient: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const error = validateBody(req.body);
    if (error) return res.status(400).json({ error });
    const { name, honorific, occasionLabel, month, day, email, messageText, autoSend } = req.body;
    const result = await pool.query(
      `UPDATE greeting_recipient SET
         name = $1, honorific = $2, occasion_label = $3, month = $4, day = $5,
         email = $6, message_text = $7, auto_send = $8, updated_at = now()
       WHERE id = $9 RETURNING *;`,
      [
        String(name).trim(),
        honorific || null,
        occasionLabel || 'උපන්දිනය',
        Number(month),
        Number(day),
        String(email).trim(),
        String(messageText).trim(),
        autoSend !== false,
        req.params.id,
      ]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ recipient: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Toggle-only endpoint for the list's auto-send checkbox, so flipping it
// doesn't require resending the whole record (and can't accidentally wipe
// other fields the way a full PUT with a stale body would).
router.put('/:id/auto-send', async (req, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE greeting_recipient SET auto_send = $1, updated_at = now() WHERE id = $2 RETURNING *;`,
      [req.body?.autoSend !== false, req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json({ recipient: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const result = await pool.query('DELETE FROM greeting_recipient WHERE id = $1 RETURNING id;', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// Subject-line wording copied verbatim from the client's prototype
// (occasion-specific greeting phrases), not retyped/retranslated.
function buildSubject(occasionLabel, displayName) {
  if (occasionLabel === 'උපන්දිනය') return `සුබ උපන්දිනයක් වේවා! - ${displayName}`;
  if (occasionLabel === 'සංවත්සරය') return `සුබ සංවත්සරයක් වේවා! - ${displayName}`;
  return `සුබ ${occasionLabel}ක් වේවා! - ${displayName}`;
}

router.post('/:id/send-email', async (req, res, next) => {
  try {
    const result = await pool.query('SELECT * FROM greeting_recipient WHERE id = $1;', [req.params.id]);
    const rec = result.rows[0];
    if (!rec) return res.status(404).json({ error: 'Not found' });

    const displayName = rec.honorific ? `${rec.name} ${rec.honorific}` : rec.name;
    const subject = buildSubject(rec.occasion_label, displayName);
    const html = buildGreetingEmailHtml({ subject, messageText: rec.message_text });
    await sendEmail({ to: rec.email, subject, text: rec.message_text, html });

    const updated = await pool.query(
      `UPDATE greeting_recipient SET last_sent_year = $1, updated_at = now() WHERE id = $2 RETURNING *;`,
      [new Date().getFullYear(), rec.id]
    );
    res.json({ recipient: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
