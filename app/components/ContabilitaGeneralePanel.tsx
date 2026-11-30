'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import VistaOperativa from './VistaOperativa'
import { contabilitaGenerale, extraM1Vuoto, type ExtraM1 } from '../engines/contabilita-ditta/contabilitaGenerale'
import { leggiExtraM1 } from '../engines/contabilita-ditta/contabilitaGeneraleLettura'
import { dataValida, type Fonti, type Periodo } from '../engines/contabilita-ditta/riepilogo'
import type { ClientLettura } from '../engines/contabilita-ditta/lettura'
import type { LetturaContiIncassi } from '../engines/contabilita-ditta/contiDaVerificare'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from './ContabilitaGeneralePanel.module.css'

const euro = (c: number | null) => c === null ? 'Da verificare' : (c / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
type Props = { fonti: Fonti; periodo: Periodo; onPeriodo: (p: Periodo) => void; incassi?: LetturaContiIncassi | null }
export function ContabilitaGeneraleVista({ fonti, extra, periodo, onPeriodo, incassi = null }: Props & { extra: ExtraM1 }) {
  const risultato = useMemo(() => { try { return { dati: contabilitaGenerale(fonti, extra, periodo, incassi), errore: '' } } catch (e) { return { dati: null, errore: e instanceof Error ? e.message : 'Periodo non valido' } } }, [fonti, extra, periodo, incassi])
  const [da, setDa] = useState(periodo.da), [a, setA] = useState(periodo.a)
  const applica = () => { if (dataValida(da) && dataValida(a) && da <= a) onPeriodo({ da, a }) }
  const d = risultato.dati
  return <section className={styles.vista} aria-label="Contabilità generale M1">
    <h3>Contabilità generale · consultazione</h3>
    <div className={styles.barra}><label>Dal <input type="date" value={da} onChange={e => setDa(e.target.value)} /></label><label>Al <input type="date" value={a} onChange={e => setA(e.target.value)} /></label><button type="button" onClick={applica} disabled={!dataValida(da) || !dataValida(a) || da > a}>Applica periodo condiviso</button></div>
    <p>Periodo applicato: {periodo.da} → {periodo.a}. Nessuna registrazione o modifica dei dati.</p>
    {!d ? <p role="alert">{risultato.errore}</p> : <>
      <dl className={styles.indicatori}>{[
        ['Fatturato lordo', d.quadratura.lordo], ['Incassato gestionale', d.quadratura.consolidato], ['Residuo gestionale clienti', d.quadratura.residuoGestionale], ['Acquisti documentati', d.quadratura.ricevuteConSegno],
        ['Pagato gestionale fornitori · subtotale noto', d.fornitoriCompleti ? d.fornitori.pagato : null], ['Residuo gestionale fornitori', d.fornitoriCompleti ? d.fornitori.residuo : null],
        ['Maturato operai storico · subtotale', d.disponibilita.maturato ? d.somma('Maturato operai storico', m => m.data !== null).importo : null], ['Uscite operai datate', d.disponibilita.operai ? d.somma('Pagamenti operai datati', m => m.data !== null).importo : null],
      ].map(([nome, valore]) => <div key={String(nome)}><dt>{nome}</dt><dd>{euro(valore as number | null)}</dd></div>)}</dl>
      <p className={styles.avviso}>Gestionale ≠ saldo banca. Costi, pagamenti e previsioni restano separati. Le classificazioni delle spese non aggiungono costi alle fatture. {d.fornitori.daVerificare} posizioni fornitori da verificare. {d.avvisi.length} controlli sulle fonti da consultare sotto.</p>
      <h4>Riepilogo mensile</h4><p>I mesi seguono la data indicata nella colonna: documento, pagamento, prestazione o scadenza. I mesi fuori filtro non sono conteggiati. I totali sono subtotali delle righe leggibili con importo e data validi: righe incomplete e senza data restano separate. Il maturato strutturato non copre presenze legacy non quantificabili; gli acquisti lordi non sono un costo netto di competenza.</p>
      {d.anni.map(anno => <div className={styles.scroll} key={anno} role="region" aria-label={`Riepilogo mensile ${anno}`} tabIndex={0}><table className={styles.tabella}><caption>{anno} · valori del periodo selezionato, non utile fiscale</caption><thead><tr>{['Mese', 'Fatturato lordo', 'Acquisti documentali', 'Incassi verificati datati', 'Uscite operai datate', 'Maturato strutturato', 'Scadenze previste'].map(c => <th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{d.mesi.filter(m => m.mese.startsWith(String(anno))).map(m => <tr key={m.mese}><th scope="row">{new Date(`${m.mese}-15T12:00:00Z`).toLocaleDateString('it-IT', { month: 'long', timeZone: 'UTC' })}</th>{(['fatturato', 'acquisti', 'incassi', 'operai', 'maturato', 'previsioni'] as const).map(k => <td key={k}>{!m.selezionato ? 'Fuori filtro' : !d.disponibilita[k] ? 'Non disponibile' : `${euro(m[k].importo)}${m[k].incompleti ? ' · parziale' : ''}`}</td>)}</tr>)}</tbody><tfoot><tr><th scope="row">Totale {anno} nel filtro</th>{(['fatturato', 'acquisti', 'incassi', 'operai', 'maturato', 'previsioni'] as const).map(k => <td key={k}>{!d.disponibilita[k] ? 'Non disponibile' : euro(d.mesi.filter(m => m.mese.startsWith(String(anno))).reduce((n, m) => n + m[k].importo, 0))}</td>)}</tr></tfoot></table></div>)}
      <details><summary>Movimenti e categorie ({d.movimenti.length})</summary>{[...new Set(d.movimenti.map(m => m.categoria))].map(c => <details key={c}><summary>{c} · {d.movimenti.filter(m => m.categoria === c).length}</summary><div className={styles.scroll}><table className={styles.tabella}><thead><tr><th>Movimento</th><th>Data</th><th>Importo</th><th>Criterio e provenienza</th></tr></thead><tbody>{d.movimenti.filter(m => m.categoria === c).map(m => <tr key={`${m.fonte}:${m.id}`}><td>{m.descrizione}</td><td>{m.data || 'Senza data finanziaria attribuibile'}</td><td>{euro(m.importo)}</td><td>{m.criterio}<details><summary>Riferimento originale</summary><span className={styles.identita}>{m.fonte} · {m.id}</span></details></td></tr>)}</tbody></table></div></details>)}</details>
      <details><summary>Importi senza data finanziaria e cumulativi</summary><p>Dichiarazioni clienti senza data, non sovrapposte alle quote: {euro(d.quadratura.dichiaratiSenzaData)} sulle fatture del periodo. Non sono movimenti del mese fattura.</p><p>{d.senzaData.length} righe prive di data attribuibile: consultabili nei movimenti, senza allocazione mensile. I cumulativi fornitori rimangono gestionali anche quando hanno una data facoltativa: occorre lo storico dei singoli movimenti per un flusso di cassa.</p></details>
      <details><summary>Controlli da completare ({d.avvisi.length})</summary>{d.avvisi.length ? <ul>{d.avvisi.map(v => <li key={v}>{v}</li>)}</ul> : <p>Nessuna anomalia nelle fonti caricate. Le letture separate non costituiscono una baseline atomica.</p>}</details>
      <details><summary>Fonti, limiti e prossime operazioni</summary><p>Le presenze legacy senza prestazione verificabile non producono costi stimati. Le prestazioni attive usano esclusivamente il costo orario storico. Maturato e pagamenti operai non si sommano. Materiali e magazzino non vengono aggiunti alle fatture.</p><p>Scadenze fiscali e contributive: importi previsti aperti, esclusi gli archiviati e le voci non incluse nei totali. Nessuna liquidazione fiscale o prova di pagamento presunta.</p><p>Spese retroattive, categorie personalizzate, INPS, INAIL, Cassa Edile, F24, consulenti e ricorrenze saranno gestiti dai successivi micro-step, riutilizzando registri, scadenziario e notifiche. M1 non crea tali operazioni.</p></details>
    </>}
  </section>
}

export default function ContabilitaGeneralePanel(props: Props & { client?: ClientLettura & Partial<Pick<SupabaseClient, 'auth'>> }) {
  const [aperta, setAperta] = useState(false), [richiesta, setRichiesta] = useState(0)
  const [lettura, setLettura] = useState<{ client: ClientLettura; extra: ExtraM1; richiesta: number; lettoAlle: string } | null>(null)
  const ritorno = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    const listener = props.client?.auth?.onAuthStateChange(() => { setAperta(false); setLettura(null); setRichiesta(n => n + 1) })
    return () => listener?.data.subscription.unsubscribe()
  }, [props.client])
  useEffect(() => {
    if (!aperta || !props.client) return
    let obsoleta = false; const client = props.client
    void leggiExtraM1(client).then(extra => { if (!obsoleta) setLettura({ client, extra, richiesta, lettoAlle: new Date().toLocaleString('it-IT') }) })
    return () => { obsoleta = true }
  }, [aperta, props.client, richiesta])
  const pronta = lettura && lettura.client === props.client && lettura.richiesta === richiesta
  return <><button type="button" ref={ritorno} onClick={() => setAperta(true)}>Apri contabilità generale e riepilogo mensile</button>{aperta && <VistaOperativa titolo="Contabilità generale" etichettaRitorno="← Torna a Economia generale" onChiudi={() => setAperta(false)} ritornoFocusRef={ritorno}><button type="button" disabled={!props.client} onClick={() => setRichiesta(n => n + 1)}>Aggiorna fonti aggiuntive</button><p role="status">{!props.client ? 'Client di lettura non disponibile: fonti aggiuntive non consultabili.' : pronta ? `Letture aggiuntive terminate il ${lettura.lettoAlle}. Fonti base dal riepilogo; letture separate, non snapshot atomico.` : 'Caricamento delle fonti aggiuntive autorizzate…'}</p><ContabilitaGeneraleVista {...props} extra={pronta ? lettura.extra : extraM1Vuoto()} /></VistaOperativa>}</>
}
