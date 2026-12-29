/** WMO weather interpretation codes used by Open-Meteo -> translation key, icon and visual kind. */
const CODES = {
  0: ['clear', 'clear', 0],
  1: ['mainlyClear', 'clear', 0.2],
  2: ['partlyCloudy', 'partly', 0.4],
  3: ['overcast', 'cloudy', 1],
  45: ['fog', 'fog', 0.8],
  48: ['rimeFog', 'fog', 1],
  51: ['lightDrizzle', 'rain', 0.2],
  53: ['drizzle', 'rain', 0.3],
  55: ['denseDrizzle', 'rain', 0.42],
  56: ['freezingDrizzle', 'rain', 0.3],
  57: ['freezingDrizzle', 'rain', 0.45],
  61: ['lightRain', 'rain', 0.4],
  63: ['rain', 'rain', 0.65],
  65: ['heavyRain', 'rain', 1],
  66: ['freezingRain', 'rain', 0.5],
  67: ['freezingRain', 'rain', 0.9],
  71: ['lightSnow', 'snow', 0.4],
  73: ['snow', 'snow', 0.65],
  75: ['heavySnow', 'snow', 1],
  77: ['snowGrains', 'snow', 0.35],
  80: ['lightShowers', 'rain', 0.45],
  81: ['showers', 'rain', 0.7],
  82: ['violentShowers', 'rain', 1],
  85: ['snowShowers', 'snow', 0.55],
  86: ['heavySnowShowers', 'snow', 1],
  95: ['thunderstorm', 'storm', 0.8],
  96: ['thunderHail', 'storm', 0.9],
  99: ['thunderHail', 'storm', 1]
};

export function describeWeather(code, isDay = true) {
  const [key, kind, intensity] = CODES[code] ?? ['unknown', 'cloudy', 0.4];
  const time = isDay ? 'day' : 'night';
  const icon = kind === 'clear' || kind === 'partly' ? `${kind}-${time}` : kind;
  return { key, kind, intensity, icon, mood: `${kind}-${time}`, isDay: Boolean(isDay) };
}

export const isWet = (code) => ['rain', 'storm'].includes(describeWeather(code).kind);
