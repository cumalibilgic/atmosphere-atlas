import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { smoothPath } from '../src/components/chart.js';
import { CITY_POOL } from '../src/data/cities.js';
import { buildHash, parseHash } from '../src/state/route.js';
import { browserLang, DEFAULT_PREFS, readJson, sanitizeCityList, sanitizePrefs, writeJson } from '../src/state/storage.js';
import { createStore } from '../src/state/store.js';
import { sanitizeCity } from '../src/utils/city.js';
import { lightPhase, solarElevation, subsolarPoint } from '../src/utils/solar.js';
import { DICTIONARY, setLanguage, t } from '../src/utils/translations.js';
import { describeWeather } from '../src/utils/weatherCodes.js';

describe('storage', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('falls back when storage is blocked or corrupted', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{broken', setItem: () => { throw new Error('quota'); } });
    expect(readJson('prefs', 'fallback')).toBe('fallback');
    expect(writeJson('prefs', {})).toBe(false);
    vi.stubGlobal('localStorage', undefined);
    expect(readJson('x', 1)).toBe(1);
    expect(writeJson('x', 1)).toBe(false);
  });
  it('validates preferences key by key', () => {
    expect(sanitizePrefs(null)).toEqual(DEFAULT_PREFS);
    const p = sanitizePrefs({ lang: 'xx', tempUnit: 'f', animations: 'yes', autoRotate: false, volume: 9, sound: true, extra: 1 });
    expect(p).toEqual({ ...DEFAULT_PREFS, tempUnit: 'f', autoRotate: false });
    expect(sanitizePrefs({ animations: true }).animations).toBe(true);
  });
  it('cleans favorite lists: bad entries, duplicates and private locations', () => {
    const ok = { id: 1, name: 'Ankara', latitude: 39.9, longitude: 32.8, timezone: 'Europe/Istanbul', countryCode: 'tr' };
    const list = sanitizeCityList([ok, ok, { name: 'x' }, null, { ...ok, id: 'me', kind: 'me' }]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: '1', countryCode: 'TR', timezone: 'Europe/Istanbul' });
    expect(sanitizeCityList('nope')).toEqual([]);
  });
});

describe('language of the first visit', () => {
  it('follows the browser and falls back to English', () => {
    expect(browserLang(['tr-TR', 'en-US'])).toBe('tr');
    expect(browserLang(['en-GB', 'tr'])).toBe('en');
    expect(browserLang(['de-DE', 'TR'])).toBe('tr');
    expect(browserLang(['ja'])).toBe('en');
    expect(browserLang([])).toBe('en');
    expect(browserLang(null)).toBe('en');
  });
  it('never overrides a language that was chosen before', () => {
    expect(sanitizePrefs(null, 'en').lang).toBe('en');
    expect(sanitizePrefs({ lang: 'tr' }, 'en').lang).toBe('tr');
    expect(sanitizePrefs({ lang: 'xx' }, 'en').lang).toBe('en');
  });
});

describe('cities and routes', () => {
  it('rejects invalid coordinates', () => {
    expect(sanitizeCity({ latitude: 91, longitude: 0 })).toBeNull();
    expect(sanitizeCity({ latitude: null, longitude: 0 })).toBeNull();
    expect(sanitizeCity({ latitude: 'abc', longitude: 0 })).toBeNull();
    expect(sanitizeCity({ latitude: 0, longitude: 0 })).toMatchObject({ kind: 'point' });
  });
  it('round-trips a city through the hash, including Turkish letters', () => {
    const city = sanitizeCity({ id: 5, name: 'Şanlıurfa', countryCode: 'TR', latitude: 37.1591, longitude: 38.7969 });
    expect(parseHash(buildHash('compare', city))).toEqual({ view: 'compare', city });
  });
  it('ignores bad URLs and never writes the visitor location', () => {
    expect(parseHash('#/admin?lat=999&lon=1')).toEqual({ view: 'explore', city: null });
    expect(buildHash('explore', { kind: 'me', latitude: 1, longitude: 2 })).toBe('#/explore');
  });
  it('ships a valid city pool', () => {
    expect(CITY_POOL.every((c) => sanitizeCity(c)?.timezone === c.timezone)).toBe(true);
    expect(new Set(CITY_POOL.map((c) => c.id)).size).toBe(CITY_POOL.length);
  });
});

describe('store', () => {
  it('notifies only on real changes of watched keys', () => {
    const store = createStore({ a: 1, b: 1 });
    const fn = vi.fn();
    const stop = store.watch(['a'], fn, { immediate: false });
    store.set({ a: 1, b: 2 });
    expect(fn).not.toHaveBeenCalled();
    store.set({ a: 2 });
    stop();
    store.set({ a: 3 });
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('sun position', () => {
  it('matches known solstice and equinox positions', () => {
    expect(subsolarPoint(Date.UTC(2026, 5, 21, 12)).latitude).toBeCloseTo(23.43, 1);
    expect(subsolarPoint(Date.UTC(2026, 11, 21, 12)).latitude).toBeCloseTo(-23.43, 1);
    expect(Math.abs(subsolarPoint(Date.UTC(2026, 2, 20, 14, 46)).latitude)).toBeLessThan(0.05);
    // Equation of time: about -14.2 minutes on 11 February.
    expect(subsolarPoint(Date.UTC(2026, 1, 11, 12)).longitude).toBeCloseTo(3.55, 0);
  });
  it('is 90 degrees at the subsolar point and classifies twilight', () => {
    const now = Date.UTC(2026, 6, 4, 9);
    const p = subsolarPoint(now);
    expect(solarElevation(p.latitude, p.longitude, now)).toBeCloseTo(90, 1);
    expect([30, 2, -3, -8, -15, -40].map(lightPhase)).toEqual(['day', 'lowSun', 'civil', 'nautical', 'astronomical', 'night']);
  });
});

describe('translations', () => {
  it('has the same keys in both languages', () => {
    expect(Object.keys(DICTIONARY.en).sort()).toEqual(Object.keys(DICTIONARY.tr).sort());
  });
  it('covers every weather code and all static markup', () => {
    for (let code = 0; code < 100; code++) expect(DICTIONARY.tr).toHaveProperty([`wx.${describeWeather(code).key}`]);
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    for (const [, key] of html.matchAll(/data-i18n(?:-label|-title)?="([^"]+)"/g)) expect(DICTIONARY.tr).toHaveProperty([key]);
  });
  it('fills placeholders', () => {
    setLanguage('tr');
    expect(t('panel.feels', { temp: '7°' })).toBe('Hissedilen 7°');
    expect(t('missing.key')).toBe('missing.key');
  });
});

describe('smoothPath', () => {
  it('stays finite for flat and short series', () => {
    expect(smoothPath([])).toBe('');
    expect(smoothPath([[0, 5], [10, 5], [20, 5]])).toBe('M0 5C3.33 5 6.67 5 10 5C13.33 5 16.67 5 20 5');
  });
});
