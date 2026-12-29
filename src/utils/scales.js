/** Official band limits. European AQI: EEA index bands. UV: WHO exposure categories. */
export const EAQI_BANDS = [
  { max: 20, key: 'good', color: '#58d6c4' },
  { max: 40, key: 'fair', color: '#7fd08a' },
  { max: 60, key: 'moderate', color: '#f0d264' },
  { max: 80, key: 'poor', color: '#ff8f6b' },
  { max: 100, key: 'veryPoor', color: '#e0567f' },
  { max: Infinity, key: 'extremelyPoor', color: '#b070e8' }
];

export const UV_BANDS = [
  { max: 3, key: 'low', color: '#7fd08a' },
  { max: 6, key: 'moderate', color: '#f0d264' },
  { max: 8, key: 'high', color: '#ffa65c' },
  { max: 11, key: 'veryHigh', color: '#f0657a' },
  { max: Infinity, key: 'extreme', color: '#b070e8' }
];

export const eaqiBand = (v) => (Number.isFinite(v) ? EAQI_BANDS.find((b) => v <= b.max) : null);
/** UV is reported as a whole number, so 2.6 already counts as 3 (moderate). */
export const uvBand = (v) => (Number.isFinite(v) ? UV_BANDS.find((b) => Math.round(v) < b.max) : null);

const STOPS = [[-20, [150, 140, 255]], [-5, [110, 170, 255]], [6, [90, 205, 235]], [15, [130, 215, 170]], [23, [255, 210, 115]], [31, [255, 150, 90]], [40, [240, 90, 100]]];
/** Continuous colour for a temperature in Celsius; used by the curve and the weekly bars. */
export function tempColor(c) {
  if (!Number.isFinite(c)) return 'rgb(155,170,196)';
  if (c <= STOPS[0][0]) return `rgb(${STOPS[0][1]})`;
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, a] = STOPS[i - 1];
    const [t2, b] = STOPS[i];
    if (c <= t2) return `rgb(${a.map((v, k) => Math.round(v + ((b[k] - v) * (c - t1)) / (t2 - t1)))})`;
  }
  return `rgb(${STOPS.at(-1)[1]})`;
}
