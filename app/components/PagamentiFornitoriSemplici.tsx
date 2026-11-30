'use client'

import { useMemo, useState } from 'react'
import { quadroFornitori, operazioneFornitore, STATI_FORNITORI, type StatoFornitore } from '../engines/contabilita-ditta/pagamentiSemplici'
import type { Fonti, Periodo } from '../engines/contabilita-ditta/riepilogo'

export type ClientPagamentiSemplici = { rpc: (nome: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }> }
const euro = (v: number | null) => v === null ? 'Da verificare' : (v / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
const etichette: Record<StatoFornitore, string> = { interamente_pagata: 'Interamente pagata', parzialmente_pagata: 'Parzialmente pagata', non_pagata: 'Non ancora pagata', da_verificare: 'Da verificare' }
export default function PagamentiFornitoriSemplici({ fonti, periodo, client, onAggiornato }: { fonti: Fonti; periodo?: Periodo; client?: ClientPagamentiSemplici; onAggiornato?: () => void }) {
  const [ricerca, setRicerca] = useState(''), [fornitore, setFornitore] = useState(''), [da, setDa] = useState(''), [a, setA] = useState('')
  const [scelte, setScelte] = useState<Record<string, { stato: StatoFornitore; importo: string; data?: string; metodo?: string; riferimento?: string }>>({})
  const [errore, setErrore] = useState(''), [attesa, setAttesa] = useState(false)
  const [richiesta, setRichiesta] = useState<string | null>(null)
  const quadro = useMemo(() => quadroFornitori(fonti.fatture_fornitori.righe, fonti.pagamenti_fornitori.righe, periodo), [fonti, periodo])
  const pronta = fonti.fatture_fornitori.stato === 'pronta' && fonti.pagamenti_fornitori.stato === 'pronta'
  const righe = quadro.righe.filter(r => (!fornitore || r.fattura.fornitore === fornitore) && (!da || String(r.fattura.data_fattura) >= da) && (!a || String(r.fattura.data_fattura) <= a) && `${r.fattura.fornitore} ${r.fattura.numero_fattura}`.toLowerCase().includes(ricerca.toLowerCase()))
  const selezionate = quadro.righe.filter(r => scelte[String(r.fattura.id)])
  let problema = ''
  try { selezionate.forEach(r => operazioneFornitore(r, scelte[String(r.fattura.id)].stato, scelte[String(r.fattura.id)].importo, scelte[String(r.fattura.id)])) } catch (e) { problema = e instanceof Error ? e.message : 'Verifica gli importi' }
  async function conferma() {
    if (!client || attesa || !pronta || problema || !selezionate.length) return
    setAttesa(true); setErrore('')
    const idRichiesta = richiesta ?? crypto.randomUUID(); setRichiesta(idRichiesta)
    try {
      const operazioni = selezionate.map(r => operazioneFornitore(r, scelte[String(r.fattura.id)].stato, scelte[String(r.fattura.id)].importo, scelte[String(r.fattura.id)]))
      const result = await client.rpc('dichiara_pagamenti_fornitori', { p_richiesta: idRichiesta, p_operazioni: operazioni })
      if (result.error) throw Error(result.error.message || 'Conferma non riuscita: rileggi i dati autorizzati')
      const esito = result.data as { marker?: string; confermate?: number }
      if (esito?.marker !== 'ARTECNA_FORNITORI_DICHIARATI' || esito.confermate !== operazioni.length) throw Error('Esito non verificabile: rileggi prima di qualsiasi nuova conferma')
      setScelte({}); setRichiesta(null); onAggiornato?.()
      window.dispatchEvent(new Event('artecna-fornitori-pagamenti-aggiornati'))
    } catch (e) { setErrore(e instanceof Error ? e.message : 'Esito incerto: rileggi, nessun retry automatico') }
    finally { setAttesa(false) }
  }
  const cambia = (id: string, stato: StatoFornitore, importo = '') => { if (attesa || richiesta) return; setScelte(s => ({ ...s, [id]: { ...s[id], stato, importo } })) }
  return <section aria-label="Pagamenti fornitori semplici">
    <h3>Fatture ricevute — situazione pagamenti</h3>
    <dl style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
      {([['Pagato gestionale consolidato', quadro.pagato], ['Cumulativi storici collegati', quadro.storico], ['Pagamenti dichiarati non sovrapposti', quadro.dichiarato], ['Da pagare secondo dichiarazioni', quadro.residuo]] as const).map(([label, v]) => <div key={label}><dt>{label}</dt><dd>{pronta ? euro(v) : 'Lettura incompleta'}</dd></div>)}
      <div><dt>Pagamenti verificati documentalmente / riconciliati</dt><dd>Non determinabile dalle fonti disponibili</dd></div>
      <div><dt>Debito documentalmente verificabile</dt><dd>Non determinabile dalle sole dichiarazioni</dd></div>
    </dl>
    <p>Importi riferiti alle fatture del periodo, non movimenti di cassa datati. Gli storici restano conservati; non vengono sommati alla dichiarazione dello stesso pagamento.</p>
    {quadro.daVerificare > 0 && <p role="status">{quadro.daVerificare} documenti con informazioni da completare o gestione separata. Il pagato visualizzato è il subtotale disponibile; note di credito e compensazioni non riducono automaticamente i pagamenti.</p>}
    <details><summary>Dichiara pagamenti delle fatture archiviate</summary>
      <label>Cerca fatture <input value={ricerca} onChange={e => setRicerca(e.target.value)} /></label>
      <label>Fornitore <select value={fornitore} onChange={e => setFornitore(e.target.value)}><option value="">Tutti</option>{[...new Set(quadro.righe.map(r => String(r.fattura.fornitore)))].sort().map(f => <option key={f}>{f}</option>)}</select></label>
      <label>Dal <input type="date" value={da} onChange={e => setDa(e.target.value)} /></label><label>Al <input type="date" value={a} onChange={e => setA(e.target.value)} /></label>
      <button type="button" disabled={!pronta || attesa || !!richiesta} onClick={() => { const next = { ...scelte }; for (const r of righe.filter(r => r.idonea && r.residuo !== 0)) next[String(r.fattura.id)] = { stato: 'interamente_pagata', importo: '' }; setScelte(next) }}>Seleziona visibili come interamente pagate</button>
      <div style={{ overflowX: 'auto' }}><table><thead><tr>{['Seleziona', 'Fornitore', 'Numero e data', 'Totale', 'Già registrato', 'Situazione pagamento', 'Residuo gestionale'].map(t => <th key={t}>{t}</th>)}</tr></thead><tbody>{righe.map(r => {
        const id = String(r.fattura.id), scelta = scelte[id]
        return <tr key={id}><td><input type="checkbox" aria-label={`Seleziona fattura ${r.fattura.numero_fattura}`} disabled={!r.idonea || attesa || !!richiesta} checked={!!scelta} onChange={e => { if (e.target.checked) cambia(id, 'interamente_pagata'); else setScelte(s => { const n = { ...s }; delete n[id]; return n }) }} /></td><td>{String(r.fattura.fornitore || 'Da verificare')}</td><td>{String(r.fattura.numero_fattura)} · {String(r.fattura.data_fattura)}</td><td>{euro(r.totale)}</td><td>{euro(r.pagato)}</td><td>{r.problema || <><select aria-label={`Stato fattura ${r.fattura.numero_fattura}`} disabled={attesa || !!richiesta} value={scelta?.stato ?? r.stato} onChange={e => cambia(id, e.target.value as StatoFornitore, scelta?.importo)}>{STATI_FORNITORI.map(s => <option key={s} value={s}>{etichette[s]}</option>)}</select>{scelta?.stato === 'parzialmente_pagata' && <label>Totale effettivamente pagato <input inputMode="decimal" aria-label={`Pagato fattura ${r.fattura.numero_fattura}`} value={scelta.importo} onChange={e => cambia(id, scelta.stato, e.target.value.replace(',', '.'))} /></label>}</>}</td><td>{euro(r.residuo)}{scelta && <details><summary>Dettagli facoltativi</summary>
  <label>Data effettiva <input type="date" disabled={attesa || !!richiesta} value={scelta.data || ''} onChange={e => setScelte(s => ({ ...s, [id]: { ...s[id], data: e.target.value } }))} /></label>
  <label>Modalità <input maxLength={100} disabled={attesa || !!richiesta} value={scelta.metodo || ''} onChange={e => setScelte(s => ({ ...s, [id]: { ...s[id], metodo: e.target.value } }))} /></label>
  <label>CRO/TRN o riferimento <input maxLength={500} disabled={attesa || !!richiesta} value={scelta.riferimento || ''} onChange={e => setScelte(s => ({ ...s, [id]: { ...s[id], riferimento: e.target.value } }))} /></label>
  <p>I riferimenti non attestano da soli la verifica documentale.</p>
  </details>}</td></tr>
      })}</tbody></table></div>
      {problema && <p role="alert">{problema}</p>}{errore && <p role="alert">{errore} — Rileggi i dati prima di riprendere. La stessa richiesta non viene inviata automaticamente.</p>}
      {errore && <button type="button" onClick={() => { setScelte({}); setErrore(''); setRichiesta(null); onAggiornato?.(); window.dispatchEvent(new Event('artecna-fornitori-pagamenti-aggiornati')) }}>Rileggi e ricostruisci la proposta</button>}
      <button type="button" disabled={!client || !pronta || attesa || !selezionate.length || !!problema || !!errore} onClick={() => void conferma()}>Conferma dichiarazioni selezionate ({selezionate.length})</button>
      <p>La conferma registra la dichiarazione del titolare, senza attestare una prova bancaria. Nessuna data di pagamento viene inventata.</p>
      <details><summary>Dettagli avanzati, fonti e storici</summary><p>Data, modalità, CRO/TRN ed evidenze restano facoltativi: consulta il dettaglio debito già esistente per scadenze e saldo gestionale verificato. Questi non costituiscono prova bancaria. Note di credito, compensazioni e rimborsi richiedono una gestione documentata separata.</p><p>{quadro.daVerificare} documenti da verificare; {quadro.orfani.length} storici non attribuibili, esclusi dai totali sulle fatture. Nessun collegamento automatico.</p><ul>{quadro.orfani.map(d => <li key={String(d.id)}>{String(d.fornitore_nome || 'Fornitore da verificare')} · {String(d.id)} · cumulativo conservato {euro(typeof d.importo_pagato === 'number' ? Math.round(d.importo_pagato * 100) : null)}</li>)}</ul></details>
    </details>
  </section>
}
