/**
 * Open-Meteo returns local wall-clock strings ("2026-05-01T18:00") plus a UTC offset.
 * We read those strings as if they were UTC ("wall time" in ms) and always format with
 * timeZone: 'UTC'. The browser's own time zone therefore never leaks into the interface.
 */
export function parseWall(iso) {
  if (typeof iso !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
}

export const wallNow = (offsetSeconds = 0, now = Date.now()) => now + offsetSeconds * 1000;
export const wallToEpoch = (wall, offsetSeconds = 0) => wall - offsetSeconds * 1000;
export const dayKey = (wall) => new Date(wall).toISOString().slice(0, 10);

const cache = new Map();
function formatter(lang, options) {
  const key = lang + JSON.stringify(options);
  if (!cache.has(key)) cache.set(key, new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', options));
  return cache.get(key);
}

export function formatTime(wall, { hour12 = false, lang = 'tr' } = {}, timeZone = 'UTC') {
  if (!Number.isFinite(wall)) return '–';
  if (!hour12) return formatter(lang, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(wall);
  // Built by hand so both languages share the compact "6:00 PM" form.
  const parts = formatter('en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).formatToParts(wall);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  const h = get('hour');
  const suffix = lang === 'tr' ? (h < 12 ? 'ÖÖ' : 'ÖS') : h < 12 ? 'AM' : 'PM';
  return `${h % 12 || 12}:${String(get('minute')).padStart(2, '0')} ${suffix}`;
}

export const formatDate = (wall, lang = 'tr') =>
  formatter(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(wall);
export const formatWeekday = (wall, lang = 'tr', width = 'long') =>
  formatter(lang, { weekday: width, timeZone: 'UTC' }).format(wall);
export const formatShortDate = (wall, lang = 'tr') =>
  formatter(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(wall);

export const formatFullDate = (wall, lang = 'tr') =>
  formatter(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(wall);

/** Current time in an IANA zone; returns "–" when the zone is unknown to the browser. */
export function formatZoneTime(timeZone, prefs, now = Date.now()) {
  try {
    return formatTime(now, prefs, timeZone);
  } catch {
    return '–';
  }
}

export function formatDuration(ms, lang = 'tr') {
  if (!Number.isFinite(ms) || ms < 0) return '–';
  const minutes = Math.round(ms / 60000);
  const [h, m] = lang === 'tr' ? ['sa', 'dk'] : ['h', 'min'];
  return `${Math.floor(minutes / 60)} ${h} ${minutes % 60} ${m}`;
}

/** Index of the hourly slot that contains `wall`, or -1 when it is outside the series. */
export function hourIndexAt(times, wall) {
  for (let i = times.length - 1; i >= 0; i--) {
    if (times[i] <= wall) return wall - times[i] < 3600000 ? i : -1;
  }
  return -1;
}

/**
 * Describes the sun's day. Open-Meteo encodes polar night as sunrise == sunset and polar day
 * as a 24 h span, with daylight_duration 0 / 86400.
 */
export function sunState(day, wall) {
  const { sunrise, sunset, daylight } = day ?? {};
  if (!Number.isFinite(sunrise) || !Number.isFinite(sunset)) return { kind: 'unknown' };
  const length = Number.isFinite(daylight) ? daylight * 1000 : sunset - sunrise;
  if (length <= 0) return { kind: 'polar-night', length: 0 };
  if (length >= 86400000) return { kind: 'polar-day', length: 86400000 };
  if (wall < sunrise) return { kind: 'night', length, progress: 0 };
  if (wall > sunset) return { kind: 'night', length, progress: 1 };
  return { kind: 'day', length, progress: (wall - sunrise) / (sunset - sunrise) };
}
