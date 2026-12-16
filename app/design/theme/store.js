// Serialized into the head and reused by React. No asynchronous preference effect.
function createThemeStore(win, E) {
  let storage; try { storage = win.localStorage; } catch {}
  function freeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze); Object.freeze(value);
    }
    return value;
  }
  const loaded = E.read(storage), media = win.matchMedia('(prefers-color-scheme: dark)');
  let snapshot = freeze({ prefs: loaded.prefs, ready: true, message: loaded.reason });
  const server = freeze({ prefs: E.DEFAULT(), ready: false, message: '' }), listeners = new Set();
  const apply = () => E.apply(win.document, E.resolve(snapshot.prefs, media.matches));
  function set(prefs, message) {
    snapshot = freeze({ prefs: E.normalize(prefs).prefs, ready: true, message });
    apply(); listeners.forEach(f => f());
  }
  apply();
  const store = {
    getSnapshot: () => snapshot, getServerSnapshot: () => server,
    subscribe: f => { listeners.add(f); return () => listeners.delete(f); },
    commit: prefs => {
      const saved = E.save(storage, prefs);
      set(saved.prefs, saved.ok ? 'Preferenze salvate automaticamente in questo browser.' : saved.reason);
      return saved;
    },
  };
  media.addEventListener('change', apply);
  win.addEventListener('storage', event => {
    if (event.key === E.KEY || event.key === null) {
      const result = E.read(storage); set(result.prefs, result.reason);
    }
  });
  win.__aoPrepaint = { mode: E.resolve(snapshot.prefs, media.matches).mode, at: win.performance.now() };
  return store;
}
module.exports = { createThemeStore };
