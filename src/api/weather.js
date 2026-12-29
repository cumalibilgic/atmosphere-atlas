import { ApiError, fetchJson } from './http.js';
import { parseWall } from '../utils/time.js';
import { isLatitude, isLongitude } from '../utils/city.js';
import { readJson, writeJson } from '../state/storage.js';

const ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const CURRENT = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'precipitation', 'rain', 'snowfall', 'weather_code', 'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'is_day'];
const HOURLY = ['temperature_2m', 'apparent_temperature', 'precipitation_probability', 'precipitation', 'weather_code', 'relative_humidity_2m', 'wind_speed_10m', 'wind_direction_10m', 'uv_index', 'cloud_cover', 'pressure_msl', 'is_day'];
const DAILY = ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'sunrise', 'sunset', 'daylight_duration', 'precipitation_probability_max', 'uv_index_max', 'wind_speed_10m_max'];
const BRIEF = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'precipitation', 'weather_code', 'wind_speed_10m', 'is_day'];

export const WEATHER_TTL = 10 * 60 * 1000;
const STORED_CITIES = 8;
const full = new Map();
const brief = new Map();

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const flag = (v) => (v === 1 ? true : v === 0 ? false : null);
const keyOf = (c) => `${c.latitude.toFixed(3)},${c.longitude.toFixed(3)}`;

function mapPoint(src, at) {
  const v = (name) => num(at(src?.[name]));
  return {
    time: parseWall(at(src?.time)),
    temp: v('temperature_2m'),
    feels: v('apparent_temperature'),
    humidity: v('relative_humidity_2m'),
    precip: v('precipitation'),
    code: v('weather_code'),
    cloud: v('cloud_cover'),
    pressure: v('pressure_msl'),
    wind: v('wind_speed_10m'),
    windDir: v('wind_direction_10m'),
    isDay: flag(at(src?.is_day))
  };
}

/** Turns a raw forecast response into the app's shape. Missing fields become null, never 0. */
export function normalizeWeather(raw, fetchedAt = Date.now()) {
  if (!raw || typeof raw !== 'object' || !raw.current) throw new ApiError('parse', 'missing current block');
  const list = (block) => (Array.isArray(block?.time) ? block.time.map((_, i) => i) : []);
  const { hourly, daily } = raw;
  const days = list(daily)
    .map((i) => {
      const v = (name) => num(daily[name]?.[i]);
      return {
        time: parseWall(daily.time[i]),
        code: v('weather_code'),
        max: v('temperature_2m_max'),
        min: v('temperature_2m_min'),
        sunrise: parseWall(daily.sunrise?.[i]),
        sunset: parseWall(daily.sunset?.[i]),
        daylight: v('daylight_duration'),
        popMax: v('precipitation_probability_max'),
        uvMax: v('uv_index_max'),
        windMax: v('wind_speed_10m_max')
      };
    })
    .filter((d) => d.time !== null);
  const hours = list(hourly)
    .map((i) => ({
      ...mapPoint(hourly, (a) => a?.[i]),
      pop: num(hourly.precipitation_probability?.[i]),
      uv: num(hourly.uv_index?.[i])
    }))
    .filter((h) => h.time !== null);
  return {
    fetchedAt,
    offset: num(raw.utc_offset_seconds) ?? 0,
    timezone: typeof raw.timezone === 'string' ? raw.timezone : 'UTC',
    elevation: num(raw.elevation),
    current: {
      ...mapPoint(raw.current, (a) => a),
      rain: num(raw.current.rain),
      snowfall: num(raw.current.snowfall),
      gust: num(raw.current.wind_gusts_10m)
    },
    hours,
    days
  };
}

function assertCoords(city) {
  if (!isLatitude(city?.latitude) || !isLongitude(city?.longitude)) throw new ApiError('badRequest', 'invalid coordinates');
}

export function forecastUrl(city) {
  return `${ENDPOINT}?${new URLSearchParams({
    latitude: city.latitude,
    longitude: city.longitude,
    current: CURRENT.join(','),
    hourly: HOURLY.join(','),
    daily: DAILY.join(','),
    timezone: 'auto',
    forecast_days: 7
  })}`;
}

/** Full forecast for one city. Uses a 10 minute memory cache unless `force` is set. */
export async function fetchWeather(city, { signal, force = false } = {}) {
  assertCoords(city);
  const key = keyOf(city);
  const hit = full.get(key);
  if (!force && hit && Date.now() - hit.fetchedAt < WEATHER_TTL) return hit;
  const data = normalizeWeather(await fetchJson(forecastUrl(city), { signal }));
  full.set(key, data);
  if (city.kind !== 'me') persist(key, data);
  return data;
}

function persist(key, data) {
  const stored = readJson('last-weather', {});
  const entries = Object.entries(stored && typeof stored === 'object' ? stored : {}).filter(([k]) => k !== key);
  entries.unshift([key, data]);
  writeJson('last-weather', Object.fromEntries(entries.slice(0, STORED_CITIES)));
}

/** Last successful forecast for a city, however old. Callers must label it with its time. */
export function lastKnownWeather(city) {
  const key = keyOf(city);
  const data = full.get(key) ?? readJson('last-weather', {})?.[key];
  const usable = data && Number.isFinite(data.fetchedAt) && data.current && Array.isArray(data.hours) && Array.isArray(data.days);
  return usable ? data : null;
}

/** Current conditions for many cities with a single request; only uncached cities are asked for. */
export async function fetchBrief(cities, { signal, force = false } = {}) {
  cities.forEach(assertCoords);
  const fresh = (c) => {
    const hit = brief.get(keyOf(c)) ?? full.get(keyOf(c));
    return hit && Date.now() - hit.fetchedAt < WEATHER_TTL ? hit : null;
  };
  const missing = force ? cities : cities.filter((c) => !fresh(c));
  if (missing.length) {
    const url = `${ENDPOINT}?${new URLSearchParams({
      latitude: missing.map((c) => c.latitude).join(','),
      longitude: missing.map((c) => c.longitude).join(','),
      current: BRIEF.join(','),
      timezone: 'auto',
      forecast_days: 1
    })}`;
    const raw = await fetchJson(url, { signal });
    const rows = Array.isArray(raw) ? raw : [raw];
    missing.forEach((c, i) => rows[i]?.current && brief.set(keyOf(c), normalizeWeather(rows[i])));
  }
  return cities.map((c) => brief.get(keyOf(c)) ?? full.get(keyOf(c)) ?? null);
}
