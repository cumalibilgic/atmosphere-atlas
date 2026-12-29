import { MAX_COMPARE } from '../app/actions.js';
import { DEFAULT_CITY, CITY_POOL } from '../data/cities.js';
import { el, replaceKeepingFocus, setText, svgEl } from '../utils/dom.js';
import { cityLabel, cityRegion } from '../utils/label.js';
import { eaqiBand } from '../utils/scales.js';
import { formatTime, wallNow, wallToEpoch } from '../utils/time.js';
import { t } from '../utils/translations.js';
import { convertTemp, formatNumber, formatPercent, formatTemp, formatWind } from '../utils/units.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { smoothPath } from './chart.js';
import { icon, weatherIcon } from './icons.js';
import { createCitySearch } from './search.js';

export const COMPARE_COLORS = ['#56b8ff', '#ffb95e', '#ff86ac'];
const HOUR = 3600000;

export function createComparison(root, chartRoot, { store, actions }) {
  const form = el('form', { class: 'search', role: 'search' });
  const hint = el('p', { class: 'lab-hint', role: 'status' });
  const sample = el('button', { type: 'button', class: 'pill solid', 'data-i18n': 'compare.sample', text: t('compare.sample'), onclick: () => actions.setCompare([DEFAULT_CITY, ...['Tokyo', 'London'].map((n) => CITY_POOL.find((c) => c.name === n))]) });
  const table = el('table', { class: 'lab-table' });
  root.append(
    el('h1', { id: 'compare-title', 'data-i18n': 'compare.title', text: t('compare.title') }),
    el('p', { class: 'lab-intro', 'data-i18n': 'compare.intro', text: t('compare.intro') }),
    form, hint, sample,
    el('div', { class: 'lab-scroll' }, table),
    el('p', { class: 'fine', 'data-i18n': 'compare.note', text: t('compare.note') }));
  createCitySearch(form, { store, id: 'compare', onSelect: (c) => actions.addCompare(c), labelKey: 'compare.add', placeholderKey: 'compare.addPlaceholder' });

  const ROWS = [
    ['time', (d, p) => formatTime(wallNow(d.weather.offset), p)],
    ['temp', (d, p) => formatTemp(d.weather.current.temp, p, true)],
    ['feels', (d, p) => formatTemp(d.weather.current.feels, p, true)],
    ['condition', (d) => {
      const look = describeWeather(d.weather.current.code, d.weather.current.isDay ?? true);
      return el('span', { class: 'lab-look' }, weatherIcon(look.icon), t(`wx.${look.key}`));
    }],
    ['humidity', (d, p) => formatPercent(d.weather.current.humidity, p.lang)],
    ['wind', (d, p) => formatWind(d.weather.current.wind, p)],
    ['precip', (d, p) => (d.weather.current.precip === null ? '–' : `${formatNumber(d.weather.current.precip, 1, p.lang)} mm`)],
    ['air', (d, p) => {
      const band = eaqiBand(d.air?.aqi);
      return band ? el('span', { class: 'lab-air', style: `--air:${band.color}` }, `${formatNumber(d.air.aqi, 0, p.lang)} `, el('small', { text: t(`air.${band.key}`) })) : t('common.noData');
    }]
  ];

  store.watch(['compare', 'compareData', 'prefs', 'minute', 'view'], (s) => {
    if (s.view !== 'compare') return;
    const { compare, compareData, prefs } = s;
    form.classList.toggle('is-full', compare.length >= MAX_COMPARE);
    form.querySelector('input').disabled = compare.length >= MAX_COMPARE;
    setText(hint, compare.length >= MAX_COMPARE ? t('compare.full') : compare.length < 2 ? t('compare.needMore') : '');
    sample.hidden = compare.length > 1;
    table.hidden = !compare.length;

    const head = el('tr', {}, el('th', { scope: 'col' }, el('span', { class: 'sr-only', text: t('compare.metric') })),
      ...compare.map((city, i) => el('th', { scope: 'col', style: `--c:${COMPARE_COLORS[i]}` },
        el('div', { class: 'lab-city' },
          el('button', { type: 'button', class: 'lab-name', title: cityRegion(city, prefs.lang), text: cityLabel(city, prefs.lang), onclick: () => actions.selectCity(city, { view: 'explore' }) }),
          el('button', { type: 'button', class: 'lab-remove', 'aria-label': t('common.remove', { city: cityLabel(city, prefs.lang) }), onclick: () => actions.removeCompare(city) }, icon('close'))))));
    const rows = ROWS.map(([key, read]) => el('tr', { class: `row-${key}` }, el('th', { scope: 'row', text: t(`compare.${key}`) }),
      ...compare.map((city) => {
        const d = compareData[city.id];
        if (d?.weather) return el('td', {}, read(d, prefs));
        return d?.status === 'error' ? el('td', { class: 'muted', text: t('compare.failed') }) : el('td', { class: 'is-loading' }, el('span', { class: 'bone' }));
      })));
    replaceKeepingFocus(table, el('thead', {}, head), el('tbody', {}, ...rows));
  });

  createCompareChart(chartRoot, store);
}

/** Up to three temperature curves aligned on absolute time, so the same x is the same moment. */
function createCompareChart(root, store) {
  const sub = el('p', { class: 'tl-sub' });
  const plot = el('div', { class: 'cc-plot' });
  const tip = el('div', { class: 'cc-tip', hidden: true, 'aria-hidden': 'true' });
  root.append(el('div', { class: 'tl-head' }, el('h2', { id: 'compare-chart-title', 'data-i18n': 'compare.chart', text: t('compare.chart') }), sub), el('div', { class: 'cc-wrap' }, plot, tip));
  let series = [];
  let geometry = null;

  function collect({ compare, compareData }) {
    const start = Math.floor(Date.now() / HOUR) * HOUR;
    return compare.map((city, i) => {
      const w = compareData[city.id]?.weather;
      if (!w) return null;
      const points = w.hours.map((h) => ({ at: wallToEpoch(h.time, w.offset), temp: h.temp })).filter((p) => p.temp !== null && p.at >= start - HOUR && p.at <= start + 24 * HOUR);
      return points.length > 1 ? { city, color: COMPARE_COLORS[i], points, offset: w.offset, start } : null;
    }).filter(Boolean);
  }

  function draw() {
    const s = store.get();
    if (s.view !== 'compare') return;
    const { prefs } = s;
    series = collect(s);
    const w = plot.clientWidth;
    const h = plot.clientHeight;
    if (!series.length || !w || !h) return plot.replaceChildren();
    setText(sub, t('compare.chartHint', { city: cityLabel(series[0].city, prefs.lang) }));
    const all = series.flatMap((x) => x.points.map((p) => p.temp));
    const min = Math.min(...all);
    const max = Math.max(...all);
    const [left, right, top, bottom] = [38, 92, 12, 24];
    const { start } = series[0];
    const X = (at) => left + ((at - start) / (24 * HOUR)) * (w - left - right);
    const Y = (v) => top + (1 - (v - min) / Math.max(4, max - min)) * (h - top - bottom);
    geometry = { X, start, w, left, right };
    const gridValues = [min, (min + max) / 2, max];
    const ends = series.map((x) => ({ x, y: Y(x.points.at(-1).temp) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 15);
    const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': t('compare.chart') },
      svgEl('defs', {}, svgEl('clipPath', { id: 'cc-clip' }, svgEl('rect', { x: left, y: 0, width: w - left - right, height: h }))),
      ...gridValues.flatMap((v) => [svgEl('path', { class: 'tl-grid', d: `M${left} ${Y(v)}H${w - right}` }), svgEl('text', { x: left - 8, y: Y(v) + 4, 'text-anchor': 'end' }, formatTemp(v, prefs))]),
      ...[0, 6, 12, 18, 24].map((n) => svgEl('text', { x: X(start + n * HOUR), y: h - 6, 'text-anchor': n ? 'middle' : 'start' }, formatTime(start + n * HOUR + series[0].offset * 1000, prefs))),
      svgEl('path', { class: 'cc-cursor', d: '' }),
      ...series.map((x) => svgEl('path', { class: 'cc-line', d: smoothPath(x.points.map((p) => [X(p.at), Y(p.temp)])), stroke: x.color, 'clip-path': 'url(#cc-clip)' })),
      ...ends.map(({ x, y }) => svgEl('text', { x: w - right + 8, y: Math.min(h - bottom, y) + 4, class: 'cc-name', fill: x.color }, shorten(cityLabel(x.city, prefs.lang)))));
    plot.replaceChildren(svg);
  }

  plot.addEventListener('pointermove', (e) => {
    if (!geometry || !series.length) return;
    const { X, start, w, left, right } = geometry;
    const x = e.clientX - plot.getBoundingClientRect().left;
    const n = Math.round(((x - left) / (w - left - right)) * 24);
    if (n < 0 || n > 24) return leave();
    const { prefs } = store.get();
    const at = start + n * HOUR;
    plot.querySelector('.cc-cursor')?.setAttribute('d', `M${X(at)} 8V${plot.clientHeight - 22}`);
    tip.replaceChildren(...series.map((s) => {
      const p = s.points.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a));
      return el('p', {}, el('i', { style: `background:${s.color}` }), el('strong', { text: `${formatNumber(convertTemp(p.temp, prefs.tempUnit), 0, prefs.lang)}°` }), ` ${cityLabel(s.city, prefs.lang)} `, el('small', { text: formatTime(p.at + s.offset * 1000, prefs) }));
    }));
    tip.hidden = false;
    const tx = X(at) + 14 + tip.offsetWidth > w ? X(at) - tip.offsetWidth - 14 : X(at) + 14;
    tip.style.transform = `translate(${tx}px, 6px)`;
  });
  const leave = () => {
    tip.hidden = true;
    plot.querySelector('.cc-cursor')?.setAttribute('d', '');
  };
  plot.addEventListener('pointerleave', leave);
  new ResizeObserver(draw).observe(plot);
  store.watch(['compare', 'compareData', 'prefs', 'view', 'hour'], draw);
}

const shorten = (s) => (s.length > 12 ? `${s.slice(0, 11)}…` : s);
