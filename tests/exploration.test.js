import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultDate, fetchPast, FIRST_DAY, inYear, lastChoice, lastDay, normalizeArchive, pairDays, presentYear, REACH, validDate, yearsAgo } from '../src/api/archive.js';
import { maskGround, WIND_LEVELS } from '../src/api/gfs.js';
import { fetchBrief } from '../src/api/weather.js';
import { SKIP_MS, STAY_MS } from '../src/app/tour.js';
import { formatDelta } from '../src/components/past.js';
import { CITY_POOL } from '../src/data/cities.js';
import { LAYER_STYLES, paintLayer, styleName } from '../src/globe/layerStyles.js';
import { traceWind } from '../src/globe/windField.js';
import { buildHash, parseHash } from '../src/state/route.js';
import { createStore } from '../src/state/store.js';
import { sanitizeCity } from '../src/utils/city.js';
import { distance, planTour } from '../src/utils/tour.js';

// The ticker listens to the document as soon as it is imported.
vi.hoisted(() => (globalThis.document ??= { hidden: false, addEventListener() {} }));
vi.mock('../src/api/weather.js', async (original) => ({ ...(await original()), fetchBrief: vi.fn() }));

const NOW = Date.UTC(2026, 11, 29, 18);
const json = (body) => new Response(JSON.stringify(body));

/* ---------- atmosphere levels ---------- */
describe('atmosphere levels', () => {
  const field = (level, u, v) => ({ layer: 'wind', level, width: 4, height: 3, lon0: 0, step: 90, data: [Float32Array.from(u), Float32Array.from(v)] });

  it('removes points where the ground is above the level', () => {
    const [u] = maskGround([Float32Array.from([10, 20, 30])], Float32Array.from([101300, 70000, 55000]), 700);
    expect([...u]).toEqual([10, 20, NaN]);
  });
  it('leaves missing points transparent, unlike calm air', () => {
    const calm = Array(12).fill(0);
    const holes = [...calm];
    holes[0] = NaN;
    const alpha = (f) => [...paintLayer(f)].filter((_, i) => i % 4 === 3);
    expect(alpha(field('700', calm, calm)).filter((a) => a === 0)).toHaveLength(0);
    expect(alpha(field('700', holes, calm)).filter((a) => a === 0)).toHaveLength(1);
  });
  it('draws no wind lines through missing points', () => {
    const none = Array(12).fill(NaN);
    expect(traceWind(field('850', none, none), { lines: 20 }).position).toHaveLength(0);
    const { position } = traceWind(field('850', Array(12).fill(30), Array(12).fill(0)), { lines: 20 });
    expect(position.length).toBeGreaterThan(0);
    expect(position.every(Number.isFinite)).toBe(true);
  });
  it('keeps the surface scale and gives upper winds their own', () => {
    expect(styleName('wind')).toBe('wind');
    expect(styleName('wind', 'surface')).toBe('wind');
    expect(styleName('temperature', undefined)).toBe('temperature');
    for (const level of Object.keys(WIND_LEVELS).filter((l) => l !== 'surface')) expect(LAYER_STYLES[styleName('wind', level)].stops.at(-1)[0]).toBeGreaterThan(300);
  });
  it('asks NOAA for the level, and for the ground only where the ground can reach it', async () => {
    const { fetchLayer } = await import('../src/api/gfs.js');
    const idx = ['UGRD:250 mb', 'VGRD:250 mb', 'UGRD:850 mb', 'VGRD:850 mb', 'PRES:surface', 'END:x'].map((n, i) => `${i}:${i * 10}:d=1:${n}:9 hour fcst:`).join('\n');
    const ranges = [];
    vi.stubGlobal('fetch', vi.fn(async (url, { headers } = {}) => {
      if (url.endsWith('.idx')) return new Response(idx);
      ranges.push(headers.Range);
      return new Response(new Uint8Array(10), { status: 206 });
    }));
    await fetchLayer('wind', { level: '250', now: NOW }).catch(() => {});
    expect(new Set(ranges)).toEqual(new Set(['bytes=0-9', 'bytes=10-19']));
    ranges.length = 0;
    await fetchLayer('wind', { level: '850', now: NOW }).catch(() => {});
    expect(new Set(ranges)).toEqual(new Set(['bytes=20-29', 'bytes=30-39', 'bytes=40-49']));
    await expect(fetchLayer('wind', { level: '42', now: NOW })).rejects.toMatchObject({ code: 'badRequest' });
    vi.unstubAllGlobals();
  });
});

/* ---------- time machine ---------- */
describe('time machine dates', () => {
  it('knows what the archive can hold', () => {
    expect(lastDay(NOW)).toBe('2026-12-23');
    expect(lastChoice(NOW)).toBe('2025-12-23');
    expect(validDate(FIRST_DAY, NOW)).toBe(FIRST_DAY);
    for (const bad of ['1940-01-01', '2025-12-24', '2025-02-30', '2024-13-01', 'yesterday', '', null]) expect(validDate(bad, NOW), String(bad)).toBeNull();
  });
  it('compares with the newest year that already has the day', () => {
    expect(presentYear('1976-12-23', NOW)).toBe(2026);
    expect(presentYear('1976-12-24', NOW)).toBe(2025);
    expect(presentYear('1976-12-30', Date.UTC(2027, 0, 3))).toBe(2025);
  });
  it('handles leap days', () => {
    expect(inYear('2024-02-29', 2023)).toBe('2023-02-28');
    expect(inYear('2024-02-29', 2020)).toBe('2020-02-29');
    expect(yearsAgo('1976-12-08', 10, NOW)).toBe('2016-12-08');
  });
  it('starts on a day whose whole month is complete', () => {
    expect(defaultDate(NOW)).toBe('1976-12-08');
    for (let d = 0; d < 366; d += 5) expect(validDate(defaultDate(NOW + d * 86400000), NOW + d * 86400000)).not.toBeNull();
  });
  it('keeps the date in the link of this view only', () => {
    const city = sanitizeCity({ id: 5, name: 'Oslo', latitude: 59.9, longitude: 10.7 });
    expect(parseHash(buildHash('past', city, '1985-06-01'))).toMatchObject({ view: 'past', date: '1985-06-01', city: { name: 'Oslo' } });
    expect(buildHash('explore', city, '1985-06-01')).not.toContain('1985');
    expect(buildHash('past', { kind: 'me', latitude: 1, longitude: 2 }, '1985-06-01')).toBe('#/past?date=1985-06-01');
  });
});

describe('time machine data', () => {
  afterEach(() => vi.unstubAllGlobals());
  const days = (start, n, value) => ({ daily: { time: Array.from({ length: n }, (_, i) => new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10)), temperature_2m_mean: Array.from({ length: n }, (_, i) => value(i)) } });

  it('asks one fixed model for both periods and stays inside the archive', async () => {
    const urls = [];
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      const q = new URL(url).searchParams;
      urls.push(Object.fromEntries(q));
      return json(days(q.get('start_date'), 31, (i) => i));
    }));
    const data = await fetchPast({ latitude: 10, longitude: 20 }, '1940-01-05', { now: NOW });
    expect(urls.map((u) => u.models)).toEqual(['era5', 'era5']);
    expect(urls.map((u) => [u.start_date, u.end_date])).toEqual([['1940-01-01', '1940-01-20'], ['2025-12-21', '2026-01-20']]);
    expect(data).toMatchObject({ date: '1940-01-05', present: '2026-01-05' });
    expect(data.days).toHaveLength(REACH * 2 + 1);
    expect(data.days[0].past).toBeNull(); // before the archive begins
    expect(data.days[REACH]).toMatchObject({ offset: 0, past: { mean: 4 }, present: { mean: 15 } });
  });
  it('never turns a missing value into zero', () => {
    const map = normalizeArchive(days('2026-12-20', 3, (i) => [5, null, undefined][i]));
    expect([...map.values()].map((d) => d.mean)).toEqual([5, null, null]);
    expect([...map.values()][0]).toMatchObject({ precip: null, wind: null, code: null });
    expect(() => normalizeArchive({ error: true })).toThrow();
  });
  it('pairs days by distance, so a leap day shifts nothing', () => {
    const a = normalizeArchive(days('2024-02-14', 31, (i) => i));
    const b = normalizeArchive(days('2023-02-13', 31, (i) => i));
    const pairs = pairDays('2024-02-29', '2023-02-28', a, b);
    expect(pairs.every((p) => p.past?.mean === p.present?.mean && p.past)).toBe(true);
  });
  it('refuses unusable dates before asking the service', async () => {
    vi.stubGlobal('fetch', vi.fn());
    await expect(fetchPast({ latitude: 1, longitude: 1 }, '1900-01-01', { now: NOW })).rejects.toMatchObject({ code: 'badRequest' });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('converts differences without the Fahrenheit offset', () => {
    expect(formatDelta(12, 7, { tempUnit: 'c', lang: 'en' })).toBe('+5.0°');
    expect(formatDelta(7, 12, { tempUnit: 'f', lang: 'en' })).toBe('−9.0°');
    expect(formatDelta(null, 3, { tempUnit: 'c', lang: 'en' })).toBe('–');
  });
});

/* ---------- world tour ---------- */
const now = (patch) => ({ temp: 15, humidity: 50, precip: 0, code: 2, wind: 5, isDay: true, ...patch });
const pool = CITY_POOL.map(sanitizeCity);
const rows = (patches = {}) => pool.map((city) => ({ city, now: now(patches[city.name]), offset: 0 }));

describe('tour plan', () => {
  it('gives every stop a reason that is true', () => {
    const stops = planTour(rows({ Yakutsk: { temp: -43, code: 3 }, Dubai: { temp: 38 }, Lima: { code: 95 }, Bergen: { code: 73 }, London: { code: 63, precip: 2 }, Wellington: { wind: 60 } }), { from: pool[4] });
    const by = Object.fromEntries(stops.map((s) => [s.reason, s.city.name]));
    expect(by).toMatchObject({ cold: 'Yakutsk', warm: 'Dubai', storm: 'Lima', snow: 'Bergen', rain: 'London', wind: 'Wellington' });
    expect(stops).toHaveLength(7);
    expect(new Set(stops.map((s) => s.city.id)).size).toBe(7);
  });
  it('does not call a runner-up the coldest place', () => {
    const from = pool.find((c) => c.name === 'Yakutsk');
    const stops = planTour(rows({ Yakutsk: { temp: -43 }, Anchorage: { temp: -16 } }), { from });
    expect(stops.some((s) => s.reason === 'cold')).toBe(false);
    expect(stops.some((s) => s.city.id === from.id)).toBe(false);
  });
  it('goes to the nearest stop first and leaves out places without data', () => {
    const list = rows();
    list[0].now = null;
    const stops = planTour(list, { from: pool[4] });
    expect(stops.some((s) => s.city.id === pool[0].id)).toBe(false);
    const legs = stops.map((s) => distance(pool[4], s.city));
    expect(legs[0]).toBe(Math.min(...legs));
    expect(planTour([])).toEqual([]);
  });
});

describe('tour journey', () => {
  let store;
  let actions;
  let tour;
  beforeEach(async () => {
    vi.useFakeTimers();
    fetchBrief.mockResolvedValue(pool.map(() => ({ current: now(), offset: 0 })));
    const { createTour } = await import('../src/app/tour.js');
    store = createStore({ tour: null, city: pool[4], view: 'explore', weatherStatus: 'ready', weatherFailed: false, weatherError: null, prefs: { animations: null }, reducedMotion: false });
    actions = { closeDiscovery: vi.fn(), selectCity: vi.fn((city, { view }) => store.set({ city, view })) };
    tour = createTour(store, actions);
  });
  afterEach(() => {
    tour.stop();
    vi.useRealTimers();
  });
  const state = () => store.get().tour;

  it('moves on by itself, marks its stops as passing and comes to an end', async () => {
    await tour.start();
    expect(state()).toMatchObject({ status: 'playing', index: 0 });
    vi.advanceTimersByTime(STAY_MS);
    expect(state()).toMatchObject({ status: 'playing', index: 1 });
    expect(actions.selectCity.mock.calls.every(([, o]) => o.passing)).toBe(true);
    vi.advanceTimersByTime(STAY_MS * 7);
    expect(state()).toMatchObject({ status: 'done', index: 6 });
  });
  it('pauses for the visitor and returns to the same stop', async () => {
    await tour.start();
    tour.go(1);
    const stop = store.get().city;
    store.set({ city: pool[0].id === stop.id ? pool[1] : pool[0] });
    expect(state().status).toBe('paused');
    vi.advanceTimersByTime(STAY_MS * 3);
    expect(state().index).toBe(1);
    tour.play();
    expect(store.get().city).toBe(stop);
    expect(state().status).toBe('playing');
    store.set({ view: 'compare' });
    expect(state().status).toBe('paused');
  });
  it('waits for the weather and stops after two places without any', async () => {
    await tour.start();
    store.set({ weatherStatus: 'loading' });
    vi.advanceTimersByTime(STAY_MS * 2);
    expect(state().index).toBe(0);
    store.set({ weatherStatus: 'error', weatherFailed: true, weatherError: 'offline' });
    vi.advanceTimersByTime(SKIP_MS * 2);
    expect(state()).toMatchObject({ status: 'paused', index: 1, error: 'offline' });
  });
  it('does not move by itself with reduced motion', async () => {
    store.set({ reducedMotion: true });
    await tour.start();
    vi.advanceTimersByTime(STAY_MS * 2);
    expect(state()).toMatchObject({ status: 'paused', index: 0 });
    tour.go(1);
    expect(state()).toMatchObject({ status: 'paused', index: 1 });
    tour.go(-5);
    expect(state().index).toBe(1);
  });
  it('reports a failed start and ignores an answer that comes after closing', async () => {
    fetchBrief.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'timeout' }));
    await tour.start();
    expect(state()).toMatchObject({ status: 'error', error: 'timeout' });
    const late = tour.start();
    tour.stop();
    await late;
    expect(state()).toBeNull();
  });
});
