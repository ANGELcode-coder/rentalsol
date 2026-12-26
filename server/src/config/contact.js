export const CONTACT_NAME = 'Angel';
export const CONTACT_PHONE_DISPLAY = '+237 681 286 500';
export const CONTACT_PHONE_E164 = '+237681286500';
export const CONTACT_WHATSAPP_DIGITS = '237681286500';
export const CONTACT_EMAIL = 'ngohangelzee@gmail.com';
export const CONTACT_WHATSAPP_URL = `https://wa.me/${CONTACT_WHATSAPP_DIGITS}`;

export function contactHandoff(language = 'en') {
  if (language === 'fr') {
    return `Pour un support plus poussé ou un projet, contactez Angel sur WhatsApp ${CONTACT_PHONE_DISPLAY} (${CONTACT_WHATSAPP_URL}) ou par e-mail ${CONTACT_EMAIL}.`;
  }
  return `For more support or projects, contact Angel on WhatsApp ${CONTACT_PHONE_DISPLAY} (${CONTACT_WHATSAPP_URL}) or by email at ${CONTACT_EMAIL}.`;
}
