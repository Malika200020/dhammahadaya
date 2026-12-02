import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  listAdminGreetings,
  createGreeting,
  updateGreeting,
  deleteGreeting,
  toggleGreetingAutoSend,
  sendGreetingEmail,
} from '../../api/admin';
import { LoadingState } from '../../components/LoadingState';
import './AdminGreetingsPage.css';

// "Send wishes" panel (client request, 2026-12), modeled on a client-
// supplied HTML prototype (docs/code_artifact.html) that composed Sinhala
// birthday/anniversary blessing messages and sent them via client-side
// hacks (Google Apps Script / EmailJS, since it had no backend). Since we
// already have a real backend with Brevo wired up for transactional email
// (see backend/src/email/), email sending here goes through that instead —
// WhatsApp isn't integrated yet, so only email is implemented (per the
// client's own instruction to focus on email for now).
//
// The "automatic" send is best-effort, exactly like the prototype: it only
// fires when a super admin opens this page on the matching day (checked
// below, right after the list loads) — there's no server-side scheduler,
// which the client explicitly chose over adding one (Render's free tier
// sleeps when idle, the same constraint that shelved WhatsApp auto-send).

const FIXED_SENDER_NAME = 'ධම්මහදය සේනාසනය';

const HONORIFIC_OPTIONS = [
  { label: 'නොමැතිව', suffix: '' },
  { label: 'ස්වාමීන් වහන්සේ', suffix: 'ස්වාමීන් වහන්සේ' },
  { label: 'මහත්මයා', suffix: 'මහත්මයා' },
  { label: 'මහත්මිය', suffix: 'මහත්මිය' },
  { label: 'මෙනවිය', suffix: 'මෙනවිය' },
];

const DEFAULT_OCCASIONS = ['උපන්දිනය', 'සංවත්සරය'];

const SINHALA_MONTHS = [
  'ජනවාරි', 'පෙබරවාරි', 'මාර්තු', 'අප්‍රේල්', 'මැයි', 'ජූනි',
  'ජූලි', 'අගෝස්තු', 'සැප්තැම්බර්', 'ඔක්තෝබර්', 'නොවැම්බර්', 'දෙසැම්බර්',
];

// Blessing text copied verbatim from the client's prototype
// (docs/code_artifact.html, generateTextMessage/buildRecordMessage) — not
// retyped or translated.
function buildMessageLines(name, honorific, occasionLabel) {
  const cleanName = (name || '').trim();
  const fullName = cleanName ? (honorific ? `${cleanName} ${honorific}` : cleanName) : '';
  const recipientLine = fullName ? `${fullName}ට` : '**********ට';
  const occasionCelebrationLine = `අද දින ${occasionLabel} සමරන`;
  return [
    occasionCelebrationLine,
    recipientLine,
    '',
    'තෙරුවන්ගේ අනන්ත ගුණ බලයෙන්, ආර්යයන් වහන්සේලාගේ අනුකම්පාවෙන්, සියලුම සම්‍යයක් දිට්ඨික දෙවියන්ගේ ආරක්ෂාවෙන්, අප විසින් කරන සියලු පිං බලයෙන්',
    '',
    'දුක් වු සසර ගමනින් මිදෙන්නට ඉතාමත් කෙටිම කාලයකදී ඉතාමත් සුඛ සහගත ප්‍රතිපදාවකින් ධර්මාවබෝධය පිණිසම හේතු වාසනා වේවා! ',
    '',
    'නිරතුරුව ශාරීරික සහ මානසික නිදුක්, නිරෝගී සම්පත්තීන් වේවා ! හැම කල්හි ආර්යයන් වහන්සේලාගේ ආරක්ෂාව අනුකම්පාව ලැබේවා ! සියලු යහපත් ප්‍රාර්ථනා ඉෂ්ඨ වේවා........!!!',
    '',
    'තෙරුවන් සරණයි .......!!!',
    FIXED_SENDER_NAME,
  ].join('\n');
}

function displayNameOf(name, honorific) {
  return honorific ? `${name} ${honorific}` : name;
}

function todayParts() {
  const now = new Date();
  return { month: now.getMonth() + 1, day: now.getDate(), year: now.getFullYear() };
}

function makeEmptyForm() {
  const { month, day } = todayParts();
  return {
    name: '',
    honorific: '',
    occasionLabel: DEFAULT_OCCASIONS[0],
    customOccasion: '',
    showCustomOccasion: false,
    month,
    day,
    email: '',
    messageText: buildMessageLines('', '', DEFAULT_OCCASIONS[0]),
    autoSend: true,
  };
}

export function AdminGreetingsPage() {
  const [recipients, setRecipients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState(makeEmptyForm);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [sendingId, setSendingId] = useState(null);
  const [checking, setChecking] = useState(false);
  const autoCheckedRef = useRef(false);

  const load = useCallback(() => {
    setError(null);
    setLoading(true);
    return listAdminGreetings()
      .then((d) => {
        setRecipients(d.recipients);
        return d.recipients;
      })
      .catch((err) => {
        setError(err);
        return [];
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const todayMatches = useMemo(() => {
    const { month, day } = todayParts();
    return recipients.filter((r) => r.month === month && r.day === day);
  }, [recipients]);

  // Occasion pills offer the two defaults plus any custom label already
  // used by an existing recipient — reused as-is instead of a separate
  // "custom occasions" table, since it's just distinct values already in
  // this same list.
  const occasionOptions = useMemo(() => {
    const fromRecords = recipients.map((r) => r.occasion_label);
    return Array.from(new Set([...DEFAULT_OCCASIONS, ...fromRecords]));
  }, [recipients]);

  async function sendDueToday(manualTrigger, list) {
    const { month, day, year } = todayParts();
    const matches = list || todayMatches;
    const due = matches.filter((r) => r.month === month && r.day === day && r.auto_send && r.last_sent_year !== year);
    if (due.length === 0) {
      if (manualTrigger) setInfo('අද දිනට අදාළ ස්වයංක්‍රීය සුබ පැතුම් දැනටමත් පරීක්ෂා කර ඇත.');
      return;
    }
    setChecking(true);
    setInfo(null);
    for (const rec of due) {
      // eslint-disable-next-line no-await-in-loop
      await sendGreetingEmail(rec.id).catch(() => {});
    }
    setChecking(false);
    setInfo(`${due.length} දෙනෙකුට සුබ පැතුම් ස්වයංක්‍රීයව Email කරන ලදී.`);
    load();
  }

  useEffect(() => {
    if (!loading && !autoCheckedRef.current) {
      autoCheckedRef.current = true;
      sendDueToday(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  function regenerateFrom(name, honorific, occasionLabel) {
    setForm((f) => ({ ...f, messageText: buildMessageLines(name, honorific, occasionLabel) }));
  }

  function resetForm() {
    setEditingId(null);
    setForm(makeEmptyForm());
  }

  function loadIntoForm(rec) {
    setEditingId(rec.id);
    setForm({
      name: rec.name,
      honorific: rec.honorific || '',
      occasionLabel: rec.occasion_label,
      customOccasion: '',
      showCustomOccasion: false,
      month: rec.month,
      day: rec.day,
      email: rec.email,
      messageText: rec.message_text,
      autoSend: rec.auto_send,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        honorific: form.honorific || null,
        occasionLabel: form.occasionLabel,
        month: form.month,
        day: form.day,
        email: form.email.trim(),
        messageText: form.messageText,
        autoSend: form.autoSend,
      };
      if (editingId) {
        await updateGreeting(editingId, payload);
      } else {
        await createGreeting(payload);
      }
      resetForm();
      const updated = await load();
      sendDueToday(false, updated);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  async function handleSendNow(id) {
    setSendingId(id);
    setError(null);
    try {
      await sendGreetingEmail(id);
      load();
    } catch (err) {
      setError(err);
    } finally {
      setSendingId(null);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('මෙම පුද්ගලයා ලැයිස්තුවෙන් ඉවත් කරන්නද?')) return;
    try {
      await deleteGreeting(id);
      load();
    } catch (err) {
      setError(err);
    }
  }

  async function handleToggleAutoSend(id, checked) {
    try {
      await toggleGreetingAutoSend(id, checked);
      load();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <div className="admin-greetings">
      <header className="admin-greetings__header">
        <h1>සුබ පැතුම් (Wishes)</h1>
        <button type="button" onClick={() => sendDueToday(true)} disabled={checking}>
          {checking ? 'පරීක්ෂා කරමින්...' : 'අද දින පරීක්ෂා කරන්න'}
        </button>
      </header>

      {error ? <p className="admin-greetings__error">{error.message}</p> : null}
      {info ? <p className="admin-greetings__info">{info}</p> : null}

      {todayMatches.length > 0 ? (
        <div className="admin-greetings__today-banner">
          <h2>අද දින සමරන සුබ පැතුම්</h2>
          {todayMatches.map((rec) => (
            <div key={rec.id} className="admin-greetings__today-row">
              <span>
                {displayNameOf(rec.name, rec.honorific)} <em>({rec.occasion_label})</em>
              </span>
              <button type="button" onClick={() => handleSendNow(rec.id)} disabled={sendingId === rec.id}>
                Email යවන්න
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <form className="admin-greetings__form card" onSubmit={handleSubmit}>
        <h2>{editingId ? 'තොරතුරු සංස්කරණය' : 'අලුත් පුද්ගලයෙකු එකතු කරන්න'}</h2>

        <label>
          නම *
          <input
            type="text"
            value={form.name}
            onChange={(e) => {
              const { value } = e.target;
              setForm((f) => ({ ...f, name: value }));
              regenerateFrom(value, form.honorific, form.occasionLabel);
            }}
            required
          />
        </label>

        <div className="admin-greetings__field-group">
          <span className="admin-greetings__field-label">නමට පසුව එකතු කරන්න (අවශ්‍ය නම්):</span>
          <div className="admin-greetings__pills">
            {HONORIFIC_OPTIONS.map((h) => (
              <button
                key={h.label}
                type="button"
                className={`admin-greetings__pill${form.honorific === h.suffix ? ' admin-greetings__pill--active' : ''}`}
                onClick={() => {
                  setForm((f) => ({ ...f, honorific: h.suffix }));
                  regenerateFrom(form.name, h.suffix, form.occasionLabel);
                }}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>

        <div className="admin-greetings__field-group">
          <span className="admin-greetings__field-label">විශේෂ අවස්ථාව:</span>
          <div className="admin-greetings__pills">
            {occasionOptions.map((occ) => (
              <button
                key={occ}
                type="button"
                className={`admin-greetings__pill${form.occasionLabel === occ ? ' admin-greetings__pill--active' : ''}`}
                onClick={() => {
                  setForm((f) => ({ ...f, occasionLabel: occ }));
                  regenerateFrom(form.name, form.honorific, occ);
                }}
              >
                {occ}
              </button>
            ))}
            <button
              type="button"
              className="admin-greetings__pill admin-greetings__pill--add"
              onClick={() => setForm((f) => ({ ...f, showCustomOccasion: !f.showCustomOccasion }))}
            >
              + අලුතින් එකතු කරන්න
            </button>
          </div>
          {form.showCustomOccasion ? (
            <div className="admin-greetings__custom-occasion">
              <input
                type="text"
                placeholder="අවස්ථාවේ නම... (උදා: විවාහ මංගල්‍යය)"
                value={form.customOccasion}
                onChange={(e) => setForm((f) => ({ ...f, customOccasion: e.target.value }))}
              />
              <button
                type="button"
                onClick={() => {
                  const occ = form.customOccasion.trim();
                  if (!occ) return;
                  setForm((f) => ({ ...f, occasionLabel: occ, customOccasion: '', showCustomOccasion: false }));
                  regenerateFrom(form.name, form.honorific, occ);
                }}
              >
                එකතු කරන්න
              </button>
            </div>
          ) : null}
        </div>

        <div className="admin-greetings__row">
          <label>
            මාසය *
            <select
              value={form.month}
              onChange={(e) => setForm((f) => ({ ...f, month: Number(e.target.value) }))}
            >
              {SINHALA_MONTHS.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label>
            දිනය *
            <input
              type="number"
              min="1"
              max="31"
              value={form.day}
              onChange={(e) => setForm((f) => ({ ...f, day: Number(e.target.value) }))}
              required
            />
          </label>
        </div>

        <label>
          Email ලිපිනය *
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            required
          />
        </label>

        <label className="admin-greetings__checkbox">
          <input
            type="checkbox"
            checked={form.autoSend}
            onChange={(e) => setForm((f) => ({ ...f, autoSend: e.target.checked }))}
          />
          <span>
            අදාළ දිනට (මාසය සහ දිනය) මෙම පිටුව විවෘත කළ විට ස්වයංක්‍රීයව Email කරන්න
          </span>
        </label>

        <label>
          <div className="admin-greetings__message-label-row">
            <span>සුබ පැතුම් පණිවිඩය</span>
            <button
              type="button"
              onClick={() => regenerateFrom(form.name, form.honorific, form.occasionLabel)}
            >
              මුල් ආකෘතියට සකසන්න
            </button>
          </div>
          <textarea
            rows={12}
            value={form.messageText}
            onChange={(e) => setForm((f) => ({ ...f, messageText: e.target.value }))}
          />
        </label>

        <div className="admin-greetings__form-actions">
          <button type="submit" disabled={saving}>
            {saving ? 'සුරකිමින්...' : editingId ? 'යළි සුරකින්න' : 'සුරකින්න'}
          </button>
          {editingId ? (
            <button type="button" onClick={resetForm}>
              අවලංගු කරන්න
            </button>
          ) : null}
        </div>
      </form>

      {loading ? (
        <LoadingState message="Loading… the first load of the day can take up to a minute while the server wakes up." />
      ) : (
        <table className="admin-greetings__table">
          <thead>
            <tr>
              <th>නම</th>
              <th>අවස්ථාව</th>
              <th>දිනය</th>
              <th>Email</th>
              <th>ස්වයංක්‍රීය</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {recipients.map((rec) => (
              <tr key={rec.id}>
                <td>{displayNameOf(rec.name, rec.honorific)}</td>
                <td>{rec.occasion_label}</td>
                <td>
                  {SINHALA_MONTHS[rec.month - 1]} {rec.day}
                </td>
                <td>{rec.email}</td>
                <td>
                  <input
                    type="checkbox"
                    checked={rec.auto_send}
                    onChange={(e) => handleToggleAutoSend(rec.id, e.target.checked)}
                  />
                </td>
                <td className="admin-greetings__actions">
                  <button type="button" onClick={() => handleSendNow(rec.id)} disabled={sendingId === rec.id}>
                    Email යවන්න
                  </button>
                  <button type="button" onClick={() => loadIntoForm(rec)}>
                    සංස්කරණය
                  </button>
                  <button type="button" onClick={() => handleDelete(rec.id)}>
                    මකන්න
                  </button>
                </td>
              </tr>
            ))}
            {recipients.length === 0 ? (
              <tr>
                <td colSpan={6} className="admin-greetings__empty">
                  තවමත් කිසිවක් එකතු කර නැත.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      )}
    </div>
  );
}
