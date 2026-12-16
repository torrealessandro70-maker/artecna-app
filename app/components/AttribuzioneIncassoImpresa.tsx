'use client'

import DateLabel from '../design/final/DateLabel';
import { pulsanteImpresa, spuntaImpresa, campoImpresa, etichettaImpresa } from './incassiImpresaStili'

import { useState } from 'react'
import type { ClientRiconciliazione } from '../engines/contabilita-ditta/riconciliazioneUnificata'
import type { SnapshotImpresa } from '../engines/contabilita-ditta/incassiImpresa'
type Gestione = { id: string; nome: string; acconti: { id: string; descrizione: string; importo: number }[] }
export default function AttribuzioneIncassoImpresa({ client, snapshot, onAggiorna, disabled }: { client: ClientRiconciliazione; snapshot: SnapshotImpresa; onAggiorna: () => Promise<void>; disabled: boolean }) {
  const [gestioni, setGestioni] = useState<Gestione[]>([]), [incasso, setIncasso] = useState(''), [cantiere, setCantiere] = useState(''), [acconto, setAcconto] = useState(''), [fattura, setFattura] = useState('')
  const [busy, setBusy] = useState(false), [messaggio, setMessaggio] = useState(''), [conferma, setConferma] = useState(false)
  const site = gestioni.find(c => c.id === cantiere)
  async function esegui(fn: () => Promise<void>) { if (disabled || busy) return;setBusy(true);setMessaggio('');try { await fn() } catch { setMessaggio('Attribuzione non confermata. Rileggi lo stato prima di riprovare; nessun nuovo pagamento richiesto.') } finally { setBusy(false);setConferma(false) } }
  return <details><summary>Attribuzione gestionale successiva</summary>
    <p>Associa un pagamento esistente e, se appropriato, la fattura. Non crea denaro, non cambia contratto, SAL o imponibile. Le imputazioni contrattuali restano nel motore unificato.</p>
    <button style={pulsanteImpresa} type="button" disabled={disabled || busy} onClick={() => void esegui(async () => { const r = await client.rpc('leggi_gestioni_incassi_impresa', { p_impresa: snapshot.impresa });if (r.error || !Array.isArray(r.data)) throw Error();setGestioni(r.data as Gestione[]) })}>Leggi cantieri e acconti autorizzati</button>
    <label style={etichettaImpresa}>Pagamento esistente <select style={campoImpresa} value={incasso} disabled={disabled || busy} onChange={e => { setIncasso(e.target.value);setConferma(false) }}><option value="">Seleziona</option>{snapshot.pagamenti.map(p => <option key={p.id} value={p.id}><DateLabel value={p.data}/> · {p.importo.toFixed(2)} · {p.riferimento}</option>)}</select></label>
    <label style={etichettaImpresa}>Cantiere <select style={campoImpresa} value={cantiere} disabled={disabled || busy} onChange={e => { setCantiere(e.target.value);setAcconto('');setConferma(false) }}><option value="">Seleziona</option>{gestioni.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
    <label style={etichettaImpresa}>Acconto facoltativo <select style={campoImpresa} value={acconto} disabled={disabled || busy} onChange={e => { setAcconto(e.target.value);setConferma(false) }}><option value="">Nessun acconto</option>{site?.acconti.map(a => <option key={a.id} value={a.id}>{a.descrizione} · {a.importo.toFixed(2)}</option>)}</select></label>
    <label style={etichettaImpresa}>Fattura collegata da attribuire <select style={campoImpresa} value={fattura} disabled={disabled || busy} onChange={e => { setFattura(e.target.value);setConferma(false) }}><option value="">Solo il pagamento</option>{snapshot.fatture.filter(f => f.quote.some(q => !q.revocata && q.incasso_id === incasso)).map(f => <option key={f.id} value={f.id}>{f.numero} · {f.cliente}</option>)}</select></label>
    <label style={etichettaImpresa}><input style={spuntaImpresa} type="checkbox" checked={conferma} disabled={disabled || busy} onChange={e => setConferma(e.target.checked)} />Ho verificato l’identità delle registrazioni e l’attribuzione gestionale</label>
    <button style={pulsanteImpresa} type="button" disabled={disabled || busy || !conferma || !incasso || !cantiere} onClick={() => void esegui(async () => { const r = await client.rpc('attribuisci_gestione_incasso', { p_richiesta: crypto.randomUUID(), p_impresa: snapshot.impresa, p_incasso: incasso, p_cantiere: cantiere, p_acconto: acconto || null, p_fattura: fattura || null, p_impronta: snapshot.impronta });if (r.error || !r.data) throw Error();await onAggiorna();setMessaggio('Attribuzione confermata sul pagamento esistente. Nessun secondo incasso.') })}>Conferma attribuzione gestionale</button>
    {messaggio && <p role="status">{messaggio}</p>}
  </details>
}
