/** Minimal observable store: one state object, shallow updates, key-based subscriptions. */
export function createStore(initial) {
  let state = { ...initial };
  const listeners = new Set();
  return {
    get: () => state,
    set(patch) {
      const changed = Object.keys(patch).filter((k) => !Object.is(state[k], patch[k]));
      if (!changed.length) return;
      state = { ...state, ...patch };
      for (const l of [...listeners]) {
        if (l.keys.some((k) => changed.includes(k))) l.fn(state, changed);
      }
    },
    /** Runs `fn` now and whenever one of `keys` changes. */
    watch(keys, fn, { immediate = true } = {}) {
      const entry = { keys, fn };
      listeners.add(entry);
      if (immediate) fn(state, keys);
      return () => listeners.delete(entry);
    }
  };
}
