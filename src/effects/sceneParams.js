/**
 * Turns weather values into the numbers that drive the cinema shader. Nothing here is decoration
 * for its own sake: cloud amount is the forecast cloud cover, the tilt of the rain is the wind,
 * the sun stands where the day has got to and the moon shows its real phase.
 */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Phase of the mean synodic month, 0 = new moon, 0.5 = full moon. */
export function moonPhase(ms = Date.now()) {
  const age = ((ms / 86400000 - 10962.76) / 29.530588853) % 1; // new moon: 2000-01-06 18:14 UTC
  return (age + 1) % 1;
}

/** East-west part of the wind, -0.65..0.65. Wind blows *from* `windDir`. */
export function windSlant(wind, windDir) {
  const toEast = -Math.sin(((windDir ?? 270) * Math.PI) / 180);
  return clamp((toEast * (wind ?? 0)) / 55, -0.65, 0.65);
}

const COVER = { clear: 0.06, partly: 0.45, cloudy: 0.92, rain: 0.9, snow: 0.72, fog: 0.4, storm: 1 };

export function sceneParams({ look, cloud = null, precip = null, wind = null, windDir = null, sunProgress = 0.5 }) {
  const { kind, isDay, intensity } = look;
  const wet = kind === 'rain' || kind === 'storm';
  // Heavy rain in the numbers wins over a mild weather code, never the other way round.
  const amount = wet || kind === 'snow' ? clamp(Math.max(intensity, (precip ?? 0) / 6), 0.15, 1) : 0;
  const measured = cloud === null ? COVER[kind] : cloud / 100;
  const cover = kind === 'clear' ? Math.min(measured, 0.3) : kind === 'partly' ? clamp(measured, 0.3, 0.7) : Math.max(measured, COVER[kind]);
  const open = 1 - clamp((cover - 0.25) / 0.6, 0, 1); // how much sky shows between the clouds
  const height = Math.sin(Math.PI * clamp(sunProgress, 0, 1));
  return {
    sun: isDay && (kind === 'clear' || kind === 'partly') ? 0.55 + 0.45 * open : 0,
    low: isDay ? clamp(1 - height * 2.4, 0, 1) : 0,
    sunX: 0.66 + 0.24 * sunProgress,
    sunY: 0.37 - 0.13 * height,
    moon: !isDay && (kind === 'clear' || kind === 'partly') ? 0.5 + 0.5 * open : 0,
    stars: isDay ? 0 : kind === 'clear' || kind === 'partly' ? 0.35 + 0.65 * open : 0,
    cloud: cover,
    dark: kind === 'storm' ? 1 : kind === 'rain' ? 0.45 + 0.35 * amount : kind === 'cloudy' ? 0.25 : 0,
    rain: wet ? Math.max(amount, kind === 'storm' ? 0.65 : 0) : 0,
    snow: kind === 'snow' ? amount : 0,
    fog: kind === 'fog' ? 0.75 + 0.25 * intensity : kind === 'snow' ? 0.25 : 0,
    storm: kind === 'storm' ? 1 : 0,
    slant: windSlant(wind, windDir),
    drift: 0.35 + clamp((wind ?? 0) / 40, 0, 1.4)
  };
}
