import { $, el } from '../utils/dom.js';
import { t } from '../utils/translations.js';

/**
 * Short status messages in a polite live region.
 * @param {string} message
 * @param {{ labelKey: string, run: Function }} [action] optional button, e.g. undo
 */
export function showToast(message, action) {
  const host = $('#toasts');
  while (host.children.length > 2) host.firstChild.remove();
  const node = el('div', { class: 'toast' }, el('span', { text: message }));
  const close = () => {
    node.classList.add('leaving');
    setTimeout(() => node.remove(), 250);
  };
  if (action) node.append(el('button', { type: 'button', class: 'link', text: t(action.labelKey), onclick: () => (action.run(), close()) }));
  host.append(node);
  setTimeout(close, Math.max(3200, message.length * 65) + (action ? 3000 : 0));
}
