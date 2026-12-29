import { fetchJson } from './http.js';
import { parseWall } from '../utils/time.js';

const ENDPOINT = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const FIELDS = ['european_aqi', 'pm2_5', 'pm10', 'ozone', 'nitrogen_dioxide'];
const TTL = 30 * 60 * 1000; // the model itself is hourly
const cache = new Map();

export function normalizeAir(raw, fetchedAt = Date.now()) {
  const c = raw?.current;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  if (!c) return null;
  const air = {
    fetchedAt,
    time: parseWall(c.time),
    aqi: num(c.european_aqi),
    pm25: num(c.pm2_5),
    pm10: num(c.pm10),
    o3: num(c.ozone),
    no2: num(c.nitrogen_dioxide)
  };
  return [air.aqi, air.pm25, air.pm10, air.o3, air.no2].every((v) => v === null) ? null : air;
}

/** Modelled air quality (CAMS via Open-Meteo). Resolves to null when there is no coverage. */
export async function fetchAirQuality(city, { signal, force = false } = {}) {
  const key = `${city.latitude.toFixed(2)},${city.longitude.toFixed(2)}`;
  const hit = cache.get(key);
  if (!force && hit && Date.now() - hit.at < TTL) return hit.data;
  const url = `${ENDPOINT}?${new URLSearchParams({
    latitude: city.latitude,
    longitude: city.longitude,
    current: FIELDS.join(','),
    timezone: 'auto'
  })}`;
  const data = normalizeAir(await fetchJson(url, { signal, retries: 1 }));
  cache.set(key, { at: Date.now(), data });
  return data;
}
