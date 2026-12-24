'use client'

import MoneyLabel from '../design/final/MoneyLabel';
import { pulsanteImpresa, spuntaImpresa, campoImpresa, etichettaImpresa } from './incassiImpresaStili'

import { useEffect, useRef, useState } from 'react'
import IncassiSempliciTable from './IncassiSempliciTable'
import { filtraIncassi, filtriIncassi, statoFattura, type FiltroIncassi } from '../engines/contabilita-ditta/filtriIncassi'
import { scegliSituazione, situazioneDichiarata } from '../engines/contabilita-ditta/dichiarazioniIncassi'
import VistaOperativa from './VistaOperativa'
import BozzeContabili from './BozzeContabili'
import PagamentoImpresaForm, { operazioneIniziale } from './PagamentoImpresaForm'
import AttribuzioneIncassoImpresa from './AttribuzioneIncassoImpresa'
import ContrattoFiscalePanel from './ContrattoFiscalePanel'
import { impreseContabili, leggiIncassiImpresa, pianoPagamentiImpresa, problemiOperazione, residuoImpresa, senzaAttestazioni, type ImpresaContabile, type OperazioneIncasso, type SnapshotImpresa } from '../engines/contabilita-ditta/incassiImpresa'
import type { ClientRiconciliazione } from '../engines/contabilita-ditta/riconciliazioneUnificata'
import type { Periodo } from '../engines/contabilita-ditta/riepilogo'

export default function IncassiImpresaOperativa({ client, periodo, onAggiorna }: { client: ClientRiconciliazione; periodo: Periodo; onAggiorna?: () => void | Promise<void> }) {
  const [aperta, setAperta] = useState(false), [busy, setBusy] = useState(false), [messaggio, setMessaggio] = useState('')
  const [imprese, setImprese] = useState<ImpresaContabile[]>([]), [impresa, setImpresa] = useState(''), [snapshot, setSnapshot] = useState<SnapshotImpresa | null>(null)
  const [operazioni, setOperazioni] = useState<Record<string, OperazioneIncasso>>({}), [selezionate, setSelezionate] = useState<string[]>([])
  const [attesta, setAttesta] = useState(false), [pendente, setPendente] = useState<string | null>(null), [cerca, setCerca] = useState(''), [pagina, setPagina] = useState(0)
  const [filtro, setFiltro] = useState<FiltroIncassi>('Da incassare')
  function cambiaVista(vista: FiltroIncassi, ricerca: string) {
    setFiltro(vista); setCerca(ricerca); setPagina(0); setSelezionate([]); setAttesta(false)
  }
  const blocco = useRef(false)
  const sessione = useRef(0)
  useEffect(() => {
    sessione.current++
    const sub = client.auth?.onAuthStateChange(event => { if (event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') return;sessione.current++;setAperta(false);setSnapshot(null);setImprese([]);setImpresa('');setOperazioni({});setSelezionate([]);setAttesta(false);setPendente(null) })
    return () => { sub?.data.subscription.unsubscribe() }
  }, [client])
  const key = (s: SnapshotImpresa) => `artecna-incassi-impresa:${s.autore}:${s.impresa}:pendente`
  async function rileggi(id: string) {
    const versione = sessione.current
    const s = await leggiIncassiImpresa(client, id, periodo.da, periodo.a)
    if (versione !== sessione.current) throw Error('Sessione cambiata: riapri la lettura autorizzata.')
    setSnapshot(s); setImpresa(id); setOperazioni(Object.fromEntries(s.fatture.map(f => [f.id, operazioneIniziale(f, s.pagamenti)]))); setSelezionate([]); setAttesta(false)
    setPendente(localStorage.getItem(key(s)))
  }
  async function azione(fn: () => Promise<void>) { if (blocco.current) return; blocco.current = true; setBusy(true); setMessaggio(''); try { await fn() } catch (e) { setMessaggio(e instanceof Error ? e.message : 'Operazione non confermata: verifica l’esito prima di riprovare.') } finally { blocco.current = false; setBusy(false) } }
  const selezionateFatture = snapshot?.fatture.filter(f => selezionate.includes(f.id)) ?? []
  const richiedeAttestazione = selezionateFatture.some(f => operazioni[f.id]?.documentata)
  const piano = pianoPagamentiImpresa(selezionateFatture.map(f => operazioni[f.id]), snapshot?.pagamenti ?? [], snapshot?.fatture ?? [])
  const problemi = [...selezionateFatture.flatMap(f => problemiOperazione(operazioni[f.id], f, snapshot!.pagamenti)), ...piano.problemi]
  function riprendiBozza(d: Record<string, unknown>) {
    if (!snapshot || !d.operazioni || typeof d.operazioni !== 'object' || Array.isArray(d.operazioni) || !Array.isArray(d.selezionate)) throw Error('Bozza non compatibile: conserva l’originale e verifica la versione.')
    const originali = senzaAttestazioni(d.operazioni as Record<string, OperazioneIncasso>)
    const next: Record<string, OperazioneIncasso> = {}
    for (const f of snapshot.fatture) {
      const op = originali[f.id]
      if (op && (op.fattura !== f.id || typeof op.quota !== 'string' || !op.cliente || typeof op.cliente.identificativo !== 'string' || typeof op.cliente.fonte !== 'string')) throw Error('Proposta da verificare: nessuna attestazione ripristinata.')
      next[f.id] = op ? { ...op, documentata: false, cliente: { ...op.cliente, verificato: false }, nuovo: op.nuovo ? { ...op.nuovo, verificato: false } : undefined } : operazioneIniziale(f, snapshot.pagamenti)
    }
    cambiaVista('Tutte', '')
    setOperazioni(next);setSelezionate(d.selezionate.filter((id): id is string => typeof id === 'string' && snapshot.fatture.some(f => f.id === id && statoFattura(f) !== 'Incassate' && (residuoImpresa(f) ?? 0) > 0 && !!f.data)));setAttesta(false);setMessaggio('Bozza ripresa. Rivalida le quote sulle fonti correnti e ripeti le attestazioni documentali.')
  }
  async function conferma(dichiarazione = false) {
    if (!snapshot || !(attesta || dichiarazione && !richiedeAttestazione) || pendente || !selezionateFatture.length || problemi.length) return
    const fresh = await leggiIncassiImpresa(client, impresa, periodo.da, periodo.a)
    if (fresh.impronta !== snapshot.impronta || fresh.autore !== snapshot.autore || snapshot.da !== periodo.da || snapshot.a !== periodo.a) { await rileggi(impresa); throw Error('Le fonti o il contesto sono cambiati: proposte rilette e attestazioni cancellate. Verifica nuovamente.') }
    const richiesta = crypto.randomUUID(); localStorage.setItem(key(snapshot), richiesta); setPendente(richiesta)
    const r = await client.rpc('conferma_incassi_impresa', { p_richiesta: richiesta, p_impresa: impresa, p_operazioni: selezionateFatture.map(f => operazioni[f.id]), p_impronta: snapshot.impronta, p_attestazione: true })
    if (r.error?.code && ['22023', '23514', '23505', '40001', '40P01', '42501'].includes(r.error.code)) {
      // A PostgreSQL error rolls back the RPC statement. A separate authorized
      // read must also confirm that no result exists before unlocking the form.
      const esito = await client.rpc('leggi_esito_incassi_impresa', { p_impresa: impresa, p_richiesta: richiesta })
      if (!esito.error && esito.data === null) {
        localStorage.removeItem(key(snapshot));setPendente(null);setAttesta(false);setOperazioni(all => senzaAttestazioni(all))
        throw Error(r.error.code === '40001' || r.error.code === '40P01' ? 'Conferma rifiutata per dati concorrenti; nessun esito registrato. Rileggi le fonti e ripeti le verifiche prima di una nuova conferma manuale.' : 'Conferma rifiutata dal database; nessun esito registrato. Verifica quote, date, identità e riferimenti indicati nelle righe. I campi sono conservati; ripeti le attestazioni dopo la correzione.')
      }
    }
    if (r.error || !r.data) throw Error('Esito non confermato. Nessun nuovo tentativo: usa Verifica esito richiesta. Conservati identificativo e storico.')
    localStorage.removeItem(key(snapshot)); setPendente(null); await aggiorna(); setMessaggio('Operazioni confermate. Dichiarazioni, movimenti documentati e stato fiscale restano distinti.')
  }
  async function aggiorna() { await rileggi(impresa);for (const evento of ['artecna-incassi-lordi-aggiornati', 'artecna-clienti-incassi-aggiornati', 'artecna-fatture-emesse-aggiornate']) window.dispatchEvent(new Event(evento));await onAggiorna?.() }
  const gruppi = filtraIncassi(snapshot?.fatture ?? [], cerca)
  const righe = gruppi[filtro]
  const candidati = filtro === 'Incassate' ? [] : gruppi['Da incassare'].filter(f => f.data && !operazioni[f.id]?.documentata)
  function selezionaAperte() {
    const next = { ...operazioni }
    for (const f of candidati) next[f.id] = scegliSituazione(next[f.id], f, 'interamente_incassata')
    setOperazioni(next)
    setSelezionate(candidati.map(f => f.id))
    setAttesta(false)
  }
  const corrente = Math.min(pagina, Math.max(0, Math.ceil(righe.length / 10) - 1))
  return <>
    <button style={pulsanteImpresa} type="button" onClick={() => { cambiaVista('Da incassare', ''); setAperta(true); void azione(async () => { const all = await impreseContabili(client); setImprese(all); if (all.length === 1) await rileggi(all[0].id) }) }}>Gestisci incassi e fatture d’impresa</button>
    {aperta && <VistaOperativa icona="Wallet" titolo="Incassi d’impresa" etichettaRitorno="Torna alla quadratura" onChiudi={() => setAperta(false)} occupata={busy}>
      <p>Il cantiere è facoltativo. Conferma soltanto quanto effettivamente ricevuto; una fattura o un numero SdI non dimostrano il pagamento.</p>
      {imprese.length > 1 && <label style={etichettaImpresa}>Impresa <select style={campoImpresa} value={impresa} disabled={busy || !!pendente} onChange={e => void azione(() => rileggi(e.target.value))}><option value="">Seleziona impresa autorizzata</option>{imprese.map(i => <option key={i.id} value={i.id}>{i.denominazione}</option>)}</select></label>}
      {messaggio && <p role="status">{messaggio}</p>}
      {snapshot && <>
        <p>Periodo documenti: {snapshot.da} → {snapshot.a}. I pagamenti disponibili mantengono la propria data effettiva.</p>
        <button style={pulsanteImpresa} type="button" disabled={busy || !!pendente} onClick={() => void azione(() => rileggi(impresa))}>Rileggi fonti e azzera conferme</button>
        <BozzeContabili client={client} impresa={impresa} tipo="incassi" disabled={busy || !!pendente} dati={{ operazioni, selezionate, periodo }} onRiprendi={riprendiBozza} />
        {pendente ? <section role="alert"><p>Richiesta {pendente} da verificare. Nessuna nuova conferma consentita.</p><button style={pulsanteImpresa} type="button" disabled={busy} onClick={() => void azione(async () => { const r = await client.rpc('leggi_esito_incassi_impresa', { p_impresa: impresa, p_richiesta: pendente }); if (r.error || !r.data) throw Error('Esito non disponibile: richiesta conservata; serve diagnosi READ ONLY.'); localStorage.removeItem(key(snapshot)); setPendente(null); await rileggi(impresa); setMessaggio('Esito registrato ritrovato. Nessuna operazione ripetuta.') })}>Verifica esito richiesta</button></section> : <>
          <label style={etichettaImpresa}>Cerca fattura o cliente <input style={campoImpresa} type="search" value={cerca} onChange={e => { cambiaVista(filtro, e.target.value) }} /></label>
          <div role="group" aria-label="Filtra per incasso">
            {filtriIncassi.map(v => <button key={v} type="button" disabled={busy} aria-pressed={v === filtro}
              style={{ ...pulsanteImpresa, ...(v === filtro ? { background: '#143e65', color: '#fff', fontWeight: 700 } : {}) }}
              onClick={() => cambiaVista(v, cerca)}>{v} ({gruppi[v].length})</button>)}
          </div>
          {gruppi.verifica.length > 0 && <p>Documenti da verificare o fuori selezione automatica: {gruppi.verifica.length}. Visibili in «Tutte».</p>}
          {!righe.length ? <p role="status">{filtro === 'Da incassare' ? 'Nessuna fattura da incassare' : 'Nessun risultato'}{cerca ? ' per questa ricerca' : ''}.</p> : <>
          {righe.length > 10 && <><p>Pagina {corrente + 1} di {Math.max(1, Math.ceil(righe.length / 10))}</p>
          <button style={pulsanteImpresa} type="button" disabled={!corrente} onClick={() => setPagina(corrente - 1)}>Precedente</button><button style={pulsanteImpresa} type="button" disabled={(corrente + 1) * 10 >= righe.length} onClick={() => setPagina(corrente + 1)}>Successiva</button></>}
          <p>Incassi dichiarati sulle fatture visualizzate: {(righe.reduce((n, f) => n + (situazioneDichiarata(f).dichiarato ?? 0), 0) / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })}. Non sommare alle quote dello stesso pagamento; gli importi senza data non appartengono a un periodo finanziario.</p>
          {filtro !== 'Incassate' && <button type="button" style={pulsanteImpresa} disabled={busy || !candidati.length}
            onClick={selezionaAperte}>Seleziona come interamente incassate · solo da incassare su tutte le pagine ({candidati.length})</button>}
          <IncassiSempliciTable filtriAttivi disabled={busy} righe={righe.slice(corrente * 10, corrente * 10 + 10).map(f => ({ key: f.id, fattura: f, operazione: operazioni[f.id] ?? operazioneIniziale(f, snapshot.pagamenti), selezionata: selezionate.includes(f.id) }))} onSelect={(id, value) => { setSelezionate(all => value ? [...new Set([...all, id])] : all.filter(k => k !== id));setAttesta(false) }} onChange={(id, op) => { setOperazioni(all => ({ ...all, [id]: op }));setAttesta(false) }} />
          <details><summary>Dettagli avanzati di ogni fattura, documentazione e ripartizioni</summary>
          {righe.slice(corrente * 10, corrente * 10 + 10).map(f => <article key={f.id} style={{ marginBlock: 12 }}>
            <label style={etichettaImpresa}><input style={spuntaImpresa} type="checkbox" checked={selezionate.includes(f.id)} disabled={busy || !f.data || residuoImpresa(f) === null || residuoImpresa(f) === 0} onChange={e => { setSelezionate(s => e.target.checked ? [...s, f.id] : s.filter(id => id !== f.id)); setAttesta(false) }} />Includi fattura {f.numero}</label>
            <PagamentoImpresaForm fattura={f} pagamenti={snapshot.pagamenti} value={operazioni[f.id] ?? operazioneIniziale(f, snapshot.pagamenti)} disabled={busy} onChange={op => { setOperazioni(all => ({ ...all, [f.id]: op })); setAttesta(false) }} />
            <details><summary>Evidenze SdI, storico e rettifiche</summary><ContrattoFiscalePanel id={f.id} client={client} onAggiornato={() => rileggi(impresa)} /></details>
          </article>)}
          </details></>}<p>{selezionate.length} fatture selezionate. Solo le quote documentate generano movimenti verificati; nessuna chiusura SdI automatica.</p>
          {piano.gruppi.map(g => <p key={g.identita + g.riferimento}>{g.esistente ? 'Riutilizzo pagamento esistente' : 'Unico pagamento documentato proposto'}: {g.riferimento} · disponibilità <MoneyLabel fixed={(g.importo / 100).toFixed(2)}/> · quote <MoneyLabel fixed={(g.quote / 100).toFixed(2)}/> su {g.fatture.length} fatture.</p>)}
          {piano.problemi.map(p => <p role="alert" key={p}>{p}</p>)}
          {richiedeAttestazione && <label style={etichettaImpresa}><input style={spuntaImpresa} type="checkbox" checked={attesta} disabled={busy} onChange={e => setAttesta(e.target.checked)} />Ho verificato le fonti e le conseguenze delle operazioni selezionate</label>}
          <button style={pulsanteImpresa} type="button" disabled={busy || richiedeAttestazione && !attesta || !selezionate.length || !!problemi.length} onClick={() => void azione(() => conferma(true))}>{richiedeAttestazione ? 'Conferma complessiva' : 'Conferma incassi dichiarati'}</button>
          <AttribuzioneIncassoImpresa client={client} snapshot={snapshot} disabled={busy} onAggiorna={aggiorna} />
        </>}
      </>}
    </VistaOperativa>}
  </>
}
