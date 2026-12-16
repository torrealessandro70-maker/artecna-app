import { gruppoHome } from '../engines/economia/classificazioneCantieri';
import { attribuzioneCosto } from '../engines/economia/contrattiAggiornati';
export const record = (r: unknown): Record<string, unknown> => r && typeof r === 'object' && !Array.isArray(r) ? r as Record<string, unknown> : {};
export const text = (v: unknown) => typeof v === 'string' || typeof v === 'number' ? String(v) : '';
export function siteGroup(raw: unknown) { const r = record(raw); return gruppoHome({ destinazione_amministrativa: r.destinazione_amministrativa === 'cantiere_lavori' || r.destinazione_amministrativa === 'archivio_acquisti_personali' ? r.destinazione_amministrativa : null, fase_lavori: r.fase_lavori === 'in_corso' || r.fase_lavori === 'in_programma' ? r.fase_lavori : null, lavori_conclusi: typeof r.lavori_conclusi === 'boolean' ? r.lavori_conclusi : null }); }
export function linkedSal(rows: readonly unknown[], site: {
    id: string;
    nome: string;
}) { return rows.map(record).filter(r => !!r.cantiere_id && attribuzioneCosto({ cantiere: text(r.cantiere), cantiere_id: text(r.cantiere_id) }, site, false) === 'inclusa'); }
export function progress(raw: unknown) { if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= 100)
    return raw; if (typeof raw === 'string' && /^\d+(?:[.,]\d+)?$/.test(raw)) {
    const n = Number(raw.replace(',', '.'));
    if (n >= 0 && n <= 100)
        return n;
} return null; }
