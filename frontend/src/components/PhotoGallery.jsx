import { useEffect, useState } from 'react';
import { optimizeCloudinaryUrl } from '../utils/cloudinaryImage';
import { LoadingState } from './LoadingState';
import { useTranslation } from '../i18n/LanguageContext';
import './PhotoGallery.css';

function captionOf(img) {
  if (!img.image_date && !img.caption) return null;
  return (
    <>
      {img.image_date ? new Date(img.image_date).toLocaleDateString() : null}
      {img.image_date && img.caption ? ' — ' : null}
      {img.caption}
    </>
  );
}

// Generic admin-uploaded photo gallery — shared by Buddha Puja (§12), Katina
// (§11), About (§14), and the two static documents (Honorable Tribute,
// Siri Sugatha Sasana Bandumathi). Takes plain {image_url, image_date,
// caption} rows; no section-specific logic beyond the `featured` toggle.
//
// `featured` (client request, 2026-12, Honorable Tribute & Siri Sugatha
// Sasana Bandumathi only — "Main Large image and other images clickable,
// click and view one by one") swaps the plain grid for a large first image
// + thumbnail strip, and makes every image open a full-screen lightbox
// with next/prev navigation through the whole set. Default is false so
// Buddha Puja/Katina/About keep their original plain-grid, non-clickable
// look unchanged.
export function PhotoGallery({ images, loading = false, featured = false }) {
  const { t } = useTranslation();
  const [openIndex, setOpenIndex] = useState(null);

  useEffect(() => {
    if (openIndex === null || images.length === 0) return;
    function onKeyDown(e) {
      if (e.key === 'Escape') setOpenIndex(null);
      else if (e.key === 'ArrowRight') setOpenIndex((i) => (i + 1) % images.length);
      else if (e.key === 'ArrowLeft') setOpenIndex((i) => (i - 1 + images.length) % images.length);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openIndex, images.length]);

  if (loading && images.length === 0) return <LoadingState message={t('photoGallery.loading')} />;
  if (images.length === 0) return null;

  if (!featured) {
    return (
      <div className="photo-gallery">
        {images.map((img) => (
          <figure key={img.id} className="photo-gallery__item">
            <img src={optimizeCloudinaryUrl(img.image_url)} alt={img.caption ?? ''} loading="lazy" />
            {captionOf(img) ? <figcaption>{captionOf(img)}</figcaption> : null}
          </figure>
        ))}
      </div>
    );
  }

  const [main, ...rest] = images;

  return (
    <div className="photo-gallery photo-gallery--featured">
      <figure className="photo-gallery__main" onClick={() => setOpenIndex(0)}>
        <img src={optimizeCloudinaryUrl(main.image_url)} alt={main.caption ?? ''} loading="lazy" />
        {captionOf(main) ? <figcaption>{captionOf(main)}</figcaption> : null}
      </figure>

      {rest.length > 0 ? (
        <div className="photo-gallery__thumbs">
          {rest.map((img, i) => (
            <figure key={img.id} className="photo-gallery__item" onClick={() => setOpenIndex(i + 1)}>
              <img src={optimizeCloudinaryUrl(img.image_url)} alt={img.caption ?? ''} loading="lazy" />
              {captionOf(img) ? <figcaption>{captionOf(img)}</figcaption> : null}
            </figure>
          ))}
        </div>
      ) : null}

      {openIndex !== null ? (
        <div
          className="photo-gallery__lightbox"
          role="dialog"
          aria-modal="true"
          onClick={() => setOpenIndex(null)}
        >
          <button
            type="button"
            className="photo-gallery__lightbox-close"
            onClick={(e) => {
              e.stopPropagation();
              setOpenIndex(null);
            }}
            aria-label={t('photoGallery.close')}
          >
            &times;
          </button>

          {images.length > 1 ? (
            <button
              type="button"
              className="photo-gallery__lightbox-nav photo-gallery__lightbox-nav--prev"
              onClick={(e) => {
                e.stopPropagation();
                setOpenIndex((i) => (i - 1 + images.length) % images.length);
              }}
              aria-label={t('photoGallery.previous')}
            >
              &#8249;
            </button>
          ) : null}

          <figure className="photo-gallery__lightbox-figure" onClick={(e) => e.stopPropagation()}>
            <img
              className="photo-gallery__lightbox-img"
              src={optimizeCloudinaryUrl(images[openIndex].image_url)}
              alt={images[openIndex].caption ?? ''}
            />
            {captionOf(images[openIndex]) ? (
              <figcaption className="photo-gallery__lightbox-caption">{captionOf(images[openIndex])}</figcaption>
            ) : null}
          </figure>

          {images.length > 1 ? (
            <button
              type="button"
              className="photo-gallery__lightbox-nav photo-gallery__lightbox-nav--next"
              onClick={(e) => {
                e.stopPropagation();
                setOpenIndex((i) => (i + 1) % images.length);
              }}
              aria-label={t('photoGallery.next')}
            >
              &#8250;
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
