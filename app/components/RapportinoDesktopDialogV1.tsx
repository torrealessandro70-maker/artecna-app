'use client'
import type { PropostaAttivita } from '../engines/rapportini/daAttivita'
import { gruppoHome, gruppiHome } from '../engines/economia/classificazioneCantieri'
import type { Cantiere } from '../types'
import './rapportinoDaAttivita.css'
import PulsanteGuida from '../guida/PulsanteGuida'
import { useMemo, useState } from 'react'
import RapportinoDesktopEditorV1 from './RapportinoDesktopEditorV1'

const ordineNomi = new Intl.Collator('it', { sensitivity: 'base', numeric: true })

type Props = {
  daAttivita?: PropostaAttivita
  cantiereId?: string; data?: string; rapportinoId?: string
  cantieri: readonly Cantiere[]
  operai: readonly { id: string; nome: string }[]
  onClose: () => void; onSaved: () => void; onLegacy: (id: string) => void
}
type Documento = { cantiereId: string; data: string; rapportinoId?: string; daAttivita?: PropostaAttivita }

export default function RapportinoDesktopDialogV1(props: Props) {
  const [corrente, setCorrente] = useState<Documento>(() => ({
    cantiereId: props.cantiereId ?? '', data: props.data ?? new Date().toLocaleDateString('sv-SE'),
    rapportinoId: props.rapportinoId, daAttivita: props.daAttivita,
  }))
  const nomeCantiere = props.cantieri.find(c => c.id && c.id === corrente.cantiereId)?.nome
  const [aperto, setAperto] = useState(!!corrente.rapportinoId || !!(corrente.daAttivita && nomeCantiere && corrente.data))
  const [altro, setAltro] = useState<{ avviso: string } | null>(null)
  // Mantieni montata la bozza finché non viene confermata una destinazione diversa.
  return <>
    {aperto && <RapportinoDesktopEditorV1 key={corrente.cantiereId + '/' + corrente.data}
      {...corrente} nomeCantiere={nomeCantiere} operai={props.operai}
      onClose={props.onClose} onSaved={props.onSaved} onLegacy={props.onLegacy}
      guida={<PulsanteGuida area="rapportini" contesto="ra-editor" />}
      inScelta={!!altro} onNuovo={avviso => setAltro({ avviso })}
      onCambiaContesto={corrente.daAttivita ? () => setAperto(false) : undefined} />}
    {(!aperto || altro) && <div className="ra-sfondo-scelta"><Scelta corrente={corrente} cantieri={props.cantieri}
      altro={!!altro} annulla={altro ? () => setAltro(null) : props.onClose}
      apri={(cantiereId, data) => {
        if (altro?.avviso && !confirm(altro.avviso)) { setAltro(null); return }
        // Per un altro giorno o cantiere la lettura parte senza l'ID del
        // documento precedente e senza riproporre la squadra dell'attività.
        setCorrente({ cantiereId, data, daAttivita: altro ? undefined : corrente.daAttivita })
        setAltro(null)
        setAperto(true)
      }} /></div>}
  </>
}

function Scelta({ corrente, cantieri, altro, annulla, apri }: {
  corrente: Documento; cantieri: Props['cantieri']; altro: boolean
  annulla: () => void; apri: (cantiere: string, data: string) => void
}) {
  const [cantiereId, setCantiereId] = useState(corrente.cantiereId)
  const [data, setData] = useState(corrente.data)
  const gruppi = useMemo(() => {
    const inCorso: Cantiere[] = []
    const altri: Cantiere[] = []
    for (const c of cantieri) {
      if (!c.id) continue
      if (gruppoHome(c) === 'in_corso') inCorso.push(c)
      else altri.push(c)
    }
    const perNome = (a: Cantiere, b: Cantiere) => ordineNomi.compare(a.nome, b.nome)
    return [
      { titolo: gruppiHome.in_corso, voci: inCorso.sort(perNome) },
      { titolo: 'Altri cantieri', voci: altri.sort(perNome) },
    ].filter(gruppo => gruppo.voci.length > 0)
  }, [cantieri])
  const proposta = altro ? undefined : corrente.daAttivita
  const invariato = altro && cantiereId === corrente.cantiereId && data === corrente.data
  const valido = !invariato && !!cantiereId && cantieri.some(c => c.id === cantiereId) && /^\d{4}-\d{2}-\d{2}$/.test(data)
  return <section data-guida-scope="ra-scelta" data-festivi-cantiere={cantiereId} className="a42-scegli" role="dialog" aria-modal="true" aria-label="Nuovo Rapportino strutturato"
    style={{ position: 'fixed', inset: 30, overflow: 'auto', zIndex: 2000, padding: 24, background: 'var(--ao-surface)', border: '2px solid var(--ao-action)', borderRadius: 'var(--ao-radius)' }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <h2>{proposta?'Crea rapportino':altro?'Nuovo rapportino':'Nuovo Rapportino strutturato'}</h2>
      <PulsanteGuida area="rapportini" contesto="ra-scelta" />
    </div>
    {proposta&&<div>
      <strong>{proposta.titolo||'Attività'} · {proposta.inizio}–{proposta.fine}</strong>
      <p>Scegli il cantiere per aprire il rapportino con i dati dell’attività. Potrai modificarli prima di salvare.</p>
    </div>}
    {altro && <p>Cambia il cantiere o la data. Se per quel giorno esiste già un rapportino del cantiere scelto, si aprirà quello.</p>}
    <label>Cantiere<select autoFocus data-guida="ra-cantiere" value={cantiereId} onChange={e => setCantiereId(e.target.value)}>
      <option value="">Seleziona Cantiere</option>
      {gruppi.map(({ titolo, voci }) => <optgroup key={titolo} label={titolo}>
        {voci.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
      </optgroup>)}
    </select></label>
    <label>Data<input type="date" data-guida="ra-data" value={data} onChange={e => setData(e.target.value)} /></label>
    <button type="button" data-guida="ra-apri" disabled={!valido} onClick={() => { if (valido) apri(cantiereId, data) }}>Apri editor</button>
    <button type="button" data-guida="ra-annulla" onClick={annulla}>{proposta?'Torna all’attività':'Annulla'}</button>
  </section>
}
