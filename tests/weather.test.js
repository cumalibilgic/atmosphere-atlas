import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeAir } from '../src/api/airQuality.js';
import { normalizePlaces } from '../src/api/geocoding.js';
import { ApiError, fetchJson, parseRetryAfter } from '../src/api/http.js';
import { forecastUrl, normalizeWeather } from '../src/api/weather.js';
import { selectConditions, selectTimeline } from '../src/app/selectors.js';
import { eaqiBand, uvBand } from '../src/utils/scales.js';
import { describeWeather, isWet } from '../src/utils/weatherCodes.js';

const pad = (n) => String(n).padStart(2, '0');
const raw = {
  utc_offset_seconds: 3600,
  timezone: 'Europe/Paris',
  current: { time: '2026-03-01T10:15', temperature_2m: 8, weather_code: 3, is_day: 1, precipitation: null },
  hourly: {
    time: Array.from({ length: 48 }, (_, i) => `2026-03-0${1 + Math.floor(i / 24)}T${pad(i % 24)}:00`),
    temperature_2m: Array.from({ length: 48 }, (_, i) => i),
    precipitation_probability: Array.from({ length: 48 }, (_, i) => i * 2),
    weather_code: Array(48).fill(61),
    is_day: Array(48).fill(0)
  },
  daily: { time: ['2026-03-01', '2026-03-02'], temperature_2m_max: [12, null], temperature_2m_min: [4, 5] }
};
const now = Date.UTC(2026, 2, 1, 9, 20); // 10:20 local

describe('weather codes', () => {
  it('maps WMO codes, separately for day and night', () => {
    expect(describeWeather(0, true)).toMatchObject({ key: 'clear', mood: 'clear-day', icon: 'clear-day' });
    expect(describeWeather(61, false).mood).toBe('rain-night');
    expect(describeWeather(61, true).mood).toBe('rain-day');
    expect(describeWeather(75).kind).toBe('snow');
    expect(describeWeather(48).kind).toBe('fog');
    expect(describeWeather(95).kind).toBe('storm');
    expect(describeWeather(null).key).toBe('unknown');
    expect([isWet(80), isWet(99), isWet(2)]).toEqual([true, true, false]);
  });
});

describe('normalizeWeather', () => {
  it('keeps missing values as null instead of zero', () => {
    const w = normalizeWeather(raw, 1);
    expect(w.current.precip).toBeNull();
    expect(w.current.humidity).toBeNull();
    expect(w.days[1].max).toBeNull();
    expect(w.days[0].sunrise).toBeNull();
    expect(w.hours).toHaveLength(48);
  });
  it('rejects unusable responses', () => {
    expect(() => normalizeWeather({})).toThrow(ApiError);
    expect(() => normalizeWeather(null)).toThrow(ApiError);
  });
  it('requests the documented fields', () => {
    const q = new URL(forecastUrl({ latitude: 41, longitude: 29 })).searchParams;
    expect(q.get('timezone')).toBe('auto');
    expect(q.get('forecast_days')).toBe('7');
    expect(q.get('current').split(',')).toEqual(expect.arrayContaining(['weather_code', 'is_day', 'wind_gusts_10m']));
  });
});

describe('selectors', () => {
  const weather = normalizeWeather(raw, now);
  it('reads the chance of rain from the hour that contains now', () => {
    const c = selectConditions({ weather, previewTime: null }, now);
    expect(c).toMatchObject({ temp: 8, pop: 20, isPreview: false });
  });
  it('switches completely to the forecast hour in a preview', () => {
    const c = selectConditions({ weather, previewTime: Date.UTC(2026, 2, 2, 3) }, now);
    expect(c).toMatchObject({ temp: 27, isPreview: true, gust: null });
    expect(c.look.mood).toBe('rain-night');
    expect(c.day.min).toBe(5);
  });
  it('lists the next 24 hours, or one whole day', () => {
    const next = selectTimeline({ weather, selectedDay: null }, now);
    expect([next.length, next[0].temp]).toEqual([24, 10]);
    expect(selectTimeline({ weather, selectedDay: '2026-03-02' }, now)[0].temp).toBe(24);
    expect(selectTimeline({ weather, selectedDay: '2030-01-01' }, now)).toEqual([]);
  });
});

describe('other normalizers and scales', () => {
  it('returns null when air quality has no values', () => {
    expect(normalizeAir({ current: { time: '2026-01-01T00:00', european_aqi: null } })).toBeNull();
    expect(normalizeAir({ current: { time: '2026-01-01T00:00', european_aqi: 12 } }).aqi).toBe(12);
  });
  it('drops places with invalid coordinates and keeps namesakes apart', () => {
    const list = normalizePlaces({ results: [
      { id: 1, name: 'London', admin1: 'England', country_code: 'GB', latitude: 51.5, longitude: -0.1 },
      { id: 2, name: 'London', admin1: 'Ontario', country_code: 'CA', latitude: 42.9, longitude: -81.2 },
      { id: 3, name: 'Broken', latitude: 200, longitude: 0 }
    ] });
    expect(list.map((p) => `${p.id}:${p.countryCode}:${p.admin}`)).toEqual(['1:GB:England', '2:CA:Ontario']);
    expect(normalizePlaces({})).toEqual([]);
  });
  it('uses European AQI and WHO UV limits', () => {
    expect([20, 21, 60, 100, 101].map((v) => eaqiBand(v).key)).toEqual(['good', 'fair', 'moderate', 'veryPoor', 'extremelyPoor']);
    expect([0, 2.4, 2.6, 8, 11].map((v) => uvBand(v).key)).toEqual(['low', 'low', 'moderate', 'veryHigh', 'extreme']);
    expect(eaqiBand(null)).toBeNull();
  });
});

describe('fetchJson', () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (status, body = '{}', headers = {}) => new Response(body, { status, headers });
  const mock = (...replies) => {
    const fn = vi.fn(async () => {
      const r = replies.length > 1 ? replies.shift() : replies[0];
      if (r instanceof Error) throw r;
      return r.clone();
    });
    vi.stubGlobal('fetch', fn);
    return fn;
  };
  it('retries temporary failures and then succeeds', async () => {
    const fn = mock(reply(503), reply(200, '{"ok":1}'));
    await expect(fetchJson('x', { backoff: 1 })).resolves.toEqual({ ok: 1 });
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it('stops after the retry limit', async () => {
    const fn = mock(new TypeError('failed'));
    await expect(fetchJson('x', { backoff: 1, retries: 2 })).rejects.toMatchObject({ code: 'network' });
    expect(fn).toHaveBeenCalledTimes(3);
  });
  it('honours Retry-After: waits when short, gives up when long', async () => {
    const short = mock(reply(429, '{}', { 'Retry-After': '0' }), reply(200, '[]'));
    await expect(fetchJson('x')).resolves.toEqual([]);
    expect(short).toHaveBeenCalledTimes(2);
    const long = mock(reply(429, '{}', { 'Retry-After': '120' }));
    await expect(fetchJson('x')).rejects.toMatchObject({ code: 'rateLimit' });
    expect(long).toHaveBeenCalledTimes(1);
    expect(parseRetryAfter('Thu, 01 Jan 1970 00:00:10 GMT', 4000)).toBe(6000);
  });
  it('does not retry bad requests or unreadable JSON', async () => {
    const bad = mock(reply(400));
    await expect(fetchJson('x')).rejects.toMatchObject({ code: 'badRequest' });
    expect(bad).toHaveBeenCalledTimes(1);
    mock(reply(200, '<html>'));
    await expect(fetchJson('x')).rejects.toMatchObject({ code: 'parse' });
  });
});
