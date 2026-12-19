// Creates the app's own tables (admin_users, entries, session) if they
// don't already exist. Unlike import-legacy-data.js / import-pdf-books.js
// — which DROP+CREATE because they're always regenerated from the source
// files — these tables hold real, ongoing data (admin accounts, sessions,
// content admins create), so this is additive/idempotent only. Safe to
// run repeatedly.

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { Client } = require('pg');

async function main() {
  // DATABASE_URL (Neon/hosted Postgres) takes priority; falls back to the
  // discrete PG* vars for local dev — same rule as backend/src/db.js, so
  // this can run unchanged as a deploy-time step against production.
  const client = process.env.DATABASE_URL
    ? new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
    : new Client({
        host: process.env.PGHOST,
        port: Number(process.env.PGPORT),
        user: process.env.PGUSER,
        password: process.env.PGPASSWORD,
        database: process.env.PGDATABASE,
      });
  await client.connect();

  await client.query(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  // Two-role admin model (2026-10): super admins (seeded, email + OTP login,
  // full access) and normal admins (created by a super admin, username +
  // password only, content-management access only). `DEFAULT 'super_admin'`
  // on the new `role` column means every pre-existing admin_users row —
  // i.e. the already-seeded super-admin accounts — keeps working exactly as
  // before with zero manual migration. email is now nullable because normal
  // admins are identified by username instead (enforced at the application
  // layer in routes/admin-auth.js and routes/admin-admin-users.js, not here,
  // since which field is required depends on role).
  await client.query(`ALTER TABLE admin_users ALTER COLUMN email DROP NOT NULL;`);
  await client.query(`ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS username TEXT UNIQUE;`);
  await client.query(`ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'super_admin';`);
  await client.query(`ALTER TABLE admin_users DROP CONSTRAINT IF EXISTS admin_users_role_check;`);
  await client.query(`ALTER TABLE admin_users ADD CONSTRAINT admin_users_role_check CHECK (role IN ('super_admin', 'admin'));`);
  await client.query(`ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;`);

  // Entry shape per build-spec §3: the Article-list pattern, shared by
  // Newsletters/Posts, Ape Budu Hamuduruwo, and Important Articles —
  // distinguished only by `type`.
  await client.query(`
    CREATE TABLE IF NOT EXISTS entries (
      id SERIAL PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('newsletter', 'budu_hamuduruwo', 'important_article')),
      title_si TEXT NOT NULL,
      title_en TEXT,
      excerpt TEXT NOT NULL,
      body TEXT NOT NULL,
      cover_image TEXT,
      published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      "order" INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_entries_type_published_at
      ON entries (type, published_at DESC);
  `);

  // connect-pg-simple's own documented schema for its session store.
  await client.query(`
    CREATE TABLE IF NOT EXISTS "session" (
      "sid" varchar NOT NULL COLLATE "default",
      "sess" json NOT NULL,
      "expire" timestamp(6) NOT NULL
    )
    WITH (OIDS=FALSE);
  `);
  await client.query(`
    ALTER TABLE "session" DROP CONSTRAINT IF EXISTS "session_pkey";
  `);
  await client.query(`
    ALTER TABLE "session" ADD CONSTRAINT "session_pkey" PRIMARY KEY ("sid") NOT DEFERRABLE INITIALLY IMMEDIATE;
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");
  `);

  // video_series: the six Dhamma Sermons series (build-spec §9). Buddha
  // Puja isn't a "series" — it's a single section of `videos`, so
  // videos.series_slug is only ever set for section='dhamma_sermon'.
  await client.query(`
    CREATE TABLE IF NOT EXISTS video_series (
      slug TEXT PRIMARY KEY,
      name_si TEXT NOT NULL,
      name_en TEXT,
      "order" INTEGER NOT NULL DEFAULT 0
    );
  `);
  const DHAMMA_SERMON_SERIES = [
    ['australia-dhamma-sermons', 'Australia Dhamma Sermons', 1],
    ['calgary-dhamma-sermons', 'Calgary Dhamma Sermons', 2],
    ['katina-pinkam-dhamma-sermons', 'Katina Pinkam Dhamma Sermons', 3],
    ['london-dhamma-sermons', 'London Dhamma Sermons', 4],
    ['sadaham-sakmana-dhamma-sermons', 'Sadaham Sakmana Dhamma Sermons', 5],
    ['the-buddhist-tv-dhamma-sermon', 'The Buddhist TV Dhamma Sermon', 6],
  ];
  for (const [slug, nameEn, order] of DHAMMA_SERMON_SERIES) {
    await client.query(
      `INSERT INTO video_series (slug, name_si, name_en, "order") VALUES ($1, $2, $2, $3)
       ON CONFLICT (slug) DO NOTHING;`,
      [slug, nameEn, order]
    );
  }

  // videos: shared by Dhamma Sermons (§9, scoped to a series) and Buddha
  // Puja (§12, its own section with no series — video_type/year are its
  // extra dimensions, speaker is a sermon-only dimension).
  await client.query(`
    CREATE TABLE IF NOT EXISTS videos (
      id SERIAL PRIMARY KEY,
      section TEXT NOT NULL CHECK (section IN ('dhamma_sermon', 'buddha_puja')),
      series_slug TEXT REFERENCES video_series(slug) ON DELETE RESTRICT,
      title_si TEXT NOT NULL,
      title_en TEXT,
      youtube_id TEXT NOT NULL,
      "order" INTEGER NOT NULL DEFAULT 0,
      year INTEGER,
      speaker TEXT,
      video_type TEXT CHECK (video_type IN ('full_moon', 'gilanpasa')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT videos_series_slug_matches_section CHECK (
        (section = 'dhamma_sermon' AND series_slug IS NOT NULL) OR
        (section = 'buddha_puja' AND series_slug IS NULL)
      )
    );
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_videos_section_series_order
      ON videos (section, series_slug, "order");
  `);

  // gallery_images: generic admin-uploaded photo gallery, not specific to
  // Buddha Puja — `gallery` discriminates the section (buddha_puja now;
  // katina, about later per build-spec §11/§14), `gallery_key` scopes
  // within it where needed (e.g. Katina's per-year galleries).
  await client.query(`
    CREATE TABLE IF NOT EXISTS gallery_images (
      id SERIAL PRIMARY KEY,
      gallery TEXT NOT NULL,
      gallery_key TEXT,
      image_url TEXT NOT NULL,
      image_date DATE,
      caption TEXT,
      "order" INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_gallery_images_gallery_key_order
      ON gallery_images (gallery, gallery_key, "order");
  `);

  // sponsorship_booking (build-spec §10). "available" is never stored as a
  // row — it's the absence of an active (pending/booked) row for a date, so
  // there's no need for a background job to pre-populate every future
  // calendar date. `declined` isn't in the spec's status list but is added
  // so admin has a way to release a mistakenly-pending date back to
  // available (otherwise a bad request would permanently lock that date).
  // Double-booking is prevented at the DB level, not just in app code: the
  // partial unique index below lets Postgres itself reject a second
  // pending/booked row for the same date, even under a concurrent race
  // between two submissions — the INSERT either succeeds or throws a unique
  // violation (23505) that the route catches and turns into a 409.
  await client.query(`
    CREATE TABLE IF NOT EXISTS sponsorship_booking (
      id SERIAL PRIMARY KEY,
      date DATE NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'booked', 'declined', 'cancelled')),
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      objective TEXT,
      mailing_address TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      confirmed_at TIMESTAMPTZ,
      cancelled_at TIMESTAMPTZ
    );
  `);
  await client.query(`ALTER TABLE sponsorship_booking ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;`);
  // 14-day-before-the-date sponsor reminder (client request, 2026-12,
  // window changed from an initial 7 days per later client feedback). NULL
  // until sent; set once by the send-reminder route and reset back to NULL
  // on a date change (admin-sponsorship.js's PATCH) so a rescheduled
  // booking gets a fresh reminder for its new date instead of staying
  // permanently "already sent". There's no scheduler sending these on a
  // fixed day (same Render-free-tier constraint as greeting_recipient) — a
  // reminder is due any time its date is within the next 14 days and this
  // is still NULL, caught whenever a super admin next opens the admin
  // panel (see frontend/src/components/admin/AdminLayout.jsx).
  await client.query(`ALTER TABLE sponsorship_booking ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ;`);
  // Per-booking opt-out from the automatic reminder above (client request,
  // 2026-12: "an option to not send for some bookings") — mirrors
  // greeting_recipient.auto_send. Only gates the automatic check; the
  // manual send-reminder button ignores this and always works.
  await client.query(`ALTER TABLE sponsorship_booking ADD COLUMN IF NOT EXISTS auto_remind BOOLEAN NOT NULL DEFAULT true;`);
  // 'cancelled' added for admin-cancel-after-confirm (a booked date the
  // monastery later withdraws) — distinct from 'declined' (a pending
  // request never confirmed in the first place), so admin reporting and the
  // sponsor-facing email wording can tell the two apart. Re-applying the
  // CHECK on every migrate run (drop+recreate, matching the "session" table's
  // pkey pattern above) is what makes adding 'cancelled' here safe to ship
  // against an existing database that already has the narrower constraint.
  await client.query(`ALTER TABLE sponsorship_booking DROP CONSTRAINT IF EXISTS sponsorship_booking_status_check;`);
  await client.query(`
    ALTER TABLE sponsorship_booking ADD CONSTRAINT sponsorship_booking_status_check
      CHECK (status IN ('pending', 'booked', 'declined', 'cancelled'));
  `);
  await client.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sponsorship_booking_active_date
      ON sponsorship_booking (date) WHERE status IN ('pending', 'booked');
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_sponsorship_booking_status_date
      ON sponsorship_booking (status, date);
  `);

  // meditation_application (build-spec §13). The 7-day max stay is enforced
  // in the route (a CHECK using date arithmetic would work too, but the
  // route already has to validate everything else about the submission, so
  // keeping the one time-based rule there avoids splitting validation logic
  // across two places for no real safety gain — unlike the sponsorship
  // double-booking guard, there's no concurrent-write race here to defend
  // against at the DB level).
  await client.query(`
    CREATE TABLE IF NOT EXISTS meditation_application (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      from_date DATE NOT NULL,
      to_date DATE NOT NULL,
      experience TEXT NOT NULL CHECK (experience IN ('yes', 'no')),
      meditation_types TEXT,
      previous_teachers TEXT,
      current_diseases TEXT,
      agreed BOOLEAN NOT NULL CHECK (agreed = true),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  // katina_year (build-spec §11). `organizers` is just a flat list of names
  // (nothing in the spec gives them further structure), so a Postgres array
  // column is enough — no need for a separate organizers table. The photo
  // gallery reuses gallery_images from step 7 via gallery='katina',
  // gallery_key=<year>, exactly the per-year scoping it was built for.
  await client.query(`
    CREATE TABLE IF NOT EXISTS katina_year (
      year INTEGER PRIMARY KEY,
      organizers TEXT[] NOT NULL DEFAULT '{}'
    );
  `);

  // pohoya_calendar (build-spec §16) — `rows` matches the spec's own data
  // model shape (an array of {month_si_en, date, weekday, poya}) so it's
  // stored as JSONB rather than a normalized child table; each year's table
  // is always read/written as a whole, never queried row-by-row.
  await client.query(`
    CREATE TABLE IF NOT EXISTS pohoya_calendar (
      year INTEGER PRIMARY KEY,
      rows JSONB NOT NULL,
      image_url TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  const seedYears = [
    [2025, require('../src/content/pohoyaCalendar2025.json')],
    [2026, require('../src/content/pohoyaCalendar2026.json')],
  ];
  for (const [year, rows] of seedYears) {
    await client.query(
      `INSERT INTO pohoya_calendar (year, rows, image_url) VALUES ($1, $2, NULL)
       ON CONFLICT (year) DO NOTHING;`,
      [year, JSON.stringify(rows)]
    );
  }

  // special_thanks (build-spec §17.2). `donors` is a flat name list, same
  // reasoning as katina_year.organizers — no structure beyond a name is
  // given for any donor. Seeded from the source table's Section/Purpose
  // columns; `donors` seeds empty because the source only lists notable
  // donor names as "repeated across sections" without saying which donor
  // belongs to which specific section — inventing that mapping would
  // misattribute real people's real contributions, so it's left for admin
  // to fill in correctly.
  await client.query(`
    CREATE TABLE IF NOT EXISTS special_thanks (
      id SERIAL PRIMARY KEY,
      section_en TEXT,
      section_si TEXT NOT NULL,
      purpose TEXT,
      donors TEXT[] NOT NULL DEFAULT '{}',
      "order" INTEGER NOT NULL DEFAULT 0
    );
  `);
  const SPECIAL_THANKS_SECTIONS = [
    ['Offering of Dhammahadaya Senasanaya to the Maha Sanga', 'ධම්මහදය සේනාසනය පූජා කිරීම', 'Land/monastery offering'],
    ['Sima Malakaya & Vihara Puja Ceremony', 'සිමා මාලකය සහ විහාරය පූජා කිරීම', 'Sīmā & vihāra ceremony'],
    ['Supply of Drinking Water', 'පානිය ජලය ලබාදීම', 'Drinking water'],
    ['Donation of Vehicle', 'වාහනය පූජා කිරීම', 'Vehicle donation'],
    ['Residential two-storied Kuti with Buddha Kuti', 'බුදු කුටිය සහිත නේවාසික දෙමහල් කුටිය', 'Residential kuti'],
    ['Offering the Statue', 'පිළිම වහන්සේ පූජා කිරීම', 'Buddha statue'],
    [null, 'ආගන්තුක ස්වාමීන් වහන්සේලා සඳහා කුටිය', "Guest monks' kuti"],
  ];
  const existingSpecialThanks = await client.query('SELECT count(*) FROM special_thanks;');
  if (Number(existingSpecialThanks.rows[0].count) === 0) {
    for (let i = 0; i < SPECIAL_THANKS_SECTIONS.length; i++) {
      const [sectionEn, sectionSi, purpose] = SPECIAL_THANKS_SECTIONS[i];
      await client.query(
        `INSERT INTO special_thanks (section_en, section_si, purpose, "order") VALUES ($1, $2, $3, $4);`,
        [sectionEn, sectionSi, purpose, i]
      );
    }
  }

  // static_document (build-spec §17.3/§17.4) — a generic single-record
  // rich-text page, reused for both Honorable Tribute and Siri Sugatha
  // Sasana Bandumathi rather than two near-identical tables. Seeded with
  // only the known structured facts (recipient, honor, date, issuer) as a
  // plain placeholder, NOT a fabricated formal letter/certificate — the
  // source note only summarizes these documents, it doesn't contain their
  // actual verbatim prose, so admin needs to supply the real text.
  await client.query(`
    CREATE TABLE IF NOT EXISTS static_document (
      slug TEXT PRIMARY KEY,
      title_en TEXT NOT NULL,
      title_si TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  const STATIC_DOCUMENTS = [
    [
      'honorable-tribute',
      'Honorable tribute',
      'ගෞරව උපහාරයයි',
      '<p><em>Full tribute text pending — to be supplied by the monastery.</em></p>' +
        '<p>Recipient: Most Venerable Karagoda Uyangoda Maitreya Murthi Maha Nayaka Thero (Amarapura Maha Nikaya)</p>',
    ],
    [
      'siri-sugatha-sasana-bandumathi',
      'Siri Sugatha Sasana Bandumathi',
      'සිරි සුගත ශාසන බන්දුමතී',
      '<p><em>Full certificate text pending — to be supplied by the monastery.</em></p>' +
        '<p>Recipient: Dr. Shiryani Abeysuriya, Rajagiriya</p>' +
        '<p>Honor: Siri Sugatha Sasana Bandumathi</p>' +
        '<p>Date/place: 3 May 2025, Dhammahadaya Senasanaya, Balangoda</p>' +
        '<p>Conferred by: Most Ven. Agalabada Piyasiri Maha Nayaka Thero and Most Ven. Galpatha Sumana Anunayaka Thero</p>',
    ],
  ];
  for (const [slug, titleEn, titleSi, body] of STATIC_DOCUMENTS) {
    await client.query(
      `INSERT INTO static_document (slug, title_en, title_si, body) VALUES ($1, $2, $3, $4)
       ON CONFLICT (slug) DO NOTHING;`,
      [slug, titleEn, titleSi, body]
    );
  }

  // inquiry_message + newsletter_subscriber (build-spec §4.10/§4.11) — the
  // Contact Us page's inquiry form and newsletter signup. These don't exist
  // anywhere yet (the home page they were originally specced on hasn't been
  // built), so they're built fresh here as the first real implementation;
  // the home page will reuse the same components/endpoints later.
  await client.query(`
    CREATE TABLE IF NOT EXISTS inquiry_message (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      message TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await client.query(`
    CREATE TABLE IF NOT EXISTS newsletter_subscriber (
      id SERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  // pdf_books (build-spec §8) — previously owned entirely by
  // scripts/import-pdf-books.js, which DROPped and recreated this table on
  // every run. Moved here so it follows the same idempotent
  // CREATE-TABLE-IF-NOT-EXISTS pattern as every other admin-writable
  // table, and gains a `source` column so the importer can tell untouched
  // legacy CSV rows apart from admin-added/edited ones and refuse to run
  // if any admin rows exist, instead of silently wiping them (see
  // scripts/import-pdf-books.js). New rows default to 'admin' — anything
  // not explicitly tagged as a legacy import is treated as admin-owned.
  await client.query(`
    CREATE TABLE IF NOT EXISTS pdf_books (
      id SERIAL PRIMARY KEY,
      category TEXT,
      section TEXT,
      subsection TEXT,
      title TEXT,
      link_url TEXT,
      link_status TEXT,
      link_prefix TEXT,
      link_book_code TEXT,
      source TEXT NOT NULL DEFAULT 'admin'
    );
  `);
  await client.query(`ALTER TABLE pdf_books ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'admin';`);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_pdf_books_link_ref ON pdf_books (link_prefix, link_book_code);
  `);

  // tripitaka_catalogue (build-spec §6) — previously owned entirely by
  // scripts/import-legacy-data.js, which DROPped and recreated it on every
  // run. Moved here (same reasoning as pdf_books in the admin-security
  // hardening step): now that admin CRUD writes to this table, the
  // importer needs a `source` column to tell untouched legacy rows apart
  // from admin-added/edited ones and refuse to overwrite the latter — see
  // scripts/import-legacy-data.js. New rows default to 'admin'.
  await client.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm;`);
  await client.query(`
    CREATE TABLE IF NOT EXISTS tripitaka_catalogue (
      id SERIAL PRIMARY KEY,
      sutta_name TEXT,
      pitaka TEXT,
      nikaya TEXT,
      vagga TEXT,
      printed_page_no TEXT,
      pdf_page_no TEXT,
      pdf_pali_atthakatha TEXT,
      sinhala_atthakatha TEXT,
      pdf_sinhala_atthakatha TEXT,
      pdf_pali_tika TEXT,
      pali_sinhala_tika TEXT,
      source TEXT NOT NULL DEFAULT 'admin'
    );
  `);
  await client.query(`ALTER TABLE tripitaka_catalogue ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'admin';`);
  for (const col of ['sutta_name', 'nikaya', 'vagga']) {
    await client.query(
      `CREATE INDEX IF NOT EXISTS idx_tripitaka_catalogue_${col}_trgm ON tripitaka_catalogue USING GIN (${col} gin_trgm_ops);`
    );
  }

  // Singleton row (id=1 always, upserted in routes/admin-youtube-live.js) —
  // url IS NULL means "no live link set", which is what the Home page's
  // YouTube Live section checks to decide whether to render at all.
  await client.query(`
    CREATE TABLE IF NOT EXISTS youtube_live_setting (
      id SERIAL PRIMARY KEY,
      url TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  // greeting_recipient (client request, 2026-12: "send wishes" panel,
  // modeled on a client-supplied prototype that was client-side-only —
  // WhatsApp isn't integrated yet so only email sending is implemented
  // here). month/day only (not a full date) because birthdays/anniversaries
  // recur every year and the prototype never actually used the year it
  // stored. last_sent_year prevents re-sending the same person's greeting
  // twice in one year when the admin opens the page more than once on the
  // matching day.
  await client.query(`
    CREATE TABLE IF NOT EXISTS greeting_recipient (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      honorific TEXT,
      occasion_label TEXT NOT NULL DEFAULT 'උපන්දිනය',
      month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
      day INTEGER NOT NULL CHECK (day BETWEEN 1 AND 31),
      email TEXT NOT NULL,
      message_text TEXT NOT NULL,
      auto_send BOOLEAN NOT NULL DEFAULT true,
      last_sent_year INTEGER,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_greeting_recipient_month_day
      ON greeting_recipient (month, day);
  `);

  // Senasanaya registry (client request, 2026-12) — a separate system at
  // /senasanaya/* for the Rohana-side forest-dwelling Sangha council to
  // track its affiliated branch monasteries and their monks. Deliberately
  // its own tables, not admin_users: this is a different user base
  // (monasteries, not site content editors) with its own 3-tier roles
  // (root super admin / super admin / monastery), and conflating the two
  // would make it easy to accidentally leak one system's accounts into the
  // other's login or management UI. Modeled on a client-supplied
  // prototype (docs/රෝහණ පාර්ශවයේ වනවාස සංඝසභාව.html) that stored
  // everything in the browser's localStorage — this replaces that with
  // real shared Postgres storage so every monastery/admin sees the same
  // data regardless of device.
  //
  // Phase 1: accounts (admins + monasteries) and a monastery's own info
  // record. Phase 2 (below): the advisor-monk roster. Resident monk
  // rosters, the super-admin aggregate reports, and the
  // deletion-request/announcement workflow are later phases, deliberately
  // not in this migration yet.
  await client.query(`
    CREATE TABLE IF NOT EXISTS senasanaya_admins (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('root_super_admin', 'super_admin')),
      must_change_password BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  // Field list taken verbatim from the prototype's senasanaForm (its own
  // numbered fields 1-18, plus the "physical resources" land/legal
  // subsection) — current_advisor is deliberately NOT a column here: the
  // prototype shows it as a readonly field computed from the advisor-monks
  // roster (Phase 2's senasanaya_advisor_monks), not something a monastery
  // types in itself. route_notes/important_info/hq_route/deed_types are
  // the prototype's free-form "add a numbered line" repeatable lists —
  // plain TEXT[] (same choice as special_thanks.donors) rather than a
  // child table, since they're just an ordered list of plain strings with
  // no other fields of their own.
  await client.query(`
    CREATE TABLE IF NOT EXISTS senasanaya_monasteries (
      id SERIAL PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      must_change_password BOOLEAN NOT NULL DEFAULT true,
      province TEXT,
      district TEXT,
      divisional_sec TEXT,
      gn_division TEXT,
      shasanarakshaka TEXT,
      start_date DATE,
      dayaka_families INTEGER,
      buddhist_affairs_reg TEXT,
      dayaka_sabha_reg TEXT,
      has_daham_pasala BOOLEAN,
      daham_pasala_name TEXT,
      daham_pasala_reg TEXT,
      founder_monk TEXT,
      current_kruthyadhikari TEXT,
      route_notes TEXT[] NOT NULL DEFAULT '{}',
      important_info TEXT[] NOT NULL DEFAULT '{}',
      hq_route TEXT[] NOT NULL DEFAULT '{}',
      land_extent TEXT,
      deed_types TEXT[] NOT NULL DEFAULT '{}',
      legal_docs BOOLEAN,
      ownership_letters BOOLEAN,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  // Phase 2: a monastery's advisor-monk ("අනුශාසක") roster, taken from the
  // prototype's anushasakaForm (fields 1-23). A monastery can have many
  // rows over time; there is no is_current flag — the row with the latest
  // created_at per monastery IS the current advisor, all earlier ones are
  // history, exactly matching the prototype's unshift-onto-a-list model
  // (a new row becomes current; editing an existing row never changes its
  // created_at, so it keeps its place in that history). special_titles is
  // a repeatable {title, year} pair list, so it needs JSONB rather than
  // the plain TEXT[] used for the other repeatable lists here.
  await client.query(`
    CREATE TABLE IF NOT EXISTS senasanaya_advisor_monks (
      id SERIAL PRIMARY KEY,
      monastery_id INTEGER NOT NULL REFERENCES senasanaya_monasteries(id) ON DELETE CASCADE,
      address TEXT,
      advisor_name TEXT NOT NULL,
      nic TEXT,
      bhikku_id TEXT,
      landline TEXT,
      mobile TEXT,
      whatsapp TEXT,
      postal_address TEXT,
      email TEXT,
      advisor_year DATE,
      nikaya TEXT,
      ordination_date DATE,
      ordination_place TEXT,
      samanera_cert_no TEXT,
      upasampada_date DATE,
      upasampada_place TEXT,
      upasampada_cert_no TEXT,
      edu_qual TEXT[] NOT NULL DEFAULT '{}',
      has_special_title BOOLEAN,
      special_titles JSONB NOT NULL DEFAULT '[]',
      is_employed BOOLEAN,
      workplace TEXT,
      designation TEXT,
      services TEXT[] NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_senasanaya_advisor_monks_monastery
      ON senasanaya_advisor_monks (monastery_id, created_at DESC);
  `);

  // Phase 3: a monastery's resident-monk roster, taken from the
  // prototype's residentForm (fields 1-29). Unlike advisor_monks, there
  // is no current/history relationship here — every row is an
  // independent, permanent monk record that coexists with all the
  // others; the prototype's "current status" (වැඩ සිටින / departed /
  // disrobed / passed away / misconduct) is purely derived from
  // is_disrobed/is_passed_away/has_misconduct/dep_type and is NOT its own
  // column, matching the prototype's getResidentStatusInfo(), which
  // computes it on read rather than storing it. prev_residences is a
  // repeatable group of several fields per entry, so it needs JSONB
  // (like advisor_monks.special_titles); every other repeatable field
  // here is a plain list of strings, so TEXT[].
  await client.query(`
    CREATE TABLE IF NOT EXISTS senasanaya_resident_monks (
      id SERIAL PRIMARY KEY,
      monastery_id INTEGER NOT NULL REFERENCES senasanaya_monasteries(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      samanera_name TEXT,
      lay_name TEXT,
      birth_place TEXT,
      dob DATE,
      nic TEXT,
      bhikku_id TEXT,
      father_name TEXT,
      mother_name TEXT,
      ordination_date DATE,
      ordination_place TEXT,
      is_ordination_affiliated BOOLEAN NOT NULL DEFAULT true,
      ordination_teacher TEXT,
      samanera_cert_no TEXT,
      upasampada_date DATE,
      upasampada_place TEXT,
      karmacharya_monks TEXT[] NOT NULL DEFAULT '{}',
      upadhyaya_monk TEXT,
      upasampada_cert_no TEXT,
      arrival_year DATE,
      phone TEXT,
      prev_residences JSONB NOT NULL DEFAULT '[]',
      education TEXT[] NOT NULL DEFAULT '{}',
      dep_type TEXT NOT NULL DEFAULT 'නැත' CHECK (dep_type IN ('නැත', 'තාවකාලිකව', 'ස්ථිර')),
      dep_date DATE,
      dep_monastery TEXT,
      dep_permission BOOLEAN,
      dep_approved_by TEXT,
      dep_cert BOOLEAN,
      dep_no_cert_reason TEXT,
      dep_reason TEXT[] NOT NULL DEFAULT '{}',
      dep_extra TEXT[] NOT NULL DEFAULT '{}',
      has_returned BOOLEAN NOT NULL DEFAULT false,
      return_date DATE,
      return_prev_monastery TEXT,
      return_approved_by TEXT,
      is_disrobed BOOLEAN NOT NULL DEFAULT false,
      dis_date DATE,
      dis_cert_info TEXT,
      dis_sangha_cert BOOLEAN,
      dis_no_cert_reason TEXT,
      dis_reason TEXT[] NOT NULL DEFAULT '{}',
      dis_extra TEXT[] NOT NULL DEFAULT '{}',
      is_passed_away BOOLEAN NOT NULL DEFAULT false,
      pass_date DATE,
      pass_current_monastery TEXT,
      pass_prev_monastery TEXT,
      pass_reason TEXT[] NOT NULL DEFAULT '{}',
      pass_death_cert TEXT[] NOT NULL DEFAULT '{}',
      pass_extra TEXT[] NOT NULL DEFAULT '{}',
      has_misconduct BOOLEAN NOT NULL DEFAULT false,
      misconduct_details TEXT[] NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_senasanaya_resident_monks_monastery
      ON senasanaya_resident_monks (monastery_id, created_at DESC);
  `);

  // Phase 5a: council-wide announcements. Public read (shown on the
  // senasanaya login page before anyone signs in, and again on a
  // monastery's dashboard after), write/edit/delete by any admin — the
  // prototype doesn't gate this to root the way it gates admin
  // management. created_by is a plain username snapshot, not a FK: an
  // announcement should keep saying who posted it even if that admin
  // account is later deleted.
  await client.query(`
    CREATE TABLE IF NOT EXISTS senasanaya_announcements (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_urgent BOOLEAN NOT NULL DEFAULT false,
      created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  // Phase 5b: deletion requests. A monastery's self-delete window on an
  // advisor/resident row (SELF_DELETE_WINDOW_MS in senasanaya-monastery.js)
  // or on its own info (same window, measured from senasanaya_monasteries
  // .updated_at) has a 403 past 24h; this table is where that 403 turns
  // into a request a super admin reviews instead. target_id is NULL for
  // target_type = 'monastery_info' (there's no separate row for a
  // monastery's own info — it's just columns on senasanaya_monasteries
  // itself), set for 'advisor'/'resident'. The partial-looking unique
  // index (via COALESCE) stops a monastery from queuing two pending
  // requests for the exact same target, matching the prototype's
  // hasPendingDeleteRequest() check — enforced here at the DB level
  // instead of only in application code.
  await client.query(`
    CREATE TABLE IF NOT EXISTS senasanaya_delete_requests (
      id SERIAL PRIMARY KEY,
      monastery_id INTEGER NOT NULL REFERENCES senasanaya_monasteries(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL CHECK (target_type IN ('monastery_info', 'advisor', 'resident')),
      target_id INTEGER,
      target_label TEXT NOT NULL,
      reason TEXT NOT NULL,
      requested_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  // Phase 7: edit requests alongside delete requests, and a kept
  // history instead of deleting the row once resolved (the client's
  // design shows every request — pending, approved and rejected — with
  // a status badge, not just a pending queue). request_kind is new
  // rather than a second table: both kinds share the exact same
  // monastery/target/reason/approve-or-reject shape, only what
  // "approve" does differs (DELETE removes the record; EDIT grants a
  // fresh self-service window on it instead — see
  // senasanaya-monastery.js's canModifyAdvisor/canModifyResident).
  await client.query(`ALTER TABLE senasanaya_delete_requests ADD COLUMN IF NOT EXISTS request_kind TEXT NOT NULL DEFAULT 'DELETE';`);
  await client.query(`ALTER TABLE senasanaya_delete_requests DROP CONSTRAINT IF EXISTS senasanaya_delete_requests_request_kind_check;`);
  await client.query(`ALTER TABLE senasanaya_delete_requests ADD CONSTRAINT senasanaya_delete_requests_request_kind_check CHECK (request_kind IN ('DELETE', 'EDIT'));`);
  await client.query(`ALTER TABLE senasanaya_delete_requests ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'PENDING';`);
  await client.query(`ALTER TABLE senasanaya_delete_requests DROP CONSTRAINT IF EXISTS senasanaya_delete_requests_status_check;`);
  await client.query(`ALTER TABLE senasanaya_delete_requests ADD CONSTRAINT senasanaya_delete_requests_status_check CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'));`);
  await client.query(`ALTER TABLE senasanaya_delete_requests ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;`);

  // Replaces the old unconditional unique index: a monastery can still
  // only have ONE pending request per (target, kind) at a time, but a
  // past, already-resolved request for that same target must not block
  // a new one (and an EDIT request and a DELETE request on the same
  // target are tracked independently, so both need to be able to be
  // pending at once).
  await client.query(`DROP INDEX IF EXISTS idx_senasanaya_delete_requests_unique_pending;`);
  await client.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_senasanaya_delete_requests_unique_pending
      ON senasanaya_delete_requests (monastery_id, target_type, COALESCE(target_id, -1), request_kind)
      WHERE status = 'PENDING';
  `);

  // Phase 9: an optional photo for an advisor/resident monk, stored on
  // Cloudinary via backend/src/storage (STORAGE_DRIVER=cloudinary). Both
  // the delivered URL and the Cloudinary public_id are kept — the id is
  // what storage.deleteFile() needs to remove the old asset when a photo
  // is replaced or the record is deleted, mirroring how article cover
  // images are stored elsewhere in this app.
  await client.query(`ALTER TABLE senasanaya_advisor_monks ADD COLUMN IF NOT EXISTS photo_url TEXT;`);
  await client.query(`ALTER TABLE senasanaya_advisor_monks ADD COLUMN IF NOT EXISTS photo_key TEXT;`);
  await client.query(`ALTER TABLE senasanaya_resident_monks ADD COLUMN IF NOT EXISTS photo_url TEXT;`);
  await client.query(`ALTER TABLE senasanaya_resident_monks ADD COLUMN IF NOT EXISTS photo_key TEXT;`);

  // Phase 10: a private note on a resident, visible/editable only to a
  // super admin — never returned by any senasanaya-monastery.js route
  // (see the explicit strip there), so the branch itself can never read
  // or guess at its existence. Deliberately resident-only, matching the
  // client's request; advisors don't get one.
  await client.query(`ALTER TABLE senasanaya_resident_monks ADD COLUMN IF NOT EXISTS admin_note TEXT;`);

  // Phase 11: a third, lower admin tier — 'directory_admin' ("Authorized
  // Admin" per the client) can only manage the monastery directory
  // itself (create/view/rename/reset-password/delete a monastery); every
  // other admin route (reports, requests, announcements, the private
  // resident note, admin management) stays blocked to it, enforced in
  // senasanaya-admin.js's blockDirectoryAdmin. Widens the existing CHECK
  // rather than a new table, same reasoning as every other admin role
  // here being a plain column, not a separate roles table.
  await client.query(`ALTER TABLE senasanaya_admins DROP CONSTRAINT IF EXISTS senasanaya_admins_role_check;`);
  await client.query(`ALTER TABLE senasanaya_admins ADD CONSTRAINT senasanaya_admins_role_check CHECK (role IN ('root_super_admin', 'super_admin', 'directory_admin'));`);

  // Phase 12: an append-only audit log of every mutating action across
  // the whole registry (logins, creates/edits/deletes, photo changes,
  // transfers, promotions, request approvals/rejections, announcements)
  // — written by backend/src/senasanayaAudit.js's logAudit(), read only
  // by GET /api/senasanaya/admin/audit-log, which senasanaya-admin.js
  // gates to root_super_admin alone (matching the prototype's
  // isSudassiMaster()-only visibility). Unlike the prototype's
  // addAuditLog() — which kept only the last 150 entries in
  // localStorage — nothing here is pruned: a real Postgres table has no
  // reason to throw old entries away, and an audit trail is more useful
  // complete than capped.
  await client.query(`
    CREATE TABLE IF NOT EXISTS senasanaya_audit_log (
      id SERIAL PRIMARY KEY,
      actor_type TEXT NOT NULL CHECK (actor_type IN ('admin', 'monastery', 'unknown')),
      actor_label TEXT NOT NULL,
      action TEXT NOT NULL,
      details JSONB NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_senasanaya_audit_log_created_at
      ON senasanaya_audit_log (created_at DESC);
  `);

  console.log('Schema is up to date: admin_users, entries, session, video_series, videos, gallery_images, sponsorship_booking, meditation_application, katina_year, pohoya_calendar, special_thanks, static_document, inquiry_message, newsletter_subscriber, pdf_books, tripitaka_catalogue, youtube_live_setting, greeting_recipient, senasanaya_admins, senasanaya_monasteries, senasanaya_advisor_monks, senasanaya_resident_monks, senasanaya_announcements, senasanaya_delete_requests, senasanaya_audit_log.');
  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
