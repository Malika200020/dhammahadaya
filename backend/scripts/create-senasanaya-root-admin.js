// Seeds the one root super admin for the senasanaya registry (client
// request, 2026-12). The prototype hardcoded a real username/password
// pair directly in client-side JS ('Sudassi Thero' / 'Sudassi@1988') —
// deliberately NOT reused here; that was only ever meant for the
// throwaway browser mockup, not a real credential to carry into
// production. Pass whatever real username/password you want instead.
//
// Usage: node scripts/create-senasanaya-root-admin.js <username> <password>
//
// must_change_password is forced true even for this first run, so
// whoever runs this script still has to set their own password on first
// login rather than trusting this one typed into a shell/CI log.

const bcrypt = require('bcryptjs');
const { pool } = require('../src/db');

async function main() {
  const [, , username, password] = process.argv;
  if (!username || !password) {
    console.error('Usage: node scripts/create-senasanaya-root-admin.js <username> <password>');
    process.exit(1);
  }
  if (password.length < 8) {
    console.error('Password must be at least 8 characters.');
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO senasanaya_admins (username, password_hash, role, must_change_password)
     VALUES ($1, $2, 'root_super_admin', true)
     ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'root_super_admin', must_change_password = true;`,
    [username.trim(), passwordHash]
  );

  console.log(`Senasanaya root super admin ready: ${username}`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
