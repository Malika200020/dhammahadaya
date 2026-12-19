import { useEffect, useState } from 'react';
import { getMyMonastery, listMyAdvisors, listMyResidents } from '../../api/senasanaya';
import {
  RESIDENT_PRINT_STATUS_OPTIONS,
  buildAdvisorsSection,
  buildMonasteryInfoSection,
  buildResidentsSection,
  printSenasanayaArea,
} from './senasanayaPrintContent';
import './SenasanayaPrintModal.css';

// Monastery-side print dialog (Phase 6), replacing the plain
// window.print() this section never actually had — modeled on the
// client's printModal in docs/Fix_Print_Functionality.html: section
// checkboxes + presets + sub-filters, fetched fresh each time it opens
// so it always reflects the latest saved data.
export function SenasanayaPrintModal({ onClose }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [monastery, setMonastery] = useState(null);
  const [advisors, setAdvisors] = useState([]);
  const [residents, setResidents] = useState([]);

  const [chkSenasana, setChkSenasana] = useState(true);
  const [chkAdvisors, setChkAdvisors] = useState(true);
  const [advisorFilter, setAdvisorFilter] = useState('ALL');
  const [chkResidents, setChkResidents] = useState(true);
  const [residentStatusFilter, setResidentStatusFilter] = useState('ALL');
  const [singleResidentId, setSingleResidentId] = useState('');

  useEffect(() => {
    Promise.all([getMyMonastery(), listMyAdvisors(), listMyResidents()])
      .then(([m, a, r]) => {
        setMonastery(m.monastery);
        setAdvisors(a.advisors);
        setResidents(r.residents);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  function applyPreset(preset) {
    if (preset === 'ALL') {
      setChkSenasana(true);
      setChkAdvisors(true);
      setChkResidents(true);
    } else if (preset === 'SENASANA') {
      setChkSenasana(true);
      setChkAdvisors(false);
      setChkResidents(false);
    } else if (preset === 'ADVISORS') {
      setChkSenasana(false);
      setChkAdvisors(true);
      setChkResidents(false);
    } else if (preset === 'ACTIVE_RESIDENTS') {
      setChkSenasana(false);
      setChkAdvisors(false);
      setChkResidents(true);
      setResidentStatusFilter('ACTIVE');
      setSingleResidentId('');
    }
    setError(null);
  }

  function handlePrint() {
    if (!chkSenasana && !chkAdvisors && !chkResidents) {
      setError('කරුණාකර මුද්‍රණය කිරීමට අවම වශයෙන් එක් කොටසක්වත් තෝරන්න.');
      return;
    }
    let body = '';
    if (chkSenasana) body += buildMonasteryInfoSection(monastery);
    if (chkAdvisors) body += buildAdvisorsSection(advisors, advisorFilter);
    if (chkResidents) body += buildResidentsSection(residents, residentStatusFilter, singleResidentId);
    printSenasanayaArea(monastery?.name || 'සේනාසනය', body);
    onClose();
  }

  return (
    <div className="senasanaya-print-modal__overlay" onClick={onClose}>
      <div className="senasanaya-print-modal" onClick={(e) => e.stopPropagation()}>
        <div className="senasanaya-print-modal__header">
          <div>
            <h3>වාර්තාව මුද්‍රණය කරන්න</h3>
            <p>මුද්‍රණය කිරීමට අවශ්‍ය කොටස් වෙන වෙනම හෝ එකතුවක් ලෙස තෝරන්න</p>
          </div>
          <button type="button" onClick={onClose} aria-label="වසන්න">
            &times;
          </button>
        </div>

        {loading ? (
          <p className="senasanaya-print-modal__loading">පූරණය වෙමින්...</p>
        ) : (
          <div className="senasanaya-print-modal__body">
            <div className="senasanaya-print-modal__presets">
              <button type="button" onClick={() => applyPreset('ALL')}>
                සියල්ල එකතුවක් ලෙස
              </button>
              <button type="button" onClick={() => applyPreset('SENASANA')}>
                සේනාසනය පමණක්
              </button>
              <button type="button" onClick={() => applyPreset('ADVISORS')}>
                අනුශාසක හිමිවරුන් පමණක්
              </button>
              <button type="button" onClick={() => applyPreset('ACTIVE_RESIDENTS')}>
                වැඩ සිටින හිමිවරුන් පමණක්
              </button>
            </div>

            <label className="senasanaya-print-modal__checkbox">
              <input type="checkbox" checked={chkSenasana} onChange={(e) => setChkSenasana(e.target.checked)} />
              <span>සේනාසනය / විහාරස්ථානය පිළිබඳ තොරතුරු</span>
            </label>

            <label className="senasanaya-print-modal__checkbox">
              <input type="checkbox" checked={chkAdvisors} onChange={(e) => setChkAdvisors(e.target.checked)} />
              <span>අනුශාසක ස්වාමීන් වහන්සේලා</span>
            </label>
            {chkAdvisors ? (
              <div className="senasanaya-print-modal__sub-filter">
                <label>
                  අනුශාසක හිමිවරුන් පෙරහන් (Filter):
                  <select value={advisorFilter} onChange={(e) => setAdvisorFilter(e.target.value)}>
                    <option value="ALL">සියලු අනුශාසක හිමිවරුන් (වර්තමාන සහ හිටපු)</option>
                    <option value="CURRENT">වර්තමාන අනුශාසක ස්වාමීන් වහන්සේ පමණක්</option>
                    <option value="FORMER">කලින් වැඩ සිටි අනුශාසක හිමිවරුන් පමණක්</option>
                  </select>
                </label>
              </div>
            ) : null}

            <label className="senasanaya-print-modal__checkbox">
              <input type="checkbox" checked={chkResidents} onChange={(e) => setChkResidents(e.target.checked)} />
              <span>සේනාසනයේ වැඩ සිටින ස්වාමීන් වහන්සේලාගේ පෞද්ගලික හා පැවිදි තොරතුරු</span>
            </label>
            {chkResidents ? (
              <div className="senasanaya-print-modal__sub-filter">
                <label>
                  තත්ත්වය අනුව පෙරහන් (Status Filter):
                  <select
                    value={residentStatusFilter}
                    onChange={(e) => {
                      setResidentStatusFilter(e.target.value);
                      setSingleResidentId('');
                    }}
                  >
                    {RESIDENT_PRINT_STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  විශේෂිත ස්වාමීන් වහන්සේ නමක් පමණක් තෝරන්න (විකල්ප):
                  <select value={singleResidentId} onChange={(e) => setSingleResidentId(e.target.value)}>
                    <option value="">-- පෙරහන් කළ සියලුම ස්වාමීන් වහන්සේලා --</option>
                    {residents.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.full_name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}

            {error ? <p className="senasanaya-print-modal__error">{error}</p> : null}

            <div className="senasanaya-print-modal__actions">
              <button type="button" className="senasanaya-print-modal__cancel-btn" onClick={onClose}>
                අවලංගු කරන්න
              </button>
              <button type="button" className="senasanaya-print-modal__print-btn" onClick={handlePrint}>
                තෝරාගත් කොටස් මුද්‍රණය කරන්න
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
