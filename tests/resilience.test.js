import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchLayer } from '../src/api/gfs.js';
import { motionAllowed } from '../src/app/selectors.js';
import { createStore } from '../src/state/store.js';
import { tellStory } from '../src/utils/story.js';
import { setLanguage } from '../src/utils/translations.js';

vi.mock('../src/api/gfs.js', async (original) => ({ ...(await original()), fetchLayer: vi.fn() }));

/* ---------- switching layers ---------- */
describe('global layer switch', () => {
  let store;
  let actions;
  beforeEach(async () => {
    const { createActions } = await import('../src/app/actions.js');
    store = createStore({ layer: null });
    actions = createActions(store, vi.fn());
  });
  afterEach(() => vi.mocked(fetchLayer).mockReset());

  it('turns on, and off again with the same button', async () => {
    fetchLayer.mockResolvedValue({ layer: 'wind' });
    await actions.setLayer('wind');
    expect(store.get().layer).toMatchObject({ name: 'wind', status: 'ready', field: { layer: 'wind' } });
    await actions.setLayer('wind');
    expect(store.get().layer).toBeNull();
  });

  it('reports a failed download without a field, and the same button retries', async () => {
    fetchLayer.mockRejectedValueOnce(Object.assign(new Error('down'), { code: 'offline' }));
    await actions.setLayer('cloud');
    expect(store.get().layer).toEqual({ name: 'cloud', status: 'error', error: 'offline', field: null });
    fetchLayer.mockResolvedValueOnce({ layer: 'cloud' });
    await actions.setLayer('cloud');
    expect(store.get().layer.status).toBe('ready');
  });

  it('lets the last choice win when answers arrive out of order', async () => {
    const answers = {};
    fetchLayer.mockImplementation((name) => new Promise((resolve) => (answers[name] = () => resolve({ layer: name }))));
    const slow = actions.setLayer('temperature');
    const quick = actions.setLayer('precipitation');
    answers.precipitation();
    answers.temperature();
    await Promise.all([slow, quick]);
    expect(store.get().layer.field.layer).toBe('precipitation');
  });

  it('stays off when it is switched off during the download', async () => {
    let answer;
    fetchLayer.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const pending = actions.setLayer('wind');
    await actions.setLayer(null);
    answer({ layer: 'wind' });
    await pending;
    expect(store.get().layer).toBeNull();
  });
});

describe('GFS download errors', () => {
  afterEach(() => vi.unstubAllGlobals());
  const load = async (fetch, navigator = { onLine: true }) => {
    const { fetchLayer: real } = await vi.importActual('../src/api/gfs.js');
    vi.stubGlobal('fetch', vi.fn(fetch));
    vi.stubGlobal('navigator', navigator);
    return real('wind', { now: Date.UTC(2026, 6, 1, 12) }).catch((e) => e.code);
  };
  it('names the reason, and does not try an older run when the network itself is gone', async () => {
    const down = async () => { throw new TypeError('Failed to fetch'); };
    expect(await load(down)).toBe('network');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await load(down, { onLine: false })).toBe('offline');
    expect(await load(async () => new Response('', { status: 503 }))).toBe('server');
    expect(await load(async () => { throw new DOMException('slow', 'TimeoutError'); })).toBe('timeout');
  });
  it('treats a damaged file as an error instead of drawing it', async () => {
    const idx = ['UGRD', 'VGRD', 'END'].map((n, i) => `${i}:${i * 40}:d=1:${n}:10 m above ground:9 hour fcst:`).join('\n');
    expect(await load(async (url) => (url.endsWith('.idx') ? new Response(idx) : new Response(new Uint8Array(40), { status: 206 })))).toBe('parse');
  });
});

/* ---------- motion ---------- */
describe('reduced motion', () => {
  it('follows the system until the visitor decides', () => {
    expect(motionAllowed({ prefs: { animations: null }, reducedMotion: true })).toBe(false);
    expect(motionAllowed({ prefs: { animations: null }, reducedMotion: false })).toBe(true);
    expect(motionAllowed({ prefs: { animations: true }, reducedMotion: true })).toBe(true);
    expect(motionAllowed({ prefs: { animations: false }, reducedMotion: false })).toBe(false);
  });
});

/* ---------- time zones ---------- */
describe('weather story in another time zone', () => {
  it('speaks in the local hours of the city, not in UTC', () => {
    setLanguage('en');
    const now = Date.UTC(2026, 4, 9, 22); // 07:00 on 10 May in Tokyo
    const midnight = Date.UTC(2026, 4, 10); // hours are stored as wall time
    const hours = Array.from({ length: 48 }, (_, i) => ({ time: midnight + i * 3600000, temp: i === 13 ? 25 : 15, code: 1, cloud: 10, pop: 0, wind: 5 }));
    const prefs = { lang: 'en', tempUnit: 'c', windUnit: 'kmh', hour12: false };
    const text = tellStory({ weather: { offset: 9 * 3600, hours }, city: { name: 'Tokyo' }, label: 'Tokyo', prefs }, now).join(' ');
    expect(text).toContain('this morning');
    expect(text).toContain('13:00');
  });
});

/* ---------- 2D fallback ---------- */
class FakeNode {
  constructor(tag) {
    Object.assign(this, { tag, children: [], attributes: {}, listeners: {}, isConnected: false, dataset: {}, painted: null });
    this.style = { setProperty: (k, v) => (this.style[k] = v) };
    this.classList = { toggle() {}, add() {}, remove() {} };
  }
  setAttribute(k, v) { this.attributes[k] = v; if (k === 'hidden') this.hidden = true; }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  append(...nodes) { nodes.forEach((n) => { this.children.push(n); n.isConnected = true; n.parent = this; }); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  remove() { this.parent.children = this.parent.children.filter((n) => n !== this); this.isConnected = false; }
  get firstChild() { return this.children[0]; }
  get lastChild() { return this.children.at(-1); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 360, height: 180 }; }
  getContext() { return { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (image) => (this.painted = image) }; }
}

describe('2D map fallback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('document', { createElement: (tag) => new FakeNode(tag) });
    vi.stubGlobal('ImageData', class { constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const setup = async () => {
    const { createFlatMap } = await import('../src/globe/flatMap.js');
    const host = new FakeNode('div');
    const onPick = vi.fn();
    const map = createFlatMap(host, { onPick, onSelect: vi.fn() });
    const plane = host.firstChild.firstChild;
    const [, , data, markers] = plane.children;
    return { map, host, onPick, plane, data, markers };
  };

  it('answers to every call the app makes on the 3D scene', async () => {
    const { readFile } = await import('node:fs/promises');
    const { map } = await setup();
    const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
    const used = new Set([...main.matchAll(/\b(?:scene\??|next)\.(\w+)\(/g)].map((m) => m[1]));
    expect(used.size).toBeGreaterThan(8);
    for (const name of used) expect(map[name], name).toBeTypeOf('function');
    map.destroy();
  });

  it('turns clicks into coordinates and coordinates into marker positions', async () => {
    const { map, plane, onPick, markers } = await setup();
    plane.listeners.click({ clientX: 270, clientY: 45 });
    expect(onPick).toHaveBeenCalledWith({ latitude: 45, longitude: 90 });
    map.setMarkers([{ key: 'a', city: { latitude: 45, longitude: 90 }, role: 'dot', label: 'A', aria: 'A' }]);
    expect(markers.children[0].style).toMatchObject({ left: '75%', top: '25%' });
    map.setMarkers([]);
    expect(markers.children).toHaveLength(0);
    map.destroy();
  });

  it('draws a layer with north at the top and hides it again', async () => {
    const { map, data } = await setup();
    map.setLayer({ layer: 'cloud', width: 2, height: 2, lon0: -180, step: 180, data: [Float32Array.from([100, 100, 0, 0])] });
    expect(data.hidden).toBe(false);
    expect([3, 7, 11, 15].map((i) => data.painted.data[i] > 0)).toEqual([true, true, false, false]);
    map.setLayer(null);
    expect(data.hidden).toBe(true);
    map.destroy();
  });
});
