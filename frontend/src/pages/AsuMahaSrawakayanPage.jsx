import { asuMahaSrawakayanHeader, asuMahaSrawakayanParagraphs } from '../content/homeContent';
import './AsuMahaSrawakayanPage.css';

// The first 9 paragraphs are the devotional dedication/disclaimer block;
// everything from index 9 on is the actual 80-great-disciples listing —
// split here (client request, 2026-12: "put the below text... inside a
// different card and center", where "the below" was only that dedication
// block) rather than in content/homeContent.js, so the original array
// stays a single verbatim copy of the source text with no re-transcription.
const INTRO_PARAGRAPH_COUNT = 9;

// build-spec §5.3 — a single long static page (NOT the Article-list
// pattern), no [ADMIN] capability in the spec, so it's frontend-only
// content like About/Buddha-Puja's dedication text — no DB table.
export function AsuMahaSrawakayanPage() {
  const introParagraphs = asuMahaSrawakayanParagraphs.slice(0, INTRO_PARAGRAPH_COUNT);
  const listParagraphs = asuMahaSrawakayanParagraphs.slice(INTRO_PARAGRAPH_COUNT);

  return (
    <div className="asu-maha">
      <h1>{asuMahaSrawakayanHeader}</h1>
      <img
        className="asu-maha__image"
        src="/images/80-මහා-ශ්_රාවක-picture.jpg"
        alt={asuMahaSrawakayanHeader}
      />
      {/* [CONTENT — Sinhala, migrate verbatim] build-spec §5.3 */}
      <div className="asu-maha__intro card">
        {introParagraphs.map((paragraph, i) => (
          <p key={i}>{paragraph}</p>
        ))}
      </div>
      <div className="asu-maha__body card">
        {listParagraphs.map((paragraph, i) => (
          <p key={i}>{paragraph}</p>
        ))}
      </div>
    </div>
  );
}
