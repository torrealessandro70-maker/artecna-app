import * as engine from './engine';
import { createThemeStore } from './store';

// Only trusted code is serialized. Preferences are read by the browser, never embedded.
export default function ThemeBootstrap() {
  const defaults = engine.resolve(engine.DEFAULT());
  const css = ':root{' + Object.entries(defaults.tokens).map(([k,v])=>`${k}:${v}`).join(';') + ';color-scheme:light}';
  const script = `window.ArtecnaThemeStore=(${createThemeStore.toString()})(window,(${engine.createThemeEngine.toString()})(globalThis));`;
  return <><style id="ao-theme-runtime">{css}</style><script id="ao-theme-bootstrap" dangerouslySetInnerHTML={{__html:script}} /></>;
}
