export const SITE_KEY = 'artecna.cantieri.v1';
export const GROUP_IDS = ['tutti', 'in_programma', 'in_corso', 'concluso', 'archivio', 'da_classificare', 'da_precisare'] as const;
export const DISCLOSURES = ['quick', 'source', 'sal', 'areas'] as const;
export type SitePreferences = {
    version: 1;
    view: 'schede' | 'elenco';
    group: typeof GROUP_IDS[number];
    open: Record<typeof DISCLOSURES[number], boolean>;
};
export const defaults = (): SitePreferences => ({ version: 1, view: 'schede', group: 'tutti', open: { quick: false, source: false, sal: false, areas: false } });
export function decode(raw: string | null): SitePreferences { try {
    if (raw === null || raw.length > 4096)
        return defaults();
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object' || Array.isArray(p) || p.version !== 1)
        return defaults();
    const d = defaults();
    return { version: 1, view: ['schede', 'elenco'].includes(p.view) ? p.view : d.view, group: GROUP_IDS.includes(p.group) ? p.group : d.group, open: Object.fromEntries(DISCLOSURES.map(id => [id, typeof p.open?.[id] === 'boolean' ? p.open[id] : d.open[id]])) as SitePreferences['open'] };
}
catch {
    return defaults();
} }
