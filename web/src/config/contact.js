/** Official SMOOTH / Angel contact details used across the web app. */

export const CONTACT_NAME = 'Angel';

export const CONTACT_PHONE_DISPLAY = '+237 681 286 500';
export const CONTACT_PHONE_E164 = '+237681286500';
export const CONTACT_WHATSAPP_DIGITS = '237681286500';
export const CONTACT_EMAIL = 'ngohangelzee@gmail.com';

export const CONTACT_WHATSAPP_BASE = `https://wa.me/${CONTACT_WHATSAPP_DIGITS}`;

const WHATSAPP_MESSAGES = {
  support: {
    en: 'Hello Angel, I need SMOOTH support.',
    fr: "Bonjour Angel, j'ai besoin d'assistance SMOOTH."
  },
  projects: {
    en: 'Hello Angel, I would like to discuss a project or extra support on WhatsApp.',
    fr: "Bonjour Angel, je souhaite discuter d'un projet ou d'un support supplémentaire sur WhatsApp."
  },
  supportAndProjects: {
    en: 'Hello Angel, I am contacting you from SMOOTH for support or a project.',
    fr: 'Bonjour Angel, je vous contacte depuis SMOOTH pour du support ou un projet.'
  }
};

export function whatsappPrefill(lang = 'en', kind = 'supportAndProjects') {
  const table = WHATSAPP_MESSAGES[kind] || WHATSAPP_MESSAGES.supportAndProjects;
  return table[lang] || table.en;
}

export function whatsappHref(text) {
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `${CONTACT_WHATSAPP_BASE}${query}`;
}

export function supportWhatsAppHref(lang = 'en', kind = 'supportAndProjects') {
  return whatsappHref(whatsappPrefill(lang, kind));
}

export function telHref() {
  return `tel:${CONTACT_PHONE_E164}`;
}

export function mailtoHref(subject) {
  const query = subject ? `?subject=${encodeURIComponent(subject)}` : '';
  return `mailto:${CONTACT_EMAIL}${query}`;
}
