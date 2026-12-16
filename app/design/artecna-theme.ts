const shared = {
 background:'var(--ao-page)',backgroundSoft:'var(--ao-soft)',surface:'var(--ao-surface)',surfaceStrong:'var(--ao-surface)',surfaceSoft:'var(--ao-soft)',text:'var(--ao-text)',muted:'var(--ao-muted)',border:'var(--ao-divider)',primary:'var(--ao-accent)',primaryStrong:'var(--ao-action)',success:'var(--ao-positive)',warning:'var(--ao-warning)',danger:'var(--ao-negative)',info:'var(--ao-info)',purple:'var(--ao-chart-3)',radius:{sm:'var(--ao-radius-small)',md:'var(--ao-radius)',lg:'var(--ao-radius)',pill:999},shadow:{cockpit:'var(--ao-shadow)',glowGreen:'var(--ao-shadow)'}
} as const
export const artecnaTheme={dark:shared,light:shared} as const
export type ArtecnaThemeMode=keyof typeof artecnaTheme
export type ArtecnaTheme=(typeof artecnaTheme)[ArtecnaThemeMode]
