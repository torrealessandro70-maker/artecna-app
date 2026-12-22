'use client'

import { pulsanteImpresa } from './incassiImpresaStili'

import { useState } from 'react'
import type { ClientRiconciliazione } from '../engines/contabilita-ditta/riconciliazioneUnificata'
import { senzaAttestazioni } from '../engines/contabilita-ditta/incassiImpresa'

export type BozzaContabile = { id: string; tipo: string; revisione: number; aggiornata_at: string; dati?: Record<string, unknown> }
/** Originals stay in the private owner/author-scoped database; no browser localStorage. */
export default function BozzeContabili({ client, impresa, tipo, dati, onRiprendi, disabled = false }: { client: ClientRiconciliazione; impresa: string; tipo: 'bluenext' | 'incassi'; dati: Record<string, unknown>; onRiprendi: (dati: Record<string, unknown>) => void; disabled?: boolean }) {
  const [elenco, setElenco] = useState<BozzaContabile[]>([]), [attuale, setAttuale] = useState<BozzaContabile | null>(null)
  const [busy, setBusy] = useState(false), [messaggio, setMessaggio] = useState(''), [elimina, setElimina] = useState<string | null>(null)
  async function azione(fn: () => Promise<void>) { if (busy || disabled) return; setBusy(true); setMessaggio(''); try { await fn() } catch { setMessaggio('Operazione bozza non confermata. Rileggi le bozze prima di riprovare; nessuna operazione contabile eseguita.') } finally { setBusy(false) } }
  async function leggi() { const r = await client.rpc('leggi_bozze_contabili', { p_impresa: impresa, p_id: null }); if (r.error || !Array.isArray(r.data)) throw Error(); setElenco((r.data as BozzaContabile[]).filter(b => b.tipo === tipo && !/^b1eece10-[0-9a-f]{4}-8[0-9a-f]{3}-a/i.test(b.id))) }
  async function salva() {
    const r = await client.rpc('salva_bozza_contabile', { p_id: attuale?.id ?? crypto.randomUUID(), p_impresa: impresa, p_revisione: attuale?.revisione ?? 0, p_tipo: tipo, p_dati: senzaAttestazioni(dati) })
    if (r.error || !r.data) throw Error(); setAttuale(r.data as BozzaContabile); await leggi(); setMessaggio('Bozza privata salvata. Puoi riprenderla dopo il ricaricamento; conferme e attestazioni dovranno essere ripetute.')
  }
  return <section aria-label="Bozze private">
    <button style={pulsanteImpresa} type="button" disabled={disabled || busy} onClick={() => void azione(salva)}>Salva bozza privata</button>{' '}
    <button style={pulsanteImpresa} type="button" disabled={disabled || busy} onClick={() => void azione(leggi)}>Riprendi una bozza salvata</button>
    <p>Salva prima di ricaricare o lasciare la pagina. Fonti e scelte restano private; la bozza non registra pagamenti.</p>
    {messaggio && <p role="status">{messaggio}</p>}
    {elenco.map(b => <div key={b.id}>
      <span>{b.aggiornata_at} · versione {b.revisione}</span>{' '}
      <button style={pulsanteImpresa} type="button" disabled={disabled || busy} onClick={() => void azione(async () => { const r = await client.rpc('leggi_bozze_contabili', { p_impresa: impresa, p_id: b.id }); const full = (r.data as BozzaContabile[] | null)?.[0]; if (r.error || !full?.dati) throw Error(); setAttuale(full); onRiprendi(senzaAttestazioni(full.dati)); setMessaggio('Fonti ripristinate. Rileggi le proposte e ripeti le verifiche documentali prima di confermare.') })}>Riprendi</button>{' '}
      <button style={pulsanteImpresa} type="button" disabled={disabled || busy} onClick={() => setElimina(b.id)}>Elimina bozza</button>
      {elimina === b.id && <span> Eliminare solo questa bozza? <button style={pulsanteImpresa} type="button" disabled={busy} onClick={() => void azione(async () => { const r = await client.rpc('elimina_bozza_contabile', { p_id: b.id, p_impresa: impresa, p_revisione: b.revisione, p_conferma: true }); if (r.error) throw Error(); if (attuale?.id === b.id) setAttuale(null); setElimina(null); await leggi() })}>Conferma eliminazione bozza</button><button style={pulsanteImpresa} type="button" onClick={() => setElimina(null)}>Annulla</button></span>}
    </div>)}
  </section>
}
