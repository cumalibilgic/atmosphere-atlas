import { el, replaceKeepingFocus, setText } from '../utils/dom.js';
import { cityLabel, cityRegion } from '../utils/label.js';
import { formatTime, formatZoneTime, wallNow } from '../utils/time.js';
import { t } from '../utils/translations.js';
import { formatTemp } from '../utils/units.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { icon, weatherIcon } from './icons.js';

export function createFavorites(root, { store, actions }) {
  const list = el('ul', { class: 'fav-list' });
  const empty = el('div', { class: 'fav-empty' }, icon('star'), el('strong', { 'data-i18n': 'fav.empty', text: t('fav.empty') }), el('p', { 'data-i18n': 'fav.emptyHint', text: t('fav.emptyHint') }));
  const errorText = el('span');
  const error = el('p', { class: 'fav-error', role: 'status', hidden: true }, errorText, ' ', el('button', { type: 'button', class: 'link', 'data-i18n': 'common.retry', text: t('common.retry'), onclick: () => actions.loadFavorites() }));
  const historyList = el('ul', { class: 'history-list' });
  const historyEmpty = el('p', { class: 'muted', 'data-i18n': 'history.empty', text: t('history.empty') });
  const historyClear = el('button', { type: 'button', class: 'link', 'data-i18n': 'history.clear', text: t('history.clear'), onclick: () => actions.clearHistory() });
  const history = el('section', { class: 'history', 'aria-labelledby': 'history-title' }, el('div', { class: 'history-head' }, el('h2', { id: 'history-title', 'data-i18n': 'history.title', text: t('history.title') }), historyClear), historyEmpty, historyList);
  root.append(el('h1', { id: 'favorites-title', 'data-i18n': 'fav.title', text: t('fav.title') }), error, empty, list, history);

  store.watch(['history', 'prefs'], ({ history: visited, prefs }) => {
    historyEmpty.hidden = visited.length > 0;
    historyClear.hidden = !visited.length;
    replaceKeepingFocus(historyList, ...visited.map((city) => el('li', {}, el('button', { type: 'button', class: 'chip', title: cityRegion(city, prefs.lang), text: cityLabel(city, prefs.lang), onclick: () => actions.selectCity(city, { view: 'explore' }) }))));
  });

  store.watch(['favorites', 'favoriteData', 'favoriteStatus', 'prefs', 'minute', 'view'], (s) => {
    if (s.view !== 'favorites') return;
    const { favorites, favoriteData, favoriteStatus, prefs } = s;
    empty.hidden = favorites.length > 0;
    error.hidden = favoriteStatus !== 'error' || !favorites.length;
    setText(errorText, t('fav.failed'));
    replaceKeepingFocus(
      list,
      ...favorites.map((city) => {
        const data = favoriteData[city.id];
        const now = data?.current;
        const look = now && describeWeather(now.code, now.isDay ?? true);
        const label = cityLabel(city, prefs.lang);
        const time = data ? formatTime(wallNow(data.offset), prefs) : city.timezone ? formatZoneTime(city.timezone, prefs) : '–';
        return el('li', { class: 'fav-card', 'data-look': look?.mood ?? '' },
          el('button', { type: 'button', class: 'fav-open', onclick: () => actions.selectCity(city, { view: 'explore' }) },
            el('span', { class: 'fav-place' }, el('strong', { text: label }), el('span', { text: cityRegion(city, prefs.lang) }), el('span', { class: 'fav-time', text: time })),
            el('span', { class: 'fav-look' }, look ? weatherIcon(look.icon) : null, el('small', { text: look ? t(`wx.${look.key}`) : '' })),
            now ? el('span', { class: 'fav-temp', text: formatTemp(now.temp, prefs) }) : favoriteStatus === 'loading' ? el('span', { class: 'bone' }) : el('span', { class: 'fav-temp', text: '–' })),
          el('button', { type: 'button', class: 'icon-btn fav-remove', 'aria-label': t('common.remove', { city: label }), onclick: () => actions.removeFavorite(city) }, icon('close')));
      })
    );
  });
}
