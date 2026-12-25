const MAX_REGEX_INPUT = 80;

/**
 * Escape user-supplied text before interpolating it into a MongoDB $regex.
 * Caps length to reduce ReDoS risk from pathological patterns.
 */
export function escapeRegex(value, maxLen = MAX_REGEX_INPUT) {
  if (value === undefined || value === null) return '';
  const raw = String(value).slice(0, maxLen);
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Case-insensitive contains matcher with escaped user input. */
export function regexContains(value, maxLen = MAX_REGEX_INPUT) {
  return { $regex: escapeRegex(value, maxLen), $options: 'i' };
}
