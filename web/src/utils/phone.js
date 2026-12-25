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
  return /^2376\d{8}$/.test(normalizeCameroonPhone(phone));
}

export function formatCameroonPhoneInput(phone) {
  const digits = normalizeCameroonPhone(phone);
  if (!/^2376\d{8}$/.test(digits)) return phone;
  return `+237 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`;
}

export function detectCameroonOperator(phone) {
  const digits = normalizeCameroonPhone(phone);
  if (!/^2376\d{8}$/.test(digits)) return null;
  const prefix3 = Number(digits.slice(3, 6));
  const prefix2 = digits.slice(3, 5);
  if (prefix2 === '67' || (prefix3 >= 650 && prefix3 <= 654) || (prefix3 >= 680 && prefix3 <= 683)) {
    return 'mtn_momo';
  }
  if (prefix2 === '69' || (prefix3 >= 655 && prefix3 <= 659) || (prefix3 >= 685 && prefix3 <= 689)) {
    return 'orange_money';
  }
  return null;
}
