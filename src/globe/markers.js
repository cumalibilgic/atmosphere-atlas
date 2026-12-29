import { el } from '../utils/dom.js';

/** Real <button> elements are used as markers so they work with a keyboard and a screen reader. */
export function createMarkerElement(marker, onSelect) {
  const node = el('button', { type: 'button', class: 'marker' }, el('span', { class: 'marker-dot' }), el('span', { class: 'marker-label' }, el('b'), el('small')));
  node.addEventListener('click', (e) => {
    e.stopPropagation();
    onSelect(node.marker.city);
  });
  updateMarkerElement(node, marker);
  return node;
}

export function updateMarkerElement(node, marker) {
  node.marker = marker;
  node.dataset.role = marker.role;
  node.style.setProperty('--marker', marker.color ?? 'var(--accent)');
  node.lastChild.firstChild.textContent = marker.label;
  node.lastChild.lastChild.textContent = marker.note ?? '';
  node.setAttribute('aria-label', marker.aria ?? marker.label);
}
