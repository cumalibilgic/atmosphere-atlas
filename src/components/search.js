import { isAbort } from '../api/http.js';
import { searchPlaces } from '../api/geocoding.js';
import { el, setText } from '../utils/dom.js';
import { cityLabel, cityRegion } from '../utils/label.js';
import { t } from '../utils/translations.js';
import { icon } from './icons.js';

const DEBOUNCE = 320;

/**
 * Accessible city combobox (ARIA 1.2 "list autocomplete" pattern). Used by the main search and by
 * the comparison lab. `form` is an empty <form> that receives the controls.
 */
export function createCitySearch(form, { store, id, onSelect, labelKey = 'search.label', placeholderKey = 'search.placeholder', recents = () => [] }) {
  const input = el('input', { id: `${id}-input`, type: 'text', inputmode: 'search', enterkeyhint: 'search', role: 'combobox', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', maxlength: 80, 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': `${id}-list` });
  const label = el('label', { for: `${id}-input`, class: 'sr-only', 'data-i18n': labelKey, text: t(labelKey) });
  const clear = el('button', { type: 'button', class: 'search-clear', hidden: true, 'data-i18n-label': 'search.clear', 'aria-label': t('search.clear') }, icon('close'));
  const list = el('ul', { id: `${id}-list`, role: 'listbox', 'data-i18n-label': labelKey, 'aria-label': t(labelKey) });
  const message = el('p', { class: 'search-message', role: 'status' });
  const popup = el('div', { class: 'search-popup', hidden: true }, message, list);
  form.append(label, el('span', { class: 'search-icon' }, icon('search')), input, clear, popup);

  let results = [];
  let active = -1;
  let timer = 0;
  let request = null;

  const lang = () => store.get().prefs.lang;
  const open = (state) => {
    popup.hidden = !state;
    input.setAttribute('aria-expanded', String(state && results.length > 0));
  };

  function reset() {
    clearTimeout(timer);
    request?.abort();
    results = [];
    list.replaceChildren();
    form.classList.remove('is-loading');
    setActive(-1);
    open(false);
  }

  function setActive(index) {
    active = index;
    [...list.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === index)));
    if (index >= 0) {
      input.setAttribute('aria-activedescendant', list.children[index].id);
      list.children[index].scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }

  function choose(city) {
    input.value = '';
    clear.hidden = true;
    reset();
    onSelect(city);
  }

  /** An empty field offers the places visited last. Nothing is preselected, so Enter stays harmless. */
  function showRecents() {
    results = recents();
    if (!results.length) return;
    fill();
    message.classList.remove('sr-only');
    setText(message, t('history.recent'));
    setActive(-1);
    open(true);
  }

  function render(query) {
    fill();
    message.classList.toggle('sr-only', results.length > 0);
    setText(message, results.length ? t('search.count', { n: results.length }) : t('search.none', { query }));
    setActive(results.length ? 0 : -1);
    open(true);
  }

  function fill() {
    list.replaceChildren(
      ...results.map((city, i) =>
        el(
          'li',
          { id: `${id}-opt-${i}`, role: 'option', 'aria-selected': 'false', style: `--i:${i}`, onclick: () => choose(city), onpointermove: () => active !== i && setActive(i) },
          el('span', { class: 'cc', 'aria-hidden': 'true', text: city.countryCode || '··' }),
          el('span', { class: 'opt-main' }, el('strong', { text: cityLabel(city, lang()) }), el('span', { text: cityRegion(city, lang()) })),
          el('span', { class: 'opt-coords', text: `${city.latitude.toFixed(1)}, ${city.longitude.toFixed(1)}` })
        )
      )
    );
  }

  async function run(query) {
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    form.classList.add('is-loading');
    try {
      results = await searchPlaces(query, { language: lang(), signal });
      if (signal.aborted) return;
      render(query);
    } catch (e) {
      if (isAbort(e) || signal.aborted) return;
      results = [];
      list.replaceChildren();
      message.classList.remove('sr-only');
      message.replaceChildren(`${t(`error.${e.code ?? 'network'}`)} `, el('button', { type: 'button', class: 'link', text: t('common.retry'), onclick: () => run(query) }));
      open(true);
    } finally {
      if (!signal.aborted) form.classList.remove('is-loading');
    }
  }

  input.addEventListener('input', () => {
    const query = input.value.trim();
    clear.hidden = !input.value;
    clearTimeout(timer);
    request?.abort();
    if (query.length < 2) {
      reset();
      return input.value ? undefined : showRecents();
    }
    timer = setTimeout(run, DEBOUNCE, query);
  });
  input.addEventListener('keydown', (e) => {
    const n = results.length;
    if (e.key === 'ArrowDown' && n) setActive((active + 1) % n);
    else if (e.key === 'ArrowUp' && n) setActive((active - 1 + n) % n);
    else if (e.key === 'Escape') {
      if (popup.hidden) input.value = '';
      clear.hidden = !input.value;
      return reset();
    } else return;
    open(true);
    e.preventDefault();
  });
  input.addEventListener('focus', () => (results.length ? open(true) : !input.value && showRecents()));
  clear.addEventListener('click', () => {
    input.value = '';
    clear.hidden = true;
    reset();
    input.focus();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (results[active]) return choose(results[active]);
    const query = input.value.trim();
    clearTimeout(timer);
    if (query.length >= 2) return run(query);
    message.classList.remove('sr-only');
    setText(message, t('search.short'));
    open(true);
  });
  form.addEventListener('focusout', (e) => !form.contains(e.relatedTarget) && setTimeout(() => !form.contains(document.activeElement) && open(false), 120));

  store.watch(['prefs'], () => (input.placeholder = t(placeholderKey)));
  return { input, reset };
}
