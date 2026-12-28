'use client'
import type { PropostaAttivita } from '../engines/rapportini/daAttivita'
import './rapportinoDaAttivita.css'
import PulsanteGuida from '../guida/PulsanteGuida'
import { useState } from 'react'
import RapportinoDesktopEditorV1 from './RapportinoDesktopEditorV1'

type Props = {
  daAttivita?: PropostaAttivita
  cantiereId?: string; data?: string; rapportinoId?: string
  cantieri: readonly { id?: string; nome: string }[]
  operai: readonly { id: string; nome: string }[]
  onClose: () => void; onSaved: () => void; onLegacy: (id: string) => void
}
export default function RapportinoDesktopDialogV1(props: Props) {
  const [cantiereId, setCantiereId] = useState(props.cantiereId ?? '')
  const [data, setData] = useState(props.data ?? new Date().toLocaleDateString('sv-SE'))
  const proposta=props.daAttivita
  const cantiere=props.cantieri.find(c=>c.id===cantiereId && c.id)
  const [aperto, setAperto] = useState(!!props.rapportinoId || !!(proposta && cantiere && data))
  if (aperto) return <RapportinoDesktopEditorV1 {...props} cantiereId={cantiereId} data={data}
    guida={<PulsanteGuida area="rapportini" contesto="ra-editor" />}
    nomeCantiere={cantiere?.nome} onCambiaContesto={proposta ? ()=>setAperto(false) : undefined} />
  return <section data-guida-scope="ra-scelta" className={proposta?'a42-scegli':undefined} role="dialog" aria-modal="true" aria-label="Nuovo Rapportino strutturato"
    style={{ position: 'fixed', inset: 30, overflow: 'auto', zIndex: 2000, padding: 24, background: 'var(--ao-surface)', border: '2px solid var(--ao-action)', borderRadius: 'var(--ao-radius)' }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <h2>{proposta?'Crea rapportino':'Nuovo Rapportino strutturato'}</h2>
      <PulsanteGuida area="rapportini" contesto="ra-scelta" />
    </div>
    {proposta&&<div>
      <strong>{proposta.titolo||'Attività'} · {proposta.inizio}–{proposta.fine}</strong>
      <p>Scegli il cantiere per aprire il rapportino con i dati dell’attività. Potrai modificarli prima di salvare.</p>
    </div>}
    <label>Cantiere<select data-guida="ra-cantiere" value={cantiereId} onChange={e => setCantiereId(e.target.value)}>
      <option value="">Seleziona Cantiere</option>
      {props.cantieri.filter(c => c.id).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
    </select></label>
    <label>Data<input type="date" data-guida="ra-data" value={data} onChange={e => setData(e.target.value)} /></label>
    <button type="button" data-guida="ra-apri" disabled={!cantiereId || (proposta!==undefined&&!cantiere) || !/^\d{4}-\d{2}-\d{2}$/.test(data)} onClick={() => setAperto(true)}>Apri editor</button>
    <button type="button" data-guida="ra-annulla" onClick={props.onClose}>{proposta?'Torna all’attività':'Annulla'}</button>
  </section>
}
