import { useEffect, useState } from 'react';
import { getPublicAnnouncements } from '../../api/senasanaya';
import './SenasanayaAnnouncementsBanner.css';

// Shown on the login page before anyone signs in, and again inside the
// monastery dashboard — same data, same component, matching the
// prototype's loginAnnouncementsCard / portalAnnouncementsBanner (two
// places, one underlying announcements list).
export function SenasanayaAnnouncementsBanner() {
  const [announcements, setAnnouncements] = useState([]);

  useEffect(() => {
    getPublicAnnouncements()
      .then((d) => setAnnouncements(d.announcements))
      .catch(() => {});
  }, []);

  if (announcements.length === 0) return null;

  return (
    <div className="senasanaya-announcements-banner">
      <div className="senasanaya-announcements-banner__header">
        දැනුම් දීම් <span>({announcements.length})</span>
      </div>
      {announcements.map((a) => (
        <div key={a.id} className={`senasanaya-announcements-banner__item ${a.is_urgent ? 'senasanaya-announcements-banner__item--urgent' : ''}`}>
          <div className="senasanaya-announcements-banner__item-head">
            {a.is_urgent ? <span className="senasanaya-announcements-banner__urgent-tag">විශේෂ</span> : null}
            <h4>{a.title}</h4>
          </div>
          <p>{a.message}</p>
        </div>
      ))}
    </div>
  );
}
