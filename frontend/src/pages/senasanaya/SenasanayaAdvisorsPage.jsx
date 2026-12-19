import { useEffect, useState } from 'react';
import {
  listMyAdvisors, createAdvisor, updateAdvisor, deleteAdvisor, listMyDeleteRequests, createMyDeleteRequest,
  uploadAdvisorPhoto, deleteAdvisorPhoto,
} from '../../api/senasanaya';
import { SenasanayaMonasteryNav } from '../../components/senasanaya/SenasanayaMonasteryNav';
import { SenasanayaCountdown } from '../../components/senasanaya/SenasanayaCountdown';
import { SenasanayaPhotoUpload } from '../../components/senasanaya/SenasanayaPhotoUpload';
import { getModifyState } from '../../components/senasanaya/senasanayaWindow';
import './SenasanayaAdvisorsPage.css';

// Field list and labels taken verbatim (numbering included) from the
// client's prototype's anushasakaForm (docs/රෝහණ පාර්ශවයේ වනවාස
// සංඝසභාව.html, fields 1-23). monasteryName (field 1) isn't a field
// here — the row's monastery_id already ties it to this tenant.
const TEXT_FIELDS = [
  { field: 'address', label: '2. ලිපිනය' },
  { field: 'advisor_name', label: '3. අනුශාසක ස්වාමීන් වහන්සේගේ නම', required: true },
  { field: 'nic', label: '4. ජාතික හැඳුනුම්පත් අංකය' },
  { field: 'bhikku_id', label: '5. භික්ෂු හැඳුනුම්පත් අංකය' },
  { field: 'landline', label: '6. ස්ථාවර දුරකතන අංකය', type: 'tel' },
  { field: 'mobile', label: '7. ජංගම දුරකතන අංකය', type: 'tel' },
  { field: 'whatsapp', label: '8. වට්ස් ඇප් අංකය', type: 'tel' },
  { field: 'postal_address', label: '9. තැපැල් ලිපිනය' },
  { field: 'email', label: '10. විද්‍යුත් තැපැල් ලිපිනය', type: 'email' },
  { field: 'nikaya', label: '12. නිකාය හා පාර්ශවය' },
  { field: 'ordination_place', label: '13. පැවිදි වූ ස්ථානය' },
  { field: 'samanera_cert_no', label: '14. සාමණේර සහතිකයේ අංකය' },
  { field: 'upasampada_place', label: '15. උපසම්පදා වූ ස්ථානය' },
  { field: 'upasampada_cert_no', label: '16. උපසම්පදා සහතිකයේ අංකය' },
];

const DATE_FIELDS = [
  { field: 'advisor_year', label: '11. අනුශාසකත්වය ලැබූ වර්ෂය' },
  { field: 'ordination_date', label: '13. පැවිදි වූ දිනය' },
  { field: 'upasampada_date', label: '15. උපසම්පදා වූ දිනය' },
];

const NIKAYA_DEFAULT = 'ශ්‍යාමෝපාලි මහා නිකායේ රෝහණ පාර්ශවය';

function NumberedListField({ label, buttonLabel, values, onChange }) {
  function updateAt(i, value) {
    const next = [...values];
    next[i] = value;
    onChange(next);
  }
  function removeAt(i) {
    onChange(values.filter((_, idx) => idx !== i));
  }
  return (
    <div className="senasanaya-advisors__numbered-list">
      <div className="senasanaya-advisors__numbered-list-header">
        <span>{label}</span>
        <button type="button" onClick={() => onChange([...values, ''])}>
          {buttonLabel}
        </button>
      </div>
      {values.map((v, i) => (
        <div key={i} className="senasanaya-advisors__numbered-list-row">
          <input value={v} onChange={(e) => updateAt(i, e.target.value)} />
          <button type="button" onClick={() => removeAt(i)} aria-label="ඉවත් කරන්න">
            &times;
          </button>
        </div>
      ))}
    </div>
  );
}

function SpecialTitlesField({ values, onChange }) {
  function updateAt(i, key, value) {
    const next = values.map((row, idx) => (idx === i ? { ...row, [key]: value } : row));
    onChange(next);
  }
  function removeAt(i) {
    onChange(values.filter((_, idx) => idx !== i));
  }
  return (
    <div className="senasanaya-advisors__numbered-list">
      <div className="senasanaya-advisors__numbered-list-header">
        <span>19. එම තනතුරු මොනවා ද (තනතුර හා ලැබුණ වර්ෂය)</span>
        <button type="button" onClick={() => onChange([...values, { title: '', year: '' }])}>
          + තනතුරක් එක් කරන්න
        </button>
      </div>
      {values.map((row, i) => (
        <div key={i} className="senasanaya-advisors__special-title-row">
          <input
            placeholder="තනතුර"
            value={row.title || ''}
            onChange={(e) => updateAt(i, 'title', e.target.value)}
          />
          <input
            type="date"
            value={row.year || ''}
            onChange={(e) => updateAt(i, 'year', e.target.value)}
          />
          <button type="button" onClick={() => removeAt(i)} aria-label="ඉවත් කරන්න">
            &times;
          </button>
        </div>
      ))}
    </div>
  );
}

function makeFormFromAdvisor(a) {
  const form = {};
  for (const { field } of TEXT_FIELDS) form[field] = a?.[field] ?? '';
  for (const { field } of DATE_FIELDS) form[field] = a?.[field] ? String(a[field]).slice(0, 10) : '';
  form.nikaya = a?.nikaya || NIKAYA_DEFAULT;
  form.edu_qual = a?.edu_qual ?? [''];
  form.has_special_title = a?.has_special_title === true ? 'ඇත' : 'නැත';
  form.special_titles = a?.special_titles?.length ? a.special_titles : [{ title: '', year: '' }];
  form.is_employed = a?.is_employed === true ? 'ඇත' : 'නැත';
  form.workplace = a?.workplace ?? '';
  form.designation = a?.designation ?? '';
  form.services = a?.services ?? [''];
  return form;
}

function AdvisorForm({ existing, onSaved, onEditBlocked, onCancel }) {
  const [form, setForm] = useState(() => makeFormFromAdvisor(existing));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  function updateField(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.advisor_name.trim()) {
      setError('අනුශාසක ස්වාමීන් වහන්සේගේ නම අවශ්‍ය වේ.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        edu_qual: form.edu_qual.filter((v) => v.trim() !== ''),
        services: form.services.filter((v) => v.trim() !== ''),
        special_titles: form.has_special_title === 'ඇත' ? form.special_titles.filter((t) => t.title.trim() !== '') : [],
        has_special_title: form.has_special_title === 'ඇත',
        is_employed: form.is_employed === 'ඇත',
        advisor_year: form.advisor_year || null,
        ordination_date: form.ordination_date || null,
        upasampada_date: form.upasampada_date || null,
      };
      if (existing) {
        await updateAdvisor(existing.id, payload);
      } else {
        await createAdvisor(payload);
      }
      onSaved();
    } catch (err) {
      // Past the self-service window, editing an existing advisor now
      // needs a super-admin-approved unlock (Phase 7) — the save itself
      // is what surfaces this (backend-enforced), so on a 403 here we
      // offer the "request an edit" flow instead of just showing an
      // error the user can't act on.
      if (existing && err.status === 403) {
        onEditBlocked();
        return;
      }
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="senasanaya-advisors__form" onSubmit={handleSubmit}>
      <h2>{existing ? 'අනුශාසක ස්වාමීන් වහන්සේගේ තොරතුරු සංස්කරණය' : 'නව අනුශාසක ස්වාමීන් වහන්සේගේ තොරතුරු'}</h2>

      {TEXT_FIELDS.map(({ field, label, type, required }) => (
        <label key={field}>
          {label}
          <input
            type={type || 'text'}
            required={required}
            value={form[field]}
            onChange={(e) => updateField(field, e.target.value)}
          />
        </label>
      ))}

      {DATE_FIELDS.map(({ field, label }) => (
        <label key={field}>
          {label}
          <input type="date" value={form[field]} onChange={(e) => updateField(field, e.target.value)} />
        </label>
      ))}

      <NumberedListField
        label="17. ලබා ඇති ඉහළ ම අධ්‍යාපන සුදුසුකම"
        buttonLabel="+ සුදුසුකමක් එක් කරන්න"
        values={form.edu_qual}
        onChange={(next) => updateField('edu_qual', next)}
      />

      <label>
        18. නිකායෙන්, පාර්ශවයෙන්, සංඝ සභාවෙන් හෝ වෙනත් ලබා දී ඇති විශේෂ තනතුරු තිබේ ද
        <select value={form.has_special_title} onChange={(e) => updateField('has_special_title', e.target.value)}>
          <option value="නැත">නැත</option>
          <option value="ඇත">ඇත</option>
        </select>
      </label>

      {form.has_special_title === 'ඇත' ? (
        <SpecialTitlesField values={form.special_titles} onChange={(next) => updateField('special_titles', next)} />
      ) : null}

      <label>
        20. ප්‍රධාන අනුශාසක ස්වාමීන් වහන්සේ රාජ්‍ය / පුද්ගලික සේවයේ නිරත වන්නේ ද යන වග
        <select value={form.is_employed} onChange={(e) => updateField('is_employed', e.target.value)}>
          <option value="නැත">නැත</option>
          <option value="ඇත">ඇත</option>
        </select>
      </label>

      {form.is_employed === 'ඇත' ? (
        <>
          <label>
            21. නිරත වන්නේ නම් සේවා ස්ථානයේ නම
            <input value={form.workplace} onChange={(e) => updateField('workplace', e.target.value)} />
          </label>
          <label>
            22. දරන තනතුර
            <input value={form.designation} onChange={(e) => updateField('designation', e.target.value)} />
          </label>
        </>
      ) : null}

      <NumberedListField
        label="23. ප්‍රධාන අනුශාසක ස්වාමීන් වහන්සේ විසින් සිදු කරන විශේෂ ආගමික, සාමාජික, ශාස්ත්‍රීය සේවාවන් පිළිබඳ කෙටි සටහන"
        buttonLabel="+ කරුණක් එක් කරන්න"
        values={form.services}
        onChange={(next) => updateField('services', next)}
      />

      {error ? <p className="senasanaya-advisors__error">{error}</p> : null}

      <div className="senasanaya-advisors__form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'සුරකිමින්...' : 'තොරතුරු සුරකින්න'}
        </button>
        <button type="button" className="senasanaya-advisors__cancel-btn" onClick={onCancel}>
          අවලංගු කරන්න
        </button>
      </div>
    </form>
  );
}

function AdvisorCard({ advisor, isCurrent, requests, onEdit, onDeleted, onRequested, onPhotoChanged }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);

  const { canDelete, canEdit, countdownExpiresAt, editRequestPending, deleteRequestPending } = getModifyState(advisor, requests, 'advisor');

  async function handleDelete() {
    if (!window.confirm(`"${advisor.advisor_name}" හිමියන්ගේ තොරතුරු මැකීම ස්ථිර කරන්න.`)) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteAdvisor(advisor.id);
      onDeleted();
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  }

  // Past the self-service window, the prototype replaces the plain
  // action button with a "request ..." one instead of just blocking it
  // — submits a reason to senasanaya_delete_requests for a super admin
  // to approve or reject. Shared by both the delete button below and
  // the edit form's onEditBlocked (Phase 7 adds the EDIT kind).
  async function submitRequest(kind, promptText) {
    const reason = window.prompt(promptText);
    if (!reason?.trim()) return;
    setError(null);
    try {
      await createMyDeleteRequest({ target_type: 'advisor', target_id: advisor.id, target_label: advisor.advisor_name, reason, request_kind: kind });
      onRequested();
    } catch (err) {
      setError(err.message);
    }
  }

  function handleRequestDelete() {
    return submitRequest('DELETE', 'මැකීමට හේතුව සඳහන් කරන්න (Super Admin වෙත ඉල්ලීමක් යෙවීම සඳහා):');
  }

  function handleRequestEdit() {
    return submitRequest('EDIT', 'සංස්කරණය කිරීමට හේතුව සඳහන් කරන්න (Super Admin වෙත ඉල්ලීමක් යෙවීම සඳහා):');
  }

  return (
    <div className={`senasanaya-advisors__card ${isCurrent ? 'senasanaya-advisors__card--current' : ''}`}>
      <div className="senasanaya-advisors__card-header">
        <SenasanayaPhotoUpload
          photoUrl={advisor.photo_url}
          canEdit={canEdit}
          onUpload={(file) => uploadAdvisorPhoto(advisor.id, file).then(onPhotoChanged)}
          onRemove={() => deleteAdvisorPhoto(advisor.id).then(onPhotoChanged)}
        />
        <div>
          <span className="senasanaya-advisors__badge">
            {isCurrent ? 'දැනට වැඩ සිටින අනුශාසක ස්වාමීන් වහන්සේ' : 'කලින් වැඩ සිටි අනුශාසක හිමි'}
          </span>
          <h3>{advisor.advisor_name}</h3>
          <p className="senasanaya-advisors__card-meta">
            {advisor.mobile ? `දුරකතන: ${advisor.mobile}` : ''}
          </p>
        </div>
        <div className="senasanaya-advisors__card-actions">
          {countdownExpiresAt ? <SenasanayaCountdown expiresAt={countdownExpiresAt} /> : null}
          {canEdit ? (
            <button type="button" onClick={() => onEdit(advisor, handleRequestEdit)}>
              සංස්කරණය
            </button>
          ) : editRequestPending ? (
            <span className="senasanaya-advisors__delete-expired">සංස්කරණ ඉල්ලීමක් යවා ඇත</span>
          ) : (
            <button type="button" className="senasanaya-advisors__request-delete-btn" onClick={handleRequestEdit}>
              සංස්කරණයට ඉල්ලන්න
            </button>
          )}
          {canDelete ? (
            <button type="button" className="senasanaya-advisors__delete-btn" onClick={handleDelete} disabled={deleting}>
              මකන්න
            </button>
          ) : deleteRequestPending ? (
            <span className="senasanaya-advisors__delete-expired">මකීමේ ඉල්ලීමක් යවා ඇත</span>
          ) : (
            <button type="button" className="senasanaya-advisors__request-delete-btn" onClick={handleRequestDelete}>
              මකන්න ඉල්ලීම්
            </button>
          )}
        </div>
      </div>
      {error ? <p className="senasanaya-advisors__error">{error}</p> : null}
    </div>
  );
}

export function SenasanayaAdvisorsPage() {
  const [advisors, setAdvisors] = useState(null);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState(null);
  const [mode, setMode] = useState('list'); // 'list' | 'form'
  const [editing, setEditing] = useState(null);
  // Set only while editing an existing advisor past its own window but
  // still within an approved-edit unlock's window — if that unlock
  // expires mid-edit, the save attempt's 403 falls back to this same
  // "request an edit" prompt the card itself uses.
  const [editBlockedHandler, setEditBlockedHandler] = useState(null);

  function reload() {
    return listMyAdvisors()
      .then((d) => setAdvisors(d.advisors))
      .catch((err) => setError(err.message));
  }

  function reloadRequests() {
    return listMyDeleteRequests()
      .then((d) => setRequests(d.requests))
      .catch(() => {});
  }

  useEffect(() => {
    reload();
    reloadRequests();
  }, []);

  if (error && !advisors) return <p className="senasanaya-advisors__error">{error}</p>;
  if (!advisors) return null;

  function openForm(advisor, onEditBlocked) {
    setEditing(advisor);
    setEditBlockedHandler(() => onEditBlocked || null);
    setMode('form');
  }

  if (mode === 'form' || advisors.length === 0) {
    return (
      <>
        <SenasanayaMonasteryNav />
        <div className="senasanaya-advisors">
          <AdvisorForm
            existing={editing}
            onEditBlocked={async () => {
              if (editBlockedHandler) await editBlockedHandler();
              setMode('list');
              setEditing(null);
              reloadRequests();
            }}
            onCancel={() => {
              setMode('list');
              setEditing(null);
            }}
            onSaved={() => {
              setMode('list');
              setEditing(null);
              reload();
            }}
          />
        </div>
      </>
    );
  }

  const [current, ...past] = advisors;

  return (
    <>
      <SenasanayaMonasteryNav />
      <div className="senasanaya-advisors">
        <div className="senasanaya-advisors__toolbar">
          <h1>අනුශාසක ස්වාමීන් වහන්සේලාගේ තොරතුරු</h1>
          <button type="button" onClick={() => openForm(null, null)}>
            + නව අනුශාසක ස්වාමීන් වහන්සේ
          </button>
        </div>

        <AdvisorCard advisor={current} isCurrent requests={requests} onEdit={openForm} onDeleted={reload} onRequested={reloadRequests} onPhotoChanged={reload} />

        {past.length > 0 ? (
          <div className="senasanaya-advisors__past">
            <h2>කලින් වැඩ සිටි අනුශාසක හිමිවරු</h2>
            {past.map((a) => (
              <AdvisorCard key={a.id} advisor={a} isCurrent={false} requests={requests} onEdit={openForm} onDeleted={reload} onRequested={reloadRequests} onPhotoChanged={reload} />
            ))}
          </div>
        ) : null}
      </div>
    </>
  );
}
