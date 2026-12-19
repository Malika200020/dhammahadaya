import { useEffect, useState } from 'react';
import {
  getMyMonastery,
  updateMyMonastery,
  clearMyMonasteryInfo,
  listMyDeleteRequests,
  createMyDeleteRequest,
} from '../../api/senasanaya';
import { SenasanayaMonasteryNav } from '../../components/senasanaya/SenasanayaMonasteryNav';
import { SenasanayaAnnouncementsBanner } from '../../components/senasanaya/SenasanayaAnnouncementsBanner';
import './SenasanayaMonasteryInfoPage.css';

// Field list and labels taken verbatim (numbering included) from the
// client's prototype's senasanaForm (docs/රෝහණ පාර්ශවයේ වනවාස
// සංඝසභාව.html) — current_advisor is NOT here because the prototype
// shows it as a readonly value computed from the advisor-monks roster
// (Phase 2), not something typed in on this form.
const YES_NO_FIELDS = [
  { field: 'has_daham_pasala', label: '11. සේනාසනයේ දහම් පාසලක් පවත්වා ගෙන යනු ලබන්නේ ද' },
  { field: 'legal_docs', label: '03. නීත්‍යනුකූල ලියකියවිලි' },
  { field: 'ownership_letters', label: '04. අයිතිය තහවුරු කිරීමේ ලිපි' },
];

const TEXT_FIELDS = [
  { field: 'province', label: '2. පළාත' },
  { field: 'district', label: '3. දිස්ත්‍රික්කය' },
  { field: 'divisional_sec', label: '4. ප්‍රාදේශීය ලේකම් කොට්ඨාසය' },
  { field: 'gn_division', label: '5. ග්‍රාම සේවා වසම' },
  { field: 'shasanarakshaka', label: '6. ශාසනාරක්‍ෂක බල මණ්ඩලය' },
  { field: 'founder_monk', label: '14. ආරම්භක ස්වාමීන් වහන්සේගේ නම' },
  { field: 'current_kruthyadhikari', label: '16. වර්තමාන කෘත්‍යාධිකාරී හිමියන්ගේ නම' },
  { field: 'buddhist_affairs_reg', label: '9. සේනාසනයේ (බෞ.ක.දෙ) ලි.ප.අ' },
  { field: 'dayaka_sabha_reg', label: '10. සේනාසනයේ දායක සභාව ලි.ප.අ' },
  { field: 'daham_pasala_name', label: '12. දහම් පාසලේ නම' },
  { field: 'daham_pasala_reg', label: '13. දහම් පාසල් ලි.ප.අ' },
  { field: 'land_extent', label: '01. සේනාසනය සතු භූමි ප්‍රමාණය (ආසන්න වශයෙන්)' },
];

const NUMBERED_LIST_FIELDS = [
  { field: 'route_notes', label: '17. ගමන් මාර්ග සටහන' },
  { field: 'important_info', label: '18. සේනාසනය සම්බන්ධ වැදගත් තොරතුරු' },
  { field: 'hq_route', label: 'සංඝ මූලස්ථානයේ සිට විහාරස්ථානයට පැමිණිය හැකි ආසන්නතම ගමන් මාර්ගය' },
  { field: 'deed_types', label: '02. භූමි ප්‍රමාණයට අයත් ඔප්පු වර්ගය' },
];

function NumberedListField({ label, values, onChange }) {
  function updateAt(i, value) {
    const next = [...values];
    next[i] = value;
    onChange(next);
  }
  function removeAt(i) {
    onChange(values.filter((_, idx) => idx !== i));
  }
  return (
    <div className="senasanaya-info__numbered-list">
      <div className="senasanaya-info__numbered-list-header">
        <span>{label}</span>
        <button type="button" onClick={() => onChange([...values, ''])}>
          + කරුණක් එක් කරන්න
        </button>
      </div>
      {values.map((v, i) => (
        <div key={i} className="senasanaya-info__numbered-list-row">
          <input value={v} onChange={(e) => updateAt(i, e.target.value)} />
          <button type="button" onClick={() => removeAt(i)} aria-label="ඉවත් කරන්න">
            &times;
          </button>
        </div>
      ))}
    </div>
  );
}

function makeFormFromMonastery(m) {
  const form = {};
  for (const { field } of TEXT_FIELDS) form[field] = m[field] ?? '';
  for (const { field } of YES_NO_FIELDS) form[field] = m[field] === true ? 'ඇත' : m[field] === false ? 'නැත' : '';
  for (const { field } of NUMBERED_LIST_FIELDS) form[field] = m[field] ?? [];
  form.start_date = m.start_date ? String(m.start_date).slice(0, 10) : '';
  form.dayaka_families = m.dayaka_families ?? '';
  return form;
}

export function SenasanayaMonasteryInfoPage() {
  const [name, setName] = useState('');
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [infoRequestPending, setInfoRequestPending] = useState(false);

  function reloadDeleteRequests() {
    // Resolved requests are now kept (Phase 7), not deleted, so this
    // must filter to PENDING — otherwise a request that was already
    // approved or rejected would show "ඉල්ලීමක් යවා ඇත" forever.
    listMyDeleteRequests()
      .then((d) => setInfoRequestPending(d.requests.some((r) => r.target_type === 'monastery_info' && r.status === 'PENDING')))
      .catch(() => {});
  }

  useEffect(() => {
    getMyMonastery()
      .then((d) => {
        setName(d.monastery.name);
        setForm(makeFormFromMonastery(d.monastery));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
    reloadDeleteRequests();
  }, []);

  async function handleClearInfo() {
    if (!window.confirm('මෙම සේනාසනයේ සුරැකි තොරතුරු මැකීම ස්ථිර කරන්න.')) return;
    setClearing(true);
    setError(null);
    try {
      const result = await clearMyMonasteryInfo();
      setForm(makeFormFromMonastery(result.monastery));
      setSuccess(false);
    } catch (err) {
      if (err.status === 403) {
        const reason = window.prompt('පැය 12 ඉක්මවා ඇති බැවින් සෘජුවම මකිය නොහැක. මැකීමට හේතුව සඳහන් කරන්න (Super Admin වෙත ඉල්ලීමක් යෙවීම සඳහා):');
        if (!reason?.trim()) {
          setClearing(false);
          return;
        }
        try {
          await createMyDeleteRequest({ target_type: 'monastery_info', target_label: name, reason, request_kind: 'DELETE' });
          window.alert('දත්ත මැකීමේ ඉල්ලීම Super Admin වෙත සාර්ථකව යොමු කරන ලදී.');
          reloadDeleteRequests();
        } catch (err2) {
          setError(err2.message);
        }
      } else {
        setError(err.message);
      }
    } finally {
      setClearing(false);
    }
  }

  function updateField(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    setSuccess(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      const payload = { ...form };
      for (const { field } of YES_NO_FIELDS) {
        payload[field] = payload[field] === 'ඇත' ? true : payload[field] === 'නැත' ? false : null;
      }
      payload.dayaka_families = payload.dayaka_families === '' ? null : Number(payload.dayaka_families);
      payload.start_date = payload.start_date || null;
      const result = await updateMyMonastery(payload);
      setForm(makeFormFromMonastery(result.monastery));
      setSuccess(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return null;
  if (error && !form) return <p className="senasanaya-info__error">{error}</p>;

  return (
    <>
      <SenasanayaMonasteryNav />
      <SenasanayaAnnouncementsBanner />
      <div className="senasanaya-info">
        <h1>{name}</h1>
      <form className="senasanaya-info__form" onSubmit={handleSubmit}>
        {TEXT_FIELDS.map(({ field, label }) => (
          <label key={field}>
            {label}
            <input value={form[field]} onChange={(e) => updateField(field, e.target.value)} />
          </label>
        ))}

        <label>
          7. සේනාසනය ආරම්භක දිනය
          <input type="date" value={form.start_date} onChange={(e) => updateField('start_date', e.target.value)} />
        </label>

        <label>
          8. සේනාසනයට අයත් දායක පවුල් සංඛ්‍යාව
          <input type="number" min="0" value={form.dayaka_families} onChange={(e) => updateField('dayaka_families', e.target.value)} />
        </label>

        {YES_NO_FIELDS.map(({ field, label }) => (
          <label key={field}>
            {label}
            <select value={form[field]} onChange={(e) => updateField(field, e.target.value)}>
              <option value="">-- තෝරන්න --</option>
              <option value="ඇත">ඇත</option>
              <option value="නැත">නැත</option>
            </select>
          </label>
        ))}

        {NUMBERED_LIST_FIELDS.map(({ field, label }) => (
          <NumberedListField key={field} label={label} values={form[field]} onChange={(next) => updateField(field, next)} />
        ))}

        {error ? <p className="senasanaya-info__error">{error}</p> : null}
        {success ? <p className="senasanaya-info__success">තොරතුරු සුරකින ලදී.</p> : null}
        <div className="senasanaya-info__form-actions">
          <button type="submit" disabled={saving}>
            {saving ? 'සුරකිමින්...' : 'තොරතුරු සුරකින්න'}
          </button>
          {infoRequestPending ? (
            <span className="senasanaya-info__request-pending">මැකීමට ඉල්ලීමක් යවා ඇත</span>
          ) : (
            <button type="button" className="senasanaya-info__clear-btn" onClick={handleClearInfo} disabled={clearing}>
              තොරතුරු මකන්න
            </button>
          )}
        </div>
      </form>
      </div>
    </>
  );
}
