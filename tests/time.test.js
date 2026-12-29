import { describe, expect, it } from 'vitest';
import { dayKey, formatDuration, formatTime, formatZoneTime, hourIndexAt, parseWall, sunState, wallNow, wallToEpoch } from '../src/utils/time.js';

const H = 3600000;
describe('wall time', () => {
  it('parses API strings without using the browser time zone', () => {
    expect(parseWall('2026-05-01T18:30')).toBe(Date.UTC(2026, 4, 1, 18, 30));
    expect(parseWall('2026-05-01')).toBe(Date.UTC(2026, 4, 1));
    expect(parseWall('nonsense')).toBeNull();
    expect(parseWall(null)).toBeNull();
  });
  it('round-trips through the offset, including half-hour zones', () => {
    const now = Date.UTC(2026, 0, 1, 20, 0);
    const wall = wallNow(5.5 * 3600, now);
    expect(dayKey(wall)).toBe('2026-01-02');
    expect(formatTime(wall, { lang: 'tr' })).toBe('01:30');
    expect(wallToEpoch(wall, 5.5 * 3600)).toBe(now);
  });
  it('formats 12 and 24 hour clocks', () => {
    const at = (h) => Date.UTC(2026, 0, 1, h, 5);
    expect(formatTime(at(0), { hour12: false })).toBe('00:05');
    expect(formatTime(at(0), { hour12: true, lang: 'en' })).toBe('12:05 AM');
    expect(formatTime(at(13), { hour12: true, lang: 'en' })).toBe('1:05 PM');
    expect(formatTime(at(12), { hour12: true, lang: 'tr' })).toBe('12:05 ÖS');
  });
  it('survives unknown zones', () => expect(formatZoneTime('Mars/Base', {})).toBe('–'));
  it('finds the hourly slot, or -1 outside the series', () => {
    const times = [0, 1, 2].map((h) => h * H);
    expect(hourIndexAt(times, 1.5 * H)).toBe(1);
    expect(hourIndexAt(times, 2.99 * H)).toBe(2);
    expect(hourIndexAt(times, 3 * H)).toBe(-1);
    expect(hourIndexAt(times, -1)).toBe(-1);
  });
  it('formats durations', () => {
    expect(formatDuration(9.25 * H, 'tr')).toBe('9 sa 15 dk');
    expect(formatDuration(-1)).toBe('–');
  });
});

describe('sunState', () => {
  const day = { sunrise: 6 * H, sunset: 18 * H, daylight: 12 * 3600 };
  it('reports progress through the day and night on both sides', () => {
    expect(sunState(day, 12 * H)).toMatchObject({ kind: 'day', progress: 0.5 });
    expect(sunState(day, 3 * H).kind).toBe('night');
    expect(sunState(day, 20 * H).kind).toBe('night');
  });
  it('recognises polar night, polar day and missing data', () => {
    expect(sunState({ sunrise: 0, sunset: 0, daylight: 0 }, H).kind).toBe('polar-night');
    expect(sunState({ sunrise: 0, sunset: 24 * H, daylight: 86400 }, H).kind).toBe('polar-day');
    expect(sunState({ sunrise: null, sunset: null }, H).kind).toBe('unknown');
    expect(sunState(null, H).kind).toBe('unknown');
  });
});
