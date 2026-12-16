'use client';
import { buildCockpitSummary } from '../engines/cockpit-intelligence';
import { buildPreventivoQuality } from '../engines/preventivo-quality';
import type { RuntimeFeedItem } from '../runtime/feed';
import './sites.css';
export type SafeCockpitProps = {
    sintetico?: boolean;
    cantiereName?: string;
    nomeCantiereVisualizzato?: string;
    subtitle?: string;
    focus?: string;
    feed?: RuntimeFeedItem[];
    vociPreventivoQualita?: {
        priceResolution?: {
            confidence?: number;
        };
    }[];
};
export default function SafeCockpit({ sintetico = false, cantiereName, nomeCantiereVisualizzato, subtitle, focus, feed, vociPreventivoQualita = [] }: SafeCockpitProps) {
    const items = Array.isArray(feed) ? feed : [], summary = buildCockpitSummary({ feedItems: items }), quality = buildPreventivoQuality(vociPreventivoQualita), warnings = items.filter(i => i.severity === 'warning' || i.severity === 'error');
    return <section className="sc-sites sc-cockpit" aria-label={sintetico ? 'Quadro gestionale del fascicolo' : 'ARTECNA Cockpit'}><header><span className="sc-eyebrow">Fascicolo · dati forniti dalla vista operativa</span><h3>{nomeCantiereVisualizzato || cantiereName || 'Cantiere non selezionato'}</h3><p>{subtitle || 'Sottotitolo non disponibile'}</p></header><p className="sc-status">{focus || 'Stato operativo non disponibile'}</p><p>{items.length ? summary.situation : 'Nessun elemento nel feed fornito. Lo stato complessivo del cantiere non è attestato.'}</p><p className="sc-note">Riepilogo del feed disponibile, non audit delle attività né attestazione di assenza di criticità. Le date non vengono ricostruite.</p>{!sintetico && <><div className="sc-cockpit-kpis"><article><span>Elementi nel feed</span><strong>{items.length}</strong></article><article><span>Segnalazioni nel feed</span><strong>{warnings.length}</strong></article><article><span>Qualità metadati preventivo</span><strong>{quality.total > 0 ? quality.label : 'Non disponibile'}</strong><small>{quality.total > 0 ? `${quality.reviewNeeded} voci da verificare` : 'Nessun preventivo analizzato'}</small></article></div><details><summary>Elementi forniti ({items.length})</summary><ul>{items.map((item, i) => <li key={`${item.id}:${i}`}><strong>{item.title}</strong>{item.description && <p>{item.description}</p>}</li>)}</ul></details><p className="sc-note">La fotocamera e le altre operazioni sono nell’area Foto della scheda. Nessun comando operativo viene simulato nel Cockpit.</p></>}</section>;
}
