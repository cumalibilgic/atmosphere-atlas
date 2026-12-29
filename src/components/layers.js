import { LAYERS } from '../api/gfs.js';
import { LAYER_STYLES, legendGradient, legendPosition } from '../globe/layerStyles.js';
import { el, setText } from '../utils/dom.js';
import { t } from '../utils/translations.js';
import { convertTemp, convertWind, formatNumber, WIND_LABELS } from '../utils/units.js';
import { icon } from './icons.js';

const ICONS = { temperature: 'thermometer', wind: 'wind', cloud: 'cloud', precipitation: 'rain' };

/** Switches for the global model fields, with a legend that says what is shown and for when. */
export function createLayers(root, { store, actions }) {
  const names = Object.keys(LAYERS);
  const toggleText = el('span');
  const toggle = el('button', { type: 'button', class: 'layers-toggle', 'aria-expanded': 'false', 'aria-controls': 'layers-panel', onclick: () => setOpen(!root.classList.contains('is-open')) }, icon('layers'), toggleText);
  const buttons = names.map((name) =>
    el('button', { type: 'button', class: 'layer', 'data-layer': name, 'data-i18n-title': `layers.${name}`, title: t(`layers.${name}`), 'aria-pressed': 'false', onclick: () => actions.setLayer(name) }, icon(ICONS[name]), el('span', { 'data-i18n': `layers.${name}`, text: t(`layers.${name}`) })));
  const unit = el('p', { class: 'legend-unit' });
  const bar = el('div', { class: 'legend-bar', 'aria-hidden': 'true' });
  const ticks = el('div', { class: 'legend-ticks' });
  const status = el('p', { class: 'legend-note', role: 'status' });
  const retry = el('button', { type: 'button', class: 'link', hidden: true, 'data-i18n': 'common.retry', text: t('common.retry'), onclick: () => actions.setLayer(store.get().layer.name) });
  const scale = el('div', { class: 'legend-scale' }, unit, bar, ticks);
  const legend = el('div', { class: 'legend', hidden: true }, scale, status, retry);
  const panel = el('div', { class: 'layers-panel', id: 'layers-panel' }, el('h2', { class: 'layers-title', 'data-i18n': 'layers.title', text: t('layers.title') }), el('div', { class: 'layer-list', role: 'group', 'data-i18n-label': 'layers.title', 'aria-label': t('layers.title') }, ...buttons), legend);
  root.append(toggle, panel);

  function setOpen(open) {
    root.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  }
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !root.classList.contains('is-open')) return;
    setOpen(false);
    toggle.focus();
  });

  // On phones the panel covers the planet, so touching anything else puts it away.
  document.addEventListener('pointerdown', (e) => {
    if (root.classList.contains('is-open') && !root.contains(e.target)) setOpen(false);
  });

  /** Legend numbers follow the visitor's units; the colours never move. */
  const readable = (name, value, prefs) => {
    if (name === 'temperature') return `${formatNumber(convertTemp(value, prefs.tempUnit), 0, prefs.lang)}°`;
    if (name === 'wind') return formatNumber(convertWind(value, prefs.windUnit), 0, prefs.lang);
    return formatNumber(value, value > 0 && value < 1 ? 2 : 0, prefs.lang);
  };
  const stamp = (ms, lang) => `${new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }).format(ms)} UTC`;

  store.watch(['layer', 'prefs'], ({ layer, prefs }) => {
    buttons.forEach((b) => {
      const on = layer?.name === b.dataset.layer;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('is-busy', on && layer.status === 'loading');
    });
    setText(toggleText, layer ? t(`layers.${layer.name}`) : t('layers.open'));
    toggle.classList.toggle('is-on', Boolean(layer));
    legend.hidden = !layer;
    if (!layer) return;
    const { name } = layer;
    setText(unit, t(`layers.unit.${name}`, { unit: name === 'temperature' ? `°${prefs.tempUnit.toUpperCase()}` : WIND_LABELS[prefs.windUnit] }));
    bar.style.background = legendGradient(name);
    ticks.replaceChildren(...LAYER_STYLES[name].ticks.map((v) => el('span', { style: `left:${legendPosition(name, v) * 100}%`, text: readable(name, v, prefs) })));
    scale.hidden = layer.status === 'error';
    retry.hidden = layer.status !== 'error';
    if (layer.status === 'loading') setText(status, t('layers.loading'));
    else if (layer.status === 'error') setText(status, t(`error.${layer.error}`));
    else setText(status, t('layers.source', { valid: stamp(layer.field.valid, prefs.lang), run: stamp(layer.field.run, prefs.lang) }));
  });
}
