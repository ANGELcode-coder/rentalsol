import { SUPPORT_WHATSAPP, digitsOnly, waLink } from './format';

const MESSAGES = {
  enquiry: {
    en: ({ title }) => `Hello, I am interested in "${title}" on SMOOTH. Please share more details.`,
    fr: ({ title }) => `Bonjour, je suis intéressé(e) par « ${title} » sur SMOOTH. Pouvez-vous m'en dire plus ?`
  },
  booking: {
    en: ({ ref, service }) =>
      `Hello SMOOTH, I need help with my service booking ${ref || ''}${service ? ` (${service})` : ''}.`.trim(),
    fr: ({ ref, service }) =>
      `Bonjour SMOOTH, j'ai besoin d'aide pour ma réservation ${ref || ''}${service ? ` (${service})` : ''}.`.trim()
  },
  concierge: {
    en: ({ ref, type }) =>
      `Hello SMOOTH, I need help with my concierge request ${ref || ''}${type ? ` (${type})` : ''}.`.trim(),
    fr: ({ ref, type }) =>
      `Bonjour SMOOTH, j'ai besoin d'aide pour ma demande de conciergerie ${ref || ''}${type ? ` (${type})` : ''}.`.trim()
  },
  support: {
    en: () => 'Hello Angel, I need SMOOTH support.',
    fr: () => "Bonjour Angel, j'ai besoin d'assistance SMOOTH."
  },
  projects: {
    en: () => 'Hello Angel, I would like to discuss a project or extra support on WhatsApp.',
    fr: () => "Bonjour Angel, je souhaite discuter d'un projet ou d'un support supplémentaire sur WhatsApp."
  }
};

export function whatsappText(lang, kind, vars = {}) {
  const table = MESSAGES[kind] || MESSAGES.support;
  const builder = table[lang] || table.en;
  return builder(vars);
}

export function whatsappHref(phone, lang, kind, vars = {}) {
  return waLink(phone || SUPPORT_WHATSAPP, whatsappText(lang, kind, vars));
}

export function cameroonWhatsAppDigits(phone) {
  let digits = digitsOnly(phone);
  if (digits.startsWith('0')) digits = `237${digits.slice(1)}`;
  if (digits && !digits.startsWith('237')) digits = `237${digits}`;
  return digits || SUPPORT_WHATSAPP;
}
