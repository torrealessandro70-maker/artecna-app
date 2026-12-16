import type { Preferences, Saved } from './engine';
export interface Snapshot { prefs: Preferences; ready: boolean; message: string }
export interface ThemeStore { getSnapshot(): Snapshot; getServerSnapshot(): Snapshot; subscribe(f:()=>void): ()=>void; commit(prefs:Preferences): Saved }
export function createThemeStore(win: Window, engine: typeof import('./engine')): ThemeStore;
declare global { interface Window { ArtecnaThemeStore?: ThemeStore; __aoPrepaint?: {mode:string;at:number} } }
