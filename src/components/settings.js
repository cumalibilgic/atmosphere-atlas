import { motionAllowed } from '../app/selectors.js';
import { $, el, setText } from '../utils/dom.js';
import { t } from '../utils/translations.js';
import { setupDialog } from './dialog.js';

/** Settings dialog. Every control reads from and writes to `prefs` in the store. */
export function createSettings({ store, actions, sound }) {
  const body = setupDialog($('#settings'), 'settings.title', '#open-settings');
  const syncers = [];

  const choice = (key, labelKey, options) => {
    const radios = options.map(([value, text, textKey]) => {
      const input = el('input', { type: 'radio', name: `set-${key}`, value: String(value), onchange: () => actions.setPrefs({ [key]: value }) });
      syncers.push((p) => (input.checked = p[key] === value));
      return el('label', {}, input, el('span', textKey ? { 'data-i18n': textKey, text: t(textKey) } : { text }));
    });
    return el('fieldset', { class: 'choice' }, el('legend', { 'data-i18n': labelKey, text: t(labelKey) }), el('div', { class: 'segments' }, ...radios));
  };
  const toggle = (key, labelKey, hintKey, onChange, read = (p) => p[key]) => {
    const id = `set-${key}`;
    const input = el('input', { type: 'checkbox', role: 'switch', id, onchange: () => (onChange ? onChange(input) : actions.setPrefs({ [key]: input.checked })) });
    const hint = hintKey ? el('small', { id: `${id}-hint`, 'data-i18n': hintKey, text: t(hintKey) }) : null;
    if (hint) input.setAttribute('aria-describedby', hint.id);
    syncers.push((p) => (input.checked = read(p)));
    return el('div', { class: 'switch' }, el('label', { for: id }, el('span', { 'data-i18n': labelKey, text: t(labelKey) }), hint), input);
  };

  const motionHint = el('p', { class: 'fine', 'data-i18n': 'settings.animationsHint', text: t('settings.animationsHint') });
  const volume = el('input', { type: 'range', min: 0, max: 1, step: 0.05, id: 'set-volume', oninput: () => actions.setPrefs({ volume: Number(volume.value) }) });
  const volumeRow = el('div', { class: 'switch' }, el('label', { for: 'set-volume' }, el('span', { 'data-i18n': 'settings.volume', text: t('settings.volume') })), volume);
  syncers.push((p) => {
    volume.value = p.volume;
    volumeRow.hidden = !p.sound;
  });

  body.append(
    el('h3', { 'data-i18n': 'settings.units', text: t('settings.units') }),
    choice('lang', 'settings.lang', [['tr', 'Türkçe'], ['en', 'English']]),
    choice('tempUnit', 'settings.temp', [['c', '°C'], ['f', '°F']]),
    choice('windUnit', 'settings.wind', [['kmh', 'km/h'], ['mph', 'mph'], ['ms', 'm/s']]),
    choice('hour12', 'settings.clock', [[false, '', 'settings.h24'], [true, '', 'settings.h12']]),
    el('h3', { 'data-i18n': 'settings.look', text: t('settings.look') }),
    toggle('animations', 'settings.animations', null, null, () => motionAllowed(store.get())),
    motionHint,
    toggle('autoRotate', 'settings.rotate'),
    toggle('autoMood', 'settings.mood'),
    toggle('clouds', 'settings.clouds', 'settings.cloudsHint'));
  if (sound.supported) {
    body.append(
      toggle('sound', 'settings.sound', 'settings.soundHint', async (input) => {
        // The click itself is the user gesture that browsers require before audio may start.
        if (input.checked) await sound.start();
        else sound.stop();
        actions.setPrefs({ sound: input.checked });
      }),
      volumeRow);
  }

  store.watch(['prefs', 'reducedMotion'], ({ prefs, reducedMotion }) => {
    syncers.forEach((sync) => sync(prefs));
    motionHint.hidden = !reducedMotion || prefs.animations === true;
  });
}

export function createAbout({ actions }) {
  const dialog = $('#about');
  const body = setupDialog(dialog, 'about.title', '#open-about');
  const part = (title, ...keys) => [el('h3', { 'data-i18n': title, text: t(title) }), ...keys.map((k) => el('p', { 'data-i18n': k, text: t(k) }))];
  const question = el('p', { class: 'confirm-text', role: 'status' });
  const yes = el('button', { type: 'button', class: 'pill danger', hidden: true, 'data-i18n': 'about.confirmYes', text: t('about.confirmYes'), onclick: () => {
    actions.clearStored();
    reset();
    dialog.close();
  } });
  const clear = el('button', { type: 'button', class: 'pill', 'data-i18n': 'about.clear', text: t('about.clear'), onclick: () => {
    setText(question, t('about.confirm'));
    yes.hidden = false;
    yes.focus();
  } });
  const reset = () => {
    setText(question, '');
    yes.hidden = true;
  };
  dialog.addEventListener('close', reset);
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener', text });
  body.append(
    ...part('about.dataTitle', 'about.data', 'about.archive'),
    el('p', { class: 'links' }, link('https://open-meteo.com/', 'Open-Meteo'), link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'), link('https://www.geonames.org/', 'GeoNames'), link('https://atmosphere.copernicus.eu/', 'CAMS'), link('https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels', 'ERA5')),
    ...part('about.privacyTitle', 'about.privacy', 'about.storage'),
    el('div', { class: 'confirm' }, clear, yes, question),
    ...part('about.imageryTitle', 'about.imagery'));
}
