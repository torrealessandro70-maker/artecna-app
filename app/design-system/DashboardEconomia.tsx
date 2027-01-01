'use client'
import DateLabel from '../design/final/DateLabel';
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, CircleHelp, ChartColumn, CalendarDays, List, Wallet, ShieldCheck, Users, ReceiptText, Landmark, CalendarClock } from 'lucide-react'
import VistaOperativa from '../components/VistaOperativa'
import { contabilitaGenerale, type ExtraM1 } from '../engines/contabilita-ditta/contabilitaGenerale'
import { periodoPreset, type Fonti, type Periodo } from '../engines/contabilita-ditta/riepilogo'
import type { LetturaContiIncassi } from '../engines/contabilita-ditta/contiDaVerificare'
import { incassiDashboard, serieIncassi } from './incassiDashboard'
import { euro, idSerie, seleziona, chiaveMovimento, type Modello, type Metrica } from './contratti'
import { useEsclusioni } from './useEsclusioni'
import RisultatoImpresaPanel from './RisultatoImpresaPanel'
import { StatoAggiornamento } from './AggiornamentoEconomia'
import { useGestione } from './useGestione'
import type { LetturaGestione } from './totaliGestionali'
import { saldoCassa } from './saldoCassa'
import SaldoImpresa from './SaldoImpresa'
import DettaglioKpi from './DettaglioKpi'
import OriginaleDocumento from './OriginaleDocumento'
import OriginaliSpesa, { type ClientOriginali } from './OriginaliSpesa'
import { preparaArchivioIva, costruisciProspettoIva } from '../engines/contabilita-ditta/prospettoIva'
import { DettagliIva } from '../components/ProspettoIvaPanel'
import { indicatoriDirezionali } from './indicatoriDirezionali'
import FontiFornitori from './FontiFornitori'
import TitoloSezione from './TitoloSezione'
import GraficoMovimenti from './GraficoMovimenti'
import './fondamenti.css'

export const SezioneAutomezzi = createContext<ReactNode>(null)

export const serieEconomia: readonly Metrica[] = [
 { id:'fatturato',categoria:'Fatture clienti',titolo:'Documenti emessi',natura:'Documentato',nota:'Data documento; lordo, non incasso.' },
 { id:'acquisti',categoria:'Acquisti documentati',titolo:'Acquisti documentati',natura:'Documentato',nota:'Data documento; non costo netto né pagamento.' },
 { id:'incassi',categoria:'Incassi verificati datati',titolo:'Incassi verificati datati',natura:'Riconciliato',nota:'Solo movimenti con data effettiva verificata.' },
 { id:'operai',categoria:'Pagamenti operai datati',titolo:'Pagamenti operai datati',natura:'Pagato',nota:'Pagamenti registrati, separati dal maturato.' },
 { id:'maturato',categoria:'Maturato operai storico',titolo:'Maturato strutturato',natura:'Gestionale',nota:'Costo orario storico e arrotondamento canonico per rapportino; bozze provvisorie.' },
 { id:'previsioni',categoria:'Scadenze previste',titolo:'Scadenze previste',natura:'Previsto',nota:'Previsioni aperte, non pagamenti effettuati.' },
 { id:'usciteSpese',categoria:'Spese autonome: uscite documentate datate',titolo:'Uscite spese documentate',natura:'Pagato',nota:'Quota documentata alla data del versamento, non verifica bancaria indipendente.' },
]
// La Home mantiene il suo menu. Solo qui si può scegliere ogni quota del pagamento.
const metricheIncassi: Metrica[] = serieIncassi.map(voce => ({
  ...voce, id: 'incassi', categoria: 'Incassi verificati datati', natura: 'Incassato',
}))
const gestionali: Metrica[] = [
  { ...serieEconomia[2], quotaGestione:'totale', titolo:'Totale incassi', nota:'Fatture incassate per data del documento più i soli acconti aggiuntivi della Home.' },
  { ...serieEconomia[0], quotaGestione:'documenti', nota:'Tutti i documenti emessi, comprese le eventuali fatture ancora da incassare.' },
  { ...serieEconomia[2], quotaGestione:'fatture', titolo:'Incassato con fattura', nota:'Ogni fattura saldata conta per intero. Le fatture parziali contano solo per la quota incassata.' },
  { ...serieEconomia[2], quotaGestione:'extra', titolo:'Altri incassi', nota:'Contanti e bonifici aggiuntivi, esclusi i pagamenti già compresi nelle fatture.' },
]
const serieDashboard = [...gestionali, serieEconomia[1], ...serieEconomia.slice(3), ...metricheIncassi]

type Riga=Modello['movimenti'][number]
type Props={letturaGestione?:LetturaGestione;client?:ClientOriginali;modello:Modello;fonti:Fonti;extra:ExtraM1;periodo:Periodo;onPeriodo:(p:Periodo)=>void;incassi:LetturaContiIncassi|null;categoriaSpese:string;onCategoriaSpese:(s:string)=>void;onApriGestione:()=>void}
const nomeMese=(m:string)=>m.length===4?m:new Intl.DateTimeFormat('it-IT',{month:'long'}).format(new Date(`${m}-15T12:00:00`))
export default function DashboardEconomia({letturaGestione,client,modello:d,fonti,extra,periodo,onPeriodo,incassi,categoriaSpese,onCategoriaSpese,onApriGestione}:Props){
 const automezzi = useContext(SezioneAutomezzi)
 const [serie,setSerie]=useState('gestione-totale'),[dettaglio,setDettaglio]=useState<{metrica:Metrica;mese?:string;spese?:boolean}|null>(null),[fonte,setFonte]=useState<Riga|null>(null)
 const ritorno=useRef<HTMLElement|null>(null)
 const [kpi,setKpi]=useState<number|null>(null)
 const [ivaAperta,setIvaAperta]=useState(false)
 const archivioIva=useMemo(()=>preparaArchivioIva(fonti),[fonti])
 const iva=useMemo(()=>costruisciProspettoIva(archivioIva,periodo),[archivioIva,periodo])
 const apriKpi=(i:number)=>{ritorno.current=document.activeElement as HTMLElement;setFonte(null);if(i===5){setDettaglio({metrica:serieEconomia[3]});return}if(i===6){setDettaglio({metrica:serieEconomia[6],spese:true});return}setKpi(i)}
 const incassiClienti = useMemo(() => incassiDashboard(incassi, periodo), [incassi, periodo])
 const datato = useMemo(() => ({ ...d, incassiClienti }), [d, incassiClienti])
 const { gestione, messaggio, caricamento } = useGestione(client, { fonti, extra, incassi, fotografia: '' }, periodo, datato, letturaGestione)
 const modello = useMemo(() => ({ ...datato, gestione }), [datato, gestione])
 const cassa = useMemo(() => saldoCassa(modello, fonti, extra, periodo, incassi?.autore), [modello, fonti, extra, periodo, incassi?.autore])
 const metrica = serieDashboard.find(m => idSerie(m) === serie)!
 const selezione = seleziona(modello, metrica)
 const spese=extra.spese,archivio=spese?.archivio
 // Mantiene la bozza durante una rilettura. Il pannello nasconde i campi
 // finché autore e impresa della nuova lettura non sono entrambi disponibili.
 const identita = incassi?.autore && archivio?.impresa ? incassi.autore + ':' + archivio.impresa : ''
 const quotePrivate = useEsclusioni(client, d.fornitori, archivioIva, identita)
 const [identitaNota, setIdentitaNota] = useState(identita)
 if (identita && identita !== identitaNota) setIdentitaNota(identita)
 const categorie=[...new Set(archivio?.spese.map(s=>s.categoria)||[])].sort((a,b)=>a.localeCompare(b,'it'))
 const modelloSpese=useMemo(()=>!archivio||spese?.errore?d:contabilitaGenerale(fonti,{...extra,spese:{archivio:{...archivio,spese:archivio.spese.filter(s=>!categoriaSpese||s.categoria===categoriaSpese)},errore:''}},periodo,incassi),[archivio,spese?.errore,d,fonti,extra,periodo,incassi,categoriaSpese])
 const apri=(m:Metrica,mese?:string,isSpese=false)=>{ritorno.current=document.activeElement as HTMLElement;setDettaglio({metrica:m,mese,spese:isSpese});setFonte(null)}
 const riepiloghi=indicatoriDirezionali(d,modelloSpese,iva)
 const tabella=(righe:readonly Riga[])=> <div className="ds-tabella-scroll" role="region" aria-label="Movimenti della selezione" tabIndex={0}><table className="ds-tabella"><caption>{righe.length} movimenti · stessa selezione del grafico</caption><thead><tr><th scope="col">Movimento</th><th scope="col">Data</th><th scope="col" className="ds-numero">Importo</th><th scope="col">Provenienza</th></tr></thead><tbody>{righe.map(r=><tr key={chiaveMovimento(r)}><th scope="row">{r.descrizione}<small>{r.categoria}</small></th><td>{!r.data && r.periodoGestionale ? <><DateLabel value={r.periodoGestionale.da}/> – <DateLabel value={r.periodoGestionale.a}/></> : <DateLabel value={r.data||'Senza data certa'}/>}</td><td className="ds-numero">{euro(r.importo)}</td><td><button type="button" className="ds-link" onClick={()=>setFonte(r)} aria-label={`Mostra provenienza ${r.descrizione}`}>Mostra provenienza <ArrowUpRight size={14} aria-hidden="true"/></button></td></tr>)}{!righe.length&&<tr><td colSpan={4}>Nessun movimento per questa selezione.</td></tr>}</tbody></table></div>
 const selezioneDettaglio = dettaglio && seleziona(dettaglio.spese ? modelloSpese : modello, dettaglio.metrica, dettaglio.mese)
 const origineRighe = selezioneDettaglio?.righe ?? selezione.righe
 const fonteCorrente = fonte ? origineRighe.find(r => chiaveMovimento(r) === chiaveMovimento(fonte)) : null
 const provenienza=fonteCorrente&&<article className="ds-fonte" aria-label="Dettaglio movimento"><h3>{fonteCorrente.descrizione}</h3><dl><dt>Fonte / identificativo</dt><dd>{fonteCorrente.fonte} / {fonteCorrente.id}</dd><dt>Importo</dt><dd>{euro(fonteCorrente.importo)}</dd><dt>Criterio canonico</dt><dd>{fonteCorrente.criterio}</dd></dl><p>Le operazioni restano nei registri autorizzati.</p>{fonteCorrente.fonte==='spese_autonome'?<OriginaliSpesa key={fonteCorrente.id} client={client} archivio={archivio} id={fonteCorrente.id}/>:<OriginaleDocumento fonti={fonti} fonte={fonteCorrente.fonte} id={fonteCorrente.id}/>}<div className="ds-azioni"><button type="button" onClick={()=>{setDettaglio(null);onApriGestione()}}>Apri gestione operativa</button><button type="button" onClick={()=>setFonte(null)}>Chiudi provenienza</button></div></article>
 return <div className="artecna-ds ds-app-integrata ds-economia"><header className="ds-intestazione"><div><h2 className="ds-titolo-dashboard">Economia generale</h2></div><button type="button" className="ds-accesso-operativo" onClick={onApriGestione}><Wallet size={17} aria-hidden="true"/>Apri contabilità operativa <ArrowUpRight size={15} aria-hidden="true"/></button></header>
 <StatoAggiornamento fonti={fonti} extra={extra} attesaIncassi={caricamento} erroreIncassi={!gestione && !caricamento}/>
 <div className="ds-filtri" aria-label="Filtri della dashboard"><label>Anno<select aria-label="Anno dashboard" value={periodo.a.slice(0,4)} onChange={e=>onPeriodo(periodoPreset('anno',`${e.target.value}-01-01`))}>{Array.from(new Set([...d.anni,new Date().getFullYear()-1,new Date().getFullYear(),new Date().getFullYear()+1])).sort().map(a=><option key={a}>{a}</option>)}</select></label><label>Dal<input aria-label="Dal dashboard" type="date" value={periodo.da} max={periodo.a} onChange={e=>{if(e.target.value)onPeriodo({...periodo,da:e.target.value})}}/></label><label>Al<input aria-label="Al dashboard" type="date" value={periodo.a} min={periodo.da} onChange={e=>{if(e.target.value)onPeriodo({...periodo,a:e.target.value})}}/></label><label>Serie del grafico<select aria-label="Serie del grafico" value={serie} onChange={e=>{setFonte(null);setSerie(e.target.value)}}>{serieDashboard.filter(m => !m.quotaIncasso).map(m=><option key={idSerie(m)} value={idSerie(m)}>{m.titolo}</option>)}<optgroup label="Solo pagamenti con data verificata">{metricheIncassi.map(m=><option key={idSerie(m)} value={idSerie(m)}>{m.titolo}</option>)}</optgroup></select></label></div>
 {periodo.da > periodo.a && <p role="alert">La data iniziale deve precedere quella finale.</p>}
 {periodo.da.slice(0,4) !== periodo.a.slice(0,4) && <p className="ds-periodo-applicato">Periodo selezionato · <strong>{periodo.da.split('-').reverse().join('/')} — {periodo.a.split('-').reverse().join('/')}</strong><span> · Tutta l’impresa</span></p>}
 <RisultatoImpresaPanel client={client} {...quotePrivate} key={[periodo.da, periodo.a, identita || identitaNota].join(':')}
   modello={modello} periodo={periodo} extra={extra} cassa={cassa} iva={archivioIva} autore={incassi?.autore} messaggio={messaggio}
   apri={quota => apri(gestionali.find(m => m.quotaGestione === quota)!)} apriFornitori={() => apriKpi(4)}/>
 <details open className="ds-panel ds-grafico-principale" data-testid="dashboard-mensile"><summary><TitoloSezione icona={ChartColumn} titolo={`Riepilogo mensile · ${metrica.titolo}`} sottotitolo="Scegli un mese per vedere i movimenti"/></summary><p>{metrica.nota} Totale periodo · <strong>{euro(selezione.centesimi)}</strong></p><GraficoMovimenti modello={modello} metrica={metrica} onApri={mese=>apri(metrica,mese)}/></details>
 <details className="ds-panel"><summary><TitoloSezione icona={CalendarDays} titolo="Riepilogo annuale nel periodo" sottotitolo="Confronto per anno e dettagli documentali"/></summary><GraficoMovimenti annuale modello={modello} metrica={metrica} onApri={anno=>apri(metrica,anno)}/><p>Totali canonici: i periodi gestionali plurimensili restano distinti dai pagamenti datati, senza distribuzioni mensili presunte.</p><div className="ds-tabella-scroll" role="region" aria-label="Totali annuali" tabIndex={0}><table className="ds-tabella"><caption>Valori per anno all’interno del filtro applicato</caption><thead><tr><th scope="col">Anno</th>{serieDashboard.map(m=><th key={idSerie(m)} scope="col">{m.titolo}</th>)}</tr></thead><tbody>{d.totaliAnnuali.map(a=><tr key={a.anno}><th scope="row">{a.anno}</th>{serieDashboard.map(m=><td key={idSerie(m)} className="ds-numero"><button type="button" className="ds-link" onClick={()=>apri(m,String(a.anno))} aria-label={`${a.anno} ${m.titolo}: apri movimenti`}>{euro(m.quotaIncasso || m.quotaGestione ? seleziona(modello, m, String(a.anno)).centesimi : d.disponibilita[m.id]&&a[m.id].incompleti===0?a[m.id].importo:null)}</button></td>)}</tr>)}</tbody></table></div></details>
 <details className="ds-panel"><summary><TitoloSezione icona={List} titolo={`Movimenti · ${metrica.titolo} (${selezione.righe.length})`} sottotitolo="Importi e provenienza delle registrazioni"/></summary>{(metrica.quotaIncasso || metrica.quotaGestione) && selezione.centesimi === null ? <p role="status">Importo non disponibile per questo periodo. Verifica le fonti e gli eventuali intervalli con data incerta.</p> : tabella(selezione.righe)}{provenienza}</details>
 <details className="ds-panel"><summary><TitoloSezione icona={Wallet} titolo="Pagamenti datati e saldo di cassa" sottotitolo="Solo movimenti con data verificata"/></summary>
 <section className="ds-incassi-clienti" aria-label="Pagamenti con data verificata">
   <h3><Wallet size={18} aria-hidden="true"/> Pagamenti con data verificata</h3>
   <div className="ds-incassi-valori">
     {metricheIncassi.map(m => {
       const quota = m.quotaIncasso!
       return <button key={quota} type="button" aria-label={m.titolo} disabled={!incassiClienti}
         onClick={() => apri(m)}>
         <span>{m.titolo} <ArrowUpRight size={15} aria-hidden="true"/></span>
         <strong>{incassiClienti ? euro(incassiClienti[quota]) : '—'}</strong>
       </button>
     })}
   </div>
   {incassiClienti ? <>
     <p>Qui compaiono solo i movimenti con data di pagamento verificata. I bonifici già collegati alle fatture sono compresi nel totale gestionale.</p>
     {incassiClienti.verifica > 0 && <p className="ds-incassi-verifica">Della quota con fattura, {euro(incassiClienti.verifica)} attendono la verifica fiscale.</p>}
   </> : <p role="status">{!incassi || incassi.da !== periodo.da || incassi.a !== periodo.a
     ? 'Aggiornamento degli incassi per il periodo selezionato…'
     : 'Incassi non disponibili per il periodo. Controlla la lettura in Incassi e fatturazione.'}</p>}
 </section>
 <SaldoImpresa modello={modello} fonti={fonti} extra={extra} periodo={periodo} autore={incassi?.autore}
   apriFornitori={() => apriKpi(4)} apriSpese={() => apri(serieEconomia[6])} apriPersonale={() => apriKpi(5)}/>
 </details>
 {automezzi}
 <details className="ds-panel"><summary><TitoloSezione icona={List} titolo="Indicatori e controlli contabili" sottotitolo="Fatture, pagamenti, residui e IVA"/></summary>
 <section className="ds-kpis ds-kpis-direzionali" aria-label="KPI principali">{riepiloghi.map((k,i)=><article key={k.id} className="ds-kpi" data-indicatore={k.id}><button type="button" className="ds-link ds-kpi-top" onClick={()=>apriKpi(i)} aria-label={`Apri dettaglio ${k.nome}`}>{k.nome} <ArrowUpRight size={13} aria-hidden="true"/></button><strong className={k.valore===null?'ds-nondeterminato':''}>{euro(k.valore)}</strong><small className={k.valore===null?'ds-motivo-limite':''}>{k.valore===null?k.motivo:k.nota}</small></article>)}</section>
 <details className="ds-criteri"><summary><CircleHelp size={15} aria-hidden="true"/> Ambiti e limiti dei filtri</summary><p>La serie seleziona il grafico, non modifica i KPI. Il filtro categoria spese riguarda soltanto le spese autonome, non personale, fornitori, IVA o scadenziario. Non è applicato un filtro cantiere: le letture coprono tutta l’impresa autorizzata. I KPI richiedono fonti complete; i grafici mostrano i movimenti datati leggibili. Esclusioni e importi senza data restano consultabili nei controlli. La simulazione sull’utile delle fatture è provvisoria e separata dal saldo di cassa. Letture frazionate, non uno snapshot atomico.</p><dl className="ds-ambiti-fonti"><div><dt>Fatturato, acquisti e IVA</dt><dd>Data documento; la differenza IVA non è una liquidazione fiscale. Le fonti limitate conservano la propria copertura.</dd></div><div><dt>Clienti: incassato e residuo gestionali</dt><dd>Documenti selezionati per data fattura; quote e dichiarazioni possono non avere una data finanziaria.</dd></div><div><dt>Fornitori</dt><dd>Cumulativi delle fatture nel periodo, non movimenti per data pagamento. Subtotali noti e posizioni da verificare restano distinti.</dd></div><div><dt>Personale</dt><dd>Pagamenti per data registrata; maturato per data rapportino, con costo orario storico. Nessuna somma fra i due indicatori.</dd></div><div><dt>Spese aziendali</dt><dd>Uscite documentate per data versamento; categoria condivisa con il registro. Impegni e pagato dichiarato hanno criteri separati.</dd></div><div><dt>Scadenziario</dt><dd>Date di scadenza esistenti, senza previsione o data ricostruita. La categoria spese non ne limita le sorgenti.</dd></div></dl></details>
 </details>
 <details className="ds-panel" data-testid="grafico-spese-aziendali"><summary><TitoloSezione icona={Wallet} titolo="Andamento mensile delle spese aziendali" sottotitolo="Pagamenti documentati, categorie e registro"/></summary><label>Categoria spese<select aria-label="Categoria spese condivisa" value={categoriaSpese} onChange={e=>onCategoriaSpese(e.target.value)}><option value="">Tutte le categorie</option>{categorie.map(c=><option key={c}>{c}</option>)}</select></label><p>Stesso anno, periodo e categoria del registro spese. Solo uscite documentate e datate; pagato dichiarato e impegni non diventano pagamenti mensili.</p><p>Uscite documentate nel filtro: <strong>{euro(seleziona(modelloSpese,serieEconomia[6]).centesimi)}</strong></p><GraficoMovimenti modello={modelloSpese} metrica={serieEconomia[6]} onApri={mese=>apri(serieEconomia[6],mese,true)}/>{tabella(seleziona(modelloSpese,serieEconomia[6]).righe)}</details>
 <div className="ds-aree-direzionali">
 <details className="ds-panel" data-testid="area-personale"><summary><TitoloSezione icona={Users} titolo="Personale" sottotitolo="Pagamenti registrati e maturato storico separati"/></summary><p>Il periodo segue la data dei pagamenti e dei rapportini. Nessuna attribuzione ai periodi privi di data certa.</p><dl className="ds-riepiloghi-secondari"><div><dt>Pagamenti datati</dt><dd>{euro(seleziona(d,serieEconomia[3]).centesimi)}</dd></div><div><dt>Maturato strutturato · bozze provvisorie</dt><dd>{euro(seleziona(d,serieEconomia[4]).centesimi)}</dd></div></dl><button type="button" onClick={()=>apri(serieEconomia[3])}>Movimenti dei pagamenti personale</button><button type="button" onClick={()=>apri(serieEconomia[4])}>Fonti del maturato storico</button><p>{d.personale.prestazioniAttive} prestazioni attive; {d.personale.prestazioniRimosse} rimosse. Costi orari storici e criterio di arrotondamento canonico preservati.</p></details>
 <details className="ds-panel" data-testid="area-fornitori"><summary><TitoloSezione icona={ReceiptText} titolo="Fornitori" sottotitolo="Cumulativi delle fatture nel periodo, non flussi datati"/></summary><FontiFornitori modello={d} fonti={fonti}/></details>
 <details className="ds-panel" data-testid="area-iva" onToggle={e=>setIvaAperta(e.currentTarget.open)}><summary><TitoloSezione icona={Landmark} titolo="Prospetto IVA documentale" sottotitolo="Imposte esposte nei documenti, non saldo fiscale"/></summary><p>Filtro sulla data documento. Solo importi verificabili, senza estensione alla detraibilità o esigibilità. {iva.totale?.stato==='Limitato'?'Copertura limitata: subtotale dei documenti verificabili.':''}</p>{ivaAperta&&<DettagliIva fonti={fonti} archivio={archivioIva} prospetto={iva} periodo={periodo}/>}</details>
 <details className="ds-panel" data-testid="area-scadenziario"><summary><TitoloSezione icona={CalendarClock} titolo="Scadenziario" sottotitolo="Previsioni aperte e date inserite, separate dai pagamenti"/></summary><p>Il periodo segue le date di scadenza già presenti. La categoria del registro spese non filtra lo scadenziario. Nessuna previsione o data mancante viene ricostruita.</p><p>Previsioni nel periodo: <strong>{euro(seleziona(d,serieEconomia[5]).centesimi)}</strong></p>{extra.scadenze.errore&&<p role="status">{extra.scadenze.errore}</p>}{tabella(seleziona(d,serieEconomia[5]).righe)}<button type="button" onClick={onApriGestione}>Apri contabilità e gestione operativa</button></details>
 </div>
 <details className="ds-panel"><summary><TitoloSezione icona={ShieldCheck} titolo="Importi senza data e controlli" sottotitolo="Limiti delle fonti e registrazioni da verificare"/></summary><p>Dichiarazioni clienti senza data: {euro(d.quadratura.dichiaratiSenzaData)}. I cumulativi non sono assegnati automaticamente a mesi o cantieri.</p><h3>Senza data finanziaria</h3>{tabella(d.senzaData)}<p>{d.periodiGestionali.length} periodi gestionali plurimensili: non flussi datati.</p><h3>Controlli e qualità delle fonti</h3>{d.controlli.map(c=><details key={c.tipo}><summary>{c.tipo} ({c.numero})</summary><ul>{c.dettagli.map(v=><li key={v}>{v}</li>)}</ul></details>)}</details>
 {kpi!==null&&<VistaOperativa icona="ChartNoAxesCombined" titolo={`Dettaglio · ${riepiloghi[kpi].nome}`} etichettaRitorno="← Torna alla dashboard" contesto={euro(riepiloghi[kpi].valore)} onChiudi={()=>setKpi(null)} ritornoFocusRef={ritorno}><div className="artecna-ds ds-dettaglio"><>{kpi<4?<DettaglioKpi modello={d} fonti={fonti} indice={kpi}/>:kpi===4?<FontiFornitori modello={d} fonti={fonti}/>:<DettagliIva fonti={fonti} archivio={archivioIva} prospetto={iva} periodo={periodo}/>}</></div></VistaOperativa>}
 {dettaglio&&selezioneDettaglio&&<VistaOperativa icona="ChartNoAxesCombined" titolo={`Movimenti · ${dettaglio.metrica.titolo}${dettaglio.mese?` · ${nomeMese(dettaglio.mese)}`:''}`} etichettaRitorno="← Torna alla dashboard" contesto={`${periodo.da} → ${periodo.a} · ${euro(selezioneDettaglio.centesimi)}`} onChiudi={()=>{setDettaglio(null);setFonte(null)}} ritornoFocusRef={ritorno}><div className="artecna-ds ds-dettaglio">{(dettaglio.metrica.quotaIncasso || dettaglio.metrica.quotaGestione) && <p>{dettaglio.metrica.nota}</p>}{selezioneDettaglio.centesimi === null && (dettaglio.metrica.quotaIncasso || dettaglio.metrica.quotaGestione) ? <p role="status">Importo non disponibile per questo periodo. Verifica le fonti e gli eventuali intervalli con data incerta.</p> : tabella(selezioneDettaglio.righe)}{provenienza}</div></VistaOperativa>}
 </div>
}

