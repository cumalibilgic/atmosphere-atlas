import '@fontsource-variable/archivo/wdth.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/effects.css';
import './styles/responsive.css';

import { defaultDate, validDate } from './api/archive.js';
import { createActions } from './app/actions.js';
import { motionAllowed, selectConditions } from './app/selectors.js';
import { createTour } from './app/tour.js';
import { COMPARE_COLORS, createComparison } from './components/comparison.js';
import { createDetails } from './components/details.js';
import { createDiscover } from './components/discover.js';
import { createLayers } from './components/layers.js';
import { createFavorites } from './components/favorites.js';
import { hydrateIcons } from './components/icons.js';
import { createPast } from './components/past.js';
import { createCitySearch } from './components/search.js';
import { createAbout, createSettings } from './components/settings.js';
import { createTimeline } from './components/timeline.js';
import { showToast } from './components/toast.js';
import { createTourPlayer } from './components/tour.js';
import { createWeatherPanel } from './components/weatherPanel.js';
import { CITY_POOL, DEFAULT_CITY } from './data/cities.js';
import { createAmbientSound } from './effects/ambientSound.js';
import { createCinema } from './effects/cinema.js';
import { createWeatherEffects } from './effects/weatherEffects.js';
import { createFlatMap } from './globe/flatMap.js';
import { createGlobeControls, createTelemetry } from './globe/globeControls.js';
import { buildHash, parseHash } from './state/route.js';
import { browserLang, MAX_HISTORY, readJson, sanitizeCityList, sanitizePrefs, writeJson } from './state/storage.js';
import { createStore } from './state/store.js';
import { formatCoords, sameCity, sanitizeCity } from './utils/city.js';
import { $, $$ } from './utils/dom.js';
import { cityLabel } from './utils/label.js';
import { sunState } from './utils/time.js';
import { setLanguage, t, translateDocument } from './utils/translations.js';

const html = document.documentElement;
// ?renderer=2d forces the map and the 2D sky, which makes both fallbacks easy to test.
const forced2d = new URLSearchParams(location.search).get('renderer') === '2d';
const stacked = matchMedia('(max-width: 999px), (max-height: 599px)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4 || (navigator.deviceMemory ?? 8) <= 2 || navigator.connection?.saveData === true;

/* ---------- state ---------- */
const route = parseHash(location.hash);
const store = createStore({
  view: route.view,
  city: null,
  weather: null,
  weatherStatus: 'loading',
  weatherError: null,
  weatherFailed: false, // true only when there is nothing at all to show
  air: null,
  airStatus: 'loading',
  previewTime: null, // wall time of the forecast hour being previewed, null = now
  selectedDay: null, // "YYYY-MM-DD" shown in the timeline, null = next 24 hours
  prefs: sanitizePrefs(readJson('prefs'), browserLang()),
  favorites: sanitizeCityList(readJson('favorites')),
  favoriteData: {},
  favoriteStatus: 'idle',
  compare: sanitizeCityList(readJson('compare'), 3),
  compareData: {},
  discovery: null,
  history: sanitizeCityList(readJson('history'), MAX_HISTORY),
  layer: null, // { name, status, field } of the global model layer on the globe
  pastDate: validDate(route.date) ?? defaultDate(), // Time Machine
  past: { status: 'loading' },
  tour: null, // { status, stops, index, error } of the world tour
  locating: false,
  light: 'live',
  sceneKind: null,
  reducedMotion: reduced.matches,
  minute: 0,
  hour: 0
});
setLanguage(store.get().prefs.lang);

const notify = (key, params = {}, action) => {
  const { lang } = store.get().prefs;
  showToast(t(key, params.city ? { ...params, city: cityLabel(params.city, lang) } : params), action);
};
const actions = createActions(store, notify);
const tour = createTour(store, actions);
const ctx = { store, actions, tour };

/* ---------- language, theme and motion on <html> ---------- */
hydrateIcons();
store.watch(['prefs'], ({ prefs }) => {
  setLanguage(prefs.lang);
  html.lang = prefs.lang;
  translateDocument();
  $('#unit-toggle').dataset.on = prefs.tempUnit;
  $('#unit-toggle').setAttribute('aria-label', t('a11y.unit', { unit: `°${prefs.tempUnit.toUpperCase()}` }));
  $('#lang-toggle').dataset.on = prefs.lang;
  $('#lang-toggle').setAttribute('aria-label', t('a11y.lang'));
});
store.watch(['prefs', 'reducedMotion'], (s) => html.classList.toggle('no-motion', !motionAllowed(s)));
html.dataset.ready = '';
reduced.addEventListener('change', () => store.set({ reducedMotion: reduced.matches }));
$('#unit-toggle').addEventListener('click', () => actions.setPrefs({ tempUnit: store.get().prefs.tempUnit === 'c' ? 'f' : 'c' }));
$('#lang-toggle').addEventListener('click', () => actions.setPrefs({ lang: store.get().prefs.lang === 'tr' ? 'en' : 'tr' }));

/* ---------- interface ---------- */
/** The Time Machine is about one city, so choosing another one there stays in it. */
const cityView = () => (store.get().view === 'past' ? 'past' : 'explore');
const sound = createAmbientSound();
createCitySearch($('#search'), { store, id: 'main', recents: () => store.get().history.slice(0, 6), onSelect: (city) => actions.selectCity(city, { view: cityView() }) });
createDiscover($('#discover'), ctx);
createTourPlayer($('#tour'), ctx);
createLayers($('#layers'), ctx);
createWeatherPanel($('#hero'), ctx);
createTimeline($('#timeline'), ctx);
createDetails($('#details'), ctx);
createComparison($('#compare'), $('#compare-chart'), ctx);
createPast($('#past'), $('#past-chart'), ctx);
createFavorites($('#favorites'), ctx);
createSettings({ ...ctx, sound });
createAbout(ctx);
createTelemetry($('#telemetry'), ctx);
let scene = null;
createGlobeControls($('#globe-tools'), { ...ctx, notify, getScene: () => scene });
$('#locate').addEventListener('click', actions.locate);
store.watch(['locating'], ({ locating }) => $('#locate').classList.toggle('is-busy', locating));

/* ---------- views and routing ---------- */
$$('.views [data-view]').forEach((b) => b.addEventListener('click', () => actions.setView(b.dataset.view)));
$('.brand').addEventListener('click', (e) => {
  e.preventDefault();
  actions.setView('explore');
});
store.watch(['view'], ({ view, city, compare }) => {
  $('#app').dataset.view = view;
  $$('.views [data-view]').forEach((b) => (b.dataset.view === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  $('.sky').hidden = view !== 'explore';
  $('#panel').hidden = view !== 'explore';
  $('#details').hidden = view !== 'explore';
  $('#timeline').hidden = view === 'compare' || view === 'past';
  $('#past').hidden = $('#past-chart').hidden = view !== 'past';
  $('#compare').hidden = $('#compare-chart').hidden = view !== 'compare';
  $('#favorites').hidden = view !== 'favorites';
  if (view === 'favorites') actions.loadFavorites();
  if (view === 'compare') compare.length ? actions.loadCompare() : city && actions.addCompare(city);
});
// A direct link to the comparison opens the view before the city is known.
store.watch(['city'], ({ view, city, compare }) => {
  if (view === 'compare' && city && !compare.length) actions.addCompare(city);
}, { immediate: false });
store.watch(['view', 'city', 'pastDate'], ({ view }) => view === 'past' && actions.loadPast());
store.watch(['weatherFailed'], ({ weatherFailed }) => $('#app').classList.toggle('has-failed', weatherFailed));
let routed = {}; // what the current history entry stands for
store.watch(['view', 'city', 'pastDate'], ({ view, city, pastDate, tour: journey }) => {
  const hash = buildHash(view, city, pastDate);
  // Later stops of a tour, and other dates for the same city, replace the entry: "back" leaves them in one step.
  const stop = sameCity(city, journey?.stops[journey.index]?.city);
  const passing = (stop && routed.stop) || (view === 'past' && routed.view === view && sameCity(city, routed.city));
  routed = { view, city, stop };
  if (city && hash !== location.hash) history[location.hash && !passing ? 'pushState' : 'replaceState'](null, '', hash);
  document.title = city ? `${cityLabel(city, store.get().prefs.lang)} · Atmosphere Atlas` : 'Atmosphere Atlas';
});
const onRoute = () => {
  const next = parseHash(location.hash);
  if (next.date) actions.setPastDate(next.date);
  if (next.city && !sameCity(next.city, store.get().city)) actions.selectCity(next.city, { view: next.view });
  else actions.setView(next.view);
};
addEventListener('popstate', onRoute);
addEventListener('hashchange', onRoute);

/* ---------- weather mood: colours, canvas and sound follow the shown conditions ---------- */
let shown = null; // conditions the weather window shows, kept for a change of renderer
/** Top of the small text in the panel as a share of the sky's height. */
const textRow = () => {
  const sky = $('.sky').getBoundingClientRect();
  const row = $('.feels-row')?.getBoundingClientRect();
  return row?.height && sky.height ? Math.max(0.3, Math.min(0.6, (row.top - sky.top) / sky.height)) : 0.4;
};
let effects = forced2d ? null : createCinema($('#sky'), { lowPower, lampOffset: () => (stacked.matches ? 110 : 0), textRow, onLost: useCanvasSky });
if (!effects) useCanvasSky();

/** A canvas keeps its first context type for life, so the 2D version needs a new element. */
function useCanvasSky() {
  const canvas = document.createElement('canvas');
  canvas.id = 'sky';
  canvas.className = 'is-on';
  $('#sky').replaceWith(canvas);
  effects = createWeatherEffects(canvas, { lowPower });
  effects.setMotion(motionAllowed(store.get()));
  if (shown) effects.set(shown);
}
store.watch(['prefs', 'reducedMotion'], (s) => effects.setMotion(motionAllowed(s)));
store.watch(['prefs'], ({ prefs }) => sound.setVolume(prefs.volume));
store.watch(['weather', 'previewTime', 'prefs', 'minute'], (s) => {
  const c = selectConditions(s);
  if (!c) return;
  html.dataset.mood = s.prefs.autoMood ? c.look.mood : 'fixed';
  const sun = sunState(c.day, c.time);
  shown = { look: c.look, wind: c.wind, windDir: c.windDir, cloud: c.cloud, precip: c.precip, sunProgress: sun.kind === 'day' ? sun.progress : 0.5 };
  effects.set(shown);
  sound.set({ look: c.look, wind: c.wind });
  scene?.setAccent(accentColor());
});
const accentColor = () => getComputedStyle(html).getPropertyValue('--mood-accent').trim() || '#56b8ff';

/* ---------- globe ---------- */

/** Where the planet sits. Wide layout: canvas fills the window and Earth is centred in the free area. */
function globeLayout() {
  const stage = $('.stage').getBoundingClientRect();
  if (stacked.matches) {
    const { width, height } = stage;
    return { width, height: height + 70, x: width / 2, y: 96 + (height - 96) * 0.49, radius: Math.min(width * 0.4, (height - 96) * 0.47) };
  }
  const bar = $('.topbar').offsetHeight;
  const strip = { compare: $('#compare-chart'), past: $('#past-chart') }[store.get().view] ?? $('#timeline');
  // The planet fills the space between the top bar and the headline and stops short of both.
  const top = bar - 14;
  const bottom = innerHeight - strip.offsetHeight + parseFloat(getComputedStyle(strip).paddingTop) - 16;
  // A visit to a city moves the camera a little closer than the home view, hence the margin.
  return { width: innerWidth, height: innerHeight, x: stage.width * 0.53, y: (top + bottom) / 2, radius: Math.min(stage.width * 0.34, (bottom - top) / 2 / 1.135) };
}

function placeGlobe() {
  const l = globeLayout();
  const ghost = $('.globe-ghost');
  ghost.style.width = ghost.style.height = `${l.radius * 2}px`;
  ghost.style.transform = `translate(${l.x - l.radius}px, ${l.y - l.radius}px)`;
  scene?.resize(l);
  scene?.setPageScrolls(stacked.matches);
}

function markersFor({ view, city, compare, favorites, prefs }) {
  const make = (c, role, color) => ({ key: `${role === 'dot' ? 'dot' : 'main'}:${c.id}`, city: c, role, color, label: cityLabel(c, prefs.lang), note: role === 'selected' && c.kind !== 'point' ? formatCoords(c, prefs.lang, 1) : '', aria: t('globe.showCity', { city: cityLabel(c, prefs.lang) }) });
  const main = view === 'compare' ? compare.map((c, i) => make(c, 'compare', COMPARE_COLORS[i])) : city ? [make(city, 'selected')] : [];
  const taken = new Set(main.map((m) => String(m.city.id)));
  const rest = [...favorites, ...CITY_POOL].filter((c) => !taken.has(String(c.id)) && taken.add(String(c.id)));
  return [...main, ...rest.map((c) => make(c, 'dot'))];
}

function arcsFor({ view, compare }) {
  if (view !== 'compare' || compare.length < 2) return [];
  const pairs = compare.length === 2 ? [[0, 1]] : [[0, 1], [1, 2], [2, 0]];
  return pairs.map(([a, b]) => ({ from: compare[a], to: compare[b], colors: [COMPARE_COLORS[a], COMPARE_COLORS[b]] }));
}

/** Centre of the compared cities on the sphere, so all of them have a chance to be visible. */
function compareFocus(cities) {
  const rad = Math.PI / 180;
  const sum = cities.reduce((v, c) => {
    const k = Math.cos(c.latitude * rad);
    return [v[0] + k * Math.cos(c.longitude * rad), v[1] + k * Math.sin(c.longitude * rad), v[2] + Math.sin(c.latitude * rad)];
  }, [0, 0, 0]);
  if (Math.hypot(...sum) < 0.05) return cities[0];
  return { latitude: Math.atan2(sum[2], Math.hypot(sum[0], sum[1])) / rad, longitude: Math.atan2(sum[1], sum[0]) / rad };
}

function aim({ view, city, compare }, options) {
  if (view === 'compare' && compare.length > 1) scene?.flyTo(compareFocus(compare), { zoom: 1.02, ...options });
  else if (city) scene?.flyTo(city, options);
}

function connectScene(next) {
  scene = next;
  const s = store.get();
  store.set({ sceneKind: next.kind });
  placeGlobe();
  next.setMotion(motionAllowed(s));
  next.setAccent(accentColor());
  next.setMarkers(markersFor(s));
  next.setArcs(arcsFor(s));
  next.setLight(s.light);
  next.setClouds(s.prefs.clouds);
  next.setRotate(s.prefs.autoRotate);
  next.setLayer(s.layer?.field ?? null);
  next.reveal();
  html.classList.add('globe-ready');
  aim(s, { ms: 2600 });
}

const pick = (point) => actions.selectCity({ ...point, kind: 'point' }, { view: cityView() });
const select = (city) => actions.selectCity(city, { view: cityView() });
const useFlatMap = () => connectScene(createFlatMap($('#globe'), { onPick: pick, onSelect: select }));

function hasWebGL() {
  if (forced2d) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

async function startGlobe() {
  if (!hasWebGL()) return useFlatMap();
  try {
    // three.js and globe.gl load after the interface, which already shows live weather by then.
    const { createGlobeScene } = await import('./globe/globeScene.js');
    const s = store.get();
    const next = await createGlobeScene($('#globe'), {
      lowPower,
      motion: motionAllowed(s),
      start: s.city ?? DEFAULT_CITY,
      onPick: pick,
      onSelect: select,
      onUserMove: tour.pause,
      onLost() {
        scene?.destroy();
        notify('toast.contextLost');
        useFlatMap();
      }
    });
    connectScene(next);
  } catch (error) {
    console.warn('3D globe unavailable, using the 2D map.', error);
    $('#globe').replaceChildren();
    useFlatMap();
  }
}

store.watch(['city'], (s) => aim(s), { immediate: false });
store.watch(['view', 'compare'], (s, changed) => {
  // Wait for the new layout: the free area above the timeline or chart may have changed.
  requestAnimationFrame(() => {
    placeGlobe();
    if (changed.includes('view') || s.view === 'compare') aim(store.get());
  });
}, { immediate: false });
store.watch(['city', 'view', 'compare', 'favorites', 'prefs'], (s) => {
  scene?.setMarkers(markersFor(s));
}, { immediate: false });
store.watch(['view', 'compare'], (s) => scene?.setArcs(arcsFor(s)), { immediate: false });
store.watch(['prefs', 'reducedMotion'], (s) => {
  scene?.setMotion(motionAllowed(s));
  scene?.setClouds(s.prefs.clouds);
}, { immediate: false });
let rotating = store.get().prefs.autoRotate;
store.watch(['prefs'], ({ prefs }) => {
  if (prefs.autoRotate !== rotating) scene?.setRotate((rotating = prefs.autoRotate));
});
store.watch(['layer'], ({ layer }) => {
  if (layer?.status !== 'loading') scene?.setLayer(layer?.field ?? null);
}, { immediate: false });
store.watch(['light'], ({ light }) => scene?.setLight(light), { immediate: false });

let resizeFrame = 0;
new ResizeObserver(() => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(placeGlobe);
}).observe($('.stage'));
addEventListener('resize', () => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(placeGlobe);
});

/* ---------- clocks and refresh ---------- */
const beat = () => store.set({ minute: Math.floor(Date.now() / 60000), hour: Math.floor(Date.now() / 3600000) });
beat();
setInterval(() => {
  if (document.hidden) return;
  beat();
  actions.refreshIfOld();
}, 15000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  beat();
  actions.refreshIfOld();
});
addEventListener('online', () => {
  notify('toast.online');
  actions.refresh({ silent: true });
});

/* ---------- go ---------- */
actions.selectCity(route.city ?? sanitizeCity(readJson('last-city')) ?? DEFAULT_CITY, { view: route.view });
placeGlobe();
startGlobe();
setTimeout(() => document.body.classList.remove('intro'), 1900);

// The system asked for less motion: say so once, because this page is mostly about motion.
if (reduced.matches && store.get().prefs.animations === null && !readJson('motion-note')) {
  setTimeout(() => {
    writeJson('motion-note', true);
    notify('toast.motion', {}, { labelKey: 'toast.motionOn', run: () => actions.setPrefs({ animations: true }) });
  }, 2500);
}
