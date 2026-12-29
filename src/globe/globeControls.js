import { motionAllowed } from '../app/selectors.js';
import { setIcon } from '../components/icons.js';
import { formatCoords } from '../utils/city.js';
import { el, setText } from '../utils/dom.js';
import { lightPhase, solarElevation, subsolarPoint } from '../utils/solar.js';
import { t } from '../utils/translations.js';
import { formatNumber } from '../utils/units.js';

const LIGHT_ORDER = { live: 'day', day: 'night', night: 'live' };

/** Buttons beside the planet. `getScene` returns the 3D scene or the 2D map. */
export function createGlobeControls(root, { store, actions, getScene, notify }) {
  const button = (id, handler) => {
    const node = el('button', { type: 'button', class: 'icon-btn', id: `globe-${id}`, onclick: handler }, el('span'));
    root.append(node);
    return (iconName, label) => {
      setIcon(node.firstChild, iconName);
      node.setAttribute('aria-label', label);
      node.title = label;
      return node;
    };
  };

  const rotate = button('rotate', () => {
    const s = store.get();
    // Asking the globe to turn is an explicit request for motion, so it also enables animations.
    if (!motionAllowed(s)) actions.setPrefs({ animations: true, autoRotate: true });
    else actions.setPrefs({ autoRotate: !s.prefs.autoRotate });
  });
  const zoomIn = button('in', () => getScene()?.zoomBy(0.72));
  const zoomOut = button('out', () => getScene()?.zoomBy(1.4));
  const reset = button('reset', () => getScene()?.reset(store.get().city));
  const light = button('light', () => {
    const mode = LIGHT_ORDER[store.get().light];
    store.set({ light: mode });
    notify(`globe.light.toast.${mode}`);
  });
  const canFullscreen = document.fullscreenEnabled;
  const full = canFullscreen ? button('full', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})) : null;

  const render = () => {
    const s = store.get();
    const spinning = s.prefs.autoRotate && motionAllowed(s);
    rotate(spinning ? 'pause' : 'play', t(spinning ? 'globe.pause' : 'globe.rotate')).hidden = s.sceneKind === '2d';
    zoomIn('plus', t('globe.zoomIn'));
    zoomOut('minus', t('globe.zoomOut'));
    reset('reset', t('globe.reset'));
    light(s.light, t(`globe.light.${s.light}`));
    const on = Boolean(document.fullscreenElement);
    full?.(on ? 'shrink' : 'expand', t(on ? 'globe.exitFullscreen' : 'globe.fullscreen'));
  };
  document.addEventListener('fullscreenchange', render);
  store.watch(['prefs', 'reducedMotion', 'light', 'sceneKind'], render);
}

/** UTC clock and computed sun geometry: the instruments that make the terminator legible. */
export function createTelemetry(root, { store }) {
  const row = (key) => {
    const dd = el('dd');
    root.append(el('div', {}, el('dt', { 'data-i18n': key, text: t(key) }), dd));
    return dd;
  };
  const place = row('tele.place');
  const utc = row('tele.utc');
  const over = row('tele.sunOver');
  const height = row('tele.sunHeight');
  const tick = () => {
    const { prefs, city } = store.get();
    const now = Date.now();
    setText(utc, new Date(now).toISOString().slice(11, 19));
    setText(over, formatCoords(subsolarPoint(now), prefs.lang, 1));
    if (!city) return;
    setText(place, formatCoords(city, prefs.lang));
    const e = solarElevation(city.latitude, city.longitude, now);
    setText(height, `${formatNumber(e, 0, prefs.lang)}°, ${t(`phase.${lightPhase(e)}`)}`);
  };
  setInterval(() => !document.hidden && tick(), 1000);
  store.watch(['city', 'prefs'], tick);
}
