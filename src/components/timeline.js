import { selectConditions, selectTimeline } from '../app/selectors.js';
import { el, setText, svgEl } from '../utils/dom.js';
import { tempColor } from '../utils/scales.js';
import { dayKey, formatDate, formatTime, formatWeekday } from '../utils/time.js';
import { t } from '../utils/translations.js';
import { formatPercent, formatTemp, formatWind } from '../utils/units.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { smoothPath } from './chart.js';
import { weatherIcon } from './icons.js';
import { createStory } from './story.js';

const H = 96; // height of the curve area in CSS pixels
const PAD = [26, 26]; // room for the numbers above and the rain bars below the curve

/** Hourly forecast: one button per hour with a temperature curve drawn behind them. */
export function createTimeline(root, { store, actions }) {
  const subtitle = el('p', { class: 'tl-sub' });
  const back = el('button', { type: 'button', class: 'pill', hidden: true, 'data-i18n': 'timeline.back', text: t('timeline.back'), onclick: () => actions.backToNow() });
  const svg = svgEl('svg', { class: 'tl-svg', 'aria-hidden': 'true', preserveAspectRatio: 'none' });
  const track = el('div', { class: 'tl-track' });
  const scroller = el('div', { class: 'tl-scroll', tabindex: '-1' }, track);
  const tip = el('div', { class: 'tl-tip', 'aria-hidden': 'true', hidden: true });
  const empty = el('p', { class: 'tl-empty', hidden: true });
  const story = el('div', { class: 'story' });
  createStory(story, { store });
  root.append(story, el('div', { class: 'tl-head' }, el('h2', { id: 'timeline-title', 'data-i18n': 'timeline.title', text: t('timeline.title') }), subtitle, back), scroller, tip, empty);

  let hours = [];
  let cells = [];
  let key = '';

  function drawCurve(animateIn) {
    const width = track.scrollWidth;
    if (!width || hours.length < 2) return svg.replaceChildren();
    const step = track.clientWidth / hours.length;
    const temps = hours.map((h) => h.temp);
    const min = Math.min(...temps);
    const span = Math.max(4, Math.max(...temps) - min); // a flat day should look flat
    const y = (v) => H - PAD[1] - ((v - min) / span) * (H - PAD[0] - PAD[1]);
    const points = hours.map((h, i) => [step * (i + 0.5), y(h.temp)]);
    cells.forEach((c, i) => c.style.setProperty('--y', `${points[i][1]}px`));
    svg.setAttribute('viewBox', `0 0 ${step * hours.length} ${H}`);
    const stops = hours.map((h, i) => svgEl('stop', { offset: (i + 0.5) / hours.length, 'stop-color': tempColor(h.temp) }));
    const line = smoothPath(points);
    const grid = [svgEl('path', { class: 'tl-grid', d: `M0 ${H - 0.5}H${step * hours.length}` })];
    const curve = svgEl('path', { d: line, class: `tl-line${animateIn ? ' draw' : ''}`, stroke: 'url(#tl-stroke)', pathLength: 1 });
    svg.replaceChildren(
      svgEl('defs', {},
        svgEl('linearGradient', { id: 'tl-stroke', gradientUnits: 'userSpaceOnUse', x1: 0, x2: step * hours.length, y1: 0, y2: 0 }, ...stops),
        svgEl('linearGradient', { id: 'tl-fade', x1: 0, x2: 0, y1: 0, y2: 1 }, svgEl('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.24 }), svgEl('stop', { offset: 1, 'stop-color': '#fff', 'stop-opacity': 0 })),
        svgEl('mask', { id: 'tl-mask' }, svgEl('rect', { width: '100%', height: '100%', fill: 'url(#tl-fade)' }))),
      ...grid,
      svgEl('path', { d: `${line}V${H}H${points[0][0]}Z`, fill: 'url(#tl-stroke)', mask: 'url(#tl-mask)' }),
      curve);
  }

  function showTip(i) {
    const h = hours[i];
    if (!h) return (tip.hidden = true);
    const { prefs } = store.get();
    tip.replaceChildren(
      el('strong', { text: `${formatWeekday(h.time, prefs.lang, 'short')} ${formatTime(h.time, prefs)}, ${t(`wx.${describeWeather(h.code, h.isDay).key}`)}` }),
      el('span', { text: t('timeline.tip', { feels: formatTemp(h.feels, prefs), wind: formatWind(h.wind, prefs) }) }));
    tip.hidden = false;
    const cell = cells[i].getBoundingClientRect();
    const box = root.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    const x = Math.max(half + 8, Math.min(box.width - half - 8, cell.left - box.left + cell.width / 2));
    tip.style.transform = `translateX(${x - half}px)`;
  }

  function build(s) {
    const { prefs } = s;
    const temps = hours.map((h) => h.temp);
    const marks = new Set([temps.indexOf(Math.min(...temps)), temps.indexOf(Math.max(...temps))]);
    let lastIcon = '';
    cells = hours.map((h, i) => {
      const look = describeWeather(h.code, h.isDay ?? true);
      const temp = formatTemp(h.temp, prefs);
      // An icon appears where the weather changes, so a steady day is not 24 identical clouds.
      const changed = look.icon !== lastIcon;
      lastIcon = look.icon;
      const pop = h.pop ?? 0;
      const newDay = i > 0 && dayKey(h.time) !== dayKey(hours[i - 1].time);
      return el('button', {
        type: 'button',
        class: ['tl-hour', newDay && 'new-day', h.isDay === false && 'is-night', i % 2 && !marks.has(i) && 'minor', marks.has(i) && 'is-peak'].filter(Boolean).join(' '),
        'data-i': i,
        'aria-pressed': 'false',
        'aria-label': t('timeline.hour', { time: `${formatWeekday(h.time, prefs.lang)} ${formatTime(h.time, prefs)}`, temp, condition: t(`wx.${look.key}`), pop: formatPercent(h.pop, prefs.lang) }),
        onclick: () => actions.preview(store.get().previewTime === h.time ? null : h.time),
        onpointerenter: (e) => e.pointerType === 'mouse' && showTip(i),
        onfocus: () => showTip(i)
      },
      el('span', { class: 'tl-time', text: !s.selectedDay && i === 0 ? t('panel.now') : newDay ? formatWeekday(h.time, prefs.lang, 'short') : formatTime(h.time, prefs).replace(':00', prefs.hour12 ? '' : ':00') }),
      el('span', { class: 'tl-icon' }, changed ? weatherIcon(look.icon) : null),
      el('span', { class: 'tl-curve' }, el('span', { class: 'tl-temp', text: temp }), el('i', { class: 'tl-rain', style: `--pop:${pop / 100}` })),
      el('span', { class: 'tl-pop', text: pop >= 20 ? formatPercent(h.pop, prefs.lang) : '' }));
    });
    track.style.setProperty('--n', hours.length);
    track.replaceChildren(svg, ...cells);
  }

  scroller.addEventListener('pointerleave', () => (tip.hidden = true));
  scroller.addEventListener('focusout', () => (tip.hidden = true));
  scroller.addEventListener('scroll', () => (tip.hidden = true), { passive: true });
  scroller.addEventListener('keydown', (e) => {
    const i = cells.indexOf(document.activeElement);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: cells.length - 1 }[e.key];
    if (i < 0 || next === undefined || !cells[next]) return;
    e.preventDefault();
    cells[next].focus();
  });
  new ResizeObserver(() => drawCurve(false)).observe(track);

  store.watch(['weather', 'previewTime', 'selectedDay', 'prefs', 'hour', 'weatherFailed'], (s) => {
    const { prefs, weather, selectedDay } = s;
    root.classList.toggle('is-loading', !weather && s.weatherStatus !== 'error');
    hours = selectTimeline(s);
    setText(subtitle, selectedDay && hours.length ? formatDate(hours[0].time, prefs.lang) : t('timeline.next24'));
    back.hidden = !selectedDay;
    empty.hidden = !weather || hours.length > 0;
    setText(empty, t('timeline.empty'));

    const nextKey = [weather?.fetchedAt, s.city?.id, selectedDay, hours[0]?.time, prefs.lang, prefs.tempUnit, prefs.hour12].join();
    if (nextKey !== key) {
      const samePlace = key.split(',')[1] === nextKey.split(',')[1];
      key = nextKey;
      tip.hidden = true;
      build(s);
      drawCurve(true);
      if (!samePlace || selectedDay) scroller.scrollLeft = 0;
    }
    const active = selectConditions(s);
    cells.forEach((c, i) => c.setAttribute('aria-pressed', String(Boolean(active?.isPreview && hours[i].time === active.time))));
  });
}
