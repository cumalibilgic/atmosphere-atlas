import { describeWeather, isWet } from './weatherCodes.js';

/**
 * Chooses the stops of a tour from current weather: the extremes of the sample pool first, then
 * places that differ from them. Every stop knows why it was chosen.
 */
const known = (key) => (r) => r.now[key] !== null;
const isSnow = (r) => describeWeather(r.now.code).kind === 'snow';
const REASONS = [
  ['cold', known('temp'), (r) => r.now.temp],
  ['warm', known('temp'), (r) => -r.now.temp],
  ['storm', (r) => describeWeather(r.now.code).kind === 'storm', (r) => -(r.now.precip ?? 0)],
  ['snow', isSnow, (r) => -(r.now.precip ?? 0)],
  ['rain', (r) => isWet(r.now.code) && !isSnow(r), (r) => -(r.now.precip ?? 0)],
  ['wind', (r) => r.now.wind > 20, (r) => -r.now.wind],
  ['humid', (r) => r.now.humidity >= 80, (r) => -r.now.humidity],
  ['clear', (r) => r.now.code !== null && r.now.code <= 1, (r) => (r.now.isDay ? 0 : 1)]
];

const rad = Math.PI / 180;
export function distance(a, b) {
  const s = Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(s))) / rad;
}

/**
 * @param {{ city: object, now: object, offset: number }[]} rows current weather of the pool; places without data are skipped
 * @param {{ from?: object, count?: number }} [options] `from` is where the journey starts
 */
export function planTour(rows, { from, count = 7 } = {}) {
  const valid = rows.filter((r) => r.now && r.now.temp !== null);
  const pool = valid.filter((r) => r.city.id !== from?.id);
  const stops = [];
  const taken = new Set();
  const add = (row, reason) => {
    taken.add(row.city.id);
    stops.push({ ...row, reason });
  };
  for (const [reason, test, rank] of REASONS) {
    if (stops.length >= count) break;
    // "Coldest" and "warmest" are claims about the whole pool, so they never fall back to a runner-up.
    const exact = reason === 'cold' || reason === 'warm';
    const best = (exact ? valid : pool.filter((r) => !taken.has(r.city.id))).filter(test).sort((a, b) => rank(a) - rank(b))[0];
    if (best && best.city.id !== from?.id && !taken.has(best.city.id)) add(best, reason);
  }
  // Too uniform a day: fill up with the places farthest from the stops so far.
  while (stops.length < Math.min(count, pool.length)) {
    const far = (r) => Math.min(...stops.map((s) => distance(s.city, r.city)));
    add(pool.filter((r) => !taken.has(r.city.id)).sort((a, b) => far(b) - far(a))[0], 'visit');
  }
  // Nearest next stop: a journey round the planet instead of a zigzag across it.
  const route = [];
  let here = from ?? stops[0]?.city;
  while (stops.length) {
    stops.sort((a, b) => distance(here, a.city) - distance(here, b.city));
    route.push(stops.shift());
    here = route.at(-1).city;
  }
  return route;
}
