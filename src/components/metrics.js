import { selectConditions } from '../app/selectors.js';
import { el, setText, svgEl } from '../utils/dom.js';
import { UV_BANDS, uvBand } from '../utils/scales.js';
import { compassName, t } from '../utils/translations.js';
import { compassIndex, formatNumber, formatPercent, formatWind } from '../utils/units.js';
import { icon } from './icons.js';

function cell(name, iconName, visual) {
  const value = el('dd', { class: 'metric-value' });
  const note = el('dd', { class: 'metric-note' });
  const node = el('div', { class: `metric metric-${name}` }, el('dt', {}, icon(iconName), el('span', { 'data-i18n': `metric.${name}`, text: t(`metric.${name}`) })), value, visual, note);
  return { node, value, note };
}

/** Six compact instruments. Values follow the selected forecast hour. */
export function createMetrics(root, { store }) {
  const bar = el('span', { class: 'gauge-fill' });
  const cloudBar = el('span', { class: 'gauge-fill' });
  const needle = svgEl('g', { class: 'needle' }, svgEl('path', { d: 'M14 4.500 17.400 14H10.600zM14 14v9' }));
  const compass = svgEl('svg', { viewBox: '0 0 28 28', class: 'compass', 'aria-hidden': 'true' }, svgEl('circle', { cx: 14, cy: 14, r: 12.5 }), svgEl('path', { class: 'tick', d: 'M14 1.500v2.500M14 24v2.500M1.500 14H4M24 14h2.500' }), needle);
  const uvPin = el('i');
  const uvScale = el('span', { class: 'uv-scale', 'aria-hidden': 'true' }, ...UV_BANDS.map((b) => el('b', { style: `background:${b.color}` })), uvPin);

  const m = {
    humidity: cell('humidity', 'humidity', el('dd', { class: 'gauge', 'aria-hidden': 'true' }, bar)),
    wind: cell('wind', 'wind', el('dd', { class: 'compass-box', 'aria-hidden': 'true' }, compass)),
    rain: cell('rain', 'rain'),
    pressure: cell('pressure', 'pressure'),
    uv: cell('uv', 'uv', el('dd', { class: 'uv-box' }, uvScale)),
    cloud: cell('cloud', 'cloud', el('dd', { class: 'gauge', 'aria-hidden': 'true' }, cloudBar))
  };
  root.append(el('dl', { class: 'metrics' }, ...Object.values(m).map((c) => c.node)));

  let heading = 0;
  store.watch(['weather', 'previewTime', 'prefs', 'minute', 'weatherFailed'], (s) => {
    const c = selectConditions(s);
    root.classList.toggle('is-loading', !c && s.weatherStatus !== 'error');
    if (!c) {
      Object.values(m).forEach((x) => [x.value, x.note].forEach((n) => setText(n, '')));
      return;
    }
    const { prefs } = s;
    const num = (v, d = 0) => formatNumber(v, d, prefs.lang);

    setText(m.humidity.value, formatPercent(c.humidity, prefs.lang));
    setText(m.humidity.note, c.humidity === null ? t('common.noData') : t(`metric.humidity.${c.humidity < 35 ? 'dry' : c.humidity > 70 ? 'wet' : 'ok'}`));
    bar.style.transform = `scaleX(${(c.humidity ?? 0) / 100})`;

    setText(m.wind.value, formatWind(c.wind, prefs));
    const from = c.windDir === null ? '' : t('metric.from', { dir: compassName(compassIndex(c.windDir)) });
    setText(m.wind.note, [from, c.gust === null ? '' : t('metric.gust', { wind: formatWind(c.gust, prefs) })].filter(Boolean).join(', ') || t('common.noData'));
    if (c.windDir !== null) {
      // The arrow points where the air is going; take the short way round when turning.
      const target = c.windDir + 180;
      heading += ((((target - heading) % 360) + 540) % 360) - 180;
      needle.style.transform = `rotate(${heading}deg)`;
    }
    needle.style.opacity = c.windDir === null ? 0 : 1;

    setText(m.rain.value, c.precip === null ? '–' : `${num(c.precip, 1)} mm`);
    const chance = t('metric.chance', { pop: formatPercent(c.pop, prefs.lang) });
    setText(m.rain.note, c.snowfall > 0 ? `${chance}, ${t('metric.snowfall', { cm: num(c.snowfall, 1) })}` : chance);

    setText(m.pressure.value, c.pressure === null ? '–' : `${num(c.pressure)} hPa`);
    setText(m.pressure.note, c.pressure === null ? t('common.noData') : t(`metric.pressure.${c.pressure < 1009 ? 'low' : c.pressure > 1019 ? 'high' : 'normal'}`));

    const band = uvBand(c.uv);
    setText(m.uv.value, num(c.uv === null ? null : Math.round(c.uv)));
    setText(m.uv.note, band ? t(`uv.${band.key}`) : t('common.noData'));
    uvPin.style.left = `${Math.min(100, ((c.uv ?? 0) / 13) * 100)}%`;
    uvPin.hidden = c.uv === null;

    setText(m.cloud.value, formatPercent(c.cloud, prefs.lang));
    setText(m.cloud.note, c.cloud === null ? t('common.noData') : t(`metric.cloud.${c.cloud < 13 ? 0 : c.cloud < 50 ? 1 : c.cloud < 88 ? 2 : 3}`));
    cloudBar.style.transform = `scaleX(${(c.cloud ?? 0) / 100})`;
  });
}
