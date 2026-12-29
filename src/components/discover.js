import { CATEGORIES } from '../app/actions.js';
import { el, setText } from '../utils/dom.js';
import { sameCity } from '../utils/city.js';
import { cityLabel, cityRegion } from '../utils/label.js';
import { formatTime, wallNow } from '../utils/time.js';
import { t } from '../utils/translations.js';
import { formatTemp, formatWind } from '../utils/units.js';
import { describeWeather } from '../utils/weatherCodes.js';
import { icon, setIcon, weatherIcon } from './icons.js';

/** "Discover Earth": category menu plus the card that explains why a city was picked. */
export function createDiscover(root, { store, actions, tour }) {
  const toggle = el('button', { type: 'button', class: 'discover-toggle', 'data-i18n-title': 'discover.open', title: t('discover.open'), 'aria-expanded': 'false', 'aria-controls': 'discover-menu' }, icon('compass'), el('span', { 'data-i18n': 'discover.open', text: t('discover.open') }));
  const surprise = el('button', { type: 'button', class: 'surprise', 'data-i18n-title': 'discover.surprise', title: t('discover.surprise'), 'data-i18n-label': 'discover.surprise', 'aria-label': t('discover.surprise'), onclick: () => actions.discover('surprise') }, icon('dice'), el('span', { 'data-i18n': 'discover.surprise', text: t('discover.surprise') }));
  const start = el('button', { type: 'button', class: 'tour-start', id: 'tour-start', 'data-i18n-title': 'tour.start', title: t('tour.start'), 'data-i18n-label': 'tour.start', 'aria-label': t('tour.start'), onclick: () => (setOpen(false), tour.start()) }, icon('route'), el('span', { 'data-i18n': 'tour.title', text: t('tour.title') }));
  const chips = Object.keys(CATEGORIES).filter((c) => c !== 'surprise').map((c) => el('button', { type: 'button', class: 'chip', 'data-category': c, 'data-i18n': `discover.${c}`, text: t(`discover.${c}`), onclick: () => actions.discover(c) }));
  const menu = el('div', { id: 'discover-menu', class: 'discover-menu', hidden: true }, ...chips);

  const art = el('span', { class: 'disc-icon' });
  const title = el('strong');
  const place = el('span', { class: 'disc-place' });
  const text = el('p');
  const scope = el('p', { class: 'fine' });
  const next = el('button', { type: 'button', class: 'pill', onclick: () => actions.discover(store.get().discovery.category) });
  const close = el('button', { type: 'button', class: 'icon-btn small', 'data-i18n-label': 'common.close', 'aria-label': t('common.close'), onclick: () => actions.closeDiscovery() }, icon('close'));
  const card = el('div', { class: 'disc-card', role: 'status', hidden: true }, el('div', { class: 'disc-top' }, art, el('div', {}, title, place), close), text, scope, next);
  root.append(el('div', { class: 'discover-row' }, toggle, start, surprise), menu, card);

  const setOpen = (open) => {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => setOpen(menu.hidden));
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || menu.hidden) return;
    setOpen(false);
    toggle.focus();
  });

  store.watch(['discovery', 'city', 'prefs'], ({ discovery, city, prefs }) => {
    // A card about a city that is no longer shown would only confuse, for example after going back.
    const d = discovery?.status === 'ready' && city && !sameCity(discovery.city, city) ? null : discovery;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(d?.category === c.dataset.category)));
    surprise.classList.toggle('is-busy', d?.status === 'loading' && d.category === 'surprise');
    card.hidden = !d;
    root.classList.toggle('has-card', Boolean(d));
    if (!d) return;
    if (d.status !== 'loading') setOpen(false);
    card.classList.toggle('is-busy', d.status === 'loading');
    card.dataset.status = d.status;
    next.hidden = d.status === 'loading' || d.status === 'empty' || (d.status === 'ready' && d.matches < 2);
    setText(next, t(d.status === 'error' ? 'common.retry' : 'discover.next'));
    art.hidden = d.status !== 'ready';
    setText(title, d.status === 'ready' ? cityLabel(d.city, prefs.lang) : t(`discover.${d.category}`));
    setText(place, d.status === 'ready' ? cityRegion(d.city, prefs.lang) : '');
    scope.hidden = d.status !== 'ready';
    if (d.status === 'loading') setText(text, t('discover.loading'));
    else if (d.status === 'empty') setText(text, t(`discover.empty.${d.category}`, { n: d.total }));
    else if (d.status === 'error') setText(text, t(`error.${d.error}`));
    else {
      const look = describeWeather(d.now.code, d.now.isDay ?? true);
      setIcon(art, look.icon, weatherIcon);
      setText(text, t(`discover.reason.${d.category}`, { temp: formatTemp(d.now.temp, prefs, true), wind: formatWind(d.now.wind, prefs), condition: t(`wx.${look.key}`), time: formatTime(wallNow(d.offset), prefs) }));
      setText(scope, t('discover.scope', { m: d.matches, n: d.total }));
    }
  });
}
