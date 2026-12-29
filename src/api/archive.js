import { ApiError, fetchJson } from './http.js';
import { isLatitude, isLongitude } from '../utils/city.js';
import { dayKey, parseWall } from '../utils/time.js';

/**
 * Past weather from ERA5, the ECMWF reanalysis, through Open-Meteo's archive API.
 * The model is pinned: Open-Meteo's default mixes sources of different resolution over the years,
 * and a comparison of two years only makes sense inside one consistent data set.
 */
const ENDPOINT = 'https://archive-api.open-meteo.com/v1/archive';
const DAILY = ['weather_code', 'temperature_2m_mean', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'wind_speed_10m_max'];
const DAY = 86400000;

/** 1 January 1940 itself is incomplete in most time zones. */
export const FIRST_DAY = '1940-01-02';
const ARCHIVE_START = parseWall('1940-01-01');
/** ERA5 appears about five days late; one more day covers time zones. */
export const DELAY_DAYS = 6;
/** Days shown on each side of the chosen one. */
export const REACH = 15;

const midnight = (ms) => Math.floor(ms / DAY) * DAY;
export const lastDay = (now = Date.now()) => dayKey(midnight(now) - DELAY_DAYS * DAY);

/** Same calendar day in another year; 29 February becomes the 28th where it does not exist. */
export function inYear(key, year) {
  const [, month, day] = key.split('-').map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return dayKey(Date.UTC(year, month - 1, Math.min(day, last)));
}

/** Newest year in which the archive already holds this calendar day. */
export function presentYear(key, now = Date.now()) {
  const last = lastDay(now);
  const year = Number(last.slice(0, 4));
  return inYear(key, year) <= last ? year : year - 1;
}

/** The past must be at least one year away from the newest day, or there is nothing to compare. */
export const lastChoice = (now = Date.now()) => inYear(lastDay(now), Number(lastDay(now).slice(0, 4)) - 1);

/** A real calendar date inside the archive, or null. */
export function validDate(key, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key ?? '')) return null;
  const wall = parseWall(key);
  return dayKey(wall) === key && key >= FIRST_DAY && key <= lastChoice(now) ? key : null;
}

/** The same calendar day, a number of years before the newest one in the archive. */
export const yearsAgo = (key, years, now = Date.now()) => inYear(key, presentYear(key, now) - years);
/** Fifty years back, on the newest day whose whole month is already in the archive. */
export const defaultDate = (now = Date.now()) => yearsAgo(dayKey(parseWall(lastDay(now)) - REACH * DAY), 50, now);

const span = (key, now) => {
  const centre = parseWall(key);
  return { start: dayKey(Math.max(ARCHIVE_START, centre - REACH * DAY)), end: dayKey(Math.min(parseWall(lastDay(now)), centre + REACH * DAY)) };
};

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Raw answer to a map of days. Missing values stay null, never 0. */
export function normalizeArchive(raw) {
  const { daily } = raw ?? {};
  if (!Array.isArray(daily?.time)) throw new ApiError('parse', 'missing daily block');
  return new Map(daily.time.map((time, i) => {
    const v = (name) => num(daily[name]?.[i]);
    return [time, { time: parseWall(time), code: v('weather_code'), mean: v('temperature_2m_mean'), max: v('temperature_2m_max'), min: v('temperature_2m_min'), precip: v('precipitation_sum'), wind: v('wind_speed_10m_max') }];
  }));
}

/** Pairs both years by their distance from the chosen day, so a leap day shifts nothing. */
export function pairDays(key, present, pastDays, presentDays) {
  const at = (centre, days, offset) => days.get(dayKey(parseWall(centre) + offset * DAY)) ?? null;
  return Array.from({ length: REACH * 2 + 1 }, (_, i) => ({ offset: i - REACH, past: at(key, pastDays, i - REACH), present: at(present, presentDays, i - REACH) }));
}

const cache = new Map();

async function fetchDays(city, { start, end }, signal) {
  const url = `${ENDPOINT}?${new URLSearchParams({ latitude: city.latitude, longitude: city.longitude, start_date: start, end_date: end, daily: DAILY.join(','), models: 'era5', timezone: 'auto' })}`;
  if (cache.has(url)) return cache.get(url);
  const days = normalizeArchive(await fetchJson(url, { signal }));
  if (cache.size > 23) cache.delete(cache.keys().next().value);
  cache.set(url, days);
  return days;
}

/**
 * 31 days around a date in the past beside the same days of the newest year available.
 * @returns {Promise<{ date: string, present: string, days: { offset: number, past: object|null, present: object|null }[] }>}
 */
export async function fetchPast(city, date, { signal, now = Date.now() } = {}) {
  if (!isLatitude(city?.latitude) || !isLongitude(city?.longitude) || !validDate(date, now)) throw new ApiError('badRequest');
  const present = inYear(date, presentYear(date, now));
  const [a, b] = await Promise.all([date, present].map((key) => fetchDays(city, span(key, now), signal)));
  return { date, present, days: pairDays(date, present, a, b) };
}
