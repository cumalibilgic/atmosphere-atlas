import { describe, expect, it } from 'vitest';
import { compassIndex, convertWind, cToF, formatNumber, formatPercent, formatTemp, formatWind } from '../src/utils/units.js';

describe('units', () => {
  it('converts temperature', () => {
    expect(cToF(0)).toBe(32);
    expect(cToF(100)).toBe(212);
    expect(cToF(-40)).toBe(-40);
    expect(formatTemp(20, { tempUnit: 'f', lang: 'en' }, true)).toBe('68°F');
  });
  it('converts wind from km/h', () => {
    expect(convertWind(36, 'ms')).toBeCloseTo(10);
    expect(convertWind(100, 'mph')).toBeCloseTo(62.137, 2);
    expect(formatWind(36, { windUnit: 'ms', lang: 'tr' })).toBe('10,0 m/s');
  });
  it('never prints negative zero and marks missing values', () => {
    expect(formatNumber(-0.3, 0, 'en')).toBe('0');
    expect(formatTemp(-5, { lang: 'en' })).toBe('−5°');
    expect(formatTemp(null)).toBe('–');
    expect(formatWind(undefined)).toBe('–');
    expect(formatPercent(null)).toBe('–');
  });
  it('places the percent sign per language', () => {
    expect(formatPercent(40, 'tr')).toBe('%40');
    expect(formatPercent(40, 'en')).toBe('40%');
  });
  it('maps bearings to compass points', () => {
    expect([0, 360, 90, 180, 270, 349, -90].map(compassIndex)).toEqual([0, 0, 4, 8, 12, 0, 12]);
    expect(compassIndex(null)).toBeNull();
  });
});
