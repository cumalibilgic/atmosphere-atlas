import { selectTimeline } from '../app/selectors.js';
import { el, setText } from '../utils/dom.js';
import { cityLabel } from '../utils/label.js';
import { tellStory } from '../utils/story.js';
import { t } from '../utils/translations.js';

/** The forecast in words, above the hourly chart it is written from. */
export function createStory(root, { store }) {
  const lead = el('p', { class: 'story-lead' });
  const rest = el('p', { class: 'story-rest' });
  const source = el('span', { class: 'story-source', 'data-i18n': 'story.source', text: t('story.source') });
  root.append(el('h2', { class: 'sr-only', 'data-i18n': 'story.title', text: t('story.title') }), lead, rest);

  store.watch(['weather', 'city', 'selectedDay', 'prefs', 'hour', 'weatherFailed'], (s) => {
    root.classList.toggle('is-loading', !s.weather && s.weatherStatus !== 'error');
    const sentences = s.weather && selectTimeline(s).length ? tellStory({ ...s, label: cityLabel(s.city, s.prefs.lang) }) : [];
    root.hidden = Boolean(s.weather) && !sentences.length;
    setText(lead, sentences[0] ?? '');
    rest.replaceChildren(...(sentences.length ? [`${sentences.slice(1).join(' ')} `, source] : []));
  });
}
