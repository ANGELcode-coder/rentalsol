const CAMEROON_MOBILE = /^2376\d{8}$/;

export function digitsOnly(phone) {
  return String(phone || '').replace(/\D/g, '');
}

export function normalizeCameroonPhone(phone) {
  let digits = digitsOnly(phone);
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 10) digits = `237${digits.slice(1)}`;
  if (digits.length === 9 && digits.startsWith('6')) digits = `237${digits}`;
  return digits;
}

export function isValidCameroonMobile(phone) {
  return CAMEROON_MOBILE.test(normalizeCameroonPhone(phone));
}

export function formatCameroonPhone(phone) {
  const digits = normalizeCameroonPhone(phone);
  if (!CAMEROON_MOBILE.test(digits)) return String(phone || '');
  return `+237 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`;
}

/**
 * Detect MTN vs Orange from Cameroon mobile prefixes.
 * MTN: 67x, 650-654, 680-683
 * Orange: 69x, 655-659, 685-689
 */
export function detectCameroonOperator(phone) {
  const digits = normalizeCameroonPhone(phone);
  if (!CAMEROON_MOBILE.test(digits)) return null;
  const prefix3 = digits.slice(3, 6);
  const prefix2 = digits.slice(3, 5);
  const n = Number(prefix3);

  if (prefix2 === '67' || (n >= 650 && n <= 654) || (n >= 680 && n <= 683)) return 'mtn_momo';
  if (prefix2 === '69' || (n >= 655 && n <= 659) || (n >= 685 && n <= 689)) return 'orange_money';
  return null;
}

export function toMsisdn(phone) {
  return normalizeCameroonPhone(phone);
}
