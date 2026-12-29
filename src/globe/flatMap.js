import { paintLayer } from './layerStyles.js';
import { createMarkerElement, updateMarkerElement } from './markers.js';
import { el } from '../utils/dom.js';
import { subsolarPoint } from '../utils/solar.js';
import { t } from '../utils/translations.js';

/**
 * 2D stand-in for browsers without WebGL. Exposes the same methods as globeScene.js, so the rest
 * of the app does not need to know which one is running.
 */
export function createFlatMap(host, { onPick, onSelect }) {
  const shade = el('canvas', { class: 'flat-shade', width: 360, height: 180, 'aria-hidden': 'true' });
  const layer = el('div', { class: 'flat-markers' });
  const data = el('canvas', { class: 'flat-data', 'aria-hidden': 'true', hidden: true });
  const image = el('img', { src: `${import.meta.env.BASE_URL}textures/earth-day-2k.webp`, alt: '', draggable: 'false' });
  const plane = el('div', { class: 'flat-plane' }, image, shade, data, layer);
  const note = el('p', { class: 'flat-note', 'data-i18n': 'globe.fallback', text: t('globe.fallback') });
  host.replaceChildren(el('div', { class: 'flat-map' }, plane, note));

  plane.addEventListener('click', (e) => {
    const r = plane.getBoundingClientRect();
    onPick({
      latitude: Math.max(-90, Math.min(90, 90 - ((e.clientY - r.top) / r.height) * 180)),
      longitude: Math.max(-180, Math.min(180, ((e.clientX - r.left) / r.width) * 360 - 180))
    });
  });

  let mode = 'live';
  function drawNight() {
    const ctx = shade.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(360, 180);
    const sun = subsolarPoint();
    const rad = Math.PI / 180;
    for (let y = 0; y < 180; y++) {
      const lat = (89.5 - y) * rad;
      for (let x = 0; x < 360; x++) {
        const s = Math.sin(lat) * Math.sin(sun.latitude * rad) + Math.cos(lat) * Math.cos(sun.latitude * rad) * Math.cos((x - 179.5 - sun.longitude) * rad);
        const night = mode === 'day' ? 0 : mode === 'night' ? 1 : Math.max(0, Math.min(1, (0.1 - s) / 0.25));
        img.data.set([4, 9, 24, night * 185], (y * 360 + x) * 4);
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  drawNight();
  const timer = setInterval(drawNight, 60000);

  let zoom = 1;
  let focus = { latitude: 20, longitude: 0 };
  const place = () => {
    const limit = (50 * (zoom - 1)) / zoom;
    const x = Math.max(-limit, Math.min(limit, -(focus.longitude / 360) * 100));
    const y = Math.max(-limit, Math.min(limit, (focus.latitude / 180) * 100));
    plane.style.transform = `scale(${zoom}) translate(${x}%, ${y}%)`;
    plane.style.setProperty('--inv', 1 / zoom);
  };

  let nodes = new Map();
  return {
    kind: '2d',
    resize() {},
    reveal() {},
    flyTo(city) {
      focus = city;
      place();
    },
    zoomBy(factor) {
      zoom = Math.max(1, Math.min(5, zoom / factor));
      place();
    },
    reset(city) {
      zoom = 1;
      focus = city;
      place();
    },
    setMarkers(markers) {
      const next = new Map();
      for (const m of markers) {
        const node = nodes.get(m.key) ?? createMarkerElement(m, onSelect);
        updateMarkerElement(node, m);
        node.style.left = `${((m.city.longitude + 180) / 360) * 100}%`;
        node.style.top = `${((90 - m.city.latitude) / 180) * 100}%`;
        if (!node.isConnected) layer.append(node);
        next.set(m.key, node);
      }
      for (const [key, node] of nodes) if (!next.has(key)) node.remove();
      nodes = next;
    },
    setArcs() {},
    setRotate() {},
    setMotion() {},
    setAccent() {},
    setLight(next) {
      mode = next;
      drawNight();
    },
    setClouds() {},
    setLayer(field) {
      data.hidden = !field;
      if (!field) return;
      const { width, height } = field;
      const rows = paintLayer(field); // south to north, as WebGL wants it
      const image = new ImageData(width, height);
      for (let y = 0; y < height; y++) image.data.set(rows.subarray(y * width * 4, (y + 1) * width * 4), (height - 1 - y) * width * 4);
      data.width = width;
      data.height = height;
      data.getContext('2d')?.putImageData(image, 0, 0);
    },
    setPageScrolls() {},
    destroy() {
      clearInterval(timer);
      host.replaceChildren();
    }
  };
}
