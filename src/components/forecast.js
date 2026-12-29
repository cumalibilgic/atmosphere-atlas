import { selectConditions } from '../app/selectors.js';
import { el, replaceKeepingFocus } from '../utils/dom.js';
import { tempColor } from '../utils/scales.js';
import { dayKey, formatShortDate, formatWeekday, wallNow } from '../utils/time.js';
import { t } from '../utils/translations.js';
import { formatPercent, formatTemp } from '../utils/units.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { icon, weatherIcon } from './icons.js';

/** Seven days on one shared temperature scale. */
export function createForecast(root, { store, actions }) {
  const list = el('ol', { class: 'week' });
  root.append(list);

  store.watch(['weather', 'prefs', 'selectedDay', 'hour', 'weatherFailed'], (s) => {
    const { weather, prefs, selectedDay } = s;
    root.classList.toggle('is-loading', !weather && s.weatherStatus !== 'error');
    if (!weather) return list.replaceChildren(...(s.weatherStatus === 'error' ? [] : Array.from({ length: 7 }, () => el('li', { class: 'week-skeleton' }))));
    const temps = weather.days.flatMap((d) => [d.min, d.max]).filter((v) => v !== null);
    const lowest = Math.min(...temps);
    const span = Math.max(1, Math.max(...temps) - lowest);
    const today = dayKey(wallNow(weather.offset));
    const now = selectConditions({ ...s, previewTime: null });

    replaceKeepingFocus(
      list,
      ...weather.days.map((d) => {
        const key = dayKey(d.time);
        const isToday = key === today;
        const look = describeWeather(d.code, true);
        const min = formatTemp(d.min, prefs);
        const max = formatTemp(d.max, prefs);
        const pop = formatPercent(d.popMax, prefs.lang);
        const has = d.min !== null && d.max !== null;
        const pos = (v) => ((v - lowest) / span) * 100;
        const bar = el('span', { class: 'week-bar' });
        if (has) {
          bar.append(el('span', { class: 'week-range', style: `left:${pos(d.min)}%;right:${100 - pos(d.max)}%;background:linear-gradient(90deg,${tempColor(d.min)},${tempColor(d.max)})` }));
          if (isToday && now?.temp != null) bar.append(el('i', { style: `left:${Math.max(0, Math.min(100, pos(now.temp)))}%` }));
        }
        const day = formatWeekday(d.time, prefs.lang);
        return el('li', {},
          el('button', {
            type: 'button',
            'aria-pressed': String(selectedDay === key),
            'aria-label': t('forecast.day', { day: `${isToday ? t('forecast.today') : day} ${formatShortDate(d.time, prefs.lang)}`, condition: t(`wx.${look.key}`), min, max, pop }),
            title: t(`wx.${look.key}`),
            onclick: () => actions.selectDay(selectedDay === key ? null : key)
          },
          el('span', { class: 'week-day' }, el('strong', { text: isToday ? t('forecast.today') : day }), el('span', { text: formatShortDate(d.time, prefs.lang) })),
          el('span', { class: 'week-icon' }, weatherIcon(look.icon)),
          el('span', { class: 'week-pop' }, icon('drop'), pop),
          el('span', { class: 'week-min', text: min }),
          bar,
          el('span', { class: 'week-max', text: max })));
      })
    );
  });
}
