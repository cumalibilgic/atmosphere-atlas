import { fetchJson } from './http.js';
import { sanitizeCity } from '../utils/city.js';

const ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search';
const cache = new Map();

export function normalizePlaces(raw) {
  return (Array.isArray(raw?.results) ? raw.results : [])
    .map((r) => {
      const city = sanitizeCity({ id: r.id, name: r.name, admin: r.admin1, country: r.country, countryCode: r.country_code, latitude: r.latitude, longitude: r.longitude, timezone: r.timezone });
      return city?.name ? city : null;
    })
    .filter(Boolean);
}

/** Free-text place search. `language` also controls the language of returned names. */
export async function searchPlaces(query, { language = 'tr', signal } = {}) {
  const name = query.normalize('NFC').trim();
  if (name.length < 2) return [];
  const key = `${language}:${name.toLocaleLowerCase('tr')}`;
  if (cache.has(key)) return cache.get(key);
  const url = `${ENDPOINT}?${new URLSearchParams({ name, count: 8, language, format: 'json' })}`;
  const places = normalizePlaces(await fetchJson(url, { signal, retries: 1, timeout: 8000 }));
  if (cache.size > 60) cache.delete(cache.keys().next().value);
  cache.set(key, places);
  return places;
}
