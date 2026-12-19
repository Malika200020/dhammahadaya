import { useState } from 'react';
import './SenasanayaPhotoUpload.css';

// Phase 9: a small, self-contained photo widget shared by the advisor
// and resident cards. onUpload/onRemove are the page's own API calls
// (uploadAdvisorPhoto/uploadResidentPhoto, etc.) — this component only
// owns the file-picking and busy/error state, not the request itself,
// so it stays usable for either record type unchanged.
export function SenasanayaPhotoUpload({ photoUrl, canEdit, onUpload, onRemove }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await onUpload(file);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    if (!window.confirm('ඡායාරූපය ඉවත් කරන්න ද?')) return;
    setBusy(true);
    setError(null);
    try {
      await onRemove();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="senasanaya-photo">
      <div className="senasanaya-photo__preview">
        {photoUrl ? <img src={photoUrl} alt="" /> : <span className="senasanaya-photo__placeholder">ඡායාරූපයක් නැත</span>}
      </div>
      {canEdit ? (
        <div className="senasanaya-photo__actions">
          <label className="senasanaya-photo__upload-btn">
            {busy ? '...' : photoUrl ? 'ඡායාරූපය වෙනස් කරන්න' : 'ඡායාරූපයක් එක් කරන්න'}
            <input type="file" accept="image/*" onChange={handleFileChange} disabled={busy} hidden />
          </label>
          {photoUrl ? (
            <button type="button" className="senasanaya-photo__remove-btn" onClick={handleRemove} disabled={busy}>
              ඉවත් කරන්න
            </button>
          ) : null}
        </div>
      ) : null}
      {error ? <p className="senasanaya-photo__error">{error}</p> : null}
    </div>
  );
}
