import { useLanguage } from '../i18n/LanguageContext';
import { whatsappHref } from '../utils/whatsapp';

export default function WhatsAppButton({ phone, kind = 'support', vars, className = 'btn', children }) {
  const { t, lang } = useLanguage();
  return (
    <a className={className} href={whatsappHref(phone, lang, kind, vars)} target="_blank" rel="noreferrer">
      {children || t('whatsapp.chat')}
    </a>
  );
}
