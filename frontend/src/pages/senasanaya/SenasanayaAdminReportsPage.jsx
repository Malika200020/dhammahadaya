import { useEffect, useMemo, useState } from 'react';
import {
  listAllMonasteriesReport,
  listAllAdvisorsReport,
  listAllResidentsReport,
  transferResident,
  promoteResidentToAdvisor,
  updateResidentAdminNote,
} from '../../api/senasanaya';
import { SenasanayaAdminNav } from '../../components/senasanaya/SenasanayaAdminNav';
import {
  RESIDENT_PRINT_STATUS_OPTIONS,
  buildAdvisorsSection,
  buildMonasteryInfoSection,
  buildMonasterySummarySection,
  buildResidentsSection,
  filterAdvisorsForPrint,
  filterResidentsForPrint,
  printSenasanayaArea,
} from '../../components/senasanaya/senasanayaPrintContent';
import './SenasanayaAdminReportsPage.css';

// Phase 4: the prototype's super-admin "master dashboard" tabs
// (sa-tab-senasana / sa-tab-anushasaka / sa-tab-residents), rebuilt as
// read-only aggregate views over every monastery's own data plus the
// prototype's search/filter controls. The deletion-request and
// announcements tabs are Phase 5, not here. Phase 6 replaces the plain
// print button below with SuperAdminPrintPanel — a dedicated,
// dismissible filter panel (category → monastery → sub-filter →
// keyword, with a live match count) matching the client's
// saPrintFilterPanel in docs/Fix_Print_Functionality.html.

// Same status derivation as SenasanayaResidentsPage.jsx's
// getResidentStatus(), duplicated rather than shared — matching this
// codebase's existing pattern of small per-page helpers (e.g.
// NumberedListField is duplicated across the advisor/resident pages too).
const RESIDENT_STATUS_CONFIG = [
  { key: 'normal', label: 'කිසිම ගැටලුවක් නැති (වැඩ සිටින)', badge: 'වැඩ සිටින', className: 'senasanaya-reports__status--normal' },
  { key: 'departed', label: 'තාවකාලිකව / ස්ථිර බැහැරව ඇති නම්', badge: 'බැහැරව ඇත', className: 'senasanaya-reports__status--departed' },
  { key: 'misconduct', label: 'විසම ක්‍රියා හෝ විනය විරෝධී ක්‍රියා', badge: 'විනය විරෝධී / විසම ක්‍රියා', className: 'senasanaya-reports__status--misconduct' },
  { key: 'disrobed', label: 'උපැවිදි ඇති නම්', badge: 'උපැවිදි', className: 'senasanaya-reports__status--disrobed' },
  { key: 'passedAway', label: 'අපවත් වී ඇති නම්', badge: 'අපවත් වී ඇත', className: 'senasanaya-reports__status--passed-away' },
];

function getResidentStatus(r) {
  if (r.is_passed_away) return RESIDENT_STATUS_CONFIG.find((s) => s.key === 'passedAway');
  if (r.is_disrobed) return RESIDENT_STATUS_CONFIG.find((s) => s.key === 'disrobed');
  if (r.has_misconduct) return RESIDENT_STATUS_CONFIG.find((s) => s.key === 'misconduct');
  if (r.dep_type && r.dep_type !== 'නැත') return RESIDENT_STATUS_CONFIG.find((s) => s.key === 'departed');
  return RESIDENT_STATUS_CONFIG.find((s) => s.key === 'normal');
}

// A monastery counts as "filled" once it has saved any of its own info
// fields — mirroring the prototype's filled/empty filter, which checked
// whether a senasana info object existed at all for that tenant.
function isMonasteryFilled(m) {
  return Boolean(m.province || m.district || m.shasanarakshaka || m.founder_monk || m.current_kruthyadhikari || m.land_extent);
}

const TABS = [
  { key: 'monasteries', label: 'සියලු සේනාසන වල විස්තර' },
  { key: 'advisors', label: 'අනුශාසක හිමිවරුන්ගේ තොරතුරු' },
  { key: 'residents', label: 'නේවාසික ස්වාමීන් වහන්සේලාගේ තොරතුරු' },
];

function uniqueSorted(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'si'));
}

const PRINT_CATEGORIES = [
  { value: 'ALL_SUMMARY', label: 'සියලු සේනාසන සාරාංශය' },
  { value: 'MONASTERIES', label: 'ශාඛා සේනාසන තොරතුරු' },
  { value: 'ADVISORS', label: 'අනුශාසක ස්වාමීන් වහන්සේලා' },
  { value: 'RESIDENTS', label: 'නේවාසික ස්වාමීන් වහන්සේලා' },
];

const MONASTERY_SUB_FILTER_OPTIONS = [
  { value: 'ALL', label: 'සියලු තොරතුරු තත්ත්ව' },
  { value: 'HAS_INFO', label: 'මූලික තොරතුරු ඇතුළත් කළ' },
  { value: 'NO_INFO', label: 'මූලික තොරතුරු නොමැති' },
  { value: 'HAS_ADVISOR', label: 'අනුශාසක හිමිනමක් සිටින' },
];

const ADVISOR_SUB_FILTER_OPTIONS = [
  { value: 'ALL', label: 'සියල්ල' },
  { value: 'CURRENT', label: 'වර්තමාන අනුශාසක ස්වාමීන් වහන්සේ පමණක්' },
  { value: 'FORMER', label: 'කලින් වැඩ සිටි අනුශාසක හිමිවරුන් පමණක්' },
];

function SuperAdminPrintPanel({ monasteries, advisors, residents }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState('ALL_SUMMARY');
  const [monasteryFilter, setMonasteryFilter] = useState('');
  const [subFilter, setSubFilter] = useState('ALL');
  const [keyword, setKeyword] = useState('');
  const [error, setError] = useState(null);

  const monasteryNames = useMemo(() => uniqueSorted(monasteries.map((m) => m.name)), [monasteries]);

  const subFilterOptions =
    category === 'MONASTERIES' ? MONASTERY_SUB_FILTER_OPTIONS : category === 'ADVISORS' ? ADVISOR_SUB_FILTER_OPTIONS : category === 'RESIDENTS' ? RESIDENT_PRINT_STATUS_OPTIONS : [{ value: 'ALL', label: 'සියල්ල' }];

  function handleCategoryChange(next) {
    setCategory(next);
    setSubFilter('ALL');
    setError(null);
  }

  const matched = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (category === 'MONASTERIES') {
      return monasteries.filter((m) => {
        if (monasteryFilter && m.name !== monasteryFilter) return false;
        if (subFilter === 'HAS_INFO' && !isMonasteryFilled(m)) return false;
        if (subFilter === 'NO_INFO' && isMonasteryFilled(m)) return false;
        if (subFilter === 'HAS_ADVISOR' && !m.current_advisor) return false;
        if (q && !`${m.name} ${m.province || ''} ${m.district || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });
    }
    if (category === 'ADVISORS') {
      return filterAdvisorsForPrint(advisors, subFilter).filter((a) => {
        if (monasteryFilter && a.monastery_name !== monasteryFilter) return false;
        if (q && !`${a.advisor_name} ${a.monastery_name} ${a.nic || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });
    }
    if (category === 'RESIDENTS') {
      return filterResidentsForPrint(residents, subFilter).filter((r) => {
        if (monasteryFilter && r.monastery_name !== monasteryFilter) return false;
        if (q && !`${r.full_name} ${r.monastery_name} ${r.nic || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });
    }
    return (monasteryFilter ? monasteries.filter((m) => m.name === monasteryFilter) : monasteries).filter((m) => {
      if (!q) return true;
      return `${m.name} ${m.province || ''} ${m.district || ''}`.toLowerCase().includes(q);
    });
  }, [category, monasteryFilter, subFilter, keyword, monasteries, advisors, residents]);

  function handleReset() {
    setCategory('ALL_SUMMARY');
    setMonasteryFilter('');
    setSubFilter('ALL');
    setKeyword('');
    setError(null);
  }

  function handleExecute() {
    if (matched.length === 0) {
      setError('ගැලපෙන වාර්තා නොමැත.');
      return;
    }
    setError(null);
    if (category === 'MONASTERIES') {
      printSenasanayaArea('ශාඛා සේනාසන තොරතුරු', matched.map((m) => buildMonasteryInfoSection(m)).join(''));
    } else if (category === 'ADVISORS') {
      printSenasanayaArea('අනුශාසක ස්වාමීන් වහන්සේලා', buildAdvisorsSection(matched, 'ALL'));
    } else if (category === 'RESIDENTS') {
      printSenasanayaArea('නේවාසික ස්වාමීන් වහන්සේලා', buildResidentsSection(matched, 'ALL'));
    } else {
      printSenasanayaArea('සියලු සේනාසන සාරාංශය', buildMonasterySummarySection(matched, advisors, residents));
    }
  }

  return (
    <div className="senasanaya-reports__print-panel-wrap senasanaya-reports__no-print">
      <button type="button" className="senasanaya-reports__print-toggle-btn" onClick={() => setOpen((o) => !o)}>
        {open ? 'මුද්‍රණ පෙරහන සඟවන්න' : 'මුද්‍රණය'}
      </button>

      {open ? (
        <div className="senasanaya-reports__print-panel">
          <div className="senasanaya-reports__print-panel-header">
            <div>
              <h3>Super Admin මුද්‍රණ පෙරහන (Print Filter)</h3>
              <p>සමස්ත සේනාසන, අනුශාසක හිමිවරුන් හෝ නේවාසික හිමිවරුන් පෙරහන් කර මුද්‍රණය කරන්න</p>
            </div>
            <button type="button" onClick={() => setOpen(false)}>
              සඟවන්න &times;
            </button>
          </div>

          <div className="senasanaya-reports__print-panel-fields">
            <label>
              1. මුද්‍රණය කළ යුතු කොටස
              <select value={category} onChange={(e) => handleCategoryChange(e.target.value)}>
                {PRINT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              2. සේනාසනය (විකල්ප)
              <select value={monasteryFilter} onChange={(e) => setMonasteryFilter(e.target.value)}>
                <option value="">-- සියලුම සේනාසන --</option>
                {monasteryNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              3. තත්ත්වය / පෙරහන
              <select value={subFilter} onChange={(e) => setSubFilter(e.target.value)}>
                {subFilterOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              4. නම / NIC / දිස්ත්‍රික්කය
              <input type="text" placeholder="සෙවුම් පදයක් ඇතුළත් කරන්න..." value={keyword} onChange={(e) => setKeyword(e.target.value)} />
            </label>
          </div>

          {error ? <p className="senasanaya-reports__print-panel-error">{error}</p> : null}

          <div className="senasanaya-reports__print-panel-footer">
            <span>{matched.length} ක් ගැලපේ</span>
            <div className="senasanaya-reports__print-panel-actions">
              <button type="button" onClick={handleReset}>
                පෙරහන් යළි සකසන්න
              </button>
              <button type="button" className="senasanaya-reports__print-panel-execute-btn" onClick={handleExecute}>
                පෙරහන් කළ වාර්තාව මුද්‍රණය කරන්න
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MonasteriesTab({ monasteries }) {
  const [search, setSearch] = useState('');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [daham, setDaham] = useState('all');
  const [status, setStatus] = useState('all');

  const provinces = useMemo(() => uniqueSorted(monasteries.map((m) => m.province)), [monasteries]);
  const districts = useMemo(() => uniqueSorted(monasteries.map((m) => m.district)), [monasteries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monasteries.filter((m) => {
      if (q && !`${m.name} ${m.current_advisor || ''} ${m.buddhist_affairs_reg || ''}`.toLowerCase().includes(q)) return false;
      if (province && m.province !== province) return false;
      if (district && m.district !== district) return false;
      if (daham !== 'all' && (m.has_daham_pasala === true ? 'ඇත' : 'නැත') !== daham) return false;
      const filled = isMonasteryFilled(m);
      if (status === 'filled' && !filled) return false;
      if (status === 'empty' && filled) return false;
      return true;
    });
  }, [monasteries, search, province, district, daham, status]);

  return (
    <div>
      <p className="senasanaya-reports__count">{filtered.length} / {monasteries.length} සේනාසන</p>
      <div className="senasanaya-reports__filters">
        <input
          className="senasanaya-reports__search"
          placeholder="සේනාසනයේ නම, හිමි නම, ලි.ප.අ සොයන්න..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={province} onChange={(e) => setProvince(e.target.value)}>
          <option value="">සියලු පළාත්</option>
          {provinces.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select value={district} onChange={(e) => setDistrict(e.target.value)}>
          <option value="">සියලු දිස්ත්‍රික්ක</option>
          {districts.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select value={daham} onChange={(e) => setDaham(e.target.value)}>
          <option value="all">දහම් පාසල: සියල්ල</option>
          <option value="ඇත">දහම් පාසල: ඇත</option>
          <option value="නැත">දහම් පාසල: නැත</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">තත්ත්වය: සියල්ල</option>
          <option value="filled">තොරතුරු ඇතුළත් කළ</option>
          <option value="empty">තොරතුරු ඇතුළත් නොකළ</option>
        </select>
      </div>

      <div className="senasanaya-reports__list">
        {filtered.map((m) => (
          <div key={m.id} className="senasanaya-reports__card">
            <h3>{m.name}</h3>
            {isMonasteryFilled(m) ? (
              <p className="senasanaya-reports__card-meta">
                පළාත: {m.province || '—'} | දිස්ත්‍රික්කය: {m.district || '—'} | වර්තමාන අනුශාසක හිමි: {m.current_advisor || '—'} | දායක
                පවුල්: {m.dayaka_families ?? '—'} | දහම් පාසල: {m.has_daham_pasala ? 'ඇත' : 'නැත'}
              </p>
            ) : (
              <p className="senasanaya-reports__card-empty">තොරතුරු ඇතුළත් කර නැත</p>
            )}
          </div>
        ))}
        {filtered.length === 0 ? <p className="senasanaya-reports__empty">ගැලපෙන සේනාසන නැත.</p> : null}
      </div>
    </div>
  );
}

function AdvisorsTab({ advisors }) {
  const [search, setSearch] = useState('');
  const [monastery, setMonastery] = useState('');
  const [role, setRole] = useState('all');

  const monasteryNames = useMemo(() => uniqueSorted(advisors.map((a) => a.monastery_name)), [advisors]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return advisors.filter((a) => {
      if (q && !`${a.advisor_name} ${a.monastery_name} ${a.mobile || ''} ${a.nic || ''}`.toLowerCase().includes(q)) return false;
      if (monastery && a.monastery_name !== monastery) return false;
      if (role === 'current' && !a.is_current) return false;
      if (role === 'past' && a.is_current) return false;
      return true;
    });
  }, [advisors, search, monastery, role]);

  return (
    <div>
      <p className="senasanaya-reports__count">{filtered.length} / {advisors.length} අනුශාසක හිමිවරු</p>
      <div className="senasanaya-reports__filters">
        <input
          className="senasanaya-reports__search"
          placeholder="අනුශාසක හිමි නම, සේනාසනය, දුරකතන අංකය හෝ ජා.හැ.අ සොයන්න..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={monastery} onChange={(e) => setMonastery(e.target.value)}>
          <option value="">සියලු සේනාසන</option>
          {monasteryNames.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="all">සියලු අනුශාසක හිමිවරු</option>
          <option value="current">දැනට වැඩ සිටින අනුශාසක හිමිවරු</option>
          <option value="past">කලින් වැඩ සිටි අනුශාසක හිමිවරු</option>
        </select>
      </div>

      <div className="senasanaya-reports__list">
        {filtered.map((a) => (
          <div key={a.id} className="senasanaya-reports__card">
            <div className="senasanaya-reports__card-row">
              {a.photo_url ? (
                <img className="senasanaya-reports__photo" src={a.photo_url} alt="" />
              ) : (
                <div className="senasanaya-reports__photo senasanaya-reports__photo--empty" />
              )}
              <div className="senasanaya-reports__card-info">
                <h3>
                  {a.advisor_name} <span className="senasanaya-reports__badge">{a.is_current ? 'දැනට වැඩ සිටින' : 'කලින් වැඩ සිටි'}</span>
                </h3>
                <p className="senasanaya-reports__card-meta">
                  {a.monastery_name} • දුරකතන: {a.mobile || '—'} | ජා.හැ.අ: {a.nic || '—'} | අනුශාසකත්වය: {a.advisor_year ? String(a.advisor_year).slice(0, 10) : '—'}
                </p>
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 ? <p className="senasanaya-reports__empty">ගැලපෙන අනුශාසක හිමිවරු නැත.</p> : null}
      </div>
    </div>
  );
}

// Phase 8: transfer + promote are super-admin-only, cross-tenant
// actions with no monastery-side equivalent (a branch can never move or
// promote its own residents across tenants) — so they live here on the
// aggregate residents tab, not on the monastery's own residents page.
function ResidentActionsMenu({ resident, monasteries, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function handleTransfer() {
    const otherNames = monasteries.filter((m) => m.name !== resident.monastery_name).map((m) => m.name);
    if (otherNames.length === 0) {
      window.alert('මාරු කළ හැකි වෙනත් සේනාසනයක් නොමැත.');
      return;
    }
    const targetName = window.prompt(`මාරු කළ යුතු නව සේනාසනය තෝරන්න:\n${otherNames.join('\n')}`);
    if (!targetName?.trim()) return;
    const target = monasteries.find((m) => m.name === targetName.trim());
    if (!target) {
      window.alert('එම නමින් සේනාසනයක් හමු නොවීය. නම හරියටම ටයිප් කරන්න.');
      return;
    }
    if (!window.confirm(`"${resident.full_name}" හිමියන් "${resident.monastery_name}" සිට "${target.name}" වෙත මාරු කිරීම තහවුරු කරන්න.`)) return;
    setBusy(true);
    setError(null);
    try {
      await transferResident(resident.id, target.id);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handlePromote() {
    if (!window.confirm(`"${resident.full_name}" හිමියන් "${resident.monastery_name}" සේනාසනයේ වර්තමාන අනුශාසක ලෙස පත් කිරීම තහවුරු කරන්න.`))
      return;
    setBusy(true);
    setError(null);
    try {
      await promoteResidentToAdvisor(resident.id);
      window.alert(`"${resident.full_name}" හිමිවරුන් වර්තමාන අනුශාසක ලෙස පත් කරන ලදී.`);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="senasanaya-reports__resident-actions senasanaya-reports__no-print">
      <button type="button" onClick={handleTransfer} disabled={busy}>
        මාරු කරන්න
      </button>
      <button type="button" onClick={handlePromote} disabled={busy}>
        අනුශාසක ලෙස පත් කරන්න
      </button>
      {error ? <span className="senasanaya-reports__resident-actions-error">{error}</span> : null}
    </div>
  );
}

// Phase 10: a private note a super admin can keep on a resident — never
// sent to, or shown on, any monastery-facing page (senasanaya-monastery.js
// strips admin_note from every response it returns to a branch), so this
// admin-only aggregate page is the only place it's ever read or written.
// senasanaya-reports__no-print keeps it out of a plain browser print of
// this page too, same as the other interactive-only controls here — the
// actual print modal (SuperAdminPrintPanel) builds its own content and
// was never given this field to include.
function ResidentAdminNote({ resident, onChanged }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(resident.admin_note || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  function startEditing() {
    setDraft(resident.admin_note || '');
    setError(null);
    setEditing(true);
  }

  async function handleSave() {
    setBusy(true);
    setError(null);
    try {
      await updateResidentAdminNote(resident.id, draft);
      setEditing(false);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <div className="senasanaya-reports__admin-note senasanaya-reports__no-print">
        <textarea
          className="senasanaya-reports__admin-note-textarea"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Super Admin සටහන (මෙම සේනාසනයට නොපෙනේ)..."
          rows={3}
          autoFocus
        />
        <div className="senasanaya-reports__admin-note-actions">
          <button type="button" onClick={handleSave} disabled={busy}>
            {busy ? 'සුරකිමින්...' : 'සුරකින්න'}
          </button>
          <button type="button" onClick={() => setEditing(false)} disabled={busy}>
            අවලංගු කරන්න
          </button>
        </div>
        {error ? <span className="senasanaya-reports__resident-actions-error">{error}</span> : null}
      </div>
    );
  }

  return (
    <div className="senasanaya-reports__admin-note senasanaya-reports__no-print">
      {resident.admin_note ? (
        <p className="senasanaya-reports__admin-note-text">🔒 {resident.admin_note}</p>
      ) : (
        <p className="senasanaya-reports__admin-note-empty">🔒 Super Admin සටහනක් නැත</p>
      )}
      <button type="button" className="senasanaya-reports__admin-note-edit-btn" onClick={startEditing}>
        සටහන සංස්කරණය
      </button>
    </div>
  );
}

function ResidentsTab({ residents, monasteries, onChanged }) {
  const [search, setSearch] = useState('');
  const [monastery, setMonastery] = useState('');
  const [statusKey, setStatusKey] = useState(null);

  const monasteryNames = useMemo(() => uniqueSorted(residents.map((r) => r.monastery_name)), [residents]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return residents.filter((r) => {
      if (q && !`${r.full_name} ${r.monastery_name} ${r.phone || ''} ${r.nic || ''}`.toLowerCase().includes(q)) return false;
      if (monastery && r.monastery_name !== monastery) return false;
      if (statusKey && getResidentStatus(r).key !== statusKey) return false;
      return true;
    });
  }, [residents, search, monastery, statusKey]);

  return (
    <div className="senasanaya-reports__residents-layout">
      <div className="senasanaya-reports__residents-main">
        <p className="senasanaya-reports__count">{filtered.length} / {residents.length} නේවාසික ස්වාමීන් වහන්සේලා</p>
        <div className="senasanaya-reports__filters">
          <input
            className="senasanaya-reports__search"
            placeholder="ස්වාමීන් වහන්සේගේ නම, සේනාසනය, දුරකතන අංකය හෝ ජාතික හැඳුනුම්පත් අංකයෙන් සොයන්න..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select value={monastery} onChange={(e) => setMonastery(e.target.value)}>
            <option value="">සියලු සේනාසන</option>
            {monasteryNames.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>

        <div className="senasanaya-reports__list">
          {filtered.map((r) => {
            const st = getResidentStatus(r);
            return (
              <div key={r.id} className={`senasanaya-reports__card ${st.className}`}>
                <div className="senasanaya-reports__card-row">
                  {r.photo_url ? (
                    <img className="senasanaya-reports__photo" src={r.photo_url} alt="" />
                  ) : (
                    <div className="senasanaya-reports__photo senasanaya-reports__photo--empty" />
                  )}
                  <div className="senasanaya-reports__card-info">
                    <h3>
                      {r.full_name} <span className="senasanaya-reports__badge">{st.badge}</span>
                    </h3>
                    <p className="senasanaya-reports__card-meta">
                      {r.monastery_name} • දුරකතන: {r.phone || '—'} | ජා.හැ.අ: {r.nic || '—'} | පැමිණි වර්ෂය:{' '}
                      {r.arrival_year ? String(r.arrival_year).slice(0, 10) : '—'}
                    </p>
                  </div>
                  <ResidentActionsMenu resident={r} monasteries={monasteries} onChanged={onChanged} />
                </div>
                <ResidentAdminNote resident={r} onChanged={onChanged} />
              </div>
            );
          })}
          {filtered.length === 0 ? <p className="senasanaya-reports__empty">ගැලපෙන නේවාසික ස්වාමීන් වහන්සේලා නැත.</p> : null}
        </div>
      </div>

      <aside className="senasanaya-reports__legend senasanaya-reports__no-print">
        <h4>වර්ණ සටහන සහ පෙරහන</h4>
        <p>වර්ණය මත ක්ලික් කර වෙනම පෙරහන් (Filter) කරන්න</p>
        <button type="button" className={statusKey === null ? 'senasanaya-reports__legend-btn--active' : ''} onClick={() => setStatusKey(null)}>
          සියල්ල ({residents.length})
        </button>
        {RESIDENT_STATUS_CONFIG.map((s) => (
          <button
            key={s.key}
            type="button"
            className={`${s.className} ${statusKey === s.key ? 'senasanaya-reports__legend-btn--active' : ''}`}
            onClick={() => setStatusKey(s.key)}
          >
            {s.badge} ({residents.filter((r) => getResidentStatus(r).key === s.key).length})
          </button>
        ))}
      </aside>
    </div>
  );
}

export function SenasanayaAdminReportsPage() {
  const [tab, setTab] = useState('monasteries');
  const [monasteries, setMonasteries] = useState(null);
  const [advisors, setAdvisors] = useState(null);
  const [residents, setResidents] = useState(null);
  const [error, setError] = useState(null);

  function reload() {
    return Promise.all([listAllMonasteriesReport(), listAllAdvisorsReport(), listAllResidentsReport()])
      .then(([m, a, r]) => {
        setMonasteries(m.monasteries);
        setAdvisors(a.advisors);
        setResidents(r.residents);
      })
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    reload();
  }, []);

  if (error) return <p className="senasanaya-reports__error">{error}</p>;
  if (!monasteries || !advisors || !residents) return null;

  return (
    <>
      <SenasanayaAdminNav />
      <div className="senasanaya-reports">
        <div className="senasanaya-reports__header senasanaya-reports__no-print">
          <h1>රෝහණ පාර්ශවයේ වනවාස සංඝසභාව — සමස්ත වාර්තා</h1>
          <SuperAdminPrintPanel monasteries={monasteries} advisors={advisors} residents={residents} />
        </div>

        <nav className="senasanaya-reports__tabs senasanaya-reports__no-print">
          {TABS.map((t) => (
            <button key={t.key} type="button" className={tab === t.key ? 'senasanaya-reports__tab--active' : ''} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </nav>

        <h2 className="senasanaya-reports__print-title">{TABS.find((t) => t.key === tab).label}</h2>

        {tab === 'monasteries' ? <MonasteriesTab monasteries={monasteries} /> : null}
        {tab === 'advisors' ? <AdvisorsTab advisors={advisors} /> : null}
        {tab === 'residents' ? <ResidentsTab residents={residents} monasteries={monasteries} onChanged={reload} /> : null}
      </div>
    </>
  );
}
