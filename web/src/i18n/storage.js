const STORAGE_KEY = 'smooth_lang';

export function getStoredLanguage() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'fr' ? 'fr' : 'en';
  } catch {
    return 'en';
  }
}

export function persistLanguage(lang) {
  localStorage.setItem(STORAGE_KEY, lang === 'fr' ? 'fr' : 'en');
}
