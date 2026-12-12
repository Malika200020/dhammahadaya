import { useEffect, useState } from 'react';
import {
  listSenasanayaAnnouncements,
  createSenasanayaAnnouncement,
  updateSenasanayaAnnouncement,
  deleteSenasanayaAnnouncement,
} from '../../api/senasanaya';
import { SenasanayaAdminNav } from '../../components/senasanaya/SenasanayaAdminNav';
import './SenasanayaAdminAnnouncementsPage.css';

function emptyForm() {
  return { title: '', message: '', is_urgent: false };
}

export function SenasanayaAdminAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  function reload() {
    return listSenasanayaAnnouncements()
      .then((d) => setAnnouncements(d.announcements))
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    reload();
  }, []);

  function updateField(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function startEdit(item) {
    setEditingId(item.id);
    setForm({ title: item.title, message: item.message, is_urgent: item.is_urgent });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm());
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.message.trim()) return;
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        await updateSenasanayaAnnouncement(editingId, form);
      } else {
        await createSenasanayaAnnouncement(form);
      }
      cancelEdit();
      reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`"${item.title}" දැනුම් දීම සියලුම ශාඛා පිවිසුම් වලින් ඉවත් කිරීම ස්ථිර කරන්න.`)) return;
    try {
      await deleteSenasanayaAnnouncement(item.id);
      reload();
    } catch (err) {
      setError(err.message);
    }
  }

  if (error && !announcements) return <p className="senasanaya-admin-announcements__error">{error}</p>;
  if (!announcements) return null;

  return (
    <>
      <SenasanayaAdminNav />
      <div className="senasanaya-admin-announcements">
        <section className="senasanaya-admin-announcements__form-card">
          <h2>{editingId ? 'දැනුම් දීම සංස්කරණය කරන්න' : 'සියලුම ශාඛා සේනාසන සඳහා නව දැනුම් දීමක් නිකුත් කරන්න'}</h2>
          <p className="senasanaya-admin-announcements__hint">
            මෙහි පළ කරන දැනුම් දීම් සියලුම ශාඛා සේනාසන පිවිසුම් පිටුවල සහ සේනාසන පුවරුවල දර්ශනය වේ.
          </p>
          <form onSubmit={handleSubmit} className="senasanaya-admin-announcements__form">
            <label>
              දැනුම් දීමේ මාතෘකාව *
              <input value={form.title} onChange={(e) => updateField('title', e.target.value)} required />
            </label>
            <label className="senasanaya-admin-announcements__checkbox">
              <input type="checkbox" checked={form.is_urgent} onChange={(e) => updateField('is_urgent', e.target.checked)} />
              හදිසි / විශේෂ දැනුම් දීමක් ලෙස සලකුණු කරන්න
            </label>
            <label>
              දැනුම් දීමේ විස්තරය *
              <textarea rows={3} value={form.message} onChange={(e) => updateField('message', e.target.value)} required />
            </label>
            {error ? <p className="senasanaya-admin-announcements__error">{error}</p> : null}
            <div className="senasanaya-admin-announcements__form-actions">
              {editingId ? (
                <button type="button" onClick={cancelEdit} className="senasanaya-admin-announcements__cancel-btn">
                  අවලංගු කරන්න
                </button>
              ) : null}
              <button type="submit" disabled={saving}>
                {editingId ? 'යාවත්කාලීන කරන්න' : 'දැනුම් දීම පළ කරන්න'}
              </button>
            </div>
          </form>
        </section>

        <section className="senasanaya-admin-announcements__list-card">
          <div className="senasanaya-admin-announcements__list-header">
            <h3>පළ කර ඇති දැනුම් දීම්</h3>
            <span>මුළු දැනුම් දීම්: {announcements.length}</span>
          </div>
          {announcements.length === 0 ? (
            <p className="senasanaya-admin-announcements__empty">තවමත් දැනුම් දීම් කිසිවක් පළ කර නොමැත.</p>
          ) : (
            announcements.map((item) => (
              <div key={item.id} className={`senasanaya-admin-announcements__row ${item.is_urgent ? 'senasanaya-admin-announcements__row--urgent' : ''}`}>
                <div>
                  <span className={`senasanaya-admin-announcements__tag ${item.is_urgent ? 'senasanaya-admin-announcements__tag--urgent' : ''}`}>
                    {item.is_urgent ? 'හදිසි / විශේෂ' : 'පොදු දැනුම් දීමක්'}
                  </span>
                  <h4>{item.title}</h4>
                  <p>{item.message}</p>
                  <div className="senasanaya-admin-announcements__row-meta">
                    පළ කළේ: {item.created_by} • {new Date(item.created_at).toLocaleString('si-LK')}
                  </div>
                </div>
                <div className="senasanaya-admin-announcements__row-actions">
                  <button type="button" onClick={() => startEdit(item)}>
                    සංස්කරණය
                  </button>
                  <button type="button" className="senasanaya-admin-announcements__delete-btn" onClick={() => handleDelete(item)}>
                    මකන්න
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </>
  );
}
