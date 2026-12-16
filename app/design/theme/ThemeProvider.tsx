'use client';
import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import * as engine from './engine';
import { createThemeStore, type ThemeStore, type Snapshot } from './store';

const server: Snapshot = { prefs: engine.DEFAULT(), ready: false, message: '' };
const fallback: ThemeStore = { getSnapshot:()=>server, getServerSnapshot:()=>server, subscribe:()=>()=>{}, commit:prefs=>({ok:false,prefs,reason:'Tema non ancora disponibile.'}) };
const Context = createContext<ThemeStore>(fallback);
function getStore() {
  if (typeof window === 'undefined') return fallback;
  return window.ArtecnaThemeStore ??= createThemeStore(window, engine);
}
export function ThemeProvider({children}:{children:ReactNode}) {
  return <Context.Provider value={getStore()}>{children}</Context.Provider>;
}
export function useArtecnaTheme() {
  const store = useContext(Context);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  return {...snapshot, commit: store.commit};
}
