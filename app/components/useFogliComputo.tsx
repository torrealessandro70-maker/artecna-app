'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconaApp } from '../design/IconaApp'
import { elencoFogliExcel } from '../engines/document-parser/excel'

type Scelta = string[] | null
type Richiesta = { id: number; nome: string; fogli: string[] }

export function useFogliComputo() {
  const [richiesta, setRichiesta] = useState<Richiesta | null>(null)
  const sequenza = useRef(0)
  const risolvi = useRef<((scelta: Scelta) => void) | null>(null)

  useEffect(() => () => {
    sequenza.current++
    risolvi.current?.(null)
    risolvi.current = null
  }, [])

  const scegliFogli = useCallback(async (file: File): Promise<Scelta> => {
    // Un secondo file annulla anche una lettura iniziata e non ancora conclusa.
    const id = ++sequenza.current
    risolvi.current?.(null)
    risolvi.current = null
    setRichiesta(null)
    if (!/\.xlsx?$/i.test(file.name)) return []

    let fogli: string[]
    try {
      fogli = await elencoFogliExcel(file)
    } catch (errore) {
      if (id !== sequenza.current) return null
      throw errore
    }
    if (id !== sequenza.current) return null
    if (!fogli.length) throw Error('Il file Excel non contiene fogli da leggere.')
    if (fogli.length === 1) return fogli
    return new Promise<Scelta>(resolve => {
      risolvi.current = resolve
      setRichiesta({ id, nome: file.name, fogli })
    })
  }, [])

  const dialogoFogli = richiesta && createPortal(
    <DialogoFogli key={richiesta.id} richiesta={richiesta} onScelta={scelta => {
      if (richiesta.id !== sequenza.current) return
      risolvi.current?.(scelta)
      risolvi.current = null
      setRichiesta(null)
    }} />,
    document.body,
  )
  return { scegliFogli, dialogoFogli }
}

function DialogoFogli({ richiesta, onScelta }: { richiesta: Richiesta; onScelta: (scelta: Scelta) => void }) {
  const id = useId()
  const dialogo = useRef<HTMLDialogElement>(null)
  const [scelti, setScelti] = useState<string[]>([])
  useEffect(() => {
    const elemento = dialogo.current
    elemento?.showModal()
    return () => elemento?.close()
  }, [])

  function chiudi(scelta: Scelta) {
    dialogo.current?.close()
    onScelta(scelta)
  }

  return <dialog ref={dialogo} className="ao-fogli-computo" aria-labelledby={id}
    aria-describedby={id + '-guida'} onCancel={e => { e.preventDefault(); chiudi(null) }}>
    <h2 id={id}><IconaApp nome="Files" /> Scegli i fogli del computo</h2>
    <strong>{richiesta.nome}</strong>
    <p id={id + '-guida'}>Seleziona i fogli con le lavorazioni. Escludi riepiloghi e copie per evitare doppi conteggi.</p>
    <div role="group" aria-label="Fogli Excel">
      {richiesta.fogli.map(nome => <label key={nome}>
        <input type="checkbox" checked={scelti.includes(nome)} onChange={e => {
          const attivo = e.currentTarget.checked
          setScelti(prima => attivo ? [...prima, nome] : prima.filter(n => n !== nome))
        }} />
        {nome}
      </label>)}
    </div>
    <footer>
      <button type="button" onClick={() => chiudi(null)}>Annulla</button>
      <button type="button" disabled={!scelti.length}
        onClick={() => chiudi(richiesta.fogli.filter(nome => scelti.includes(nome)))}>
        Conferma ({scelti.length})
      </button>
    </footer>
    <style>{`
      .ao-fogli-computo { width:min(94vw,520px); max-height:92dvh; overflow:auto; overflow-wrap:anywhere; margin:auto;
        padding:clamp(14px,4vw,24px); color:var(--ao-text,#112e48); background:var(--ao-surface,white);
        border:1px solid var(--ao-border,#cbd5e1); border-radius:var(--ao-radius,16px); line-height:1.45 }
      .ao-fogli-computo::backdrop { background:rgb(7 20 34 / 56%) }
      .ao-fogli-computo h2 { margin:0 0 8px; font-size:1.25rem }
      .ao-fogli-computo p { margin:8px 0 14px; color:var(--ao-muted,#475569) }
      .ao-fogli-computo [role=group] { max-height:38dvh; overflow:auto; overscroll-behavior:contain }
      .ao-fogli-computo label { display:flex; align-items:center; gap:10px; min-height:46px; padding:6px; cursor:pointer }
      .ao-fogli-computo label:has(:checked) { background:var(--ao-soft,#e9f1fb) }
      .ao-fogli-computo input { flex:none; width:20px; height:20px; accent-color:var(--ao-action) }
      .ao-fogli-computo footer { display:flex; flex-wrap:wrap; gap:10px; justify-content:flex-end; margin-top:16px }
      .ao-fogli-computo button { min-height:44px; padding:8px 14px; cursor:pointer; font-weight:600; color:inherit;
        background:transparent; border:1px solid var(--ao-border,#cbd5e1); border-radius:var(--ao-radius-small,8px) }
      .ao-fogli-computo button:last-child { background:var(--ao-action,#123969); color:var(--ao-on-action,white) }
      .ao-fogli-computo button:disabled { opacity:.55; cursor:not-allowed }
      .ao-fogli-computo :focus-visible { outline:2px solid var(--ao-focus,#1769ac); outline-offset:2px }
    `}</style>
  </dialog>
}
