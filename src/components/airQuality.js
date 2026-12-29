import { el, setText } from '../utils/dom.js';
import { EAQI_BANDS, eaqiBand } from '../utils/scales.js';
import { formatTime } from '../utils/time.js';
import { t } from '../utils/translations.js';
import { formatNumber } from '../utils/units.js';

const PARTS = [['pm25', 'PM2.5'], ['pm10', 'PM10'], ['o3', 'O₃'], ['no2', 'NO₂']];

export function createAirPanel(root, { store }) {
  const value = el('span', { class: 'air-value' });
  const level = el('strong', { class: 'air-level' });
  const text = el('p', { class: 'air-text' });
  const pin = el('i');
  const scale = el('div', { class: 'air-scale', 'aria-hidden': 'true' }, ...EAQI_BANDS.map((b) => el('b', { style: `background:${b.color}` })), pin);
  const parts = PARTS.map(([key, name]) => ({ key, dd: el('dd'), name }));
  const time = el('p', { class: 'fine' });
  const content = el('div', { class: 'air-content' },
    el('div', { class: 'air-main' }, value, el('div', {}, level, text)),
    scale,
    el('dl', { class: 'air-parts' }, ...parts.map((p) => el('div', {}, el('dt', { text: p.name }), p.dd))),
    time);
  const empty = el('p', { class: 'air-empty', hidden: true });
  root.append(el('h2', {}, el('span', { 'data-i18n': 'air.title', text: t('air.title') }), el('small', { 'data-i18n': 'air.scale', text: t('air.scale') })), content, empty);

  store.watch(['air', 'airStatus', 'prefs'], ({ air, airStatus, prefs }) => {
    root.classList.toggle('is-loading', airStatus === 'loading' && !air);
    content.hidden = !air && airStatus !== 'loading';
    empty.hidden = !content.hidden;
    if (!empty.hidden) setText(empty, t(airStatus === 'error' ? 'air.failed' : 'common.noData'));
    if (!air) return [value, level, text, time, ...parts.map((p) => p.dd)].forEach((n) => setText(n, ''));
    const band = eaqiBand(air.aqi);
    setText(value, formatNumber(air.aqi, 0, prefs.lang));
    setText(level, band ? t(`air.${band.key}`) : t('common.noData'));
    setText(text, band ? t(`air.text.${band.key}`) : '');
    root.style.setProperty('--air', band?.color ?? 'var(--muted)');
    pin.hidden = !band;
    pin.style.left = `${Math.min(100, ((air.aqi ?? 0) / 120) * 100)}%`;
    parts.forEach((p) => setText(p.dd, formatNumber(air[p.key], air[p.key] < 10 ? 1 : 0, prefs.lang)));
    setText(time, t('air.time', { time: formatTime(air.time, prefs) }));
  });
}
