import { useLanguage } from '../i18n/LanguageContext';
import {
  CONTACT_EMAIL,
  CONTACT_PHONE_DISPLAY,
  mailtoHref,
  supportWhatsAppHref,
  telHref
} from '../config/contact';

export default function ContactCta({ compact = false }) {
  const { t, lang } = useLanguage();
  return (
    <aside className={compact ? 'contact-cta compact' : 'contact-cta'} data-testid="contact-cta">
      <div>
        <strong>{t('contact.title')}</strong>
        <p>{t('contact.body')}</p>
      </div>
      <div className="contact-cta-actions">
        <a className="btn gold" href={supportWhatsAppHref(lang)} target="_blank" rel="noreferrer">
          {t('contact.whatsapp')}
        </a>
        <a className="btn secondary" href={telHref()}>
          {t('contact.call')}
        </a>
        <a className="btn secondary" href={mailtoHref('SMOOTH support')}>
          {CONTACT_EMAIL}
        </a>
      </div>
      <p className="meta">
        {CONTACT_PHONE_DISPLAY} · {CONTACT_EMAIL}
      </p>
    </aside>
  );
}
