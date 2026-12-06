import { useTranslation } from '../i18n/LanguageContext';
import { aboutEn, aboutSi } from '../content/aboutContent';
import './Footer.css';

// Global public footer (build-spec §2.3). Mounted the same way as NavBar
// (see App.jsx's GlobalFooter) — every public page, no admin pages.
const DOMAINS = ['dhammahadaya.net', 'dhammahadaya.lk', 'dhammahadaya.org', 'dhamma-hadaya.com', 'dhamma-hadaya.org'];

export function Footer() {
  const { t, language } = useTranslation();
  // registrationNo lives in aboutContent.js (client-authored, verbatim) —
  // reused directly rather than copied into translations.js, so there's
  // still one source for it. Moved here from the About page's first card
  // (client request, 2026-12) since it's a site-wide legal detail, not
  // something specific to that one page.
  const registrationNo = (language === 'en' ? aboutEn : aboutSi).registrationNo;
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div className="site-footer__col">
          <p className="site-footer__brand">{t('footer.brand')}</p>
          <address className="site-footer__address">{t('footer.address')}</address>
        </div>

        <div className="site-footer__col">
          <p className="site-footer__heading">{t('footer.contactHeading')}</p>
          <a href="tel:+94702164642">{t('footer.mobile')}</a>
          <a href="tel:+94453134808">{t('footer.landPhone')}</a>
          <a href="mailto:dhammahadayasenasanaya@gmail.com">dhammahadayasenasanaya@gmail.com</a>
        </div>

        <div className="site-footer__col">
          <p className="site-footer__heading">{t('footer.alsoKnownAs')}</p>
          <p className="site-footer__domains">{DOMAINS.join(' · ')}</p>
        </div>
      </div>

      {/* Order here (not just visual styling) is what puts the
          registration number in the middle — site-footer__bottom is a
          flex row with justify-content: space-between across 3 items, so
          whichever one is the middle child lands in the middle slot
          (client request, 2026-12: it was on the left before). */}
      <div className="site-footer__bottom">
        <p>{t('footer.copyright', { endYear: new Date().getFullYear() })}</p>
        <p className="site-footer__reg-no">{registrationNo}</p>
        <p>
          {t('footer.reportErrors')}{' '}
          <a href="mailto:dhammahadayasenasanaya@gmail.com">dhammahadayasenasanaya@gmail.com</a>
        </p>
      </div>
    </footer>
  );
}
