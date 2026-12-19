import { useEffect, useMemo, useState } from 'react';
import {
  listMyResidents, createResident, updateResident, deleteResident, listMyDeleteRequests, createMyDeleteRequest,
  uploadResidentPhoto, deleteResidentPhoto,
} from '../../api/senasanaya';
import { SenasanayaMonasteryNav } from '../../components/senasanaya/SenasanayaMonasteryNav';
import { SenasanayaCountdown } from '../../components/senasanaya/SenasanayaCountdown';
import { SenasanayaPhotoUpload } from '../../components/senasanaya/SenasanayaPhotoUpload';
import { getModifyState } from '../../components/senasanaya/senasanayaWindow';
import './SenasanayaResidentsPage.css';

// Field list, labels and lifecycle logic taken from the client's
// prototype's residentForm (docs/රෝහණ පාර්ශවයේ වනවාස සංඝසභාව.html,
// fields 1-29) and its getResidentStatusInfo(). Unlike advisor monks,
// every resident row is an independent, permanent record — there is no
// current/history relationship, so the list is just newest-first.
const RESIDENT_STATUS_CONFIG = [
  { key: 'normal', label: 'කිසිම ගැටලුවක් නැති (වැඩ සිටින)', badge: 'වැඩ සිටින', className: 'senasanaya-residents__status--normal' },
  { key: 'departed', label: 'තාවකාලිකව / ස්ථිර බැහැරව ඇති නම්', badge: 'බැහැරව ඇත', className: 'senasanaya-residents__status--departed' },
  { key: 'misconduct', label: 'විසම ක්‍රියා හෝ විනය විරෝධී ක්‍රියා', badge: 'විනය විරෝධී / විසම ක්‍රියා', className: 'senasanaya-residents__status--misconduct' },
  { key: 'disrobed', label: 'උපැවිදි ඇති නම්', badge: 'උපැවිදි', className: 'senasanaya-residents__status--disrobed' },
  { key: 'passedAway', label: 'අපවත් වී ඇති නම්', badge: 'අපවත් වී ඇත', className: 'senasanaya-residents__status--passed-away' },
];

function getResidentStatus(r) {
  if (r.is_passed_away) return RESIDENT_STATUS_CONFIG.find((s) => s.key === 'passedAway');
  if (r.is_disrobed) return RESIDENT_STATUS_CONFIG.find((s) => s.key === 'disrobed');
  if (r.has_misconduct) return RESIDENT_STATUS_CONFIG.find((s) => s.key === 'misconduct');
  if (r.dep_type && r.dep_type !== 'නැත') return RESIDENT_STATUS_CONFIG.find((s) => s.key === 'departed');
  return RESIDENT_STATUS_CONFIG.find((s) => s.key === 'normal');
}


const TEXT_FIELDS = [
  { field: 'full_name', label: '1. ස්වාමීන් වහන්සේගේ සම්පූර්ණ නම', required: true },
  { field: 'samanera_name', label: '3. සාමණේර නම' },
  { field: 'lay_name', label: '4. ගිහි සම්පූර්ණ නම' },
  { field: 'birth_place', label: '5. උපන් ස්ථානය (දිස්ත්‍රික්කය, කොට්ඨාසය, ගම)' },
  { field: 'nic', label: '7. ජාතික හැඳුනුම්පත් අංකය' },
  { field: 'bhikku_id', label: '8. භික්ෂු හැඳුනුම්පත් අංකය' },
  { field: 'father_name', label: '9. පියාගේ නම' },
  { field: 'mother_name', label: '10. මවගේ නම' },
  { field: 'ordination_place', label: '12. පැවිදි කළ ස්ථානය' },
  { field: 'ordination_teacher', label: '14. පැවිදි කළ ආචාර්ය ස්වාමීන් වහන්සේගේ නම' },
  { field: 'samanera_cert_no', label: '15. සාමණේර සහතිකයේ අංකය' },
  { field: 'upasampada_place', label: '17. උපසම්පදා ස්ථානය' },
  { field: 'upadhyaya_monk', label: '19. උපසම්පදාවේ දී උපාධ්‍යාය තෙරුන් වහන්සේගේ නම' },
  { field: 'upasampada_cert_no', label: '20. උපසම්පදා සහතිකයේ අංකය' },
  { field: 'phone', label: '22. දුරකථන අංකය (ජංගම / වට්ස් ඇප්)', type: 'tel' },
];

const DATE_FIELDS = [
  { field: 'dob', label: '6. උපන්දිනය' },
  { field: 'ordination_date', label: '11. පැවිදි වූ දිනය' },
  { field: 'upasampada_date', label: '16. උපසම්පදා වූ දිනය' },
  { field: 'arrival_year', label: '21. සේනාසනයට පැමිණි වර්ෂය' },
];

const NUMBERED_LIST_FIELDS = [
  { field: 'karmacharya_monks', label: '18. කර්මාවාර්ය භික්ෂූන් වහන්සේලාගේ නම්', buttonLabel: '+ නමක් එක් කරන්න' },
  { field: 'education', label: '24. අධ්‍යාපනික හා විශේෂ සුදුසුකම්', buttonLabel: '+ කරුණක් එක් කරන්න' },
];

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
    <div className="senasanaya-residents__numbered-list">
      <div className="senasanaya-residents__numbered-list-header">
        <span>{label}</span>
        <button type="button" onClick={() => onChange([...values, ''])}>
          {buttonLabel}
        </button>
      </div>
      {values.map((v, i) => (
        <div key={i} className="senasanaya-residents__numbered-list-row">
          <input value={v} onChange={(e) => updateAt(i, e.target.value)} />
          <button type="button" onClick={() => removeAt(i)} aria-label="ඉවත් කරන්න">
            &times;
          </button>
        </div>
      ))}
    </div>
  );
}

function PrevResidencesField({ values, onChange }) {
  function updateAt(i, key, value) {
    onChange(values.map((row, idx) => (idx === i ? { ...row, [key]: value } : row)));
  }
  function removeAt(i) {
    onChange(values.filter((_, idx) => idx !== i));
  }
  return (
    <div className="senasanaya-residents__prev-residences">
      <div className="senasanaya-residents__numbered-list-header">
        <span>23. වැඩසිටි සේනාසන/විහාරස්ථාන පිළිබඳ විස්තර</span>
        <button
          type="button"
          onClick={() =>
            onChange([...values, { monastery: '', chiefMonk: '', address: '', phone: '', duration: '', permission: 'නැත', approvedBy: '' }])
          }
        >
          + තවත් සේනාසනයක් එක් කරන්න
        </button>
      </div>
      {values.map((row, i) => (
        <div key={i} className="senasanaya-residents__prev-residence-item">
          <div className="senasanaya-residents__prev-residence-head">
            <span>පෙර වැඩසිටි සේනාසනය / විහාරස්ථානය</span>
            <button type="button" onClick={() => removeAt(i)}>
              ඉවත් කරන්න
            </button>
          </div>
          <div className="senasanaya-residents__prev-residence-grid">
            <label>
              සේනාසනයේ / විහාරස්ථානයේ නම
              <input value={row.monastery || ''} onChange={(e) => updateAt(i, 'monastery', e.target.value)} />
            </label>
            <label>
              අනුශාසක හිමි / විහාරාධිපති හිමි
              <input value={row.chiefMonk || ''} onChange={(e) => updateAt(i, 'chiefMonk', e.target.value)} />
            </label>
            <label>
              ලිපිනය
              <input value={row.address || ''} onChange={(e) => updateAt(i, 'address', e.target.value)} />
            </label>
            <label>
              දුරකතන අංක
              <input type="tel" value={row.phone || ''} onChange={(e) => updateAt(i, 'phone', e.target.value)} />
            </label>
            <label>
              වැඩ සිටි කාලසීමාව
              <input value={row.duration || ''} onChange={(e) => updateAt(i, 'duration', e.target.value)} />
            </label>
            <label>
              බැහැර වීමට අවසර ලබාගෙන
              <select value={row.permission || 'නැත'} onChange={(e) => updateAt(i, 'permission', e.target.value)}>
                <option value="නැත">නැත</option>
                <option value="ඇත">ඇත</option>
              </select>
            </label>
            {row.permission === 'ඇත' ? (
              <label className="senasanaya-residents__span-all">
                අවසර ලබා දුන් ස්වාමීන් වහන්සේ
                <input value={row.approvedBy || ''} onChange={(e) => updateAt(i, 'approvedBy', e.target.value)} />
              </label>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

function boolToYesNo(v) {
  return v === true ? 'ඇත' : 'නැත';
}
function yesNoToBool(v) {
  return v === 'ඇත';
}

function makeFormFromResident(r) {
  const form = {};
  for (const { field } of TEXT_FIELDS) form[field] = r?.[field] ?? '';
  for (const { field } of DATE_FIELDS) form[field] = r?.[field] ? String(r[field]).slice(0, 10) : '';
  for (const { field } of NUMBERED_LIST_FIELDS) form[field] = r?.[field]?.length ? r[field] : [''];
  form.is_ordination_affiliated = r ? boolToYesNo(r.is_ordination_affiliated) : 'ඇත';
  form.prev_residences = r?.prev_residences?.length ? r.prev_residences : [];

  form.dep_type = r?.dep_type || 'නැත';
  form.dep_date = r?.dep_date ? String(r.dep_date).slice(0, 10) : '';
  form.dep_monastery = r?.dep_monastery ?? '';
  form.dep_permission = boolToYesNo(r?.dep_permission);
  form.dep_approved_by = r?.dep_approved_by ?? '';
  form.dep_cert = r?.dep_cert === false ? 'නො දෙන්න' : 'දෙන්න';
  form.dep_no_cert_reason = r?.dep_no_cert_reason ?? '';
  form.dep_reason = r?.dep_reason?.length ? r.dep_reason : [''];
  form.dep_extra = r?.dep_extra?.length ? r.dep_extra : [''];

  form.has_returned = boolToYesNo(r?.has_returned);
  form.return_date = r?.return_date ? String(r.return_date).slice(0, 10) : '';
  form.return_prev_monastery = r?.return_prev_monastery ?? '';
  form.return_approved_by = r?.return_approved_by ?? '';

  form.is_disrobed = boolToYesNo(r?.is_disrobed);
  form.dis_date = r?.dis_date ? String(r.dis_date).slice(0, 10) : '';
  form.dis_cert_info = r?.dis_cert_info ?? '';
  form.dis_sangha_cert = r?.dis_sangha_cert === false ? 'නො දෙන්න' : 'දෙන්න';
  form.dis_no_cert_reason = r?.dis_no_cert_reason ?? '';
  form.dis_reason = r?.dis_reason?.length ? r.dis_reason : [''];
  form.dis_extra = r?.dis_extra?.length ? r.dis_extra : [''];

  form.is_passed_away = boolToYesNo(r?.is_passed_away);
  form.pass_date = r?.pass_date ? String(r.pass_date).slice(0, 10) : '';
  form.pass_current_monastery = r?.pass_current_monastery ?? '';
  form.pass_prev_monastery = r?.pass_prev_monastery ?? '';
  form.pass_reason = r?.pass_reason?.length ? r.pass_reason : [''];
  form.pass_death_cert = r?.pass_death_cert?.length ? r.pass_death_cert : [''];
  form.pass_extra = r?.pass_extra?.length ? r.pass_extra : [''];

  form.has_misconduct = boolToYesNo(r?.has_misconduct);
  form.misconduct_details = r?.misconduct_details?.length ? r.misconduct_details : [''];

  return form;
}

function stripEmpty(list) {
  return (list || []).filter((v) => v.trim() !== '');
}

function ResidentForm({ existing, onSaved, onEditBlocked, onCancel }) {
  const [form, setForm] = useState(() => makeFormFromResident(existing));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  function updateField(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.full_name.trim()) {
      setError('ස්වාමීන් වහන්සේගේ සම්පූර්ණ නම අවශ්‍ය වේ.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        is_ordination_affiliated: yesNoToBool(form.is_ordination_affiliated),
        karmacharya_monks: stripEmpty(form.karmacharya_monks),
        education: stripEmpty(form.education),
        prev_residences: form.prev_residences.filter((p) => p.monastery?.trim() || p.chiefMonk?.trim() || p.address?.trim() || p.duration?.trim()),

        dep_date: form.dep_type === 'නැත' ? null : form.dep_date || null,
        dep_permission: yesNoToBool(form.dep_permission),
        dep_cert: form.dep_cert !== 'නො දෙන්න',
        dep_reason: stripEmpty(form.dep_reason),
        dep_extra: stripEmpty(form.dep_extra),

        has_returned: yesNoToBool(form.has_returned),
        return_date: form.return_date || null,

        is_disrobed: yesNoToBool(form.is_disrobed),
        dis_date: form.dis_date || null,
        dis_sangha_cert: form.dis_sangha_cert !== 'නො දෙන්න',
        dis_reason: stripEmpty(form.dis_reason),
        dis_extra: stripEmpty(form.dis_extra),

        is_passed_away: yesNoToBool(form.is_passed_away),
        pass_date: form.pass_date || null,
        pass_reason: stripEmpty(form.pass_reason),
        pass_death_cert: stripEmpty(form.pass_death_cert),
        pass_extra: stripEmpty(form.pass_extra),

        has_misconduct: yesNoToBool(form.has_misconduct),
        misconduct_details: stripEmpty(form.misconduct_details),

        dob: form.dob || null,
        ordination_date: form.ordination_date || null,
        upasampada_date: form.upasampada_date || null,
        arrival_year: form.arrival_year || null,
      };
      if (existing) {
        await updateResident(existing.id, payload);
      } else {
        await createResident(payload);
      }
      onSaved();
    } catch (err) {
      // Past the self-service window, editing an existing resident now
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
    <form className="senasanaya-residents__form" onSubmit={handleSubmit}>
      <h2>{existing ? 'නේවාසික ස්වාමීන් වහන්සේගේ තොරතුරු සංස්කරණය' : 'නව නේවාසික ස්වාමීන් වහන්සේගේ තොරතුරු'}</h2>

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

      <label>
        13. එම සේනාසනය සංඝ සභාවට අනුබද්ධ ව
        <select value={form.is_ordination_affiliated} onChange={(e) => updateField('is_ordination_affiliated', e.target.value)}>
          <option value="ඇත">ඇත</option>
          <option value="නැත">නැත</option>
        </select>
      </label>

      <NumberedListField
        label={NUMBERED_LIST_FIELDS[0].label}
        buttonLabel={NUMBERED_LIST_FIELDS[0].buttonLabel}
        values={form.karmacharya_monks}
        onChange={(next) => updateField('karmacharya_monks', next)}
      />

      <PrevResidencesField values={form.prev_residences} onChange={(next) => updateField('prev_residences', next)} />

      <NumberedListField
        label={NUMBERED_LIST_FIELDS[1].label}
        buttonLabel={NUMBERED_LIST_FIELDS[1].buttonLabel}
        values={form.education}
        onChange={(next) => updateField('education', next)}
      />

      <div className="senasanaya-residents__section">
        <div className="senasanaya-residents__section-header">
          <h4>25. සේනාසනයෙන් තාවකාලිකව / ස්ථිර බැහැරව ඇති නම්</h4>
          <select value={form.dep_type} onChange={(e) => updateField('dep_type', e.target.value)}>
            <option value="නැත">නැත (වැඩ සිටී)</option>
            <option value="තාවකාලිකව">තාවකාලිකව</option>
            <option value="ස්ථිර">ස්ථිර</option>
          </select>
        </div>
        {form.dep_type !== 'නැත' ? (
          <div className="senasanaya-residents__section-fields">
            <label>
              බැහැර වූ වර්ෂය හා දිනය
              <input type="date" value={form.dep_date} onChange={(e) => updateField('dep_date', e.target.value)} />
            </label>
            <label>
              බැහැර වූ සේනාසනය හෝ විහාරස්ථානය
              <input value={form.dep_monastery} onChange={(e) => updateField('dep_monastery', e.target.value)} />
            </label>
            <label>
              බැහැර වීමට අවසර ලබාගෙන
              <select value={form.dep_permission} onChange={(e) => updateField('dep_permission', e.target.value)}>
                <option value="නැත">නැත</option>
                <option value="ඇත">ඇත</option>
              </select>
            </label>
            {form.dep_permission === 'ඇත' ? (
              <label>
                අවසර ලබා දුන් ස්වාමීන් වහන්සේ
                <input value={form.dep_approved_by} onChange={(e) => updateField('dep_approved_by', e.target.value)} />
              </label>
            ) : null}
            <label>
              සංඝසභාව විසින් සහතිකයක් ලබා
              <select value={form.dep_cert} onChange={(e) => updateField('dep_cert', e.target.value)}>
                <option value="දෙන්න">දෙන්න</option>
                <option value="නො දෙන්න">නො දෙන්න</option>
              </select>
            </label>
            {form.dep_cert === 'නො දෙන්න' ? (
              <label>
                නොදිය යුතු නම් ඊට හේතුව
                <input value={form.dep_no_cert_reason} onChange={(e) => updateField('dep_no_cert_reason', e.target.value)} />
              </label>
            ) : null}
            <NumberedListField label="බැහැර වීමට හේතුව" buttonLabel="+ හේතුවක් එක් කරන්න" values={form.dep_reason} onChange={(next) => updateField('dep_reason', next)} />
            <NumberedListField label="අතිරේක කරුණු" buttonLabel="+ කරුණක් එක් කරන්න" values={form.dep_extra} onChange={(next) => updateField('dep_extra', next)} />
          </div>
        ) : null}
      </div>

      <div className="senasanaya-residents__section">
        <div className="senasanaya-residents__section-header">
          <h4>26. සේනාසනයෙන් තාවකාලිකව / ස්ථිර බැහැරව නැවත පැමිණීම</h4>
          <select value={form.has_returned} onChange={(e) => updateField('has_returned', e.target.value)}>
            <option value="නැත">නැත</option>
            <option value="ඇත">ඇත</option>
          </select>
        </div>
        {form.has_returned === 'ඇත' ? (
          <div className="senasanaya-residents__section-fields">
            <label>
              නැවත පැමිණීම වර්ෂය හා දිනය
              <input type="date" value={form.return_date} onChange={(e) => updateField('return_date', e.target.value)} />
            </label>
            <label>
              නැවත පැමිණීමට පෙර සිටි සේනාසනය හෝ විහාරස්ථානය
              <input value={form.return_prev_monastery} onChange={(e) => updateField('return_prev_monastery', e.target.value)} />
            </label>
            <label>
              නැවත පැමිණීමට අවසර ලබා දුන් ස්වාමීන් වහන්සේ
              <input value={form.return_approved_by} onChange={(e) => updateField('return_approved_by', e.target.value)} />
            </label>
          </div>
        ) : null}
      </div>

      <div className="senasanaya-residents__section">
        <div className="senasanaya-residents__section-header">
          <h4>27. උපැවිදි ඇති නම්</h4>
          <select value={form.is_disrobed} onChange={(e) => updateField('is_disrobed', e.target.value)}>
            <option value="නැත">නැත</option>
            <option value="ඇත">ඇත</option>
          </select>
        </div>
        {form.is_disrobed === 'ඇත' ? (
          <div className="senasanaya-residents__section-fields">
            <label>
              උපැවිදි වූ වර්ෂය හා දිනය
              <input type="date" value={form.dis_date} onChange={(e) => updateField('dis_date', e.target.value)} />
            </label>
            <label>
              ඒ පිළිබඳ ඇති සහතිකය
              <input value={form.dis_cert_info} onChange={(e) => updateField('dis_cert_info', e.target.value)} />
            </label>
            <label>
              සංඝසභාව විසින් සහතිකයක් ලබා
              <select value={form.dis_sangha_cert} onChange={(e) => updateField('dis_sangha_cert', e.target.value)}>
                <option value="දෙන්න">දෙන්න</option>
                <option value="නො දෙන්න">නො දෙන්න</option>
              </select>
            </label>
            {form.dis_sangha_cert === 'නො දෙන්න' ? (
              <label>
                නොදිය යුතු නම් ඊට හේතුව
                <input value={form.dis_no_cert_reason} onChange={(e) => updateField('dis_no_cert_reason', e.target.value)} />
              </label>
            ) : null}
            <NumberedListField label="උපැවිදි වීමට හේතුව" buttonLabel="+ හේතුවක් එක් කරන්න" values={form.dis_reason} onChange={(next) => updateField('dis_reason', next)} />
            <NumberedListField label="අතිරේක කරුණු" buttonLabel="+ කරුණක් එක් කරන්න" values={form.dis_extra} onChange={(next) => updateField('dis_extra', next)} />
          </div>
        ) : null}
      </div>

      <div className="senasanaya-residents__section">
        <div className="senasanaya-residents__section-header">
          <h4>28. අපවත් වී ඇති නම්</h4>
          <select value={form.is_passed_away} onChange={(e) => updateField('is_passed_away', e.target.value)}>
            <option value="නැත">නැත</option>
            <option value="ඇත">ඇත</option>
          </select>
        </div>
        {form.is_passed_away === 'ඇත' ? (
          <div className="senasanaya-residents__section-fields">
            <label>
              අපවත් වූ වර්ෂය හා දිනය
              <input type="date" value={form.pass_date} onChange={(e) => updateField('pass_date', e.target.value)} />
            </label>
            <label>
              වැඩ සිටි සේනාසනය
              <input value={form.pass_current_monastery} onChange={(e) => updateField('pass_current_monastery', e.target.value)} />
            </label>
            <label>
              පෙර වැඩ සිටි සේනාසනය
              <input value={form.pass_prev_monastery} onChange={(e) => updateField('pass_prev_monastery', e.target.value)} />
            </label>
            <NumberedListField label="අපවත් වීමට හේතුව" buttonLabel="+ හේතුවක් එක් කරන්න" values={form.pass_reason} onChange={(next) => updateField('pass_reason', next)} />
            <NumberedListField label="මරණ සහතිකයේ තොරතුරු" buttonLabel="+ තොරතුරක් එක් කරන්න" values={form.pass_death_cert} onChange={(next) => updateField('pass_death_cert', next)} />
            <NumberedListField label="අතිරේක කරුණු" buttonLabel="+ කරුණක් එක් කරන්න" values={form.pass_extra} onChange={(next) => updateField('pass_extra', next)} />
          </div>
        ) : null}
      </div>

      <div className="senasanaya-residents__section">
        <div className="senasanaya-residents__section-header">
          <h4>29. යම් විසම ක්‍රියා හෝ විනය විරෝධී ක්‍රියා කර ඇත්නම් ඒවා</h4>
          <select value={form.has_misconduct} onChange={(e) => updateField('has_misconduct', e.target.value)}>
            <option value="නැත">නැත</option>
            <option value="ඇත">ඇත</option>
          </select>
        </div>
        {form.has_misconduct === 'ඇත' ? (
          <div className="senasanaya-residents__section-fields">
            <NumberedListField
              label="විසම ක්‍රියා හෝ විනය විරෝධී ක්‍රියා පිළිබඳ විස්තර"
              buttonLabel="+ කරුණක් එක් කරන්න"
              values={form.misconduct_details}
              onChange={(next) => updateField('misconduct_details', next)}
            />
          </div>
        ) : null}
      </div>

      {error ? <p className="senasanaya-residents__error">{error}</p> : null}

      <div className="senasanaya-residents__form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'සුරකිමින්...' : 'තොරතුරු සුරකින්න'}
        </button>
        <button type="button" className="senasanaya-residents__cancel-btn" onClick={onCancel}>
          අවලංගු කරන්න
        </button>
      </div>
    </form>
  );
}

function ResidentCard({ resident, requests, onEdit, onDeleted, onRequested, onPhotoChanged }) {
  const [expanded, setExpanded] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);
  const status = getResidentStatus(resident);
  const { canDelete, canEdit, countdownExpiresAt, editRequestPending, deleteRequestPending } = getModifyState(resident, requests, 'resident');

  async function handleDelete() {
    if (!window.confirm(`"${resident.full_name}" හිමියන්ගේ තොරතුරු මැකීම ස්ථිර කරන්න.`)) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteResident(resident.id);
      onDeleted();
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  }

  async function submitRequest(kind, promptText) {
    const reason = window.prompt(promptText);
    if (!reason?.trim()) return;
    setError(null);
    try {
      await createMyDeleteRequest({ target_type: 'resident', target_id: resident.id, target_label: resident.full_name, reason, request_kind: kind });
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
    <div className={`senasanaya-residents__card ${status.className}`}>
      <div className="senasanaya-residents__card-header" onClick={() => setExpanded((e) => !e)}>
        <div onClick={(e) => e.stopPropagation()}>
          <SenasanayaPhotoUpload
            photoUrl={resident.photo_url}
            canEdit={canEdit}
            onUpload={(file) => uploadResidentPhoto(resident.id, file).then(onPhotoChanged)}
            onRemove={() => deleteResidentPhoto(resident.id).then(onPhotoChanged)}
          />
        </div>
        <div>
          <span className="senasanaya-residents__badge">{status.badge}</span>
          <h3>{resident.full_name}</h3>
          <p className="senasanaya-residents__card-meta">
            {resident.samanera_name ? `සාමණේර නම: ${resident.samanera_name}` : ''}
            {resident.phone ? ` • දුරකතන: ${resident.phone}` : ''}
          </p>
        </div>
        <div className="senasanaya-residents__card-actions" onClick={(e) => e.stopPropagation()}>
          {countdownExpiresAt ? <SenasanayaCountdown expiresAt={countdownExpiresAt} /> : null}
          {canEdit ? (
            <button type="button" onClick={() => onEdit(resident, handleRequestEdit)}>
              සංස්කරණය
            </button>
          ) : editRequestPending ? (
            <span className="senasanaya-residents__delete-expired">සංස්කරණ ඉල්ලීමක් යවා ඇත</span>
          ) : (
            <button type="button" className="senasanaya-residents__request-delete-btn" onClick={handleRequestEdit}>
              සංස්කරණයට ඉල්ලන්න
            </button>
          )}
          {canDelete ? (
            <button type="button" className="senasanaya-residents__delete-btn" onClick={handleDelete} disabled={deleting}>
              මකන්න
            </button>
          ) : deleteRequestPending ? (
            <span className="senasanaya-residents__delete-expired">මකීමේ ඉල්ලීමක් යවා ඇත</span>
          ) : (
            <button type="button" className="senasanaya-residents__request-delete-btn" onClick={handleRequestDelete}>
              මකන්න ඉල්ලීම්
            </button>
          )}
        </div>
      </div>
      {expanded ? (
        <div className="senasanaya-residents__card-body">
          <p>{status.label}</p>
          {resident.nic ? <p>ජාතික හැඳුනුම්පත: {resident.nic}</p> : null}
          {resident.bhikku_id ? <p>භික්ෂු හැඳුනුම්පත: {resident.bhikku_id}</p> : null}
          {resident.arrival_year ? <p>සේනාසනයට පැමිණි වර්ෂය: {String(resident.arrival_year).slice(0, 10)}</p> : null}
        </div>
      ) : null}
      {error ? <p className="senasanaya-residents__error">{error}</p> : null}
    </div>
  );
}

export function SenasanayaResidentsPage() {
  const [residents, setResidents] = useState(null);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState(null);
  const [mode, setMode] = useState('list');
  const [editing, setEditing] = useState(null);
  const [editBlockedHandler, setEditBlockedHandler] = useState(null);
  const [filterKey, setFilterKey] = useState(null);

  function reload() {
    return listMyResidents()
      .then((d) => setResidents(d.residents))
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

  const filtered = useMemo(() => {
    if (!residents) return [];
    if (!filterKey) return residents;
    return residents.filter((r) => getResidentStatus(r).key === filterKey);
  }, [residents, filterKey]);

  if (error && !residents) return <p className="senasanaya-residents__error">{error}</p>;
  if (!residents) return null;

  function openForm(resident, onEditBlocked) {
    setEditing(resident);
    setEditBlockedHandler(() => onEditBlocked || null);
    setMode('form');
  }

  if (mode === 'form') {
    return (
      <>
        <SenasanayaMonasteryNav />
        <div className="senasanaya-residents">
          <ResidentForm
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

  return (
    <>
      <SenasanayaMonasteryNav />
      <div className="senasanaya-residents">
        <div className="senasanaya-residents__toolbar">
          <h1>නේවාසික ස්වාමීන් වහන්සේලාගේ තොරතුරු</h1>
          <button type="button" onClick={() => openForm(null, null)}>
            + නව නේවාසික ස්වාමීන් වහන්සේ
          </button>
        </div>

        <div className="senasanaya-residents__legend">
          <button
            type="button"
            className={filterKey === null ? 'senasanaya-residents__legend-btn--active' : ''}
            onClick={() => setFilterKey(null)}
          >
            සියල්ල ({residents.length})
          </button>
          {RESIDENT_STATUS_CONFIG.map((s) => (
            <button
              key={s.key}
              type="button"
              className={`${s.className} ${filterKey === s.key ? 'senasanaya-residents__legend-btn--active' : ''}`}
              onClick={() => setFilterKey(s.key)}
            >
              {s.badge} ({residents.filter((r) => getResidentStatus(r).key === s.key).length})
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <p className="senasanaya-residents__empty">
            {residents.length === 0 ? 'තවම නේවාසික ස්වාමීන් වහන්සේලා එකතු කර නැත.' : 'මෙම තත්ත්වයේ නේවාසික ස්වාමීන් වහන්සේලා නැත.'}
          </p>
        ) : (
          filtered.map((r) => (
            <ResidentCard key={r.id} resident={r} requests={requests} onEdit={openForm} onDeleted={reload} onRequested={reloadRequests} onPhotoChanged={reload} />
          ))
        )}
      </div>
    </>
  );
}
