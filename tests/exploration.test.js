import { describe, expect, it, vi } from 'vitest';
import { maskGround, WIND_LEVELS } from '../src/api/gfs.js';
import { LAYER_STYLES, paintLayer, styleName } from '../src/globe/layerStyles.js';
import { traceWind } from '../src/globe/windField.js';

const NOW = Date.UTC(2026, 11, 29, 18);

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
