import { sanitizeCity } from '../utils/city.js';

/** LocalStorage access that never throws (private mode, blocked storage, corrupted JSON). */
const PREFIX = 'atmosphere-atlas:';

export function readJson(key, fallback = null) {
  try {
    const raw = globalThis.localStorage?.getItem(PREFIX + key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJson(key, value) {
  try {
    globalThis.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const DEFAULT_PREFS = Object.freeze({
  lang: 'tr',
  tempUnit: 'c',
  windUnit: 'kmh',
  hour12: false,
  animations: null, // null = follow prefers-reduced-motion
  autoRotate: true,
  autoMood: true,
  clouds: true,
  sound: false,
  volume: 0.35
});

const ALLOWED = { lang: ['tr', 'en'], tempUnit: ['c', 'f'], windUnit: ['kmh', 'mph', 'ms'] };

/** Language for a first visit: the visitor's first preference that exists here, otherwise English. */
export function browserLang(languages = globalThis.navigator?.languages) {
  return [...(languages ?? [])].map((tag) => String(tag).toLowerCase().split('-')[0]).find((l) => ALLOWED.lang.includes(l)) ?? 'en';
}

/** Keeps known keys with valid values and replaces everything else with defaults. */
export function sanitizePrefs(raw, lang = DEFAULT_PREFS.lang) {
  const prefs = { ...DEFAULT_PREFS, lang };
  if (!raw || typeof raw !== 'object') return prefs;
  for (const [key, fallback] of Object.entries(DEFAULT_PREFS)) {
    const value = raw[key];
    if (ALLOWED[key]) {
      if (ALLOWED[key].includes(value)) prefs[key] = value;
    } else if (typeof fallback === 'number') {
      if (typeof value === 'number' && value >= 0 && value <= 1) prefs[key] = value;
    } else if (typeof value === 'boolean') prefs[key] = value; // `animations` may also stay null
  }
  // Browsers block audio before a gesture and the brief asks for silence by default.
  prefs.sound = false;
  return prefs;
}

export const MAX_FAVORITES = 24;
export const MAX_HISTORY = 12;
export function sanitizeCityList(raw, max = MAX_FAVORITES) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  return raw
    .map(sanitizeCity)
    .filter((c) => c && c.kind !== 'me' && !seen.has(c.id) && seen.add(c.id))
    .slice(0, max);
}
