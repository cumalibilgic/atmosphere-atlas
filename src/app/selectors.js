import { dayKey, hourIndexAt, wallNow } from '../utils/time.js';
import { describeWeather } from '../utils/weatherCodes.js';

/**
 * The one place that decides whether the interface shows "now" or a forecast hour.
 * Returns null while there is no weather data.
 */
export function selectConditions({ weather, previewTime }, now = Date.now()) {
  if (!weather) return null;
  const { current, hours, days, offset } = weather;
  const wall = wallNow(offset, now);
  const slot = hours[hourIndexAt(hours.map((h) => h.time), previewTime ?? wall)] ?? null;
  const isPreview = previewTime !== null && slot !== null;
  const base = isPreview ? { ...slot, gust: null } : { ...current, pop: slot?.pop ?? null, uv: slot?.uv ?? null };
  const time = isPreview ? slot.time : wall;
  const day = days.find((d) => dayKey(d.time) === dayKey(time)) ?? null;
  return { ...base, isPreview, time, day, look: describeWeather(base.code, base.isDay ?? true) };
}

/** Hours shown in the timeline: the next 24 from the current hour, or one calendar day. */
export function selectTimeline({ weather, selectedDay }, now = Date.now()) {
  if (!weather) return [];
  if (selectedDay) return weather.hours.filter((h) => dayKey(h.time) === selectedDay && h.temp !== null);
  const start = hourIndexAt(weather.hours.map((h) => h.time), wallNow(weather.offset, now));
  return start < 0 ? [] : weather.hours.slice(start, start + 24).filter((h) => h.temp !== null);
}

/** `animations: null` follows the system preference; an explicit choice in settings wins over it. */
export const motionAllowed = (s) => s.prefs.animations ?? !s.reducedMotion;
