'use client'

import { useState } from 'react'
import { ArrowRight, PenTool } from 'lucide-react'
import { useGestione } from './Contesto'
import { bozza, type Scrittura } from './registro'
import Dialogo from './Dialogo'
import type { Modello } from './tipi'
import css from './Modello.module.css'

export default function PulsanteModello() {
  const g = useGestione()
  const [editor, apri] = useState<{iniziale:Modello;versione:number;salvato:boolean} | null>(null)
  const [attesa, attendi] = useState(false)
  const [esito, notifica] = useState('')
  if (!g) return null
  const { registro, originale, aggiorna, salva } = g
  async function prepara() {
    if (attesa) return
    attendi(true)
    notifica('')
    try {
      if (!registro || g?.errore) { await aggiorna(); return }
      const iniziale = await bozza(registro,originale)
      apri({ iniziale, versione:registro.versione, salvato:!!registro.modello })
    } catch { notifica('Impossibile aprire il modello. Riprova.') }
    finally { attendi(false) }
  }
  async function conferma(s: Scrittura) {
    try { await salva(s) }
    catch (e) { void aggiorna(); throw e }
    apri(null)
    notifica(s.modello ? 'Modello aziendale salvato. Sarà usato nelle prossime esportazioni.' : 'Modello predefinito ripristinato.')
  }
  const attivo = registro?.modello?.nome || (originale ? 'Modello ARTECNA originale' : 'Modello neutro')
  return <div className={css.spazio}>
    <button className={css.comando} aria-haspopup="dialog" type="button" onClick={()=>void prepara()} disabled={attesa}>
      <PenTool size={22} aria-hidden/>
      <span><strong>{attesa ? 'Apertura…' : g.errore ? 'Riprova a caricare il modello' : 'Crea il tuo logo · Personalizza intestazione'}</strong>
      <small>{attivo} · Crea o carica un logo e salva i dati per tutti i dispositivi dell’impresa.</small></span>
      <ArrowRight size={20} aria-hidden/>
    </button>
    {esito && <p role="status">{esito}</p>}
    {editor && <Dialogo iniziale={editor.iniziale} salvato={editor.salvato} originale={originale}
      onChiudi={()=>{apri(null); void aggiorna()}}
      onSalva={modello=>conferma({versione:editor.versione,modello})}/>}
  </div>
}
