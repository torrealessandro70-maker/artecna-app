'use client'

import DateLabel from '../design/final/DateLabel';
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAggiornamento } from '../design-system/AggiornamentoEconomia'
import { letturaEntro } from '../design-system/lettureEconomia'
import VistaOperativa from './VistaOperativa'
import AccontoCompilazioneVista from './AccontoCompilazioneVista'
import { calcolaIncassi, leggiIncassiFatturazione, type ClientIncassi, type RiepilogoIncassi, type SnapshotIncassi } from '../engines/contabilita-ditta/incassiFatturazione'
import { EVENTO_FATTURE_AGGIORNATE } from '../engines/contabilita-ditta/modificaFattura'
import { centesimi } from '../engines/contabilita-ditta/riepilogo'
import type { LetturaContiIncassi } from '../engines/contabilita-ditta/contiDaVerificare'
import { coperturaFinanziaria } from '../engines/contabilita-ditta/quadratura'
import type { Periodo } from '../engines/contabilita-ditta/riepilogo'

const euro = (n: number) => (n / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
const oggi = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
function IndicatoriIncassi({ dati }: { dati: RiepilogoIncassi | null }) {
  return <div data-incassi-kpi style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--ao-surface)', borderBottom: '1px solid var(--ao-border)' }}><dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
    {([['totale', 'Totale incassi verificati'], ['fatturato', 'Quota coperta da fatture valide'], ['senzaFattura', 'Quota senza fattura collegata'], ['riconciliare', 'Copertura documentale da verificare']] as const).map(([key, label]) =>
      <div key={key}><dt>{label}</dt><dd style={{ margin: 0, fontWeight: 700 }}>{dati ? euro(dati[key]) : 'Non disponibile'}</dd></div>)}
  </dl></div>
}

export default function IncassiFatturazionePanel({ client, onConti, periodoComune, compatta = false }: { client: ClientIncassi; onConti?: (lettura: LetturaContiIncassi) => void; periodoComune?: Periodo; compatta?: boolean }) {
  const [periodoLocale, setPeriodo] = useState(() => ({ da: oggi().slice(0, 4) + '-01-01', a: oggi() }))
  const periodo = periodoComune ?? periodoLocale
  const comando = useAggiornamento()
  const condiviso = !!comando
  const [locale, setRichiesta] = useState(0)
  const richiesta = locale + (comando?.revisione ?? 0)
  const [lettura, setLettura] = useState<{ client: ClientIncassi; richiesta: number; da: string; a: string; snapshot?: SnapshotIncassi; errore?: string } | null>(null)
  const [dettaglio, setDettaglio] = useState(false), [cerca, setCerca] = useState(''), [cantiere, setCantiere] = useState(''), [cliente, setCliente] = useState('')
  const [stato, setStato] = useState('tutti'), [pagina, setPagina] = useState(0), [notaId, setNotaId] = useState<string | null>(null)
  const ritorno = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    let attivo = true
    void letturaEntro(leggiIncassiFatturazione(client, periodo.da, periodo.a)).then(snapshot => {
      if (attivo) setLettura({ client, richiesta, da: periodo.da, a: periodo.a, snapshot })
    }).catch(error => { if (attivo) setLettura({ client, richiesta, da: periodo.da, a: periodo.a, errore: error instanceof Error ? error.message : 'Lettura non disponibile' }) })
    return () => { attivo = false }
  }, [client, periodo.da, periodo.a, richiesta])
  useEffect(() => {
    const aggiorna = () => { onConti?.({ dati: null, da: '', a: '', errore: 'Rilettura delle fonti autorizzate in corso.', origine: client }); setRichiesta(r => r + 1); setNotaId(null) }
    const eventi = condiviso ? [] : ['artecna-incassi-lordi-aggiornati', 'artecna-clienti-incassi-aggiornati', EVENTO_FATTURE_AGGIORNATE]
    eventi.forEach(e => window.addEventListener(e, aggiorna))
    const auth = client.auth?.onAuthStateChange(event => { if (event !== 'INITIAL_SESSION') aggiorna() })
    return () => { eventi.forEach(e => window.removeEventListener(e, aggiorna)); auth?.data.subscription.unsubscribe() }
  }, [client, onConti, condiviso])
  const valida = lettura?.client === client && lettura.richiesta === richiesta && lettura.da === periodo.da && lettura.a === periodo.a
  const snapshot = valida ? lettura.snapshot : undefined
  const calcolo = useMemo(() => {
    if (!snapshot) return { dati: null, errore: '' }
    try { return { dati: calcolaIncassi(snapshot), errore: '' } } catch { return { dati: null, errore: 'Quadratura o identità non verificabili. Nessun totale stimato.' } }
  }, [snapshot])
  const errore = calcolo.errore || (valida ? lettura.errore : '')
  useEffect(() => {
    onConti?.({ dati: calcolo.dati, da: periodo.da, a: periodo.a, errore: errore || '', autore: snapshot?.autore, origine: client })
  }, [client, onConti, calcolo.dati, periodo.da, periodo.a, errore, snapshot?.autore, richiesta])
  const righe = calcolo.dati?.righe ?? []
  const selezionate = righe.filter(r => (!cantiere || r.cantiere_id === cantiere) && (!cliente || r.cliente === cliente)
    && (!cerca || `${r.cliente} ${r.cantiere ?? ''} ${r.descrizione ?? ''} ${r.metodo}`.toLocaleLowerCase('it').includes(cerca.toLocaleLowerCase('it')))
    && (stato === 'tutti' || (stato === 'fatturato' ? r.fatturato > 0 : stato === 'senza' ? r.senzaFattura > 0 : r.riconciliare > 0)))
  const totalePagine = Math.max(1, Math.ceil(selezionate.length / 20)), corrente = Math.min(pagina, totalePagine - 1)
  const clienti = [...new Set(righe.map(r => r.cliente))].sort(), cantieri = [...new Map(righe.filter(r => r.cantiere_id).map(r => [r.cantiere_id!, r.cantiere ?? r.cantiere_id!])).entries()]
  const comune = <>
    {periodoComune ? <p>Periodo condiviso: {periodo.da} → {periodo.a}. Modifica il periodo nel Riepilogo ditta.</p> : <form key={`${periodo.da}:${periodo.a}`} onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); setPeriodo({ da: String(f.get('da')), a: String(f.get('a')) }); setPagina(0); setNotaId(null) }}>
      <label>Incassi dal <input type="date" name="da" required defaultValue={periodo.da} /></label>{' '}
      <label>al <input type="date" name="a" required defaultValue={periodo.a} /></label>{' '}
      <button type="submit">Applica periodo</button>{' '}<button type="button" onClick={() => setRichiesta(r => r + 1)}>Aggiorna incassi</button>
    </form>}
    <IndicatoriIncassi dati={calcolo.dati} />
    {calcolo.dati && <p>Finanziariamente collegato: <strong>{euro(coperturaFinanziaria(calcolo.dati).attribuito)}</strong> · Disponibilità da attribuire: <strong>{euro(coperturaFinanziaria(calcolo.dati).disponibile)}</strong>.</p>}
    <details><summary>Come leggere i quattro indicatori</summary><p>«Quota coperta da fatture valide» richiede anche la validità fiscale e l’evidenza SdI. «Copertura documentale da verificare» include quindi importi già collegati finanziariamente ma ancora da completare sul piano fiscale. Non rappresenta la disponibilità libera del pagamento. Nessuna nuova registrazione è necessaria per un pagamento già interamente collegato.</p></details>
    <p role="status">{errore || (!valida ? 'Caricamento: nessuno zero sostitutivo.' : snapshot ? 'Registro degli incassi verificati; copertura documentale corrente.' : 'Dati non disponibili.')}</p>
    <p>Importi lordi, per data effettiva del pagamento. I filtri del dettaglio non modificano i quattro totali del periodo.</p>
    <p>Senza fattura collegata non significa IVA 0%, esenzione o assenza di obblighi fiscali. Avvisi e scadenze restano indipendenti.</p>
    {snapshot && <p>Fonte: incassi lordi verificati e quote documentali · Fotografia {new Date(snapshot.fotografia).toLocaleString('it-IT')}.
      {' '}{snapshot.storici_da_riconciliare} movimenti nel registro storico non fatturati, esclusi da questi totali per evitare duplicazioni.</p>}
  </>
  return <section aria-label="Incassi e fatturazione" style={{ border: '1px solid var(--ao-border)', borderRadius: 8, padding: 12, marginBottom: 16 }}>
    <h3>Incassi e fatturazione</h3>{compatta ? <details><summary>Copertura fiscale degli incassi — quattro indicatori e fonti</summary>{comune}</details> : comune}
    <button type="button" ref={ritorno} onClick={() => setDettaglio(true)}>Dettaglio per cliente e cantiere</button>
    {dettaglio && <VistaOperativa icona="ReceiptText" titolo="Incassi e fatturazione" etichettaRitorno="← Torna a Economia generale" onChiudi={() => setDettaglio(false)} ritornoFocusRef={ritorno}>
      {comune}
      <fieldset><legend>Filtra posizioni</legend>
        <label>Cerca <input type="search" value={cerca} onChange={e => { setCerca(e.target.value); setPagina(0) }} /></label>{' '}
        <label>Cliente <select value={cliente} onChange={e => { setCliente(e.target.value); setPagina(0) }}><option value="">Tutti</option>{clienti.map(c => <option key={c}>{c}</option>)}</select></label>{' '}
        <label>Cantiere <select value={cantiere} onChange={e => { setCantiere(e.target.value); setPagina(0) }}><option value="">Tutti</option>{cantieri.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select></label>{' '}
        <label>Copertura <select value={stato} onChange={e => { setStato(e.target.value); setPagina(0) }}><option value="tutti">Tutte</option><option value="fatturato">Con quota fatturata</option><option value="senza">Senza fattura collegata</option><option value="riconciliare">Copertura documentale da verificare</option></select></label>
      </fieldset>
      <p>{selezionate.length} movimenti · Pagina {corrente + 1} di {totalePagine}</p>
      <button type="button" disabled={corrente === 0} onClick={() => setPagina(corrente - 1)}>Precedente</button>{' '}
      <button type="button" disabled={corrente + 1 >= totalePagine} onClick={() => setPagina(corrente + 1)}>Successiva</button>
      <div role="region" aria-label="Movimenti incassi" tabIndex={0} style={{ overflowX: 'auto' }}>
        <table><caption>Un UUID per pagamento; collegare una fattura non crea un altro incasso</caption><thead><tr>{['Cliente / cantiere', 'Data / metodo', 'Lordo ricevuto', 'Fatturato', 'Senza fattura', 'Copertura documentale da verificare', 'Documenti e stato fiscale', 'Note'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{selezionate.slice(corrente * 20, corrente * 20 + 20).map(r => <tr key={r.id}>
            <td>{r.cliente}<br />{r.cantiere ?? r.cantiere_id ?? 'Attribuzione gestionale facoltativa'}</td><td><DateLabel value={r.data}/><br />{r.metodo}<br />Fonte: {r.fonte}</td>
            <td>{euro(r.totale)}</td><td>{euro(r.fatturato)}</td><td>{euro(r.senzaFattura)}</td><td>{euro(r.riconciliare)}</td>
            <td>{r.quote.length ? r.quote.map(q => <p key={q.id}>Fattura {q.numero ?? q.fattura_id}: {euro(centesimi(q.importo) ?? 0)}{q.revocata ? ' · collegamento revocato' : q.valida ? ' · copertura valida' : ' · da verificare'}</p>) : 'Nessuna fattura collegata'}
              <p>Stato fiscale: {r.fiscale.stato}{r.fiscale.termine ? ` · Termine ${r.fiscale.termine}` : ''}</p>
              <p>Destinazione: {r.imputazione}. Nessun saldo netto calcolato dal lordo.</p></td>
            <td>{r.nota && <details><summary>Leggi nota</summary><p>{r.nota}</p></details>}<button type="button" disabled={!snapshot || !r.acconto_id} onClick={() => setNotaId(r.acconto_id)}>Annota scelta gestionale</button></td>
          </tr>)}</tbody></table>
      </div>
    </VistaOperativa>}
    {notaId && snapshot && <AccontoCompilazioneVista key={`${snapshot.autore}:${notaId}`} id={notaId} utenteId={snapshot.autore} annotazioneGestionale
      onChiudi={() => setNotaId(null)} onPersistito={async () => { setRichiesta(r => r + 1) }} />}
  </section>
}
