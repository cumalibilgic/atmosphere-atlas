import { fetchBrief } from '../api/weather.js';
import { isAbort } from '../api/http.js';
import { CITY_POOL } from '../data/cities.js';
import { sameCity, sanitizeCity } from '../utils/city.js';
import { planTour } from '../utils/tour.js';
import { motionAllowed } from './selectors.js';

/** Time at a stop including the flight there, and at a stop whose weather could not be loaded. */
export const STAY_MS = 12000;
export const SKIP_MS = 4500;
const TICK_MS = 250;

/**
 * World tour: visits cities chosen from current weather. All state is in `store.tour`
 * ({ status, stops, index, error }); this module only moves it forward. The visitor always wins:
 * touching the globe, choosing a city or opening another view pauses the journey.
 */
export function createTour(store, actions) {
  let request = null;
  let timer = 0;
  let elapsed = 0;
  let failures = 0;

  const patch = (change) => store.set({ tour: { ...store.get().tour, ...change } });
  const current = () => store.get().tour?.stops?.[store.get().tour.index]?.city;

  function visit(index, change = {}) {
    elapsed = 0;
    patch({ ...change, index });
    // Passing through is not a choice: it stays out of the history and is not reopened next time.
    actions.selectCity(current(), { view: 'explore', passing: true });
  }

  function step() {
    const s = store.get();
    if (s.tour?.status !== 'playing' || document.hidden) return;
    // The stay starts to count when there is something to see.
    if (s.weatherStatus === 'loading') return;
    elapsed += TICK_MS;
    if (elapsed < (s.weatherFailed ? SKIP_MS : STAY_MS)) return;
    failures = s.weatherFailed ? failures + 1 : 0;
    if (failures >= 2) {
      failures = 0;
      return patch({ status: 'paused', error: s.weatherError ?? 'network' });
    }
    if (s.tour.index + 1 < s.tour.stops.length) visit(s.tour.index + 1);
    else patch({ status: 'done' });
  }

  store.watch(['tour'], ({ tour }) => {
    const run = tour?.status === 'playing';
    if (run && !timer) timer = setInterval(step, TICK_MS);
    if (!run && timer) timer = clearInterval(timer) ?? 0;
  });
  store.watch(['city', 'view'], ({ tour, city, view }) => {
    if (tour?.status === 'playing' && (view !== 'explore' || !sameCity(city, current()))) tourActions.pause();
  }, { immediate: false });

  const tourActions = {
    async start() {
      request?.abort();
      const mine = (request = new AbortController());
      actions.closeDiscovery();
      failures = 0;
      store.set({ tour: { status: 'loading', stops: [], index: 0, error: null } });
      try {
        const rows = await fetchBrief(CITY_POOL, { signal: mine.signal });
        if (mine.signal.aborted) return;
        const stops = planTour(CITY_POOL.map((city, i) => ({ city: sanitizeCity(city), now: rows[i]?.current ?? null, offset: rows[i]?.offset ?? 0 })), { from: store.get().city });
        if (stops.length < 2) return patch({ status: 'error', error: 'parse' });
        // With reduced motion nothing moves on by itself; the visitor goes from stop to stop.
        visit(0, { status: motionAllowed(store.get()) ? 'playing' : 'paused', stops, error: null });
      } catch (e) {
        if (!isAbort(e) && !mine.signal.aborted) patch({ status: 'error', error: e.code ?? 'network' });
      }
    },
    pause() {
      if (store.get().tour?.status === 'playing') patch({ status: 'paused' });
    },
    play() {
      const { tour, city, view } = store.get();
      if (tour?.status !== 'paused') return;
      patch({ error: null });
      // After a detour the journey returns to the stop where it was left.
      if (view !== 'explore' || !sameCity(city, current())) visit(tour.index);
      patch({ status: 'playing' });
    },
    go(delta) {
      const { tour } = store.get();
      const index = tour.index + delta;
      if (!tour.stops[index]) return;
      visit(index, { status: tour.status === 'done' ? 'paused' : tour.status, error: null });
    },
    stop() {
      request?.abort();
      store.set({ tour: null });
    }
  };
  return tourActions;
}
