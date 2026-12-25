'use client'
import DateLabel from '../design/final/DateLabel'

import { useEffect, useMemo, useRef, useState } from 'react'
import VistaOperativa from './VistaOperativa'
import SpeseAndamento from '../design-system/SpeseAndamento'
import type { ClientOriginali } from '../design-system/OriginaliSpesa'
import { useAggiornamento } from '../design-system/AggiornamentoEconomia'
import { letturaEntro, extraNonDisponibile } from '../design-system/lettureEconomia'
import DashboardEconomia from '../design-system/DashboardEconomia'
import { contabilitaGenerale, extraM1Vuoto, type ExtraM1 } from '../engines/contabilita-ditta/contabilitaGenerale'
import { leggiExtraM1 } from '../engines/contabilita-ditta/contabilitaGeneraleLettura'
import { dataValida, type Fonti, type Periodo } from '../engines/contabilita-ditta/riepilogo'
import type { ClientLettura } from '../engines/contabilita-ditta/lettura'
import type { LetturaContiIncassi } from '../engines/contabilita-ditta/contiDaVerificare'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from './ContabilitaGeneralePanel.module.css'
import SpeseAziendaliPanel from './SpeseAziendaliPanel'
import type { ArchivioSpese } from '../engines/contabilita-ditta/speseAziendali'

const euro = (c: number | null) => c === null ? 'Da verificare' : (c / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
type Props = { fonti: Fonti; periodo: Periodo; onPeriodo: (p: Periodo) => void; incassi?: LetturaContiIncassi | null; dashboard?: boolean; categoriaSpese?: string; onCategoriaSpese?: (s: string) => void }
export function ContabilitaGeneraleVista({ fonti, extra, periodo, onPeriodo, incassi = null, client, onSpese, onErroreSpese, dashboard = false, categoriaSpese: categoriaControllata, onCategoriaSpese }: Props & { extra: ExtraM1; client?: ClientOriginali; onSpese?: (a: ArchivioSpese) => void; onErroreSpese?: (e: string) => void }) {
  const risultato = useMemo(() => { try { return { dati: contabilitaGenerale(fonti, extra, periodo, incassi), errore: '' } } catch (e) { return { dati: null, errore: e instanceof Error ? e.message : 'Periodo non valido' } } }, [fonti, extra, periodo, incassi])
  const [bozzaPeriodo, setBozzaPeriodo] = useState<{ base: string; da: string; a: string } | null>(null)
  const basePeriodo = periodo.da + ':' + periodo.a
  const da = bozzaPeriodo?.base === basePeriodo ? bozzaPeriodo.da : periodo.da
  const a = bozzaPeriodo?.base === basePeriodo ? bozzaPeriodo.a : periodo.a
  const setDa = (valore: string) => setBozzaPeriodo({ base: basePeriodo, da: valore, a })
  const setA = (valore: string) => setBozzaPeriodo({ base: basePeriodo, da, a: valore })
  const applica = () => { if (dataValida(da) && dataValida(a) && da <= a) onPeriodo({ da, a }) }
  const [categoriaLocale, setCategoriaLocale] = useState('')
  const categoriaSpese = categoriaControllata ?? categoriaLocale
  const cambiaCategoria = onCategoriaSpese ?? setCategoriaLocale
  const operativo = useRef<HTMLDetailsElement | null>(null)
  const d = risultato.dati
  const modelloSpese = useMemo(() => d && extra.spese?.archivio && !extra.spese.errore ? contabilitaGenerale(fonti, { ...extra, spese: { archivio: { ...extra.spese.archivio, spese: extra.spese.archivio.spese.filter(s => !categoriaSpese || s.categoria === categoriaSpese) }, errore: '' } }, periodo, incassi) : d, [fonti, extra, periodo, incassi, categoriaSpese, d])
  if (dashboard && d) return <>
    <DashboardEconomia client={client} modello={d} fonti={fonti} extra={extra} periodo={periodo} onPeriodo={onPeriodo} incassi={incassi} categoriaSpese={categoriaSpese} onCategoriaSpese={cambiaCategoria} onApriGestione={() => { if (operativo.current) { operativo.current.open = true; operativo.current.querySelector<HTMLElement>('summary')?.focus() } }} />
    <details ref={operativo} className="ds-gestione-operativa"><summary>Registro spese aziendali e contabilità operativa completa</summary>
      <ContabilitaGeneraleVista fonti={fonti} extra={extra} periodo={periodo} onPeriodo={onPeriodo} incassi={incassi} client={client} onSpese={onSpese} onErroreSpese={onErroreSpese} categoriaSpese={categoriaSpese} onCategoriaSpese={cambiaCategoria} />
    </details>
  </>
  return <section className={styles.vista} aria-label="Contabilità generale M1">
    <h3>Contabilità generale</h3>
    <div className={styles.barra}><label>Dal <input type="date" value={da} onChange={e => setDa(e.target.value)} /></label><label>Al <input type="date" value={a} onChange={e => setA(e.target.value)} /></label><button type="button" onClick={applica} disabled={!dataValida(da) || !dataValida(a) || da > a}>Applica periodo condiviso</button></div>
    <p>Periodo applicato: <DateLabel value={periodo.da}/> → <DateLabel value={periodo.a}/>. I filtri consultano i dati; la registrazione richiede la conferma esplicita nella nuova spesa.</p>
    {client && onSpese && onErroreSpese && <SpeseAziendaliPanel riepilogoGrafico={modelloSpese && <SpeseAndamento modello={modelloSpese} archivio={extra.spese?.archivio} client={client} />} client={client} periodo={periodo} categoriaConsultazione={categoriaSpese} archivio={extra.spese?.archivio || null} errore={extra.spese?.errore || ''} onArchivio={onSpese} onErrore={onErroreSpese} />}
    {!d ? <p role="alert">{risultato.errore}</p> : <>
      <dl className={styles.indicatori}>{[
        ['Fatturato lordo', d.quadratura.lordo], ['Incassato gestionale', d.quadratura.consolidato], ['Residuo gestionale clienti', d.quadratura.residuoGestionale], ['Acquisti documentati', d.quadratura.ricevuteConSegno],
        ['Pagato gestionale fornitori · subtotale noto', d.fornitoriCompleti ? d.fornitori.pagato : null], ['Residuo gestionale fornitori', d.fornitoriCompleti ? d.fornitori.residuo : null],
        ['Maturato operai storico · subtotale', d.disponibilita.maturato ? d.somma('Maturato operai storico', m => m.data !== null).importo : null], ['Uscite operai datate', d.disponibilita.operai ? d.somma('Pagamenti operai datati', m => m.data !== null).importo : null],
        ['Uscite spese documentate datate', d.disponibilita.usciteSpese ? d.somma('Spese autonome: uscite documentate datate', m => m.data !== null).importo : null],
      ].map(([nome, valore]) => <div key={String(nome)}><dt>{nome}</dt><dd>{euro(valore as number | null)}</dd></div>)}</dl>
      <p className={styles.avviso}>Gestionale ≠ saldo banca. Costi, pagamenti e previsioni restano separati. Le classificazioni delle spese non aggiungono costi alle fatture. {d.fornitori.daVerificare} posizioni fornitori da verificare. {d.avvisi.length} controlli sulle fonti da consultare sotto.</p>
      <h4>Riepilogo mensile</h4><p>I mesi seguono la data indicata nella colonna: documento, pagamento, prestazione o scadenza. Le uscite delle spese includono solo quote documentate alla data effettiva del versamento, non verifiche bancarie indipendenti. I periodi gestionali plurimensili restano separati dai flussi: entrano nel totale annuale soltanto se interamente contenuti nello stesso anno e nel filtro, senza ripartizione mensile presunta. I mesi fuori filtro non sono conteggiati. I totali sono subtotali delle righe leggibili: righe incomplete e senza data restano separate. Il maturato strutturato non copre presenze legacy non quantificabili; gli acquisti lordi non sono un costo netto di competenza.</p>
      {d.anni.map(anno => <div className={styles.scroll} key={anno} role="region" aria-label={`Riepilogo mensile ${anno}`} tabIndex={0}><table className={styles.tabella}><caption>{anno} · valori del periodo selezionato, non utile fiscale</caption><thead><tr>{['Mese', 'Fatturato lordo', 'Acquisti documentali', 'Incassi verificati datati', 'Uscite operai datate', 'Maturato strutturato', 'Scadenze previste', 'Spese autonome: costi gestionali', 'Spese autonome: impegni', 'Uscite spese documentate datate'].map(c => <th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{d.mesi.filter(m => m.mese.startsWith(String(anno))).map(m => <tr key={m.mese}><th scope="row">{new Date(`${m.mese}-15T12:00:00Z`).toLocaleDateString('it-IT', { month: 'long', timeZone: 'UTC' })}</th>{(['fatturato', 'acquisti', 'incassi', 'operai', 'maturato', 'previsioni', 'spese', 'impegni', 'usciteSpese'] as const).map(k => <td key={k}>{!m.selezionato ? 'Fuori filtro' : !d.disponibilita[k] ? 'Non disponibile' : `${euro(m[k].importo)}${m[k].incompleti ? ' · parziale' : ''}`}</td>)}</tr>)}</tbody><tfoot><tr><th scope="row">Totale {anno} nel filtro</th>{(['fatturato', 'acquisti', 'incassi', 'operai', 'maturato', 'previsioni', 'spese', 'impegni', 'usciteSpese'] as const).map(k => <td key={k}>{!d.disponibilita[k] ? 'Non disponibile' : euro(d.totaliAnnuali.find(t => t.anno === anno)![k].importo)}</td>)}</tr></tfoot></table></div>)}
      <details><summary>Movimenti e categorie ({d.movimenti.length})</summary>{[...new Set(d.movimenti.map(m => m.categoria))].map(c => <details key={c}><summary>{c} · {d.movimenti.filter(m => m.categoria === c).length}</summary><div className={styles.scroll}><table className={styles.tabella}><thead><tr><th>Movimento</th><th>Data / periodo di competenza</th><th>Importo</th><th>Criterio e provenienza</th></tr></thead><tbody>{d.movimenti.filter(m => m.categoria === c).map(m => <tr key={`${m.fonte}:${m.id}`}><td>{m.descrizione}</td><td>{m.periodoGestionale ? `${m.periodoGestionale.da} → ${m.periodoGestionale.a} · competenza gestionale` : m.data || 'Senza data finanziaria attribuibile'}</td><td>{euro(m.importo)}</td><td>{m.criterio}<details><summary>Riferimento originale</summary><span className={styles.identita}>{m.fonte} · {m.id}</span></details></td></tr>)}</tbody></table></div></details>)}</details>
      <details><summary>Importi senza data finanziaria e cumulativi</summary><p>Dichiarazioni clienti senza data, non sovrapposte alle quote: {euro(d.quadratura.dichiaratiSenzaData)} sulle fatture del periodo. Non sono movimenti del mese fattura.</p><p>{d.senzaData.length} righe prive di data attribuibile: consultabili nei movimenti, senza allocazione mensile. {d.periodiGestionali.length} periodi gestionali plurimensili sono separati, non pagamenti senza data. Le quote documentate e datate sono già escluse dal residuo del cumulativo senza data. I cumulativi fornitori rimangono gestionali anche quando hanno una data facoltativa: occorre lo storico dei singoli movimenti per un flusso di cassa.</p></details>
      <details><summary>Controlli da completare ({d.avvisi.length})</summary><p>Le segnalazioni sono raggruppate per tipo: presenze legacy o dati da completare non sono automaticamente errori contabili.</p>{d.controlli.map(g => <details key={g.tipo}><summary>{g.tipo} ({g.numero})</summary><ul>{g.dettagli.map(v => <li key={v}>{v}</li>)}</ul></details>)}</details>
      <details><summary>Copertura personale e rapportini</summary><p>{d.personale.rapportiLetti} rapportini letti; {d.personale.rapportiConAttive} con prestazioni attive; {d.personale.rapportiSoloRimossi} senza prestazioni attive. {d.personale.prestazioniAttive} prestazioni attive, {d.personale.prestazioniRimosse} rimosse. Il conteggio dei movimenti segue i soli rapportini con prestazioni attive nel periodo. Le bozze rimangono provvisorie.</p></details>
      <details><summary>Fonti, limiti e prossime operazioni</summary><p>Le presenze legacy senza prestazione verificabile non producono costi stimati. Le prestazioni attive usano esclusivamente il costo orario storico. Maturato e pagamenti operai non si sommano. Materiali e magazzino non vengono aggiunti alle fatture.</p><p>Scadenze fiscali e contributive: importi previsti aperti, esclusi gli archiviati e le voci non incluse nei totali. Nessuna liquidazione fiscale o prova di pagamento presunta.</p><p>Le spese autonome sono registrabili nel registro protetto, anche retroattivamente. Gli originali già presenti si collegano senza nuovi conteggi. Le ricorrenze saranno predisposte nel successivo micro-step: nessun pagamento viene generato automaticamente.</p></details>
    </>}
  </section>
}

export default function ContabilitaGeneralePanel(props: Props & { client?: ClientLettura & Partial<Pick<SupabaseClient, 'auth'>> }) {
  const comando = useAggiornamento()
  const [aperta, setAperta] = useState(false), [locale, setRichiesta] = useState(0)
  const richiesta = locale + (comando?.revisione ?? 0)
  const [lettura, setLettura] = useState<{ client: ClientLettura; extra: ExtraM1; richiesta: number; lettoAlle: string } | null>(null)
  const ritorno = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    const listener = props.client?.auth?.onAuthStateChange(event => { if (event === 'INITIAL_SESSION') return; setAperta(false); setLettura(null); setRichiesta(n => n + 1) })
    return () => listener?.data.subscription.unsubscribe()
  }, [props.client])
  useEffect(() => {
    if ((!aperta && !props.dashboard) || !props.client) return
    let obsoleta = false; const client = props.client
    void letturaEntro(leggiExtraM1(client)).catch(extraNonDisponibile).then(extra => { if (!obsoleta) setLettura({ client, extra, richiesta, lettoAlle: new Date().toLocaleString('it-IT') }) })
    return () => { obsoleta = true }
  }, [aperta, props.dashboard, props.client, richiesta])
  const pronta = lettura && lettura.client === props.client && lettura.richiesta === richiesta
  const aggiornaSpese = (archivio: ArchivioSpese) => setLettura(l => l && l.client === props.client ? { ...l, extra: { ...l.extra, spese: { archivio, errore: '' } } } : l)
  const erroreSpese = (errore: string) => setLettura(l => l && l.client === props.client ? { ...l, extra: { ...l.extra, spese: { archivio: l.extra.spese?.archivio || null, errore } } } : l)
  if (props.dashboard) return <section aria-label="Dashboard Economia generale">
    <ContabilitaGeneraleVista key={lettura?.client === props.client ? "client-validato" : "client-non-validato"} {...props} extra={pronta ? lettura.extra : extraM1Vuoto()} client={props.client} onSpese={aggiornaSpese} onErroreSpese={erroreSpese} />
    <details><summary>Aggiornamento delle fonti aggiuntive</summary>
      <button type="button" disabled={!props.client} onClick={comando?.aggiorna ?? (() => setRichiesta(n => n + 1))}>Aggiorna fonti aggiuntive</button><p role="status">{!props.client ? 'Lettura non disponibile.' : pronta && lettura.extra.spese?.errore ? 'Lettura incompleta. Riprova con Aggiorna dati.' : pronta ? `Fonti aggiuntive lette il ${lettura.lettoAlle}. Le fonti sono lette separatamente.` : 'Caricamento delle fonti autorizzate…'}</p>
    </details>
  </section>
  return <><button type="button" ref={ritorno} onClick={() => setAperta(true)}>Apri contabilità generale e riepilogo mensile</button>{aperta && <VistaOperativa icona="ChartNoAxesCombined" titolo="Contabilità generale" etichettaRitorno="← Torna a Economia generale" onChiudi={() => setAperta(false)} ritornoFocusRef={ritorno}><button type="button" disabled={!props.client} onClick={() => setRichiesta(n => n + 1)}>Aggiorna fonti aggiuntive</button><p role="status">{!props.client ? 'Client di lettura non disponibile: fonti aggiuntive non consultabili.' : pronta ? `Letture aggiuntive terminate il ${lettura.lettoAlle}. Fonti base dal riepilogo; letture separate, non snapshot atomico.` : 'Caricamento delle fonti aggiuntive autorizzate…'}</p><ContabilitaGeneraleVista {...props} extra={pronta ? lettura.extra : extraM1Vuoto()} client={props.client} onSpese={aggiornaSpese} onErroreSpese={erroreSpese} /></VistaOperativa>}</>
}
