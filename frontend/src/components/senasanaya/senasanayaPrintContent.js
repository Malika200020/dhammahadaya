// Shared print-content builders for both the monastery print modal
// (SenasanayaPrintModal) and the super-admin print filter panel
// (SenasanayaAdminReportsPage) — Phase 6, replacing the plain
// window.print() from Phase 4 with the client's filtered-report design
// (docs/Fix_Print_Functionality.html's printModal / saPrintFilterPanel).
function esc(value) {
  return String(value ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// Finer-grained than SenasanayaResidentsPage's getResidentStatus() (which
// has a "misconduct" bucket for the colour-coded badge) — the print
// sub-filter only cares about physical presence, matching the
// prototype's own printResidentStatusFilter options exactly. A resident
// flagged with misconduct but still physically present still counts as
// ACTIVE here.
export function getResidentPrintCategory(r) {
  if (r.is_passed_away) return 'PASSED_AWAY';
  if (r.is_disrobed) return 'DISROBED';
  if (r.dep_type === 'ස්ථිර') return 'PERM_DEPARTED';
  if (r.dep_type === 'තාවකාලිකව') return 'TEMP_DEPARTED';
  return 'ACTIVE';
}

export const RESIDENT_PRINT_STATUS_OPTIONS = [
  { value: 'ALL', label: 'සියලුම ස්වාමීන් වහන්සේලා' },
  { value: 'ACTIVE', label: 'දැනට වැඩ සිටින හිමිවරුන් පමණක්' },
  { value: 'TEMP_DEPARTED', label: 'තාවකාලික බැහැරව සිටින හිමිවරුන් පමණක්' },
  { value: 'PERM_DEPARTED', label: 'ස්ථිර බැහැරව සිටින හිමිවරුන් පමණක්' },
  { value: 'DISROBED', label: 'උපැවිදි වූවන් පමණක්' },
  { value: 'PASSED_AWAY', label: 'අපවත් වූ හිමිවරුන් පමණක්' },
];

const RESIDENT_PRINT_CATEGORY_LABELS = {
  ACTIVE: 'වැඩ සිටින',
  TEMP_DEPARTED: 'තාවකාලික බැහැරව',
  PERM_DEPARTED: 'ස්ථිර බැහැරව',
  DISROBED: 'උපැවිදි',
  PASSED_AWAY: 'අපවත් වූ',
};

export function filterResidentsForPrint(residents, statusFilter = 'ALL', singleResidentId = '') {
  if (singleResidentId) return residents.filter((r) => String(r.id) === String(singleResidentId));
  if (statusFilter === 'ALL') return residents;
  return residents.filter((r) => getResidentPrintCategory(r) === statusFilter);
}

export function filterAdvisorsForPrint(advisors, filter = 'ALL') {
  if (filter === 'CURRENT') return advisors.filter((a) => a.is_current);
  if (filter === 'FORMER') return advisors.filter((a) => !a.is_current);
  return advisors;
}

export function buildMonasteryInfoSection(monastery) {
  if (!monastery) return '';
  const rows = [
    ['පළාත', monastery.province],
    ['දිස්ත්‍රික්කය', monastery.district],
    ['ප්‍රාදේශීය ලේකම් කොට්ඨාසය', monastery.divisional_sec],
    ['ග්‍රාම සේවා වසම', monastery.gn_division],
    ['ශාසනාරක්‍ෂක බල මණ්ඩලය', monastery.shasanarakshaka],
    ['ආරම්භක දිනය', monastery.start_date ? String(monastery.start_date).slice(0, 10) : ''],
    ['දායක පවුල් සංඛ්‍යාව', monastery.dayaka_families],
    ['(බෞ.ක.දෙ) ලි.ප.අ', monastery.buddhist_affairs_reg],
    ['දායක සභාව ලි.ප.අ', monastery.dayaka_sabha_reg],
    ['දහම් පාසල', monastery.has_daham_pasala ? `ඇත (${monastery.daham_pasala_name || '—'})` : 'නැත'],
    ['ආරම්භක ස්වාමීන් වහන්සේ', monastery.founder_monk],
    ['වර්තමාන කෘත්‍යාධිකාරී', monastery.current_kruthyadhikari],
    ['වර්තමාන අනුශාසක', monastery.current_advisor],
    ['භූමි ප්‍රමාණය', monastery.land_extent],
  ].filter(([, v]) => v !== null && v !== undefined && v !== '');

  const kv = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  return `
    <div class="senasanaya-print-section">
      <h2>සේනාසනය / විහාරස්ථානය පිළිබඳ තොරතුරු — ${esc(monastery.name)}</h2>
      ${rows.length ? `<dl class="senasanaya-print-kv">${kv}</dl>` : '<p class="senasanaya-print-empty">තොරතුරු ඇතුළත් කර නැත.</p>'}
    </div>
  `;
}

export function buildAdvisorsSection(advisors, filter = 'ALL') {
  const filtered = filterAdvisorsForPrint(advisors, filter);
  const items = filtered
    .map(
      (a) => `
    <div class="senasanaya-print-record">
      <strong>${esc(a.advisor_name)}</strong> (${a.is_current ? 'දැනට වැඩ සිටින' : 'කලින් වැඩ සිටි'})${a.monastery_name ? ` — ${esc(a.monastery_name)}` : ''}
      <div class="senasanaya-print-meta">
        දුරකතන: ${esc(a.mobile || '—')} | ජා.හැ.අ: ${esc(a.nic || '—')} | අනුශාසකත්වය: ${esc(a.advisor_year ? String(a.advisor_year).slice(0, 10) : '—')}
      </div>
    </div>
  `
    )
    .join('');
  return `
    <div class="senasanaya-print-section">
      <h2>අනුශාසක ස්වාමීන් වහන්සේලා</h2>
      ${items || '<p class="senasanaya-print-empty">ගැලපෙන වාර්තා නැත.</p>'}
    </div>
  `;
}

export function buildResidentsSection(residents, statusFilter = 'ALL', singleResidentId = '') {
  const filtered = filterResidentsForPrint(residents, statusFilter, singleResidentId);
  const items = filtered
    .map(
      (r) => `
    <div class="senasanaya-print-record">
      <strong>${esc(r.full_name)}</strong> [${esc(RESIDENT_PRINT_CATEGORY_LABELS[getResidentPrintCategory(r)])}]${r.monastery_name ? ` — ${esc(r.monastery_name)}` : ''}
      <div class="senasanaya-print-meta">
        දුරකතන: ${esc(r.phone || '—')} | ජා.හැ.අ: ${esc(r.nic || '—')} | පැමිණි වර්ෂය: ${esc(r.arrival_year ? String(r.arrival_year).slice(0, 10) : '—')}
      </div>
    </div>
  `
    )
    .join('');
  return `
    <div class="senasanaya-print-section">
      <h2>නේවාසික ස්වාමීන් වහන්සේලා</h2>
      ${items || '<p class="senasanaya-print-empty">ගැලපෙන වාර්තා නැත.</p>'}
    </div>
  `;
}

// Super admin's "ALL_SUMMARY" print category — one line per monastery
// rather than the full detail buildMonasteryInfoSection() prints,
// matching the client's lightweight "සියලු සේනාසන සාරාංශය" option.
export function buildMonasterySummarySection(monasteries, advisors, residents) {
  const items = monasteries
    .map((m) => {
      const advisorCount = advisors.filter((a) => a.monastery_name === m.name).length;
      const residentCount = residents.filter((r) => r.monastery_name === m.name).length;
      return `
    <div class="senasanaya-print-record">
      <strong>${esc(m.name)}</strong>
      <div class="senasanaya-print-meta">
        පළාත: ${esc(m.province || '—')} | දිස්ත්‍රික්කය: ${esc(m.district || '—')} | වර්තමාන අනුශාසක හිමි: ${esc(m.current_advisor || '—')} |
        අනුශාසක හිමිවරු: ${advisorCount} | නේවාසික ස්වාමීන් වහන්සේලා: ${residentCount}
      </div>
    </div>
  `;
    })
    .join('');
  return `
    <div class="senasanaya-print-section">
      <h2>සියලු සේනාසන සාරාංශය</h2>
      ${items || '<p class="senasanaya-print-empty">ගැලපෙන වාර්තා නැත.</p>'}
    </div>
  `;
}

// Appends (or reuses) #senasanaya-print-area, fills it, and triggers the
// browser print dialog. Plain DOM, not React state — this content is
// write-only (the user never reads it as app state, it's rebuilt fresh
// each time and handed straight to the browser's print dialog), so a
// portal/ref dance would add ceremony for no benefit.
export function printSenasanayaArea(title, bodyHtml) {
  let area = document.getElementById('senasanaya-print-area');
  if (!area) {
    area = document.createElement('div');
    area.id = 'senasanaya-print-area';
    document.body.appendChild(area);
  }
  area.innerHTML = `<h1 style="font-size:16pt;margin:0 0 10px;">${esc(title)}</h1>${bodyHtml}`;
  window.print();
}
