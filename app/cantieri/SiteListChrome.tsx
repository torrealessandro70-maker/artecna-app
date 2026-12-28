'use client';
import { IconaApp } from '../design/IconaApp'
import type { ReactNode } from 'react';
import { LayoutGrid, List, RotateCcw } from 'lucide-react';
import { gruppiHome } from '../engines/economia/classificazioneCantieri';
import { siteGroup } from './presentation';
import { defaults } from './preferences';
import { useSitePreferences } from './useSitePreferences';
import './sites.css';
export default function SiteListChrome({ sites, sort, direction, onSort, onIncludeClosed, children }: {
    sites: readonly unknown[];
    sort: string;
    direction: string;
    onSort: (field: 'nome' | 'preventivo' | 'inizio' | 'fine' | 'concluso') => void;
    onIncludeClosed: (v: boolean) => void;
    children: ReactNode;
}) {
    const { prefs, save, message } = useSitePreferences();
    return <section data-guida-scope="cantieri" className="sc-sites sc-list" data-view={prefs.view} data-group-filter={prefs.group} aria-label="Gestione cantieri"><header className="sc-title"><div><span className="sc-eyebrow">ARTECNA OS · Cantieri</span><h1><IconaApp nome="Building2" /> Gestione cantieri</h1><p>Situazione dei registri caricati, per classificazione canonica.</p></div><div className="sc-view" role="group" aria-label="Visualizzazione cantieri"><button type="button" data-guida="ca-vista-schede" aria-pressed={prefs.view === 'schede'} onClick={() => save({ ...prefs, view: 'schede' })}><LayoutGrid size={16}/>Schede</button><button type="button" data-guida="ca-vista-elenco" aria-pressed={prefs.view === 'elenco'} onClick={() => save({ ...prefs, view: 'elenco' })}><List size={16}/>Elenco compatto</button></div></header>
 <div className="sc-site-kpis">{Object.entries(gruppiHome).map(([id, label]) => <button type="button" data-guida="ca-gruppo" key={id} aria-pressed={prefs.group === id} onClick={() => { save({ ...prefs, group: id as typeof prefs.group }); if (id === 'concluso')
        onIncludeClosed(true); }}><span>{label}</span><strong>{sites.filter(s => siteGroup(s) === id).length}</strong></button>)}</div>
 <div className="sc-filterbar"><label>Stato operativo<select data-guida="ca-stato" aria-label="Stato operativo cantieri" value={prefs.group} onChange={e => { const group = e.target.value as typeof prefs.group; save({ ...prefs, group }); if (group === 'concluso')
        onIncludeClosed(true); }}><option value="tutti">Tutti i gruppi</option>{Object.entries(gruppiHome).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label><label>Ordina cantieri<select data-guida="ca-ordina" aria-label="Ordina cantieri" value={sort} onChange={e => onSort(e.target.value as 'nome' | 'preventivo' | 'inizio' | 'fine' | 'concluso')}><option value="nome">Nome</option><option value="preventivo">Preventivo registrato</option><option value="inizio">Inizio</option><option value="fine">Fine</option><option value="concluso">Concluso</option></select></label><button type="button" data-guida="ca-direzione" onClick={() => onSort(sort as 'nome' | 'preventivo' | 'inizio' | 'fine' | 'concluso')}>Ordine {direction === 'asc' ? 'crescente' : 'decrescente'} <IconaApp nome="ArrowUpDown" /></button><button type="button" data-guida="ca-ripristina" onClick={() => save(defaults())}><RotateCcw size={15}/>Ripristina vista</button></div>
 <p className="sc-note">Conteggi sulle righe disponibili, non attestazione di completezza. Ricerca e opzione conclusi mantengono i criteri originali. Gli importi del registro non sono un nuovo totale contrattuale aggiornato.</p>
 {children}<p className="sc-note" role="status">{message}</p></section>;
}
