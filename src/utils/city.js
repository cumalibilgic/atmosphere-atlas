/** Validation and formatting of the one "city" shape used across the app. */
export const isLatitude = (v) => typeof v === 'number' && Number.isFinite(v) && v >= -90 && v <= 90;
export const isLongitude = (v) => typeof v === 'number' && Number.isFinite(v) && v >= -180 && v <= 180;

const text = (v, max = 80) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, max) : '');

export function isTimeZone(zone) {
  if (typeof zone !== 'string' || !zone) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Returns a clean city object, or null when the coordinates are unusable. */
export function sanitizeCity(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const latitude = Number(raw.latitude ?? NaN);
  const longitude = Number(raw.longitude ?? NaN);
  if (raw.latitude === null || raw.longitude === null || !isLatitude(latitude) || !isLongitude(longitude)) return null;
  const code = text(raw.countryCode, 2).toUpperCase();
  const city = {
    id: text(String(raw.id ?? ''), 40) || coordId(latitude, longitude),
    name: text(raw.name),
    admin: text(raw.admin),
    country: text(raw.country),
    countryCode: /^[A-Z]{2}$/.test(code) ? code : '',
    latitude,
    longitude,
    timezone: isTimeZone(raw.timezone) ? raw.timezone : ''
  };
  if (raw.nameTr) city.nameTr = text(raw.nameTr);
  // kind: 'place' (named), 'point' (clicked on the globe) or 'me' (browser location, never stored)
  city.kind = ['point', 'me'].includes(raw.kind) ? raw.kind : city.name ? 'place' : 'point';
  return city;
}

export const coordId = (lat, lon) => `p${lat.toFixed(2)}_${lon.toFixed(2)}`;
export const sameCity = (a, b) => Boolean(a && b && a.id === b.id);

export function countryName(city, lang) {
  if (city.countryCode) {
    try {
      const name = new Intl.DisplayNames([lang], { type: 'region' }).of(city.countryCode);
      if (name && name !== city.countryCode) return name;
    } catch {
      /* fall through to the stored name */
    }
  }
  return city.country;
}

const COMPASS = { tr: ['K', 'G', 'D', 'B'], en: ['N', 'S', 'E', 'W'] };
export function formatCoords({ latitude, longitude }, lang = 'tr', digits = 2) {
  const [n, s, e, w] = COMPASS[lang] ?? COMPASS.en;
  const f = (v) => new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(v));
  return `${f(latitude)}° ${latitude >= 0 ? n : s}, ${f(longitude)}° ${longitude >= 0 ? e : w}`;
}
