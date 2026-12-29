import { LAYERS, sampleGrid, WIND_LEVELS } from '../api/gfs.js';
import { LAYER_STYLES, legendGradient, legendPosition, styleName } from '../globe/layerStyles.js';
import { el, setText } from '../utils/dom.js';
import { cityLabel } from '../utils/label.js';
import { compassName, t } from '../utils/translations.js';
import { compassIndex, convertTemp, convertWind, formatNumber, formatWind, WIND_LABELS } from '../utils/units.js';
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
  const retry = el('button', { type: 'button', class: 'link', hidden: true, 'data-i18n': 'common.retry', text: t('common.retry'), onclick: () => actions.setLayer(store.get().layer.name, { level: store.get().layer.level }) });
  const scale = el('div', { class: 'legend-scale' }, unit, bar, ticks);
  const levels = Object.keys(WIND_LEVELS).map((level) => el('button', { type: 'button', class: 'level', 'data-level': level, 'aria-pressed': 'false', onclick: () => store.get().layer?.level !== level && actions.setLayer('wind', { level }) }));
  const levelHeight = el('span');
  const levelAbout = el('span', { class: 'level-about' });
  const levelName = el('p', { class: 'level-name' }, levelHeight, levelAbout);
  const here = el('p', { class: 'level-here' });
  const levelBox = el('div', { class: 'levels' }, el('div', { class: 'level-list', role: 'group', 'data-i18n-label': 'levels.title', 'aria-label': t('levels.title') }, ...levels), levelName);
  const legend = el('div', { class: 'legend', hidden: true }, levelBox, scale, here, status, retry);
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

  const heightText = (level, prefs) => (level === 'surface' ? t('levels.surface') : t('levels.height', { hpa: level, km: formatNumber(WIND_LEVELS[level], 1, prefs.lang) }));

  /** The same field in words, for the selected city: what the colours say, readable without seeing them. */
  function windHere({ data, ...grid }, city, prefs) {
    const [u, v] = data.map((values) => sampleGrid(grid, values, city.latitude, city.longitude));
    if (!Number.isFinite(u + v)) return t('levels.hereNone', { city: cityLabel(city, prefs.lang) });
    const from = (Math.atan2(-u, -v) * 180) / Math.PI;
    return t('levels.here', { city: cityLabel(city, prefs.lang), wind: formatWind(Math.hypot(u, v), prefs), dir: compassName(compassIndex(from)) });
  }

  store.watch(['layer', 'city', 'prefs'], ({ layer, city, prefs }) => {
    buttons.forEach((b) => {
      const on = layer?.name === b.dataset.layer;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('is-busy', on && layer.status === 'loading');
    });
    setText(toggleText, layer ? t(`layers.${layer.name}`) : t('layers.open'));
    toggle.classList.toggle('is-on', Boolean(layer));
    legend.hidden = !layer;
    if (!layer) return;
    const { name, level } = layer;
    const style = styleName(name, level);
    levelBox.hidden = name !== 'wind';
    if (name === 'wind') {
      levels.forEach((b) => {
        const on = b.dataset.level === level;
        setText(b, b.dataset.level === 'surface' ? '10 m' : b.dataset.level);
        b.setAttribute('aria-pressed', String(on));
        b.classList.toggle('is-busy', on && layer.status === 'loading');
        b.setAttribute('aria-label', heightText(b.dataset.level, prefs));
        b.title = heightText(b.dataset.level, prefs);
      });
      setText(levelHeight, heightText(level, prefs));
      setText(levelAbout, `. ${t(`levels.about.${level}`)}`);
    }
    here.hidden = name !== 'wind' || layer.status !== 'ready' || !city;
    if (!here.hidden) setText(here, windHere(layer.field, city, prefs));
    setText(unit, t(style === 'windAloft' ? 'layers.unit.windAloft' : `layers.unit.${name}`, { level, unit: name === 'temperature' ? `°${prefs.tempUnit.toUpperCase()}` : WIND_LABELS[prefs.windUnit] }));
    bar.style.background = legendGradient(style);
    ticks.replaceChildren(...LAYER_STYLES[style].ticks.map((v) => el('span', { style: `left:${legendPosition(style, v) * 100}%`, text: readable(name, v, prefs) })));
    scale.hidden = layer.status === 'error';
    retry.hidden = layer.status !== 'error';
    if (layer.status === 'loading') setText(status, t('layers.loading'));
    else if (layer.status === 'error') setText(status, t(`error.${layer.error}`));
    else setText(status, [t('layers.source', { valid: stamp(layer.field.valid, prefs.lang), run: stamp(layer.field.run, prefs.lang) }), ...(level > 300 ? [t('layers.sourceMasked')] : [])].join(' '));
  });
}
