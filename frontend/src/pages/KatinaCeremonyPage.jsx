import { useEffect, useMemo, useState } from 'react';
import { listKatinaYears } from '../api/katina';
import { getGallery } from '../api/galleries';
import { PhotoGallery } from '../components/PhotoGallery';
import { LoadingState } from '../components/LoadingState';
import { useTranslation } from '../i18n/LanguageContext';
import './KatinaCeremonyPage.css';

function YearSection({ year, organizers, isCurrent }) {
  const { t } = useTranslation();
  const [images, setImages] = useState([]);
  const [imagesLoading, setImagesLoading] = useState(true);

  useEffect(() => {
    getGallery('katina', year)
      .then((d) => setImages(d.images))
      .catch(() => setImages([]))
      .finally(() => setImagesLoading(false));
  }, [year]);

  return (
    <section className={`katina__year card${isCurrent ? ' katina__year--current' : ''}`}>
      {isCurrent ? <span className="katina__current-badge">{t('katina.currentYearBadge')}</span> : null}
      <h2>{year}</h2>
      <h3 className="katina__organizers-heading">{t('katina.organizers')}</h3>
      {organizers.length > 0 ? (
        <ul className="katina__organizers">
          {organizers.map((name, i) => (
            <li key={i}>{name}</li>
          ))}
        </ul>
      ) : (
        <p className="katina__no-organizers">{t('katina.organizersTba')}</p>
      )}
      <PhotoGallery images={images} loading={imagesLoading} />
    </section>
  );
}

// build-spec §11 — organizers + a photo gallery per Katina ceremony year.
// The gallery reuses gallery_images from step 7, scoped via
// gallery_key=<year>, exactly what that per-year scoping was built for.
export function KatinaCeremonyPage() {
  const { t } = useTranslation();
  const [years, setYears] = useState([]);
  const [yearsLoading, setYearsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    listKatinaYears()
      .then((d) => setYears(d.years))
      .catch(setError)
      .finally(() => setYearsLoading(false));
  }, []);

  // Pin the current year's ceremony to the top (client request, 2026-12) —
  // computed from today's real date, not stored anywhere, so which card is
  // "current" (and therefore pinned/highlighted) moves on its own as the
  // calendar year changes, with no content or code update needed. Below
  // it, every other year keeps the ordering the API already returns (year
  // DESC — see katina.js), so a future year like 2031 still sorts above
  // older ones among the rest, exactly as before.
  const orderedYears = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const current = years.filter((y) => y.year === currentYear);
    const rest = years.filter((y) => y.year !== currentYear);
    return [...current, ...rest];
  }, [years]);

  return (
    <div className="katina">
      <h1>{t('katina.pageTitle')}</h1>
      {error ? <p className="katina__error">{error.message}</p> : null}
      {yearsLoading ? <LoadingState message={t('common.loadingColdStart')} /> : null}
      {!yearsLoading && years.length === 0 ? <p className="katina__empty">{t('katina.noYearsYet')}</p> : null}
      {orderedYears.map((y) => (
        <YearSection key={y.year} year={y.year} organizers={y.organizers} isCurrent={y.year === new Date().getFullYear()} />
      ))}
    </div>
  );
}
