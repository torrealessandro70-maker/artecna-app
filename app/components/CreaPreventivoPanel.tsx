'use client'

import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { IconaApp } from '../design/IconaApp'
import type { Cantiere } from '../types'
import PreventivoManualePanel from './PreventivoManualePanel'
import PreventivoManualeFocus from './PreventivoManualeFocus'
import QuadernoPreventivoPanel, { type FonteQuadernoPreventivo } from './QuadernoPreventivoPanel'
import VariantiCantierePanel from './VariantiCantierePanel'
import PulsanteModello from '../modello/Pulsante'
import VistaOperativa from './VistaOperativa'

type Props = Pick<ComponentProps<typeof PreventivoManualePanel>, 'db' | 'excel' | 'salvato' | 'chiudi'> & {
  cantieri: readonly Cantiere[]
  contratti: ReadonlyMap<string, { importo: number; preventivoId: string }>
  invalida: (id: string) => void
}

const percorsi = [
  { id: 'quaderno', icona: 'NotebookPen', nome: 'Da Quaderno', testo: 'Apri o crea un Quaderno. Scrivi lavori e misure e chiedi all’AI di preparare le voci.' },
  { id: 'variante', icona: 'Files', nome: 'Variante di cantiere', testo: 'Scegli il cantiere per creare un preventivo integrativo o riprendere una variante in bozza.' },
  { id: 'manuale', icona: 'Pencil', nome: 'Compila manualmente', testo: 'Parti da un preventivo vuoto. Inserisci le voci o cercale nei listini e nello storico.' },
] as const

export default function CreaPreventivoPanel({ db, excel, salvato, chiudi, cantieri, contratti, invalida }: Props) {
  const [percorso, setPercorso] = useState<'scelta' | typeof percorsi[number]['id']>('scelta')
  const [fonte, setFonte] = useState<FonteQuadernoPreventivo | null>(null)
  const [cantiere, setCantiere] = useState('')
  const [occupata, setOccupata] = useState(false)
  const intestazione = useRef<HTMLHeadingElement>(null)
  const disponibili = cantieri.filter(c => c.id && c.destinazione_amministrativa !== 'archivio_acquisti_personali')
  const scelto = disponibili.find(c => c.id === cantiere)
  const contratto = contratti.get(cantiere)
  const torna = () => {
    setFonte(null)
    setCantiere('')
    setOccupata(false)
    setPercorso('scelta')
  }

  useEffect(() => {
    if (percorso !== 'variante') return
    intestazione.current?.focus({ preventScroll: true })
    document.getElementById('area-lavoro-principale')?.scrollTo({ top: 0 })
  }, [percorso])

  if (percorso === 'scelta') return <VistaOperativa titolo="Crea preventivo" contesto="Strumenti"
    etichettaRitorno="Torna alla Home" onChiudi={chiudi}>
    <nav data-guida-scope="preventivi" aria-label="Come vuoi iniziare?" className="crea-preventivo-scelta">
      {percorsi.map(p => <button data-guida={p.id === 'quaderno' ? 'pr-quaderno' : p.id === 'variante' ? 'pr-variante' : 'pr-manuale'} key={p.id} type="button" aria-label={p.nome} aria-describedby={'percorso-' + p.id}
        onClick={() => setPercorso(p.id)}>
        <span><IconaApp nome={p.icona} /><IconaApp nome="ArrowRight" /></span>
        <strong>{p.nome}</strong><span id={'percorso-' + p.id}>{p.testo}</span>
      </button>)}
    </nav>
    <PulsanteModello/>
    <style>{`
      .crea-preventivo-scelta { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,255px),1fr)); gap:16px }
      .crea-preventivo-scelta > button { display:flex; flex-direction:column; gap:10px; align-items:stretch; min-width:0; text-align:left; font:inherit; line-height:1.45; padding:20px; cursor:pointer; white-space:normal; color:var(--ao-text); background:var(--ao-surface); border:1px solid var(--ao-border); border-radius:var(--ao-radius,14px) }
      .crea-preventivo-scelta > button > span:first-child { display:flex; justify-content:space-between; color:var(--ao-action); font-size:1.4em }
      .crea-preventivo-scelta > button strong { font-size:1.16em }
      .crea-preventivo-scelta > button > span:last-child { color:var(--ao-muted) }
      .crea-preventivo-scelta > button:is(:hover,:focus-visible) { background:var(--ao-soft); border-color:var(--ao-action) }
    `}</style>
  </VistaOperativa>

  // Il pannello del cantiere gestisce già le proprie viste a tutta pagina.
  if (percorso === 'variante') return <section data-guida-scope="pr-variante" className="qw-surface" aria-label="Preventivo integrativo">
    <button data-guida="pr-ritorno" type="button" onClick={torna}><IconaApp nome="ArrowLeft" /> Torna a Crea preventivo</button>
    <h2 data-guida="pr-integrativo" ref={intestazione} tabIndex={-1}><IconaApp nome="Files" /> Variante di cantiere</h2>
    <label style={{ display: 'grid', maxWidth: 560, gap: 6 }}>Cantiere
      <select data-guida="pr-scelta-cantiere" value={cantiere} onChange={e => setCantiere(e.target.value)} style={{ width: '100%', minWidth: 0 }}>
        <option value="">Scegli il cantiere</option>
        {disponibili.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
      </select>
    </label>
    {scelto && <VariantiCantierePanel key={cantiere} cantiereId={cantiere}
      stampaContesto={{ nome: scelto.nome, contrattoBase: contratto?.importo ?? null, preventivoId: contratto?.preventivoId ?? null }}
      onCambioStato={() => invalida(cantiere)} onDocumentoConfermato={() => void salvato()} />}
  </section>

  if (percorso === 'quaderno' && !fonte) return <QuadernoPreventivoPanel onSviluppa={setFonte} onChiudi={torna} />

  return <PreventivoManualeFocus titolo={fonte ? 'Preventivo da Quaderno' : 'Preventivo manuale'} contesto="Strumenti · Crea preventivo"
    occupata={occupata} etichettaRitorno="Torna a Crea preventivo"
    onChiudi={() => { if (!occupata && window.confirm('Chiudere il preventivo? Le modifiche non salvate saranno perse.')) torna() }}>
    <PreventivoManualePanel db={db} cantieri={disponibili} chiudi={torna} salvato={salvato} excel={excel}
      daStrumenti fonteIniziale={fonte} onOccupata={setOccupata} />
  </PreventivoManualeFocus>
}
