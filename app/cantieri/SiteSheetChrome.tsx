'use client';
import type { ReactNode } from 'react';
import { ChartNoAxesCombined, FileText, Wallet, Users, Package, Camera, CalendarDays, ShieldCheck } from 'lucide-react';
import { centesimi } from '../engines/contabilita-ditta/riepilogo';
import { euro } from '../design-system/contratti';
import { gruppiHome } from '../engines/economia/classificazioneCantieri';
import SiteDisclosure from './SiteDisclosure';
import { linkedSal, progress, record, text, siteGroup } from './presentation';
import { useSitePreferences } from './useSitePreferences';
import './sites.css';
export type SitePage = 'panoramica' | 'lavori' | 'documenti' | 'economia' | 'varianti' | 'fascicolo' | 'timeline';
export type WorkPage = 'rapportini' | 'foto' | 'presenze' | 'materiali' | 'attrezzature';
export default function SiteSheetChrome({ children }: {
    children: ReactNode;
}) { const { message } = useSitePreferences(); return <section className="sc-sites sc-sheet" aria-label="Scheda cantiere ARTECNA OS">{children}<p className="sc-note" role="status">{message}</p></section>; }
export function SiteStatus({ site }: {
    site: unknown;
}) { if (!site)
    return <span className="sc-status">Classificazione non disponibile</span>; const group = siteGroup(site); return <span className={'sc-status sc-status-' + group}>{gruppiHome[group]}</span>; }
export function SiteAreas({ onPage, onWork }: {
    onPage: (page: SitePage) => void;
    onWork: (page: WorkPage) => void;
}) { return <SiteDisclosure id="areas" title="Aree e percorsi operativi"><nav className="sc-areas" aria-label="Aree operative cantiere"><button type="button" data-guida="ca-economia" onClick={() => onPage('economia')}><ChartNoAxesCombined size={18}/>Situazione economica</button><button type="button" data-guida="ca-documenti" onClick={() => onPage('documenti')}><FileText size={18}/>Contratto e preventivi</button><button type="button" data-guida="ca-area-rapportini" onClick={() => onPage('economia')} title="Lavori in economia nella sottosezione Rapportini dell’area Economia"><Wallet size={18}/>Lavori in economia · area Economia</button><button type="button" data-guida="ca-rapportini" onClick={() => onWork('rapportini')}><Users size={18}/>Personale e rapportini</button><button type="button" data-guida="ca-materiali" onClick={() => onWork('materiali')}><Package size={18}/>Materiali · attrezzature in Lavori</button><button type="button" data-guida="ca-documenti" onClick={() => onPage('documenti')}><ShieldCheck size={18}/>Documentazione disponibile</button><button type="button" data-guida="ca-foto" onClick={() => onWork('foto')}><Camera size={18}/>Fotografie · sopralluoghi nel Quaderno</button><button type="button" data-guida="ca-timeline" onClick={() => onPage('timeline')}><CalendarDays size={18}/>Cronologia e attività</button></nav><p className="sc-note">Sicurezza e cronoprogramma: nessun modulo mancante viene simulato. Sono disponibili gli archivi documentali e la Timeline esistenti. I sopralluoghi sono raggiungibili anche dal Quaderno.</p></SiteDisclosure>; }
export function SiteProgress({ site, rows }: {
    site: unknown;
    rows: readonly unknown[];
}) { const c = record(site), id = text(c.id), nome = text(c.nome), sal = id ? linkedSal(rows, { id, nome }) : []; return <SiteDisclosure id="sal" title="Avanzamento SAL registrato"><p className="sc-note">Percentuali e importi delle singole righe con collegamento ID verificabile, senza ricalcolo né percentuale globale. Non applica il periodo finanziario; righe legacy prive di ID non vengono attribuite automaticamente.</p><div className="sc-scroll" tabIndex={0} role="region" aria-label="SAL registrati del cantiere"><table><thead><tr><th>SAL</th><th>Avanzamento registrato</th><th>Previsto</th><th>Maturato registrato</th></tr></thead><tbody>{sal.map((r, i) => { const value = progress(r.percentuale); return <tr key={text(r.id) || i}><th scope="row">{text(r.id) || 'Identità non disponibile'}</th><td>{value === null ? <span>Non determinabile · {text(r.percentuale) || 'valore assente'}</span> : <><progress max={100} value={value} aria-label={'Avanzamento SAL ' + text(r.id)}/><span>{value.toLocaleString('it-IT')}%</span></>}</td><td>{euro(centesimi(r.importo_previsto))}</td><td>{euro(centesimi(r.importo_maturato))}</td></tr>; })}</tbody></table></div>{sal.length === 0 && <p>Nessuna riga SAL con ID disponibile in questa lettura; completezza non attestata.</p>}</SiteDisclosure>; }
