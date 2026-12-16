export interface PersonalTheme { id: string; name: string; baseId: string; primary: string; secondary: string; menu: string }
export interface Preferences { version: 1; selectedId: string; appearance: { mode: 'light'|'dark'|'auto'; fontSize: number; density: 'compact'|'comfortable'|'airy'; radius: number }; custom: PersonalTheme[] }
export interface ThemeResult { tokens: Record<string,string>; mode: 'light'|'dark'; theme: PersonalTheme; adjusted: boolean }
export interface Loaded { prefs: Preferences; repaired: boolean; unavailable?: boolean; reason: string }
export interface Saved { ok: boolean; prefs: Preferences; reason?: string }
export const KEY: string;
export const MAX_BYTES: number;
export const MAX_THEMES: number;
export const PRESETS: readonly PersonalTheme[];
export function DEFAULT(): Preferences;
export function normalize(raw: unknown): Loaded;
export function decode(raw: unknown): Loaded;
export function read(storage?: Pick<Storage,'getItem'>): Loaded;
export function save(storage: Pick<Storage,'setItem'>|undefined, prefs: Preferences): Saved;
export function active(prefs: Preferences): PersonalTheme;
export function putTheme(prefs: Preferences, draft: Omit<PersonalTheme,'id'>, options?: {create?: boolean}): Preferences;
export function removeTheme(prefs: Preferences, id: string): Preferences;
export function reset(prefs: Preferences): Preferences;
export function contrast(a: string, b: string): number;
export function resolve(prefs: Preferences, darkSystem?: boolean, override?: PersonalTheme): ThemeResult;
export function apply(doc: Document, result: ThemeResult): void;
export function createThemeEngine(root: typeof globalThis): typeof import('./engine');

export const DEFAULT_THEME_ID: string;
export const ARTECNA_PALETTE: Readonly<Record<'primary'|'navigation'|'emphasis'|'page'|'text'|'surface',string>>;
