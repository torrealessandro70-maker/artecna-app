'use client'

import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { anteprimaRicarico, salvaRicarico, type BozzaRicarico, type RigaRicarico } from '../engines/economia/ricaricoMateriali'

const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
const unitario = (n: number | null) => n === null ? '—' : n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 6 })
const azione = { minHeight: 44, background: 'var(--ao-action)', color: 'var(--ao-on-action)' }

export default function RicaricoMaterialiEconomia({ raccolta, righe, bloccato, onInvio, onRileggi, onEsito, setAnteprima }: {
  raccolta: BozzaRicarico; righe: readonly RigaRicarico[]; bloccato: boolean
  setAnteprima: (attiva: boolean) => void; onInvio: (busy: boolean) => void; onRileggi: () => Promise<void>; onEsito: (esito: string) => void
}) {
  const [percentuale, setPercentuale] = useState('')
  const [conferma, setConferma] = useState(false)
  const [salvate, setSalvate] = useState<number | null>(null)
  const [rileggi, setRileggi] = useState(false)
  const attiva = useRef(true), lock = useRef(false)
  useEffect(() => { attiva.current = true; return () => { attiva.current = false } }, [])
  const visibile = raccolta.stato === 'bozza' && righe.some(r => r.tipo === 'materiale')

  let piano: ReturnType<typeof anteprimaRicarico> | undefined, errore = ''
  if (percentuale.trim()) {
    try { piano = anteprimaRicarico(raccolta, righe, percentuale) }
    catch (e) { errore = e instanceof Error ? e.message : 'Impossibile calcolare il ricarico.' }
  }
  const daConfermare = visibile && !!piano?.modifiche.length
  useEffect(() => {
    setAnteprima(daConfermare)
    return () => setAnteprima(false)
  }, [daConfermare, setAnteprima])
  if (!visibile) return null
  const disabilitato = bloccato || salvate !== null || rileggi
  async function salva() {
    if (lock.current || disabilitato || !conferma || !piano?.modifiche.length) return
    lock.current = true
    setSalvate(0); onInvio(true)
    try {
      const esito = await salvaRicarico(supabase, raccolta, righe, percentuale, () => attiva.current, setSalvate)
      if (attiva.current) onEsito(esito)
    } catch {
      if (attiva.current) onEsito('Salvataggio non verificato. Controlla la raccolta prima di riprovare.')
    } finally {
      // Una sola rilettura dopo il gruppo, anche in caso di conferma parziale.
      try { if (attiva.current) await onRileggi() }
      catch { /* Il pulsante di rilettura resta disponibile finché non arriva la nuova revisione. */ }
      if (attiva.current) { setRileggi(true); setSalvate(null) }
      onInvio(false)
    }
  }

  return <section aria-label="Ricarico materiali" style={{ margin: '16px 0', padding: 14, borderRadius: 10, border: '1px solid var(--ao-border)', overflowWrap: 'anywhere' }}>
    <h5 style={{ fontSize: 16, margin: 0 }}>Ricarico materiali</h5>
    <p style={{ margin: '6px 0 12px' }}>Il ricarico si calcola sempre sul prezzo originario di ciascun materiale. Per ripristinarlo inserisci 0%. Manodopera e costi restano invariati.</p>
    <div style={{ display: 'flex', alignItems: 'end', flexWrap: 'wrap', gap: 10 }}>
      <label style={{ minWidth: 0 }}>Ricarico (%)
        <input data-guida="va-ricarico" inputMode="decimal" placeholder="Es. 20" value={percentuale} aria-invalid={!!errore}
          disabled={disabilitato} style={{ display: 'block', width: 140, minHeight: 44, fontSize: 16 }}
          onChange={e => { setPercentuale(e.target.value); setConferma(false) }} />
      </label>
      {!conferma && !rileggi && <button type="button" data-guida="va-applica-ricarico" style={azione}
        disabled={disabilitato || !piano?.modifiche.length} onClick={() => setConferma(true)}>Applica a tutti i materiali</button>}
      {percentuale && !conferma && !rileggi && <button data-guida="va-annulla-ricarico" type="button" disabled={disabilitato} onClick={() => setPercentuale('')}>Chiudi anteprima</button>}
    </div>
    {errore && <p role="alert">{errore}</p>}
    {piano && !rileggi && <>
      <div aria-live="polite">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 26px', margin: '12px 0' }}>
          <div>Materiali attuali<br/><strong>{euro(piano.attuale)}</strong></div>
          <div>Materiali dopo il ricarico<br/><strong>{euro(piano.nuovo)}</strong></div>
          <div>Variazione<br/><strong>{piano.nuovo > piano.attuale ? '+' : ''}{euro(piano.nuovo - piano.attuale)}</strong></div>
          <div>Totale {piano.parziale ? 'parziale ' : ''}bozza<br/><strong>{euro(piano.totaleBozza)}</strong></div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 20px', marginBottom: 8 }}>
          <span>Da aggiornare · {piano.modifiche.length}</span>
          <span>Già al prezzo richiesto · {piano.invariate}</span>
          <span>Escluse · {piano.escluse}</span>
        </div>
        {daConfermare && !conferma && <p>Per creare la proposta, salva il ricarico oppure chiudi l’anteprima.</p>}
        {piano.senzaBase.length > 0 && <p>Prezzo originario assente o pari a zero. Restano invariate le righe {piano.senzaBase.join(', ')}.</p>}
        {piano.personalizzate > 0 && <p><strong>Prezzi diversi dall’originale che verranno sostituiti · {piano.personalizzate}</strong></p>}
      </div>
      {piano.modifiche.length > 0 && <details>
        <summary style={{ cursor: 'pointer', padding: '6px 0' }}>Controlla i prezzi per riga</summary>
        <ul style={{ padding: 0, margin: 0, listStyle: 'none' }}>
          {piano.modifiche.map(({ riga, prezzo, totale }) => <li key={riga.id} style={{ borderTop: '1px solid var(--ao-divider)', padding: '8px 0' }}>
            <strong>{riga.ordine} · {riga.descrizione}</strong> · {riga.quantita.toLocaleString('it-IT', { maximumFractionDigits: 6 })} {riga.um}
            <div>Originario {unitario(riga.prezzoOrigine)} · Cliente {unitario(riga.prezzo)} → <strong>{unitario(Number(prezzo))}</strong> · Totale {euro(totale)}</div>
          </li>)}
        </ul>
      </details>}
      {conferma && salvate === null && <div>
        <p>Confermi il ricarico del {percentuale.replace('.', ',')}% su {piano.modifiche.length} {piano.modifiche.length === 1 ? 'riga' : 'righe'}? Salva prima eventuali modifiche alle altre voci. Se il salvataggio si interrompe, i prezzi già confermati restano salvati.</p>
        <button data-guida="va-conferma-ricarico" type="button" disabled={disabilitato} style={azione} onClick={() => void salva()}>Conferma e salva</button>{' '}
        <button data-guida="va-annulla-ricarico" type="button" disabled={disabilitato} onClick={() => { setConferma(false); setPercentuale('') }}>Annulla</button>
      </div>}
      {salvate !== null && <p role="status">Salvataggio materiali · {salvate} di {piano.modifiche.length}</p>}
    </>}
    {rileggi && <button data-guida="va-rileggi-raccolta" type="button" disabled={bloccato} onClick={() => void onRileggi()}>Rileggi raccolta</button>}
  </section>
}
