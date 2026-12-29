import { $, el } from '../utils/dom.js';
import { t } from '../utils/translations.js';
import { icon } from './icons.js';

/**
 * Native <dialog>: the browser provides the focus trap, Escape and focus restore.
 * We add a close button and closing by clicking the backdrop.
 */
export function setupDialog(dialog, titleKey, opener) {
  const body = el('div', { class: 'dialog-body' });
  dialog.append(
    el('div', { class: 'dialog-inner' },
      el('header', {}, el('h2', { id: `${dialog.id}-title`, 'data-i18n': titleKey, text: t(titleKey) }), el('button', { type: 'button', class: 'icon-btn', 'data-i18n-label': 'common.close', 'aria-label': t('common.close'), onclick: () => dialog.close() }, icon('close'))),
      body));
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
  $(opener).addEventListener('click', () => dialog.showModal());
  return body;
}
