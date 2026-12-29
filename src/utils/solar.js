/** Low-precision solar position (NOAA / Meeus approximation, error well below 0.1 degree). */
const RAD = Math.PI / 180;

/** Point on Earth where the sun is directly overhead at a given instant. */
export function subsolarPoint(ms = Date.now()) {
  const n = ms / 86400000 + 2440587.5 - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const eps = (23.439 - 0.0000004 * n) * RAD;
  const declination = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const rightAscension = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) / RAD;
  const siderealDeg = (280.46061837 + 360.98564736629 * n) % 360;
  return { latitude: declination / RAD, longitude: wrapLongitude(rightAscension - siderealDeg) };
}

export const wrapLongitude = (lng) => ((((lng + 180) % 360) + 360) % 360) - 180;

/** Geometric height of the sun above the horizon, in degrees. */
export function solarElevation(latitude, longitude, ms = Date.now()) {
  const sun = subsolarPoint(ms);
  const a = latitude * RAD;
  const d = sun.latitude * RAD;
  return Math.asin(Math.sin(a) * Math.sin(d) + Math.cos(a) * Math.cos(d) * Math.cos((longitude - sun.longitude) * RAD)) / RAD;
}

/** Standard twilight classes by solar elevation. */
export function lightPhase(elevation) {
  if (elevation >= 6) return 'day';
  if (elevation >= -0.833) return 'lowSun';
  if (elevation >= -6) return 'civil';
  if (elevation >= -12) return 'nautical';
  if (elevation >= -18) return 'astronomical';
  return 'night';
}
