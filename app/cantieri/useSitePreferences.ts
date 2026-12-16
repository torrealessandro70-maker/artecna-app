'use client';
import { useSyncExternalStore } from 'react';
import { SITE_KEY, defaults, decode, type SitePreferences } from './preferences';
const frozen = (p: SitePreferences) => { Object.freeze(p.open); return Object.freeze(p); };
const server = Object.freeze({ prefs: frozen(defaults()), ready: false, message: '' });
function makeStore() {
    let storage: Storage | undefined;
    try {
        storage = window.localStorage;
    }
    catch { }
    const read = () => { try {
        return decode(storage?.getItem(SITE_KEY) ?? null);
    }
    catch {
        return defaults();
    } };
    let value = { prefs: frozen(read()), ready: true, message: '' };
    const listeners = new Set<() => void>();
    const publish = (prefs: SitePreferences, message: string) => { value = { prefs: frozen(prefs), ready: true, message }; listeners.forEach(f => f()); };
    window.addEventListener('storage', e => { if (e.key === SITE_KEY || e.key === null)
        publish(read(), 'Preferenze Cantieri aggiornate in questo browser.'); });
    return { getSnapshot: () => value, subscribe: (f: () => void) => { listeners.add(f); return () => listeners.delete(f); }, save: (prefs: SitePreferences) => { const p = decode(JSON.stringify(prefs)); let message = 'Preferenze Cantieri salvate localmente.'; try {
            if (!storage)
                throw Error();
            storage.setItem(SITE_KEY, JSON.stringify(p));
        }
        catch {
            message = 'Salvataggio locale non disponibile: preferenze valide solo in questa sessione.';
        } publish(p, message); } };
}
let client: ReturnType<typeof makeStore> | undefined;
const fallback = { getSnapshot: () => server, subscribe: () => () => { }, save: (p: SitePreferences) => { void p; } };
export function useSitePreferences() { const store = typeof window === 'undefined' ? fallback : client ??= makeStore(); return { ...useSyncExternalStore(store.subscribe, store.getSnapshot, () => server), save: store.save }; }
