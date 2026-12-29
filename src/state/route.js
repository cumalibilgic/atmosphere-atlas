import { sanitizeCity } from '../utils/city.js';

/**
 * Hash routing keeps deep links working on static hosts: #/explore?lat=..&lon=..&name=..
 * Everything read from the URL is validated by sanitizeCity.
 */
export const VIEWS = ['explore', 'compare', 'favorites'];

export function parseHash(hash) {
  const [path, query = ''] = String(hash).replace(/^#\/?/, '').split('?');
  const view = VIEWS.includes(path) ? path : 'explore';
  const q = new URLSearchParams(query);
  if (!q.get('lat') || !q.get('lon')) return { view, city: null };
  return {
    view,
    city: sanitizeCity({
      id: q.get('id') || undefined,
      name: q.get('name') ?? '',
      admin: q.get('admin') ?? '',
      countryCode: q.get('cc') ?? '',
      latitude: Number(q.get('lat')),
      longitude: Number(q.get('lon'))
    })
  };
}

export function buildHash(view, city) {
  // The browser location is private: it never enters the address bar.
  if (!city || city.kind === 'me') return `#/${view}`;
  const q = new URLSearchParams({ lat: city.latitude.toFixed(4), lon: city.longitude.toFixed(4) });
  if (city.kind === 'place') {
    q.set('id', city.id);
    q.set('name', city.name);
    if (city.admin) q.set('admin', city.admin);
    if (city.countryCode) q.set('cc', city.countryCode);
  }
  return `#/${view}?${q}`;
}
