import { animate } from '../app/ticker.js';
import { motionAllowed, selectConditions } from '../app/selectors.js';
import { sameCity } from '../utils/city.js';
import { el, setText } from '../utils/dom.js';
import { cityLabel, cityRegion } from '../utils/label.js';
import { formatDate, formatTime, formatWeekday, wallNow } from '../utils/time.js';
import { t } from '../utils/translations.js';
import { convertTemp, formatNumber, formatTemp } from '../utils/units.js';
import { icon, setIcon, weatherIcon } from './icons.js';

/** City name, big temperature and data freshness. */
export function createWeatherPanel(root, { store, actions }) {
  const name = el('h1', { class: 'city-name' });
  const region = el('p', { class: 'city-region' });
  const fav = el('button', { type: 'button', class: 'icon-btn fav', onclick: () => pop() }, icon('star'));
  const compare = el('button', { type: 'button', class: 'icon-btn', 'data-i18n-label': 'panel.compareAdd', 'aria-label': t('panel.compareAdd'), 'data-i18n-title': 'panel.compareAdd', title: t('panel.compareAdd'), onclick: () => actions.addCompare(store.get().city) }, icon('compare'));
  const refresh = el('button', { type: 'button', class: 'icon-btn refresh', onclick: () => actions.refresh() }, icon('refresh'));
  const temp = el('span', { class: 'temp-value' });
  const unit = el('span', { class: 'temp-unit' });
  const art = el('span', { class: 'hero-art' });
  const condition = el('p', { class: 'condition' });
  const feels = el('p', { class: 'feels' });
  const high = el('dd');
  const low = el('dd');
  const clock = el('p', { class: 'clock' });
  const date = el('p', { class: 'date' });
  const fresh = el('p', { class: 'fresh' });
  const previewText = el('span');
  const preview = el('div', { class: 'preview', hidden: true },
    el('span', { class: 'preview-tag', 'data-i18n': 'panel.preview', text: t('panel.preview') }),
    previewText,
    el('button', { type: 'button', class: 'pill', 'data-i18n': 'panel.backToNow', text: t('panel.backToNow'), onclick: () => actions.backToNow() }));
  const errorText = el('p');
  const error = el('div', { class: 'hero-error', hidden: true, role: 'alert' },
    el('h2', { 'data-i18n': 'panel.errorTitle', text: t('panel.errorTitle') }), errorText,
    el('button', { type: 'button', class: 'pill solid', 'data-i18n': 'common.retry', text: t('common.retry'), onclick: () => actions.refresh() }));
  const body = el('div', { class: 'hero-body' },
    el('p', { class: 'temp' }, temp, unit),
    el('div', { class: 'condition-row' }, art, condition),
    el('div', { class: 'feels-row' }, feels, el('dl', { class: 'range' }, el('div', {}, el('dt', { 'data-i18n': 'panel.high', text: t('panel.high') }), high), el('div', {}, el('dt', { 'data-i18n': 'panel.low', text: t('panel.low') }), low))));

  root.append(
    el('div', { class: 'hero-head' }, el('div', { class: 'hero-place' }, name, region, el('div', { class: 'local' }, clock, date)), el('div', { class: 'hero-actions' }, fav, compare, refresh)),
    body, error, fresh, preview);

  function pop() {
    const adding = !store.get().favorites.some((f) => sameCity(f, store.get().city));
    actions.toggleFavorite(store.get().city);
    if (adding && motionAllowed(store.get())) {
      fav.classList.remove('pop');
      void fav.offsetWidth; // restart the animation
      fav.classList.add('pop');
    }
  }

  /* Temperature counts to its new value instead of jumping. */
  let shown = null;
  let cancel = null;
  function setTemp(celsius, prefs) {
    const target = convertTemp(celsius, prefs.tempUnit);
    const write = (v) => setText(temp, v === null ? '–' : formatNumber(v, 0, prefs.lang));
    setText(unit, target === null ? '' : `°${prefs.tempUnit.toUpperCase()}`);
    cancel?.();
    if (target === null || shown === null || !motionAllowed(store.get()) || Math.round(shown) === Math.round(target)) {
      shown = target;
      return write(target);
    }
    const from = shown;
    cancel = animate(700, (k) => {
      shown = from + (target - from) * (1 - (1 - k) ** 3);
      write(shown);
    });
  }

  let announced = '';
  function announce(s, c) {
    const text = t('a11y.updated', { city: cityLabel(s.city, s.prefs.lang), temp: formatTemp(c.temp, s.prefs, true), condition: t(`wx.${c.look.key}`) });
    if (text === announced) return;
    announced = text;
    setText(document.getElementById('announcer'), text);
  }

  store.watch(['city', 'weather', 'weatherStatus', 'weatherError', 'previewTime', 'prefs', 'favorites', 'minute'], (s) => {
    const { city, weather, prefs, weatherStatus: status } = s;
    if (!city) return;
    const c = selectConditions(s);
    setText(name, cityLabel(city, prefs.lang));
    name.classList.toggle('long', name.textContent.length > 14);
    setText(region, cityRegion(city, prefs.lang));

    const saved = s.favorites.some((f) => sameCity(f, city));
    fav.setAttribute('aria-pressed', String(saved));
    fav.setAttribute('aria-label', t(saved ? 'panel.favRemove' : 'panel.favAdd'));
    fav.title = fav.getAttribute('aria-label');
    refresh.setAttribute('aria-label', t('panel.refresh'));
    refresh.title = t('panel.refresh');
    refresh.classList.toggle('is-busy', status === 'refreshing' || status === 'loading');

    root.classList.toggle('is-loading', !weather && status !== 'error');
    body.hidden = !weather && status === 'error';
    error.hidden = !body.hidden;
    if (!error.hidden) setText(errorText, t(`error.${s.weatherError ?? 'network'}`));

    if (!c) {
      shown = null;
      cancel?.();
      [temp, unit, condition, feels, high, low, clock, date, fresh].forEach((n) => setText(n, ''));
      preview.hidden = true;
      fresh.hidden = false;
      fresh.classList.remove('stale');
      return;
    }

    const wall = wallNow(weather.offset);
    setText(clock, formatTime(wall, prefs));
    setText(date, formatDate(wall, prefs.lang));
    preview.hidden = !c.isPreview;
    fresh.hidden = c.isPreview;
    if (c.isPreview) setText(previewText, t('panel.previewAt', { day: formatWeekday(c.time, prefs.lang), time: formatTime(c.time, prefs) }));
    setTemp(c.temp, prefs);
    setIcon(art, c.look.icon, weatherIcon);
    setText(condition, t(`wx.${c.look.key}`));
    setText(feels, t('panel.feels', { temp: formatTemp(c.feels, prefs) }));
    setText(high, formatTemp(c.day?.max, prefs));
    setText(low, formatTemp(c.day?.min, prefs));

    const fetched = formatTime(wallNow(weather.offset, weather.fetchedAt), prefs);
    const stale = status === 'stale';
    fresh.classList.toggle('stale', stale);
    if (stale) setText(fresh, t('panel.stale', { time: `${formatDate(wallNow(weather.offset, weather.fetchedAt), prefs.lang)} ${fetched}` }));
    else setText(fresh, `${t('panel.modelTime', { time: formatTime(weather.current.time, prefs) })} · ${t('panel.fetched', { time: fetched })}`);
    announce(s, c);
  });
}
