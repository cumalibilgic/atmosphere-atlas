/**
 * Small DOM helpers. API and user text always goes through textContent or attributes,
 * never through innerHTML.
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

const NS = 'http://www.w3.org/2000/svg';
export function svgEl(tag, attrs = {}, ...children) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** Replaces children but keeps keyboard focus on the control at the same position. */
export function replaceKeepingFocus(root, ...children) {
  const controls = () => $$('button, a, input', root);
  const index = root.contains(document.activeElement) ? controls().indexOf(document.activeElement) : -1;
  root.replaceChildren(...children);
  if (index >= 0) controls()[index]?.focus({ preventScroll: true });
}

/** Writes text only when it changed, so unchanged nodes never trigger layout or live regions. */
export function setText(node, value) {
  if (node && node.textContent !== value) node.textContent = value;
}
