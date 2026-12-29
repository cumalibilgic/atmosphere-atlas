import { fetchPast, validDate } from '../api/archive.js';
import { fetchAirQuality } from '../api/airQuality.js';
import { isAbort } from '../api/http.js';
import { fetchLayer } from '../api/gfs.js';
import { fetchBrief, fetchWeather, lastKnownWeather, WEATHER_TTL } from '../api/weather.js';
import { CITY_POOL } from '../data/cities.js';
import { DEFAULT_PREFS, MAX_FAVORITES, MAX_HISTORY, writeJson } from '../state/storage.js';
import { sameCity, sanitizeCity } from '../utils/city.js';
import { describeWeather, isWet } from '../utils/weatherCodes.js';

export const MAX_COMPARE = 3;
export const CATEGORIES = {
  cold: { test: (c) => c.temp !== null && c.temp < 5, rank: (c) => c.temp },
  warm: { test: (c) => c.temp !== null && c.temp > 25, rank: (c) => -c.temp },
  rainy: { test: (c) => c.precip > 0 || isWet(c.code) || describeWeather(c.code).kind === 'snow', rank: (c) => -(c.precip ?? 0) },
  windy: { test: (c) => c.wind !== null && c.wind > 25, rank: (c) => -c.wind },
  night: { test: (c) => c.isDay === false, rank: () => 0 },
  surprise: { test: () => true, rank: () => 0 }
};

/** All state changes that involve data or persistence go through here. */
export function createActions(store, notify) {
  let cityRequest = null;
  let discoverRequest = null;
  let layerRequest = null;
  let pastRequest = null;
  let storageWarned = false;
  let lastAttempt = 0;

  const persist = (key, value) => {
    if (!writeJson(key, value) && !storageWarned) {
      storageWarned = true;
      if (key === 'favorites') notify('fav.noStorage');
    }
  };

  /** Prefer the pool entry for a known id: it carries both the Turkish and the English name. */
  const canonical = (city) => CITY_POOL.find((c) => String(c.id) === String(city.id)) ?? city;

  async function load(city, { force = false, announce = false } = {}) {
    cityRequest?.abort();
    const request = (cityRequest = new AbortController());
    const { signal } = request;
    lastAttempt = Date.now();
    const had = store.get().weather;
    store.set({ weatherStatus: had ? 'refreshing' : 'loading', weatherError: null, weatherFailed: false });

    fetchAirQuality(city, { signal, force })
      .then((air) => !signal.aborted && store.set({ air, airStatus: air ? 'ready' : 'empty' }))
      .catch((e) => !isAbort(e) && !signal.aborted && store.set({ airStatus: store.get().air ? 'ready' : 'error' }));

    try {
      const weather = await fetchWeather(city, { signal, force });
      if (signal.aborted) return;
      store.set({ weather, weatherStatus: 'ready' });
      if (announce) notify('toast.refreshed');
    } catch (e) {
      if (isAbort(e) || signal.aborted) return;
      const fallback = lastKnownWeather(city);
      store.set({ weather: fallback, weatherStatus: fallback ? 'stale' : 'error', weatherError: e.code ?? 'network', weatherFailed: !fallback });
    }
  }

  const actions = {
    /** `passing` marks stops of the world tour, which are not the visitor's own choices. */
    selectCity(raw, { view, passing = false } = {}) {
      const city = sanitizeCity(canonical(raw));
      if (!city) return;
      const patch = { city, view: view ?? (['compare', 'past'].includes(store.get().view) ? store.get().view : 'explore') };
      if (sameCity(city, store.get().city) && store.get().weather) {
        // Same place again: only bring it back into view.
        store.set({ ...patch, city: { ...city }, previewTime: null, selectedDay: null });
        return;
      }
      store.set({ ...patch, weather: null, air: null, airStatus: 'loading', weatherStatus: 'loading', previewTime: null, selectedDay: null });
      if (city.kind !== 'me' && !passing) {
        persist('last-city', city);
        actions.remember(city);
      }
      return load(city);
    },
    /** Newest first, each place once. The browser location never gets here. */
    remember(city) {
      const history = [city, ...store.get().history.filter((c) => !sameCity(c, city))].slice(0, MAX_HISTORY);
      store.set({ history });
      persist('history', history);
    },
    clearHistory() {
      store.set({ history: [] });
      persist('history', []);
      notify('history.cleared');
    },

    /**
     * Shows one global field on the globe; the same name again, or null, turns it off.
     * Wind also takes a `level`; naming one always shows it instead of switching off.
     */
    async setLayer(name, { level } = {}) {
      layerRequest?.abort();
      const { layer } = store.get();
      if (!name || (layer?.name === name && !level && layer.status !== 'error')) return store.set({ layer: null });
      const request = (layerRequest = new AbortController());
      const shown = { name, ...(name === 'wind' && { level: level ?? 'surface' }) };
      store.set({ layer: { ...shown, status: 'loading', field: layer?.field ?? null } });
      try {
        const field = await fetchLayer(name, { signal: request.signal, level: shown.level });
        if (!request.signal.aborted) store.set({ layer: { ...shown, status: 'ready', field } });
      } catch (e) {
        if (!isAbort(e) && !request.signal.aborted) store.set({ layer: { ...shown, status: 'error', error: e.code ?? 'network', field: null } });
      }
    },
    setPastDate(date) {
      if (validDate(date)) store.set({ pastDate: date });
    },
    /** Time Machine: the chosen date and the same days of the newest year, for the selected city. */
    async loadPast() {
      pastRequest?.abort();
      const { city, pastDate } = store.get();
      if (!city) return;
      const request = (pastRequest = new AbortController());
      store.set({ past: { status: 'loading' } });
      try {
        const data = await fetchPast(city, pastDate, { signal: request.signal });
        if (!request.signal.aborted) store.set({ past: { status: 'ready', data } });
      } catch (e) {
        if (!isAbort(e) && !request.signal.aborted) store.set({ past: { status: 'error', error: e.code ?? 'network' } });
      }
    },
    refresh: ({ silent = false } = {}) => load(store.get().city, { force: true, announce: !silent }),
    refreshIfOld() {
      const { weather, weatherStatus } = store.get();
      if (document.hidden || ['loading', 'refreshing'].includes(weatherStatus)) return;
      // After a failure wait two minutes before the next automatic try.
      if (Date.now() - lastAttempt < 120000) return;
      if (!weather || Date.now() - weather.fetchedAt > WEATHER_TTL + 120000) return actions.refresh({ silent: true });
    },
    setView: (view) => store.set({ view }),
    preview: (time) => store.set({ previewTime: time }),
    selectDay: (key) => store.set({ selectedDay: key, previewTime: null }),
    backToNow: () => store.set({ previewTime: null, selectedDay: null }),

    setPrefs(patch) {
      const prefs = { ...store.get().prefs, ...patch };
      store.set({ prefs });
      persist('prefs', prefs);
    },

    toggleFavorite(raw) {
      const city = sanitizeCity(canonical(raw));
      const { favorites } = store.get();
      if (city.kind === 'me') return notify('fav.meDenied');
      if (favorites.some((f) => sameCity(f, city))) return actions.removeFavorite(city);
      if (favorites.length >= MAX_FAVORITES) return notify('fav.limit', { n: MAX_FAVORITES });
      const next = [...favorites, { ...city, timezone: city.timezone || store.get().weather?.timezone || '' }];
      store.set({ favorites: next });
      persist('favorites', next);
      notify('fav.added', { city });
    },
    removeFavorite(city) {
      const before = store.get().favorites;
      const next = before.filter((f) => !sameCity(f, city));
      store.set({ favorites: next });
      persist('favorites', next);
      notify('fav.removed', { city }, {
        labelKey: 'fav.undo',
        run() {
          store.set({ favorites: before });
          persist('favorites', before);
          if (store.get().view === 'favorites') actions.loadFavorites();
        }
      });
    },
    async loadFavorites() {
      const { favorites } = store.get();
      if (!favorites.length) return;
      store.set({ favoriteStatus: 'loading' });
      try {
        const rows = await fetchBrief(favorites);
        store.set({ favoriteStatus: 'ready', favoriteData: Object.fromEntries(favorites.map((f, i) => [f.id, rows[i]])) });
      } catch (e) {
        store.set({ favoriteStatus: 'error', favoriteError: e.code });
      }
    },

    setCompare(cities) {
      const list = cities.map((c) => sanitizeCity(canonical(c))).filter(Boolean).slice(0, MAX_COMPARE);
      store.set({ compare: list });
      persist('compare', list.filter((c) => c.kind !== 'me'));
      return actions.loadCompare();
    },
    addCompare(raw) {
      const city = sanitizeCity(canonical(raw));
      const { compare } = store.get();
      if (!city) return;
      if (compare.some((c) => sameCity(c, city))) return notify('compare.duplicate', { city });
      if (compare.length >= MAX_COMPARE) return notify('compare.full');
      if (store.get().view !== 'compare') notify('compare.added', { city }, { labelKey: 'nav.compare', run: () => actions.setView('compare') });
      return actions.setCompare([...compare, city]);
    },
    removeCompare: (city) => actions.setCompare(store.get().compare.filter((c) => !sameCity(c, city))),
    /** At most three cities, and both API modules cache, so this never fans out. */
    loadCompare() {
      const put = (id, patch) => {
        const all = store.get().compareData;
        store.set({ compareData: { ...all, [id]: { ...all[id], ...patch } } });
      };
      return Promise.all(
        store.get().compare.map(async (city) => {
          put(city.id, { status: 'loading' });
          const [weather, air] = await Promise.allSettled([fetchWeather(city), fetchAirQuality(city)]);
          put(city.id, {
            status: weather.status === 'fulfilled' ? 'ready' : 'error',
            weather: weather.value ?? null,
            air: air.value ?? null
          });
        })
      );
    },

    /** Finds a matching city among the sample pool with one batched request (cached 10 min). */
    async discover(category) {
      discoverRequest?.abort();
      store.set({ tour: null }); // one guide at a time
      const request = (discoverRequest = new AbortController());
      const previous = store.get().discovery;
      store.set({ discovery: { status: 'loading', category } });
      try {
        const rows = await fetchBrief(CITY_POOL, { signal: request.signal });
        if (request.signal.aborted) return;
        const { test, rank } = CATEGORIES[category];
        const matches = CITY_POOL.map((city, i) => ({ city, now: rows[i]?.current, data: rows[i] })).filter((m) => m.now && test(m.now));
        const total = CITY_POOL.length;
        if (!matches.length) return store.set({ discovery: { status: 'empty', category, total } });
        matches.sort((a, b) => rank(a.now) - rank(b.now));
        const shown = String(previous?.city?.id ?? store.get().city?.id);
        const fresh = matches.filter((m) => String(m.city.id) !== shown);
        const candidates = fresh.length ? fresh : matches;
        // Ranked categories draw from the strongest few, so results stay relevant but varied.
        const reach = ['surprise', 'night'].includes(category) ? candidates.length : Math.min(4, candidates.length);
        const pick = candidates[Math.floor(Math.random() * reach)];
        store.set({ discovery: { status: 'ready', category, total, matches: matches.length, city: pick.city, now: pick.now, offset: pick.data.offset } });
        actions.selectCity(pick.city, { view: 'explore' });
      } catch (e) {
        if (!isAbort(e)) store.set({ discovery: { status: 'error', category, error: e.code ?? 'network' } });
      }
    },
    closeDiscovery() {
      discoverRequest?.abort();
      store.set({ discovery: null });
    },

    locate() {
      if (!('geolocation' in navigator)) return notify('geo.unsupported');
      store.set({ locating: true });
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          store.set({ locating: false });
          actions.selectCity({ id: 'me', kind: 'me', name: '', latitude: coords.latitude, longitude: coords.longitude }, { view: 'explore' });
        },
        (error) => {
          store.set({ locating: false });
          notify(error.code === 1 ? 'geo.denied' : 'geo.unavailable');
        },
        { timeout: 12000, maximumAge: 300000 }
      );
    },

    clearStored() {
      ['prefs', 'favorites', 'compare', 'history', 'last-city', 'last-weather', 'motion-note'].forEach((k) => {
        try {
          localStorage.removeItem(`atmosphere-atlas:${k}`);
        } catch {
          /* storage is blocked, nothing to clear */
        }
      });
      store.set({ favorites: [], history: [], favoriteData: {}, compare: [], compareData: {}, prefs: { ...DEFAULT_PREFS, lang: store.get().prefs.lang } });
      notify('about.cleared');
    }
  };
  return actions;
}
