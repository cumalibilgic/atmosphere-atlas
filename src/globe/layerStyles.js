/**
 * Colour scales for the global layers. Stops are [value, r, g, b, alpha 0..1] in metric units.
 * The same stops draw the globe texture and the legend, so the two can never disagree.
 */
export const LAYER_STYLES = {
  temperature: {
    stops: [[-45, 214, 196, 255, 0.9], [-30, 146, 128, 236, 0.9], [-15, 78, 112, 222, 0.88], [0, 84, 178, 232, 0.85], [10, 92, 198, 176, 0.85], [20, 236, 208, 112, 0.86], [30, 240, 136, 72, 0.9], [42, 196, 44, 74, 0.94]],
    ticks: [-30, -15, 0, 15, 30]
  },
  wind: {
    stops: [[0, 30, 48, 92, 0.6], [15, 44, 104, 152, 0.7], [35, 64, 178, 170, 0.78], [60, 226, 206, 116, 0.84], [90, 238, 112, 96, 0.9], [130, 214, 74, 168, 0.94]],
    ticks: [0, 30, 60, 90, 120]
  },
  // Jet streams blow several times faster than surface winds, so they get a scale of their own.
  windAloft: {
    stops: [[0, 30, 48, 92, 0.6], [40, 44, 104, 152, 0.7], [90, 64, 178, 170, 0.78], [150, 226, 206, 116, 0.84], [220, 238, 112, 96, 0.9], [320, 214, 74, 168, 0.94]],
    ticks: [0, 75, 150, 225, 300]
  },
  cloud: {
    stops: [[0, 226, 234, 246, 0], [20, 226, 234, 246, 0.04], [60, 226, 234, 246, 0.36], [100, 240, 245, 252, 0.8]],
    ticks: [0, 25, 50, 75, 100]
  },
  precipitation: {
    // Rain rates span three orders of magnitude, hence the logarithmic scale.
    log: true,
    stops: [[0.08, 86, 164, 236, 0], [0.25, 112, 192, 255, 0.55], [1, 74, 150, 255, 0.85], [3, 96, 92, 232, 0.9], [8, 190, 86, 216, 0.95], [25, 255, 158, 178, 1]],
    ticks: [0.25, 1, 3, 8, 25]
  }
};

/** Name of the colour scale for a layer, which for wind depends on the level. */
export const styleName = (layer, level = 'surface') => (layer === 'wind' && level !== 'surface' ? 'windAloft' : layer);

const place = (style, v) => (style.log ? Math.log(Math.max(v, 1e-4)) : v);

/** Interpolated [r, g, b, a] for a value. Values outside the scale take the end colour. */
export function layerColor(name, value) {
  const style = LAYER_STYLES[name];
  const { stops } = style;
  if (!Number.isFinite(value)) return [0, 0, 0, 0];
  const x = place(style, value);
  if (x <= place(style, stops[0][0])) return stops[0].slice(1);
  for (let i = 1; i < stops.length; i++) {
    const b = place(style, stops[i][0]);
    if (x > b) continue;
    const a = place(style, stops[i - 1][0]);
    const k = (x - a) / (b - a);
    return stops[i].slice(1).map((v, c) => stops[i - 1][c + 1] + (v - stops[i - 1][c + 1]) * k);
  }
  return stops.at(-1).slice(1);
}

/** Position of a value on the legend bar, 0..1. */
export function legendPosition(name, value) {
  const style = LAYER_STYLES[name];
  const from = place(style, style.stops[0][0]);
  const to = place(style, style.stops.at(-1)[0]);
  return Math.max(0, Math.min(1, (place(style, value) - from) / (to - from)));
}

export function legendGradient(name) {
  const stops = LAYER_STYLES[name].stops.map(([v, r, g, b, a]) => `rgb(${r} ${g} ${b} / ${Math.max(0.12, a)}) ${(legendPosition(name, v) * 100).toFixed(1)}%`);
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

/** RGBA pixels for an equirectangular texture whose first column is 180 degrees west. */
export function paintLayer(field) {
  const { width, height, lon0, step, data } = field;
  const wind = field.layer === 'wind';
  const layer = styleName(field.layer, field.level);
  const pixels = new Uint8Array(width * height * 4);
  const shift = Math.round((-180 - lon0 + 360) / step);
  // A lookup table keeps 260,000 colour interpolations out of the main thread's way.
  const { stops } = LAYER_STYLES[layer];
  const top = stops.at(-1)[0];
  const bottom = Math.min(0, stops[0][0]);
  const size = 2048;
  const table = Array.from({ length: size }, (_, i) => layerColor(layer, bottom + ((top - bottom) * i) / (size - 1)));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + ((x + shift) % width);
      const v = wind ? Math.hypot(data[0][i], data[1][i]) : data[0][i];
      if (Number.isNaN(v)) continue; // missing points stay fully transparent
      const c = table[Math.max(0, Math.min(size - 1, Math.round(((v - bottom) / (top - bottom)) * (size - 1)))) || 0];
      // Texture rows start at the south pole.
      const o = ((height - 1 - y) * width + x) * 4;
      pixels[o] = c[0];
      pixels[o + 1] = c[1];
      pixels[o + 2] = c[2];
      pixels[o + 3] = c[3] * 255;
    }
  }
  return pixels;
}
