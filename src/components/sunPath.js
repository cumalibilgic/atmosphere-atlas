import { selectConditions } from '../app/selectors.js';
import { el, setText, svgEl } from '../utils/dom.js';
import { formatDuration, formatTime, sunState } from '../utils/time.js';
import { t } from '../utils/translations.js';

const CX = 160;
const CY = 92;
const RX = 128;
const RY = 78;

/** Half-ellipse from sunrise to sunset with the sun at its elapsed share of the day. */
export function createSunPath(root, { store }) {
  const d = `M${CX - RX} ${CY}A${RX} ${RY} 0 0 1 ${CX + RX} ${CY}`;
  const done = svgEl('path', { d, class: 'sun-done', pathLength: 1 });
  const sun = svgEl('g', { class: 'sun-body' }, svgEl('circle', { r: 13, class: 'glow' }), svgEl('circle', { r: 5.5 }));
  const ticks = Array.from({ length: 11 }, (_, i) => {
    const a = Math.PI * (1 - (i + 1) / 12);
    const p = (k) => `${CX + Math.cos(a) * RX * k} ${CY - Math.sin(a) * RY * k}`;
    return svgEl('path', { d: `M${p(1.035)}L${p(1.07)}`, class: 'sun-tick' });
  });
  const svg = svgEl('svg', { viewBox: '18 2 284 104', class: 'sun-svg', 'aria-hidden': 'true' }, svgEl('path', { d, class: 'sun-arc' }), done, ...ticks, svgEl('path', { d: `M20 ${CY}H300`, class: 'sun-horizon' }), sun);
  const status = el('p', { class: 'sun-status' });
  const rise = el('dd');
  const set = el('dd');
  const length = el('dd');
  const note = el('p', { class: 'fine', 'data-i18n': 'sun.approx', text: t('sun.approx') });
  const item = (key, dd) => el('div', {}, el('dt', { 'data-i18n': key, text: t(key) }), dd);
  root.append(el('h2', { 'data-i18n': 'sun.title', text: t('sun.title') }), el('div', { class: 'sun-figure' }, svg, el('dl', { class: 'sun-facts' }, item('sun.rise', rise), item('sun.length', length), item('sun.set', set))), status, note);

  store.watch(['weather', 'previewTime', 'prefs', 'minute', 'weatherFailed'], (s) => {
    const c = selectConditions(s);
    root.classList.toggle('is-loading', !c && s.weatherStatus !== 'error');
    if (!c) return [status, rise, set, length].forEach((n) => setText(n, ''));
    const { prefs, weather } = s;
    const state = sunState(c.day, c.time);
    root.dataset.sun = state.kind;
    const normal = state.kind === 'day' || state.kind === 'night';
    setText(rise, normal ? formatTime(c.day.sunrise, prefs) : '–');
    setText(set, normal ? formatTime(c.day.sunset, prefs) : '–');
    setText(length, state.kind === 'unknown' ? '–' : formatDuration(state.length, prefs.lang));
    note.hidden = state.kind !== 'day';

    if (state.kind === 'day') {
      const a = Math.PI * (1 - state.progress);
      sun.style.transform = `translate(${CX + Math.cos(a) * RX}px, ${CY - Math.sin(a) * RY}px)`;
      done.style.strokeDashoffset = 1 - state.progress;
      setText(status, t('sun.remaining', { d: formatDuration(c.day.sunset - c.time, prefs.lang) }));
    } else if (state.kind === 'night') {
      const next = c.time < c.day.sunrise ? c.day : weather.days.find((x) => x.sunrise > c.time);
      setText(status, next ? `${t('sun.night')}. ${t('sun.until', { d: formatDuration(next.sunrise - c.time, prefs.lang) })}` : t('sun.night'));
    } else setText(status, t({ 'polar-night': 'sun.polarNight', 'polar-day': 'sun.polarDay' }[state.kind] ?? 'sun.unknown'));
  });
}
