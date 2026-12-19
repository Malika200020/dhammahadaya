import { useEffect, useState } from 'react';
import { listSenasanayaAuditLog } from '../../api/senasanaya';
import { SenasanayaAdminNav } from '../../components/senasanaya/SenasanayaAdminNav';
import './SenasanayaAuditLogPage.css';

// Phase 12: root-only (the backend 403s anyone else; this page is also
// never linked from SenasanayaAdminNav for a non-root session, matching
// the prototype's isSudassiMaster()-gated audit tab).
const ACTION_LABELS = {
  'monastery.login': 'සේනාසනයක් පිවිසුනි',
  'admin.login': 'පරිපාලකයෙක් පිවිසුනි',
  'password.forced_change': 'මුරපදය (ප්‍රථම වරට / යළි පිහිටුවීමෙන් පසු) වෙනස් කළා',
  'password.change_own': 'තමන්ගේම මුරපදය වෙනස් කළා',
  'monastery.info.update': 'සේනාසනයේ තොරතුරු සංස්කරණය කළා',
  'monastery.info.clear': 'සේනාසනයේ තොරතුරු මකා දැම්මා',
  'monastery.create': 'නව සේනාසනයක් එක් කළා',
  'monastery.reset_password': 'සේනාසනයක මුරපදය යළි පිහිටුවුවා',
  'monastery.rename': 'සේනාසනයක නම වෙනස් කළා',
  'monastery.delete': 'සේනාසනයක් ඉවත් කළා',
  'admin.create': 'නව පරිපාලකයෙක් එක් කළා',
  'admin.reset_password': 'පරිපාලකයෙකුගේ මුරපදය යළි පිහිටුවුවා',
  'admin.delete': 'පරිපාලකයෙක් ඉවත් කළා',
  'advisor.create': 'අනුශාසක හිමියෙක් එක් කළා',
  'advisor.update': 'අනුශාසක හිමියෙකුගේ තොරතුරු සංස්කරණය කළා',
  'advisor.delete': 'අනුශාසක හිමියෙකු ඉවත් කළා',
  'advisor.photo.upload': 'අනුශාසක හිමියෙකුගේ ඡායාරූපය එක් කළා',
  'advisor.photo.remove': 'අනුශාසක හිමියෙකුගේ ඡායාරූපය ඉවත් කළා',
  'resident.create': 'නේවාසික හිමියෙක් එක් කළා',
  'resident.update': 'නේවාසික හිමියෙකුගේ තොරතුරු සංස්කරණය කළා',
  'resident.delete': 'නේවාසික හිමියෙකු ඉවත් කළා',
  'resident.photo.upload': 'නේවාසික හිමියෙකුගේ ඡායාරූපය එක් කළා',
  'resident.photo.remove': 'නේවාසික හිමියෙකුගේ ඡායාරූපය ඉවත් කළා',
  'resident.admin_note.update': 'නේවාසික හිමියෙකුගේ Super Admin සටහන වෙනස් කළා',
  'resident.transfer': 'නේවාසික හිමියෙකු වෙනත් සේනාසනයකට මාරු කළා',
  'resident.promote_to_advisor': 'නේවාසික හිමියෙකු අනුශාසක ලෙස පත් කළා',
  'announcement.create': 'දැනුම් දීමක් එක් කළා',
  'announcement.update': 'දැනුම් දීමක් සංස්කරණය කළා',
  'announcement.delete': 'දැනුම් දීමක් ඉවත් කළා',
  'request.create': 'ඉල්ලීමක් (සංස්කරණය/මකාදැමීම) යවන ලදී',
  'request.approve': 'ඉල්ලීමක් අනුමත කළා',
  'request.reject': 'ඉල්ලීමක් ප්‍රතික්ෂේප කළා',
};

const ACTOR_LABELS = {
  admin: 'පරිපාලක',
  monastery: 'සේනාසනය',
  unknown: 'නොදනී',
};

function formatTimestamp(iso) {
  return new Date(iso).toLocaleString('si-LK', { dateStyle: 'medium', timeStyle: 'medium' });
}

export function SenasanayaAuditLogPage() {
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState(null);
  const [limit, setLimit] = useState(200);

  function load() {
    setError(null);
    listSenasanayaAuditLog(limit)
      .then((d) => setEntries(d.entries))
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limit]);

  return (
    <>
      <SenasanayaAdminNav />
      <div className="senasanaya-audit-log">
        <div className="senasanaya-audit-log__header">
          <h1>විගණන ලොගය</h1>
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
            <option value={100}>මෑත ක්‍රියා 100</option>
            <option value={200}>මෑත ක්‍රියා 200</option>
            <option value={500}>මෑත ක්‍රියා 500</option>
          </select>
        </div>
        <p className="senasanaya-audit-log__hint">
          මෙය සම්පූර්ණ ලෙඛනයට ඇතුළත් කරන, වෙනස් කරන, මකා දමන සෑම ක්‍රියාවක්ම පෙන්වයි — මූල පරිපාලකයන්ට පමණක් පෙනේ.
        </p>

        {error ? <p className="senasanaya-audit-log__error">{error}</p> : null}
        {!entries ? null : entries.length === 0 ? (
          <p className="senasanaya-audit-log__empty">තවම විගණන වාර්තා නැත.</p>
        ) : (
          <table className="senasanaya-audit-log__table">
            <thead>
              <tr>
                <th>වේලාව</th>
                <th>සිදු කළේ</th>
                <th>ක්‍රියාව</th>
                <th>විස්තර</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="senasanaya-audit-log__time">{formatTimestamp(e.created_at)}</td>
                  <td>
                    <span className={`senasanaya-audit-log__actor-badge senasanaya-audit-log__actor-badge--${e.actor_type}`}>
                      {ACTOR_LABELS[e.actor_type] || e.actor_type}
                    </span>{' '}
                    {e.actor_label}
                  </td>
                  <td>{ACTION_LABELS[e.action] || e.action}</td>
                  <td className="senasanaya-audit-log__details">
                    {e.details && Object.keys(e.details).length > 0 ? JSON.stringify(e.details) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
