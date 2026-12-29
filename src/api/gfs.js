import { ApiError } from './http.js';
import { decodeGrib2 } from './grib2.js';

/**
 * Global weather fields from NOAA GFS, read straight from NOAA's public archive on AWS.
 * This is a complete model grid (0.5 degree, 720 x 361 points), not a handful of cities stretched
 * over a map. Only the bytes of the needed field are downloaded, located through the .idx file.
 * It is still a forecast, so every field carries its run and valid time for the legend.
 */
const BUCKET = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com';
const HOUR = 3600000;
const CYCLE = 6 * HOUR;
/** NOAA finishes the hours we need roughly 3.5 to 4 hours after the run starts. */
const PUBLISH_DELAY = 5 * HOUR;
const STEP = 3; // the 0.5 degree files exist for every third forecast hour

export const LAYERS = {
  temperature: { fields: [['TMP', '2 m above ground']], convert: (k) => k - 273.15 },
  wind: { fields: [['UGRD', '10 m above ground'], ['VGRD', '10 m above ground']], convert: (ms) => ms * 3.6 },
  cloud: { fields: [['TCDC', 'entire atmosphere']], convert: (percent) => percent },
  precipitation: { fields: [['PRATE', 'surface']], convert: (kgPerSecond) => kgPerSecond * 3600 }
};

/**
 * Pressure levels for the wind layer, with their usual height in km. A pressure level is a surface that
 * rises and falls with the weather, so the heights are approximate by nature.
 */
export const WIND_LEVELS = { surface: null, 850: 1.5, 700: 3, 500: 5.5, 250: 10.4, 100: 16.2 };
/** Below this pressure no ground on Earth reaches the level (Everest's summit is near 330 hPa). */
const ABOVE_ALL_GROUND = 300;

const windFields = (level) => [['UGRD', `${level} mb`], ['VGRD', `${level} mb`]];

/** Where the ground stands above a pressure level the model only extrapolates. Those points become missing. */
export function maskGround(grids, surfacePressure, level) {
  return grids.map((values) => values.map((v, i) => (surfacePressure[i] / 100 >= level ? v : NaN)));
}

const pad = (n, width = 2) => String(n).padStart(width, '0');

/** The run that should be online by now and the forecast hour closest to the present. */
export function pickRun(now = Date.now(), back = 0) {
  const run = Math.floor((now - PUBLISH_DELAY) / CYCLE) * CYCLE - back * CYCLE;
  const hour = Math.max(STEP, Math.round((now - run) / HOUR / STEP) * STEP);
  const d = new Date(run);
  const cycle = pad(d.getUTCHours());
  const day = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
  return { run, valid: run + hour * HOUR, url: `${BUCKET}/gfs.${day}/${cycle}/atmos/gfs.t${cycle}z.pgrb2.0p50.f${pad(hour, 3)}` };
}

/** Byte range of one instantaneous field, from the text index NOAA publishes next to each file. */
export function findRange(index, name, level) {
  const rows = index.trim().split('\n').map((line) => line.split(':'));
  const i = rows.findIndex((r) => r[3] === name && r[4] === level && /^\d+ hour fcst$/.test(r[5] ?? ''));
  if (i < 0) return null;
  const start = Number(rows[i][1]);
  const next = rows.slice(i + 1).find((r) => Number(r[1]) > start);
  return next ? [start, Number(next[1]) - 1] : null;
}

async function request(url, signal, headers) {
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.any([AbortSignal.timeout(20000), ...(signal ? [signal] : [])]), headers });
  } catch (e) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    throw new ApiError(e?.name === 'TimeoutError' ? 'timeout' : globalThis.navigator?.onLine === false ? 'offline' : 'network', e?.message);
  }
  if (!response.ok) throw new ApiError(response.status === 403 || response.status === 404 ? 'badRequest' : 'server', `HTTP ${response.status}`);
  return response;
}

const cache = new Map();

/**
 * @param {string} layer
 * @param {{ level?: string }} [options] `level` is a key of WIND_LEVELS and only matters for wind
 * @returns {Promise<{ layer: string, level: string, run: number, valid: number, width: number, height: number, lon0: number, step: number, data: Float32Array[] }>}
 */
export async function fetchLayer(layer, { signal, now = Date.now(), level = 'surface' } = {}) {
  const { convert } = LAYERS[layer];
  const aloft = layer === 'wind' && level !== 'surface';
  if (aloft && !(level in WIND_LEVELS)) throw new ApiError('badRequest', `unknown level ${level}`);
  const masked = aloft && Number(level) > ABOVE_ALL_GROUND;
  const fields = aloft ? [...windFields(level), ...(masked ? [['PRES', 'surface']] : [])] : LAYERS[layer].fields;
  let failure;
  // A run is occasionally late; the one before it is then the newest complete one.
  for (let back = 0; back < 2; back++) {
    const { run, valid, url } = pickRun(now, back);
    const key = `${layer}|${level}|${url}`;
    if (cache.has(key)) return cache.get(key);
    try {
      const index = await (await request(`${url}.idx`, signal)).text();
      const grids = await Promise.all(
        fields.map(async ([name, level]) => {
          const range = findRange(index, name, level);
          if (!range) throw new ApiError('badRequest', `${name} is missing`);
          const response = await request(url, signal, { Range: `bytes=${range[0]}-${range[1]}` });
          // Without range support this would be a 150 MB download.
          if (response.status !== 206) throw new ApiError('server', 'range not honoured');
          return decodeGrib2(await response.arrayBuffer());
        })
      );
      const { width, height, lon0, step } = grids[0];
      let data = grids.slice(0, masked ? 2 : undefined).map((g) => g.values.map(convert));
      if (masked) data = maskGround(data, grids[2].values, Number(level));
      const result = { layer, level, run, valid, width, height, lon0, step, data };
      if (cache.size > 7) cache.delete(cache.keys().next().value);
      cache.set(key, result);
      return result;
    } catch (e) {
      if (e?.name === 'AbortError') throw e;
      failure = e instanceof ApiError ? e : new ApiError('parse', e?.message);
      if (failure.code === 'offline' || failure.code === 'network') break;
    }
  }
  throw failure;
}

/** Bilinear value at a place; used by the wind lines. Rows run north to south from the pole. */
export function sampleGrid({ width, height, lon0, step }, values, latitude, longitude) {
  const x = ((((longitude - lon0) % 360) + 360) % 360) / step;
  const y = Math.max(0, Math.min(height - 1, (90 - latitude) / step));
  const x0 = Math.floor(x) % width;
  const x1 = (x0 + 1) % width;
  const y0 = Math.floor(y);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = x - Math.floor(x);
  const fy = y - y0;
  const row = (r) => values[r * width + x0] * (1 - fx) + values[r * width + x1] * fx;
  return row(y0) * (1 - fy) + row(y1) * fy;
}
