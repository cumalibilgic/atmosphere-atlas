import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeGrib2 } from '../src/api/grib2.js';
import { fetchLayer, findRange, LAYERS, pickRun, sampleGrid } from '../src/api/gfs.js';
import { LAYER_STYLES, layerColor, legendPosition, paintLayer } from '../src/globe/layerStyles.js';
import { traceWind } from '../src/globe/windField.js';

/* ---------- a tiny GRIB2 writer, so the reader is tested against known numbers ---------- */
const be = (value, octets) => Array.from({ length: octets }, (_, i) => Math.floor(value / 256 ** (octets - 1 - i)) % 256);
const signMag = (value, octets) => be(value < 0 ? 2 ** (octets * 8 - 1) - value : value, octets);
const float = (value) => [...new Uint8Array(new Uint32Array([new DataView(new Float32Array([value]).buffer).getUint32(0, true)]).buffer)].reverse();
const bits = (...columns) => {
  const text = columns.map(([list, width]) => list.map((v) => v.toString(2).padStart(width, '0')).join('')).join('');
  const padded = text.padEnd(Math.ceil(text.length / 8) * 8, '0');
  return padded.match(/.{8}/g)?.map((b) => parseInt(b, 2)) ?? [];
};
const section = (number, body) => [...be(body.length + 5, 4), number, ...body];

function message({ width, height, packing, data, bitmap = [255], scan = 0 }) {
  const grid = Array(67).fill(0); // octets 6..72
  const put = (octet, list) => list.forEach((b, i) => (grid[octet - 6 + i] = b));
  put(31, be(width, 4));
  put(35, be(height, 4));
  put(47, signMag(90e6, 4));
  put(51, signMag(0, 4));
  put(64, be(90e6, 4));
  put(72, [scan]);
  const body = [...section(3, grid), ...section(5, packing), ...section(6, bitmap), ...section(7, data), 0x37, 0x37, 0x37, 0x37];
  return new Uint8Array([0x47, 0x52, 0x49, 0x42, 0, 0, 0, 2, ...be(body.length + 16, 8), ...body]).buffer;
}
const head = (count, template, reference, binary, decimal, width) => [...be(count, 4), ...be(template, 2), ...float(reference), ...signMag(binary, 2), ...signMag(decimal, 2), width, 0];

describe('GRIB2 reader', () => {
  it('reads simple packing with scale factors', () => {
    const m = message({ width: 4, height: 2, packing: head(8, 0, -100, 1, 1, 5), data: bits([[0, 1, 2, 3, 28, 29, 30, 31], 5]) });
    const g = decodeGrib2(m);
    expect(g).toMatchObject({ width: 4, height: 2, lat0: 90, lon0: 0, step: 90 });
    [-10, -9.8, -9.6, -9.4, -4.4, -4.2, -4, -3.8].forEach((v, i) => expect(g.values[i]).toBeCloseTo(v, 4));
  });

  it('marks points that the bitmap leaves out as missing', () => {
    const m = message({ width: 4, height: 1, packing: head(2, 0, 0, 0, 0, 8), data: bits([[7, 9], 8]), bitmap: [0, 0b01010000] });
    expect([...decodeGrib2(m).values]).toEqual([NaN, 7, NaN, 9]);
  });

  it('undoes complex packing with second order spatial differencing', () => {
    const truth = [5, 9, 12, 12, 11, 15, 30, 28];
    const second = truth.map((v, i) => (i < 2 ? 0 : v - 2 * truth[i - 1] + truth[i - 2]));
    const lowest = Math.min(...second.slice(2));
    const residual = second.map((v, i) => (i < 2 ? 0 : v - lowest));
    // Two groups: three values, then five.
    const groups = [residual.slice(0, 3), residual.slice(3)];
    const refs = groups.map((g) => Math.min(...g));
    const widths = groups.map((g, i) => Math.max(...g.map((v) => v - refs[i])).toString(2).length);
    const packing = [...head(8, 3, 0, 0, 0, 6), 1, 0, ...Array(8).fill(0), ...be(2, 4), 0, 4, ...be(3, 4), 1, ...be(5, 4), 3, 2, 2];
    const data = [
      ...signMag(truth[0], 2), ...signMag(truth[1], 2), ...signMag(lowest, 2),
      ...bits([refs, 6]), ...bits([widths, 4]), ...bits([[0, 2], 3]),
      ...bits(...groups.map((g, i) => [g.map((v) => v - refs[i]), widths[i]]))
    ];
    expect([...decodeGrib2(message({ width: 4, height: 2, packing, data })).values]).toEqual(truth);
  });

  it('refuses what it does not understand instead of guessing', () => {
    expect(() => decodeGrib2(new ArrayBuffer(64))).toThrow('not a GRIB2');
    expect(() => decodeGrib2(message({ width: 2, height: 1, packing: head(2, 40, 0, 0, 0, 8), data: [1, 2] }))).toThrow('5.40');
    expect(() => decodeGrib2(message({ width: 2, height: 1, scan: 64, packing: head(2, 0, 0, 0, 0, 8), data: [1, 2] }))).toThrow('scan order');
  });
});

describe('GFS source', () => {
  it('picks a run that is already published and the forecast hour nearest to now', () => {
    const now = Date.UTC(2026, 0, 1, 1, 30);
    const run = pickRun(now);
    expect(new Date(run.run).toISOString()).toBe('2025-12-31T18:00:00.000Z');
    expect(run.url).toMatch(/gfs\.20251231\/18\/atmos\/gfs\.t18z\.pgrb2\.0p50\.f009$/);
    expect(Math.abs(run.valid - now)).toBeLessThanOrEqual(1.5 * 3600000);
    expect(pickRun(now, 1).run).toBe(run.run - 6 * 3600000);
  });

  const index = ['1:0:d=1:PRATE:surface:9 hour fcst:', '2:100:d=1:PRATE:surface:6-9 hour ave fcst:', '3:250:d=1:UGRD:10 m above ground:9 hour fcst:', '4:400:d=1:VGRD:10 m above ground:9 hour fcst:'].join('\n');
  it('finds the byte range of the instantaneous field only', () => {
    expect(findRange(index, 'PRATE', 'surface')).toEqual([0, 99]);
    expect(findRange(index, 'UGRD', '10 m above ground')).toEqual([250, 399]);
    expect(findRange(index, 'TMP', 'surface')).toBeNull();
    expect(findRange(index.replace('1:0:d=1:PRATE:surface:9 hour fcst:\n', ''), 'PRATE', 'surface')).toBeNull();
  });

  it('interpolates across the date line and clamps at the poles', () => {
    const grid = { width: 4, height: 3, lon0: 0, step: 90 };
    const values = [1, 1, 1, 1, 0, 10, 20, 30, 5, 5, 5, 5];
    expect(sampleGrid(grid, values, 0, 45)).toBe(5);
    expect(sampleGrid(grid, values, 0, -45)).toBe(15);
    expect(sampleGrid(grid, values, 0, 315)).toBe(15);
    expect(sampleGrid(grid, values, 90, 10)).toBe(1);
    expect(sampleGrid(grid, values, -90, 10)).toBe(5);
  });

  it('converts to the units of the legend', () => {
    expect(LAYERS.temperature.convert(273.15)).toBe(0);
    expect(LAYERS.wind.convert(10)).toBe(36);
    expect(LAYERS.precipitation.convert(1 / 3600)).toBeCloseTo(1);
  });

  describe('fetchLayer', () => {
    afterEach(() => vi.unstubAllGlobals());
    const file = message({ width: 4, height: 2, packing: head(8, 0, 273.15, 0, 0, 0), data: [] });
    const idx = '1:0:d=1:TMP:2 m above ground:9 hour fcst:\n2:300:d=1:RH:2 m above ground:9 hour fcst:';

    it('falls back to the previous run when the newest is late', async () => {
      const now = Date.UTC(2026, 3, 1, 12);
      const newest = pickRun(now).url;
      vi.stubGlobal('fetch', vi.fn(async (url) => (url.startsWith(newest) ? new Response('', { status: 404 }) : url.endsWith('.idx') ? new Response(idx) : new Response(file, { status: 206 }))));
      const field = await fetchLayer('temperature', { now });
      expect(field.run).toBe(pickRun(now, 1).run);
      expect(field.data[0][0]).toBeCloseTo(0, 3);
    });

    it('never accepts the whole file in place of a range', async () => {
      vi.stubGlobal('fetch', vi.fn(async (url) => (url.endsWith('.idx') ? new Response(idx) : new Response(file, { status: 200 }))));
      await expect(fetchLayer('temperature', { now: Date.UTC(2026, 4, 1, 12) })).rejects.toMatchObject({ code: 'server' });
    });
  });
});

describe('layer drawing', () => {
  it('keeps colour stops, ticks and legend in one order', () => {
    for (const [name, style] of Object.entries(LAYER_STYLES)) {
      const places = style.stops.map(([v]) => legendPosition(name, v));
      expect(places[0]).toBe(0);
      expect(places.at(-1)).toBe(1);
      expect([...places].sort((a, b) => a - b)).toEqual(places);
      style.ticks.forEach((v) => expect(legendPosition(name, v)).toBeGreaterThanOrEqual(0));
    }
  });
  it('shows nothing where there is no data, no cloud or no rain', () => {
    expect(layerColor('temperature', NaN)[3]).toBe(0);
    expect(layerColor('cloud', 0)[3]).toBe(0);
    expect(layerColor('precipitation', 0)[3]).toBe(0);
    expect(layerColor('temperature', 99)).toEqual(LAYER_STYLES.temperature.stops.at(-1).slice(1));
  });
  it('puts 180 degrees west in the first column and the south pole in the first row', () => {
    const data = [Float32Array.from([0, 0, 0, 0, 0, 0, 100, 0])]; // south row, 180 degrees
    const pixels = paintLayer({ layer: 'cloud', width: 4, height: 2, lon0: 0, step: 90, data });
    expect([...pixels].filter((_, i) => i % 4 === 3).map((a) => a > 0)).toEqual([true, false, false, false, false, false, false, false]);
  });
  it('traces the wind downwind', () => {
    const size = 72 * 37;
    const field = { width: 72, height: 37, lon0: 0, step: 5, data: [new Float32Array(size).fill(30), new Float32Array(size)] };
    const { position } = traceWind(field, { lines: 5, points: 4 });
    for (let l = 0; l < 5; l++) {
      const [x0, y0, z0, x1, y1, z1] = position.slice(l * 18, l * 18 + 6);
      expect(y1).toBeCloseTo(y0, 5); // a west wind keeps its latitude
      expect(z0 * x1 - x0 * z1).toBeGreaterThan(0); // and moves east
    }
  });
});
