import { el, setText } from '../utils/dom.js';
import { cityLabel } from '../utils/label.js';
import { formatTime, wallNow } from '../utils/time.js';
import { t } from '../utils/translations.js';
import { formatPercent, formatTemp, formatWind } from '../utils/units.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { icon, setIcon } from './icons.js';

/** Player for the world tour: why this stop, how far along, and full control at any time. */
export function createTourPlayer(root, { store, tour }) {
  const button = (name, key, onclick) => el('button', { type: 'button', class: 'icon-btn', 'data-i18n-label': key, 'aria-label': t(key), 'data-i18n-title': key, title: t(key), onclick }, icon(name));
  const title = el('strong');
  const text = el('p', { class: 'tour-text', role: 'status' });
  const back = button('back', 'tour.back', () => tour.go(-1));
  const next = button('skip', 'tour.next', () => tour.go(1));
  const main = el('button', { type: 'button', class: 'icon-btn tour-main', onclick: () => {
    const { status } = store.get().tour;
    if (status === 'playing') tour.pause();
    else if (status === 'paused') tour.play();
    else if (status !== 'loading') tour.start();
  } }, el('span'));
  const close = button('close', 'tour.close', () => {
    tour.stop();
    document.getElementById('tour-start')?.focus();
  });
  const dots = el('ol', { class: 'tour-dots', 'aria-hidden': 'true' });
  root.append(el('div', { class: 'tour-card', role: 'group', 'data-i18n-label': 'tour.title', 'aria-label': t('tour.title') },
    el('div', { class: 'tour-info' }, title, text), el('div', { class: 'tour-controls' }, back, main, next, close), dots));

  const reasonText = ({ reason, now, offset }, prefs) => t(`tour.reason.${reason}`, {
    temp: formatTemp(now.temp, prefs, true), wind: formatWind(now.wind, prefs), humidity: formatPercent(now.humidity, prefs.lang),
    condition: t(`wx.${describeWeather(now.code).key}`), time: formatTime(wallNow(offset), prefs)
  });

  let wasOpen = false;
  store.watch(['tour', 'prefs'], ({ tour: s, prefs }) => {
    root.hidden = !s;
    if (!s) return void (wasOpen = false);
    const stop = s.stops[s.index];
    const moving = s.status === 'playing';
    root.dataset.status = s.status;
    setText(title, stop ? t('tour.stop', { n: s.index + 1, total: s.stops.length, city: cityLabel(stop.city, prefs.lang) }) : t('tour.title'));
    if (s.error) setText(text, t(`error.${s.error}`));
    else if (s.status === 'loading') setText(text, t('discover.loading'));
    else if (s.status === 'done') setText(text, t('tour.done', { total: s.stops.length }));
    else setText(text, reasonText(stop, prefs));
    const label = t(moving ? 'tour.pause' : s.status === 'paused' ? 'tour.play' : s.status === 'error' ? 'common.retry' : 'tour.again');
    setIcon(main.firstChild, moving ? 'pause' : s.status === 'paused' ? 'play' : 'refresh');
    main.setAttribute('aria-label', label);
    main.title = label;
    main.setAttribute('aria-disabled', String(s.status === 'loading'));
    // aria-disabled keeps the keyboard focus where it is at both ends of the route.
    back.setAttribute('aria-disabled', String(!s.stops[s.index - 1]));
    next.setAttribute('aria-disabled', String(!s.stops[s.index + 1]));
    dots.replaceChildren(...s.stops.map((_, i) => el('li', { class: i < s.index || s.status === 'done' ? 'is-past' : i === s.index ? 'is-here' : null })));
    if (!wasOpen) {
      wasOpen = true;
      main.focus({ preventScroll: true });
    }
  });
}
