import { el } from '../utils/dom.js';
import { t } from '../utils/translations.js';
import { createAirPanel } from './airQuality.js';
import { createForecast } from './forecast.js';
import { createMetrics } from './metrics.js';
import { createSunPath } from './sunPath.js';

/** Lower part of the side panel. Tabs on wide screens; on phones CSS shows both parts stacked. */
export function createDetails(root, ctx) {
  const names = ['now', 'week'];
  const tabs = names.map((n) => el('button', { type: 'button', role: 'tab', id: `tab-${n}`, 'aria-controls': `pane-${n}`, 'data-i18n': `tab.${n}`, text: t(`tab.${n}`), onclick: () => select(n) }));
  const metrics = el('div', { class: 'block' });
  const sun = el('section', { class: 'block sun' });
  const air = el('section', { class: 'block air' });
  const now = el('div', { role: 'tabpanel', id: 'pane-now', 'aria-labelledby': 'tab-now', class: 'pane' }, metrics, el('div', { class: 'pair-blocks' }, sun, air));
  const week = el('div', { role: 'tabpanel', id: 'pane-week', 'aria-labelledby': 'tab-week', class: 'pane' }, el('h2', { class: 'stacked-only', 'data-i18n': 'forecast.title', text: t('forecast.title') }));
  root.append(el('div', { class: 'tabs', role: 'tablist', 'data-i18n-label': 'tab.label', 'aria-label': t('tab.label') }, ...tabs), now, week);

  function select(name) {
    root.dataset.tab = name;
    tabs.forEach((tab, i) => {
      const on = names[i] === name;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
    });
  }
  root.firstChild.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const next = root.dataset.tab === 'now' ? 1 : 0;
    select(names[next]);
    tabs[next].focus();
  });
  select('now');

  createMetrics(metrics, ctx);
  createSunPath(sun, ctx);
  createAirPanel(air, ctx);
  createForecast(week, ctx);
}
