import { addTask } from '../app/ticker.js';
import { motionAllowed } from '../app/selectors.js';
import { FIRST_DAY, lastChoice, REACH, validDate, yearsAgo } from '../api/archive.js';
import { el, setText, svgEl } from '../utils/dom.js';
import { cityLabel } from '../utils/label.js';
import { formatFullDate, formatShortDate, parseWall } from '../utils/time.js';
import { t } from '../utils/translations.js';
import { convertTemp, formatNumber, formatTemp, formatWind } from '../utils/units.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { smoothPath } from './chart.js';
import { icon, setIcon, weatherIcon } from './icons.js';

export const PAST_COLORS = { past: '#ffb95e', present: '#56b8ff' };
const SHORTCUTS = [10, 25, 50, 80];
const PLAY_MS = 9000;

/** Difference of two temperatures: scaled for °F but without its offset. */
export function formatDelta(a, b, prefs) {
  if (a === null || b === null) return '–';
  const value = (a - b) * (prefs.tempUnit === 'f' ? 1.8 : 1);
  return `${value >= 0.05 ? '+' : ''}${formatNumber(value, 1, prefs.lang)}°`;
}

/** Time Machine: one calendar day in two years, from the same reanalysis. */
export function createPast(root, chartRoot, { store, actions }) {
  const place = el('p', { class: 'past-place' });
  const input = el('input', { type: 'date', id: 'past-date', min: FIRST_DAY, max: lastChoice(), 'aria-describedby': 'past-range past-problem' });
  const problem = el('p', { class: 'past-problem', id: 'past-problem', role: 'alert' });
  const range = el('p', { class: 'fine', id: 'past-range' });
  const shortcuts = SHORTCUTS.map((n) => el('button', { type: 'button', class: 'chip', onclick: () => actions.setPastDate(yearsAgo(store.get().pastDate, n)) }));
  const status = el('p', { class: 'lab-hint', role: 'status' });
  const retry = el('button', { type: 'button', class: 'pill', 'data-i18n': 'common.retry', text: t('common.retry'), onclick: () => actions.loadPast() });
  const table = el('table', { class: 'lab-table past-table' });
  const source = el('p', { class: 'fine' });
  root.append(
    el('h1', { id: 'past-title', 'data-i18n': 'past.title', text: t('past.title') }), place,
    el('div', { class: 'past-pick' }, el('label', { for: 'past-date', 'data-i18n': 'past.date', text: t('past.date') }), input),
    range, problem,
    el('div', { class: 'past-shortcuts', role: 'group', 'data-i18n-label': 'past.shortcuts', 'aria-label': t('past.shortcuts') }, ...shortcuts),
    status, retry, table,
    el('p', { class: 'fine past-note', 'data-i18n': 'past.note', text: t('past.note') }), source);

  // `change` also fires while a year is being typed, so half-typed years (0019) get no complaint.
  input.addEventListener('change', () => {
    const ok = validDate(input.value);
    const typing = document.activeElement === input && Number(input.value.slice(0, 4)) < 1000;
    if (ok) actions.setPastDate(ok);
    showProblem(!ok && !typing);
  });
  input.addEventListener('blur', () => showProblem(!validDate(input.value)));
  function showProblem(on) {
    const { prefs } = store.get();
    input.setAttribute('aria-invalid', String(on));
    setText(problem, on ? t('past.invalid', { from: formatFullDate(parseWall(FIRST_DAY), prefs.lang), to: formatFullDate(parseWall(lastChoice()), prefs.lang) }) : '');
  }

  const ROWS = [
    ['condition', (d) => (d.code === null ? '–' : el('span', { class: 'lab-look' }, weatherIcon(describeWeather(d.code).icon), t(`wx.${describeWeather(d.code).key}`)))],
    ['mean', (d, p) => formatDegrees(d.mean, p)],
    ['max', (d, p) => formatDegrees(d.max, p)],
    ['min', (d, p) => formatDegrees(d.min, p)],
    ['precip', (d, p) => (d.precip === null ? '–' : `${formatNumber(d.precip, 1, p.lang)} mm`)],
    ['wind', (d, p) => formatWind(d.wind, p)]
  ];

  store.watch(['past', 'pastDate', 'city', 'prefs', 'view'], (s) => {
    if (s.view !== 'past') return;
    const { past, pastDate, city, prefs } = s;
    setText(place, city ? cityLabel(city, prefs.lang) : '');
    input.max = lastChoice();
    if (input.value !== pastDate && document.activeElement !== input) input.value = pastDate;
    if (validDate(input.value)) showProblem(false);
    setText(range, t('past.range', { from: formatFullDate(parseWall(FIRST_DAY), prefs.lang), to: formatFullDate(parseWall(lastChoice()), prefs.lang) }));
    shortcuts.forEach((b, i) => {
      setText(b, t('past.ago', { n: SHORTCUTS[i] }));
      b.setAttribute('aria-pressed', String(yearsAgo(pastDate, SHORTCUTS[i]) === pastDate));
    });
    const data = past.status === 'ready' ? past.data : null;
    const day = data?.days[REACH];
    const empty = data && !data.days.some((d) => d.past?.mean !== null && d.past);
    setText(status, past.status === 'error' ? t(`error.${past.error}`) : past.status === 'loading' ? t('past.loading') : empty ? t('past.empty') : '');
    retry.hidden = past.status !== 'error';
    table.hidden = !data || empty;
    setText(source, t('past.source'));
    if (table.hidden) return;
    const head = (key, color) => el('th', { scope: 'col', style: `--c:${color}` }, el('span', { class: 'lab-name', text: formatFullDate(parseWall(key), prefs.lang) }));
    table.replaceChildren(
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, el('span', { class: 'sr-only', text: t('compare.metric') })), head(data.date, PAST_COLORS.past), head(data.present, PAST_COLORS.present))),
      el('tbody', {},
        ...ROWS.map(([key, read]) => el('tr', { class: `row-${key}` }, el('th', { scope: 'row', text: t(`past.${key}`) }), ...[day.past, day.present].map((d) => el('td', {}, d ? read(d, prefs) : '–')))),
        el('tr', { class: 'row-delta' }, el('th', { scope: 'row', text: t('past.delta') }), el('td', { colspan: 2, text: formatDelta(day.present?.mean ?? null, day.past?.mean ?? null, prefs) }))));
  });

  createPastChart(chartRoot, store);
}

const formatDegrees = (c, prefs) => (c === null ? '–' : `${formatNumber(convertTemp(c, prefs.tempUnit), 1, prefs.lang)}°`);

/** Both months drawn day by day. The slider is the same playhead for mouse, touch and keyboard. */
function createPastChart(root, store) {
  const sub = el('p', { class: 'tl-sub' });
  const plot = el('div', { class: 'cc-plot' });
  const play = el('button', { type: 'button', class: 'icon-btn boxed', onclick: () => (stop ? halt() : run(position >= 1 ? 0 : position)) }, el('span'));
  const slider = el('input', { type: 'range', class: 'past-slider', min: 0, max: REACH * 2, step: 1, 'data-i18n-label': 'past.scrub', 'aria-label': t('past.scrub') });
  const readout = el('p', { class: 'past-readout', 'aria-hidden': 'true' });
  const controls = el('div', { class: 'past-controls' }, play, slider, readout);
  root.append(el('div', { class: 'tl-head' }, el('h2', { id: 'past-chart-title', 'data-i18n': 'past.chart', text: t('past.chart') }), sub), plot, controls);

  let data = null; // what is on screen
  let position = 1; // 0..1 along the month
  let stop = null;
  let geometry = null;
  let waiting = false; // for the chart to scroll into view, on phones

  const halt = () => {
    stop?.();
    stop = null;
    label();
  };
  function label() {
    setIcon(play.firstChild, stop ? 'pause' : 'play');
    const text = t(stop ? 'past.pause' : 'past.play');
    play.setAttribute('aria-label', text);
    play.title = text;
  }
  function run(from) {
    halt();
    waiting = false;
    position = from;
    stop = addTask((dt) => {
      position = Math.min(1, position + dt / PLAY_MS);
      show();
      if (position === 1) halt();
    });
    label();
  }
  slider.addEventListener('input', () => {
    halt();
    waiting = false;
    position = slider.value / (REACH * 2);
    show();
  });

  /** Moves the playhead: reveals the lines up to it and reads both values out. */
  function show() {
    if (!data || !geometry) return;
    const { prefs } = store.get();
    const { left, width } = geometry;
    const x = left + position * width;
    plot.querySelector('#past-clip rect')?.setAttribute('width', Math.max(0, x + 2));
    plot.querySelector('.cc-cursor')?.setAttribute('d', `M${x} 8V${plot.clientHeight - 22}`);
    const i = Math.round(position * REACH * 2);
    if (Number(slider.value) !== i) slider.value = i;
    const { past, present, offset } = data.days[i];
    const date = formatShortDate(parseWall(data.date) + offset * 86400000, prefs.lang);
    const years = [data.date.slice(0, 4), data.present.slice(0, 4)];
    const text = `${date}: ${years[0]} ${formatDegrees(past?.mean ?? null, prefs)}, ${years[1]} ${formatDegrees(present?.mean ?? null, prefs)}`;
    if (slider.getAttribute('aria-valuetext') === text) return;
    slider.setAttribute('aria-valuetext', text);
    readout.replaceChildren(el('span', { text: date }), ...[[years[0], past, PAST_COLORS.past], [years[1], present, PAST_COLORS.present]].map(([year, d, color]) => el('span', { style: `color:${color}` }, `${year} `, el('strong', { text: formatDegrees(d?.mean ?? null, prefs) }))));
  }

  /** Missing days break the line; they are never bridged. */
  const pieces = (key) => data.days.reduce((all, d, i) => {
    const v = d[key]?.mean ?? null;
    if (v === null) all.push([]);
    else all.at(-1).push([i, v]);
    return all;
  }, [[]]).filter((p) => p.length);

  function draw() {
    const { view, past, prefs, city } = store.get();
    root.classList.toggle('is-empty', past.status !== 'ready');
    if (view !== 'past' || past.status !== 'ready') {
      data = geometry = null;
      halt();
      return plot.replaceChildren();
    }
    const fresh = data !== past.data;
    data = past.data;
    const w = plot.clientWidth;
    const h = plot.clientHeight;
    if (!w || !h) return;
    const lines = [['past', pieces('past')], ['present', pieces('present')]];
    const all = lines.flatMap(([, p]) => p.flat().map(([, v]) => v));
    controls.hidden = !all.length;
    if (!all.length) return plot.replaceChildren();
    const min = Math.min(...all);
    const max = Math.max(...all);
    const [left, right, top, bottom] = [38, 52, 12, 24];
    const width = w - left - right;
    geometry = { left, width };
    const X = (i) => left + (i / (REACH * 2)) * width;
    const Y = (v) => top + (1 - (v - min) / Math.max(4, max - min)) * (h - top - bottom);
    const base = parseWall(data.date);
    const path = (points) => (points.length > 1 ? smoothPath(points.map(([i, v]) => [X(i), Y(v)])) : `M${X(points[0][0]) - 2} ${Y(points[0][1])}h4`);
    const strokes = (faint) => lines.flatMap(([key, list]) => list.map((p) => svgEl('path', { class: `cc-line${faint ? ' is-faint' : ''}`, d: path(p), stroke: PAST_COLORS[key] })));
    const ends = lines.filter(([, p]) => p.length).map(([key, p]) => ({ key, x: X(p.at(-1).at(-1)[0]) + 8, y: Y(p.at(-1).at(-1)[1]) })).sort((a, b) => a.y - b.y);
    if (ends[1]) ends[1].y = Math.max(ends[1].y, ends[0].y + 15);
    setText(sub, `${cityLabel(city, prefs.lang)}, ${t('past.chartHint')}`);
    plot.replaceChildren(svgEl('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': t('past.chartLabel', { a: data.date.slice(0, 4), b: data.present.slice(0, 4), city: cityLabel(city, prefs.lang) }) },
      svgEl('defs', {}, svgEl('clipPath', { id: 'past-clip' }, svgEl('rect', { x: 0, y: 0, width: w, height: h }))),
      ...[min, (min + max) / 2, max].flatMap((v) => [svgEl('path', { class: 'tl-grid', d: `M${left} ${Y(v)}H${w - right}` }), svgEl('text', { x: left - 8, y: Y(v) + 4, 'text-anchor': 'end' }, formatTemp(v, prefs))]),
      svgEl('path', { class: 'past-day', d: `M${X(REACH)} ${top - 4}V${h - bottom}` }),
      ...[0, REACH, REACH * 2].map((i) => svgEl('text', { x: X(i), y: h - 6, 'text-anchor': ['start', 'middle', 'end'][i / REACH] }, formatShortDate(base + (i - REACH) * 86400000, prefs.lang))),
      ...strokes(true),
      svgEl('path', { class: 'cc-cursor', d: '' }),
      svgEl('g', { 'clip-path': 'url(#past-clip)' }, ...strokes(false)),
      ...ends.map(({ key, x, y }) => svgEl('text', { x, y: Math.min(h - bottom, y) + 4, class: 'cc-name', fill: PAST_COLORS[key] }, (key === 'past' ? data.date : data.present).slice(0, 4)))));
    slider.removeAttribute('aria-valuetext');
    if (fresh) {
      halt();
      position = 1;
      // The lines draw themselves once; with reduced motion the finished chart is simply there.
      waiting = motionAllowed(store.get());
      if (waiting) position = 0;
      if (waiting && inView) begin();
    }
    show();
  }
  const begin = () => {
    waiting = false;
    run(0);
  };
  let inView = false;
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView && waiting) begin();
  }, { threshold: 0.6 }).observe(plot);
  label();
  new ResizeObserver(draw).observe(plot);
  store.watch(['past', 'prefs', 'view'], () => {
    draw();
    label();
  });
  store.watch(['prefs', 'reducedMotion'], (s) => !motionAllowed(s) && (stop || waiting) && (halt(), (waiting = false), (position = 1), show()), { immediate: false });
}
