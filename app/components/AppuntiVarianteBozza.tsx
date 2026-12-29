'use client'

import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { IconaApp } from '../design/IconaApp'
import VistaOperativa from './VistaOperativa'

type Props = {
  cantiereId?: string
  supabase: SupabaseClient
  variante: { id: string; titolo: string | null; descrizione: string; stato: 'bozza' }
  disabilitato: boolean
  onSalvati: (testo: string) => void
}

export default function AppuntiVarianteBozza({ cantiereId, supabase, variante, disabilitato, onSalvati }: Props) {
  const [iniziale, setIniziale] = useState<string | null>(null)
  const [testo, setTesto] = useState('')
  const [occupato, setOccupato] = useState(false)
  const [errore, setErrore] = useState('')
  const [esito, setEsito] = useState('')
  const azione = useRef<HTMLButtonElement>(null)
  const invio = useRef(false)
  const attivo = useRef(false)
  async function importaComputo() {
    if (!cantiereId || occupato || invio.current) return
    setOccupato(true)
    setErrore('')
    try {
      const {chiaveVariante} = await import('./quaderno/collegamento3d')
      const {data} = await supabase.auth.getUser()
      const righe = data.user && sessionStorage.getItem(chiaveVariante(data.user.id,cantiereId))
      if (!righe) throw Error('Apri il Quaderno 3D di questo cantiere e invia il computo a Variante nella stessa scheda.')
      if (testo.includes(righe)) throw Error('Il computo è già negli appunti.')
      const dopo = [testo,righe].filter(Boolean).join('\n\n')
      if (dopo.length > 100000) throw Error('Gli appunti supererebbero 100.000 caratteri.')
      if (attivo.current && window.confirm('Aggiungere il computo 3D alla bozza? Potrai verificarlo prima di salvare.')) setTesto(dopo)
    } catch (e) { setErrore(e instanceof Error ? e.message : 'Importazione non riuscita.') }
    finally { setOccupato(false) }
  }
  const modificato = iniziale !== null && testo !== iniziale

  useEffect(() => {
    attivo.current = true
    return () => { attivo.current = false }
  }, [])
  useEffect(() => {
    if (!modificato) return
    const avvisa = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', avvisa)
    return () => window.removeEventListener('beforeunload', avvisa)
  }, [modificato])

  function chiudi() {
    if (invio.current || (modificato && !window.confirm('Scartare le modifiche agli appunti?'))) return
    setIniziale(null)
  }

  async function salva() {
    if (invio.current || disabilitato || !modificato || !testo.trim() || testo.length > 100000) return
    const conflitto = 'Gli appunti sono cambiati. Copia le tue correzioni e riapri la variante prima di riprovare.'
    if (iniziale !== variante.descrizione) { setErrore(conflitto); return }
    invio.current = true
    setOccupato(true)
    setErrore('')
    try {
      const { data, error } = await supabase.rpc('modifica_appunti_variante_bozza', {
        p_variante_id: variante.id, p_descrizione_precedente: iniziale, p_descrizione: testo
      })
      if (!attivo.current) return
      if (error?.code === '40001') { setErrore(conflitto); return }
      if (error?.code === '42501' || error?.code === '22023') {
        setErrore('Verifica i permessi del cantiere e che la variante sia ancora in bozza.')
        return
      }
      if (error || data?.id !== variante.id || data.stato !== 'bozza' || data.descrizione !== testo) throw Error()
      onSalvati(testo)
      setIniziale(null)
      setEsito('Appunti salvati. Le lavorazioni sono rimaste invariate.')
    } catch {
      if (attivo.current) setErrore('Salvataggio non confermato. Copia il testo e ricarica la variante per verificare.')
    } finally {
      invio.current = false
      if (attivo.current) setOccupato(false)
    }
  }

  return <>
    <button data-guida="va-appunti" type="button" ref={azione} disabled={disabilitato || occupato} onClick={() => {
      setIniziale(variante.descrizione)
      setTesto(variante.descrizione)
      setErrore('')
      setEsito('')
    }}><IconaApp nome="Pencil" /> Modifica appunti</button>
    {esito && <p role="status">{esito}</p>}
    {iniziale !== null && <VistaOperativa titolo="Modifica appunti" icona="NotebookPen"
      contesto={variante.titolo || 'Variante in bozza'} etichettaRitorno="Torna alla variante"
      onChiudi={chiudi} occupata={occupato} ritornoFocusRef={azione}>
      <div data-guida-scope="va-appunti">
      {cantiereId && <button type="button" disabled={occupato || disabilitato} onClick={() => void importaComputo()}>Importa da 3D</button>}
      <p>Qui modifichi solo gli appunti della variante. I Quaderni collegati, le lavorazioni e il preventivo restano invariati.</p>
      <label>Appunti per l’AI
        <textarea data-guida="va-testo" value={testo} maxLength={100000} rows={16} disabled={occupato}
          onChange={e => setTesto(e.target.value)}
          style={{ display: 'block', marginBlock: 10, padding: 12, boxSizing: 'border-box', width: '100%', fontSize: 16, lineHeight: 1.5, resize: 'vertical' }} />
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button data-guida="va-salva-appunti" type="button" data-visual-action="primary" onClick={() => void salva()}
          disabled={occupato || disabilitato || !modificato || !testo.trim() || testo.length > 100000}>
          <IconaApp nome="Save" /> {occupato ? 'Salvataggio…' : 'Salva appunti'}
        </button>
        <button data-guida="va-annulla-appunti" type="button" disabled={occupato} onClick={chiudi}>Annulla</button>
      </div>
      {errore && <p role="alert">{errore}</p>}
    </div>
    </VistaOperativa>}
  </>
}
