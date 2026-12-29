/**
 * Original line icons on a 24 px grid. The markup below is a constant in this file, which is why
 * parsing it as SVG is safe; no outside text is ever inserted here.
 */
const LINE = {
  globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5.200 5 11.800 0 17M12 3.500c-5 5.200-5 11.800 0 17"/>',
  compare: '<path d="M5 19v-7M12 19V5M19 19v-10"/><circle cx="5" cy="9" r="1.600"/><circle cx="19" cy="6" r="1.600"/>',
  star: '<path class="fillable" d="m12 3.800 2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>',
  sliders: '<path d="M4 7.500h8M17 7.500h3M4 16.500h3M12 16.500h8"/><circle cx="14.500" cy="7.500" r="2.300"/><circle cx="9.500" cy="16.500" r="2.300"/>',
  search: '<circle cx="10.800" cy="10.800" r="6.300"/><path d="m15.500 15.500 4.700 4.700"/>',
  locate: '<circle cx="12" cy="12" r="5.500"/><circle cx="12" cy="12" r="1.200"/><path d="M12 2.800v3.700M12 17.500v3.700M2.800 12h3.700M17.500 12h3.700"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  refresh: '<path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400"/><path d="M19.800 3.500v4.200h-4.200"/>',
  play: '<path d="M8 5.500v13l10.500-6.500z"/>',
  pause: '<path d="M8.500 5.500v13M15.500 5.500v13"/>',
  back: '<path d="M17.500 6v12l-8.500-6zM6.500 6v12"/>',
  skip: '<path d="M6.500 6v12l8.500-6zM17.500 6v12"/>',
  route: '<circle cx="6" cy="17.500" r="2.200"/><circle cx="18" cy="6.500" r="2.200"/><path d="M8.200 17.500h7a3.200 3.200 0 0 0 0-6.400H9a2.300 2.300 0 0 1 0-4.600h6.800"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  reset: '<path d="M4 9V4.500h4.500M20 9V4.500h-4.500M4 15v4.500h4.500M20 15v4.500h-4.500"/><circle cx="12" cy="12" r="2.400"/>',
  live: '<circle cx="12" cy="12" r="8.200"/><path d="M12 7.300V12l3.200 2"/>',
  day: '<circle cx="12" cy="12" r="3.900"/><path d="M12 3.200v2M12 18.800v2M3.200 12h2M18.800 12h2M5.800 5.800l1.400 1.400M16.800 16.800l1.400 1.400M5.800 18.200l1.400-1.400M16.800 7.200l1.400-1.400"/>',
  night: '<path d="M19.500 14.300A8 8 0 0 1 9.700 4.500a8 8 0 1 0 9.800 9.800z"/>',
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
  shrink: '<path d="M20 10h-6V4M4 14h6v6M14 10l6.500-6.500M10 14l-6.500 6.500"/>',
  compass: '<circle cx="12" cy="12" r="8.500"/><path d="m15.500 8.500-2 5-5 2 2-5z"/>',
  layers: '<path d="m12 4 8.500 4.500L12 13 3.500 8.500z"/><path d="m3.500 12.500 8.500 4.500 8.500-4.500M3.500 16l8.500 4.500 8.500-4.500"/>',
  dice: '<rect x="4.500" y="4.500" width="15" height="15" rx="3.500"/><path d="M9 9h.010M15 15h.010M15 9h.010M9 15h.010M12 12h.010" stroke-width="2.200"/>',
  history: '<path d="M4.500 12a7.500 7.500 0 1 0 2.300-5.400"/><path d="M4.200 3.500v4.200h4.200M12 8v4.300l2.800 1.700"/>',
  thermometer: '<path d="M14.500 13.700V6a2.500 2.500 0 0 0-5 0v7.700a4.300 4.300 0 1 0 5 0z"/><path d="M12 9.500v7"/><circle cx="12" cy="17.200" r="1.100"/>',
  humidity: '<path d="M12 3.500c3.600 4.200 5.800 7.200 5.800 10.200a5.800 5.800 0 0 1-11.600 0c0-3 2.200-6 5.800-10.200z"/><path d="M9.300 14.200a2.800 2.800 0 0 0 2.300 2.700"/>',
  wind: '<path d="M3 9.500h10.500a2.600 2.600 0 1 0-2.500-3.300M3 13.500h15a2.700 2.700 0 1 1-2.600 3.400M3 17.500h7.500"/>',
  pressure: '<path d="M4.200 17a8.500 8.500 0 1 1 15.600 0"/><path d="m12 13.500 3.700-4.600"/><circle cx="12" cy="13.800" r="1.200"/>',
  rain: '<path d="M7.200 14.500a3.900 3.900 0 0 1 .4-7.700 5 5 0 0 1 9.500 1.400 3.200 3.200 0 0 1-.3 6.300z"/><path d="m9 17.500-1 2.500M13 17.500l-1 2.500M17 17.500l-1 2.500"/>',
  uv: '<path d="M6.500 15.500a5.500 5.500 0 0 1 11 0M3 15.500h18M12 4v2.500M4.800 7.800l1.700 1.700M19.200 7.800l-1.700 1.700M8 19h8"/>',
  cloud: '<path d="M7 18a4.300 4.300 0 0 1 .3-8.600 5.600 5.600 0 0 1 10.700 1.500A3.600 3.600 0 0 1 17.600 18z"/>',
  drop: '<path d="M12 5c2.700 3.200 4.300 5.500 4.300 7.800a4.300 4.300 0 0 1-8.600 0C7.700 10.500 9.300 8.200 12 5z"/>'
};

const CLOUD = '<path class="wi-cloud" d="M14.500 35a7.500 7.500 0 0 1 .6-15 9.800 9.800 0 0 1 18.700 2.600A6.300 6.300 0 0 1 33 35z"/>';
const SMALL_CLOUD = '<path class="wi-cloud" d="M17.500 38a6.500 6.500 0 0 1 .5-13 8.500 8.500 0 0 1 16.200 2.300A5.400 5.400 0 0 1 33.500 38z"/>';
const RAISED = '<path class="wi-cloud" d="M14.500 30a7 7 0 0 1 .6-14 9.200 9.200 0 0 1 17.500 2.500A5.800 5.800 0 0 1 32 30z"/>';
const RAYS = '<path d="M24 8.500v-3M24 42.500v-3M39.500 24h3M5.500 24h3M34.900 13.100l2.100-2.100M11 37l2.100-2.100M34.900 34.900l2.100 2.100M11 11l2.100 2.100"/>';
const MOON = 'M31.500 28.400A11.500 11.500 0 0 1 19.600 12.500a11.500 11.500 0 1 0 11.900 15.900z';

const WEATHER = {
  'clear-day': `<g class="wi-sun"><circle cx="24" cy="24" r="8.500"/><g class="wi-rays">${RAYS}</g></g>`,
  'clear-night': `<path class="wi-moon" d="${MOON}"/><path class="wi-spark" d="M35.500 11v4M33.500 13h4"/><path class="wi-spark late" d="M39 21v2.600M37.700 22.300h2.600"/>`,
  'partly-day': `<g class="wi-sun"><path d="M13.700 23.500a7.300 7.300 0 1 1 13.500-5.300M20 7.500V5M9.300 12 7.500 10.200M31 12l1.800-1.800M7 21.500H4.500"/></g>${SMALL_CLOUD}`,
  'partly-night': `<path class="wi-moon" d="M27.500 17.800a8.500 8.500 0 0 1-9.500-9.300 8.500 8.500 0 0 0-5.800 13"/>${SMALL_CLOUD}`,
  cloudy: `<path class="wi-back" d="M20 15.500a7.800 7.800 0 0 1 15 1.700 5.200 5.200 0 0 1 3.500 7.300"/>${CLOUD.replace('M14.500 35', 'M13.500 37')}`,
  fog: `<g class="wi-fog"><path d="M10 15h20M34 15h4"/><path d="M7 21.500h7M18 21.500h23"/><path d="M10 28h24"/><path d="M14 34.500h22M8 34.500h2"/></g>`,
  rain: `${RAISED}<g class="wi-fall"><path d="m17 34-2 5"/><path d="m24.500 34-2 5"/><path d="m32 34-2 5"/></g>`,
  snow: `${RAISED}<g class="wi-fall slow"><path d="M16 35v4M14.200 36l3.500 2M17.700 36l-3.500 2"/><path d="M24 38v4M22.200 39l3.500 2M25.700 39l-3.500 2"/><path d="M32 35v4M30.200 36l3.500 2M33.700 36l-3.500 2"/></g>`,
  storm: `${RAISED}<path class="wi-bolt" d="m25.500 26.500-5 7.500h5.500l-3 7"/><g class="wi-fall"><path d="m15 34-1.500 4"/><path d="m33 34-1.500 4"/></g>`
};

function parse(viewBox, body, className) {
  const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" class="${className}" aria-hidden="true" focusable="false">${body}</svg>`, 'image/svg+xml');
  return document.importNode(doc.documentElement, true);
}

export const icon = (name) => parse('0 0 24 24', LINE[name] ?? '', 'icon');
export const weatherIcon = (name) => parse('0 0 48 48', WEATHER[name] ?? WEATHER.cloudy, `wi wi-${name}`);

/** Swaps the icon inside `host` only when it actually changed. */
export function setIcon(host, name, make = icon) {
  if (host.dataset.shown === name) return;
  host.dataset.shown = name;
  host.replaceChildren(make(name));
}

export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((n) => setIcon(n, n.dataset.icon));
}
