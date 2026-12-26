import {
  CONTACT_EMAIL,
  CONTACT_PHONE_DISPLAY,
  CONTACT_PHONE_E164,
  CONTACT_WHATSAPP_DIGITS
} from '../config/contact';

export const CITIES = ['Douala', 'Yaoundé', 'Bamenda', 'Buea', 'Limbe', 'Bafoussam', 'Kribi'];

export const LISTING_TYPES = [
  'apartment',
  'flat',
  'studio',
  'house',
  'villa',
  'duplex',
  'furnished',
  'guest_house',
  'commercial',
  'office',
  'shop',
  'land',
  'other'
];

export const LISTING_STATUSES = ['rent', 'sale', 'short', 'long'];

export const JOB_CATEGORIES = [
  'hospitality',
  'administration',
  'sales',
  'information_technology',
  'construction',
  'healthcare',
  'domestic',
  'security',
  'transportation',
  'customer_service',
  'other'
];

export const JOB_TYPES = ['full_time', 'part_time', 'contract', 'temporary', 'internship', 'remote'];

export const SUPPORT_PHONE = CONTACT_PHONE_DISPLAY;
export const SUPPORT_PHONE_E164 = CONTACT_PHONE_E164;
export const SUPPORT_WHATSAPP = CONTACT_WHATSAPP_DIGITS;
export const SUPPORT_EMAIL = CONTACT_EMAIL;

export function formatFcfa(amount, lang = 'en') {
  const value = Math.round(Number(amount) || 0);
  const formatted = new Intl.NumberFormat(lang === 'fr' ? 'fr-CM' : 'en-CM', {
    maximumFractionDigits: 0
  }).format(value);
  return `${formatted} FCFA`;
}

export function digitsOnly(phone) {
  return String(phone || '').replace(/\D/g, '');
}

export function waLink(phone, text) {
  let digits = digitsOnly(phone);
  if (!digits) digits = SUPPORT_WHATSAPP;
  if (digits.startsWith('0')) digits = `237${digits.slice(1)}`;
  if (!digits.startsWith('237')) digits = `237${digits}`;
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${digits}${query}`;
}

export function telLink(phone) {
  const digits = digitsOnly(phone) || digitsOnly(SUPPORT_PHONE_E164);
  return `tel:+${digits.startsWith('237') ? digits : `237${digits}`}`;
}

export function mailtoLink(email = SUPPORT_EMAIL) {
  return `mailto:${email || SUPPORT_EMAIL}`;
}

export function labelize(value) {
  return String(value || '')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}
