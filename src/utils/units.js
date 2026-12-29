/** All API data is stored in metric units; conversion happens only at display time. */
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export const cToF = (c) => (c * 9) / 5 + 32;
export const WIND_FACTORS = { kmh: 1, mph: 1 / 1.609344, ms: 1 / 3.6 };
export const WIND_LABELS = { kmh: 'km/h', mph: 'mph', ms: 'm/s' };

export const convertTemp = (celsius, unit) => (isNum(celsius) ? (unit === 'f' ? cToF(celsius) : celsius) : null);
export const convertWind = (kmh, unit) => (isNum(kmh) ? kmh * (WIND_FACTORS[unit] ?? 1) : null);

export function formatNumber(value, digits = 0, lang = 'tr') {
  if (!isNum(value)) return '–';
  const rounded = Number(value.toFixed(digits));
  // `+ 0` turns -0 into 0 so that -0.3° is never printed as "-0°".
  return new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits })
    .format(rounded + 0)
    .replace('-', '−');
}

export const formatTemp = (celsius, { tempUnit = 'c', lang = 'tr' } = {}, withUnit = false) =>
  isNum(celsius) ? `${formatNumber(convertTemp(celsius, tempUnit), 0, lang)}°${withUnit ? tempUnit.toUpperCase() : ''}` : '–';

export const formatWind = (kmh, { windUnit = 'kmh', lang = 'tr' } = {}) =>
  isNum(kmh) ? `${formatNumber(convertWind(kmh, windUnit), windUnit === 'ms' ? 1 : 0, lang)} ${WIND_LABELS[windUnit]}` : '–';

export const formatPercent = (v, lang = 'tr') =>
  isNum(v) ? (lang === 'tr' ? `%${formatNumber(v, 0, lang)}` : `${formatNumber(v, 0, lang)}%`) : '–';

/** Compass index 0..15 (N, NNE, NE, ...) for a bearing in degrees. */
export const compassIndex = (deg) => (isNum(deg) ? Math.round((((deg % 360) + 360) % 360) / 22.5) % 16 : null);
