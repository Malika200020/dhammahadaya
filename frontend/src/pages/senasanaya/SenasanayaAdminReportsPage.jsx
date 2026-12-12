import { useEffect, useMemo, useState } from 'react';
import { listAllMonasteriesReport, listAllAdvisorsReport, listAllResidentsReport } from '../../api/senasanaya';
import { SenasanayaAdminNav } from '../../components/senasanaya/SenasanayaAdminNav';
import './SenasanayaAdminReportsPage.css';

// Phase 4: the prototype's super-admin "master dashboard" tabs
// (sa-tab-senasana / sa-tab-anushasaka / sa-tab-residents), rebuilt as
// read-only aggregate views over every monastery's own data plus the
// prototype's search/filter controls and a print button. The
// deletion-request and announcements tabs are Phase 5, not here.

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
            <h3>
              {a.advisor_name} <span className="senasanaya-reports__badge">{a.is_current ? 'දැනට වැඩ සිටින' : 'කලින් වැඩ සිටි'}</span>
            </h3>
            <p className="senasanaya-reports__card-meta">
              {a.monastery_name} • දුරකතන: {a.mobile || '—'} | ජා.හැ.අ: {a.nic || '—'} | අනුශාසකත්වය: {a.advisor_year ? String(a.advisor_year).slice(0, 10) : '—'}
            </p>
          </div>
        ))}
        {filtered.length === 0 ? <p className="senasanaya-reports__empty">ගැලපෙන අනුශාසක හිමිවරු නැත.</p> : null}
      </div>
    </div>
  );
}

function ResidentsTab({ residents }) {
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
                <h3>
                  {r.full_name} <span className="senasanaya-reports__badge">{st.badge}</span>
                </h3>
                <p className="senasanaya-reports__card-meta">
                  {r.monastery_name} • දුරකතන: {r.phone || '—'} | ජා.හැ.අ: {r.nic || '—'} | පැමිණි වර්ෂය:{' '}
                  {r.arrival_year ? String(r.arrival_year).slice(0, 10) : '—'}
                </p>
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

  useEffect(() => {
    Promise.all([listAllMonasteriesReport(), listAllAdvisorsReport(), listAllResidentsReport()])
      .then(([m, a, r]) => {
        setMonasteries(m.monasteries);
        setAdvisors(a.advisors);
        setResidents(r.residents);
      })
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="senasanaya-reports__error">{error}</p>;
  if (!monasteries || !advisors || !residents) return null;

  return (
    <>
      <SenasanayaAdminNav />
      <div className="senasanaya-reports">
        <div className="senasanaya-reports__header senasanaya-reports__no-print">
          <h1>රෝහණ පාර්ශවයේ වනවාස සංඝසභාව — සමස්ත වාර්තා</h1>
          <button type="button" onClick={() => window.print()}>
            මුද්‍රණය
          </button>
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
        {tab === 'residents' ? <ResidentsTab residents={residents} /> : null}
      </div>
    </>
  );
}
