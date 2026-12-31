'use client'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { geometria3d } from './geometria3d'
import type { Collegamento3D } from './collegamento3d'
import css from './VistaQuaderno3D.module.css'

type Props = {
  fogli?: ReturnType<typeof geometria3d>
  chiudi: (erroreFile?: string) => void
  fileLocale?: File
  collegamento?: Collegamento3D
  sospesa?: boolean
  passaAl2D?: (daSalvare: boolean) => void
}

export default function VistaQuaderno3D({ fogli, chiudi, sospesa, passaAl2D, collegamento, fileLocale }: Props) {
  const pannello = useRef<HTMLDialogElement>(null)
  const vista = useRef<HTMLIFrameElement>(null)
  const [stato, impostaStato] = useState<'avvio' | 'pronto' | 'errore'>('avvio')
  const inviato = useRef(false)
  const file = !passaAl2D && !collegamento && !fogli ? fileLocale : undefined
  const sketchup = !!file && /\.skp$/i.test(file.name)
  // Anche in locale, il caricamento dell’iframe può precedere il listener
  // del modello. Invia i fogli una sola volta, dopo il segnale del modulo.
  const apri = useCallback(() => {
    const finestra = vista.current?.contentWindow
    if (!finestra || inviato.current) return
    finestra.postMessage({ tipo: 'quaderno3d:apri', fogli, fileLocale: file, sopralluogo: !!passaAl2D,
      archivio: collegamento && {utente: collegamento.utente, nota: collegamento.nota, nome: collegamento.nome, cantiere: collegamento.cantiere,
        sincronizza: !!collegamento.salvaModello, multi: true, modello: collegamento.modello} }, location.origin)
    inviato.current = true
  }, [fogli, file, passaAl2D, collegamento])

  // Il modulo 3D è locale e si carica solo quando richiesto. Ogni apertura
  // ha un proprio documento con i relativi canvas e risorse WebGL.
  useLayoutEffect(() => {
    if (sospesa) return
    const nodo = pannello.current!
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    nodo.showModal()
    if (inviato.current) vista.current?.focus()
    const timer = window.setTimeout(() => {
      impostaStato(s => s === 'avvio' ? 'errore' : s)
    }, sketchup ? 50000 : 20000)
    return () => {
      window.clearTimeout(timer)
      nodo.close()
      document.body.style.overflow = overflow
    }
  }, [sospesa, sketchup])

  useLayoutEffect(() => {
    function ricevi(evento: MessageEvent) {
      if (!vista.current || evento.source !== vista.current.contentWindow || evento.origin !== location.origin) return
      if (evento.data?.tipo === 'quaderno3d:richiesta' && collegamento && !sospesa) {
        const figlio = vista.current.contentWindow
        const attivo = () => !!figlio && figlio === vista.current?.contentWindow && !!pannello.current?.open
        const rispondi = (valore: unknown, errore?: string) => {
          if (attivo()) figlio?.postMessage({tipo:'quaderno3d:esito', id:evento.data.id, valore, errore}, location.origin)
        }
        void import('./collegamento3d').then(({eseguiRichiesta}) => eseguiRichiesta(collegamento, evento.data, attivo))
          .then(v => rispondi(v)).catch(e => rispondi(null, e.message || 'Operazione non riuscita.'))
      } else if (evento.data?.tipo === 'quaderno3d:disponibile') apri()
      else if (evento.data?.tipo === 'quaderno3d:pronto') {
        // Una vecchia copia dell’editor potrebbe ignorare il file e mostrare l’esempio.
        if (file && evento.data.fileAperto !== true) {
          chiudi(evento.data.erroreFile || 'Il modello non è stato aperto. Aggiorna la pagina e riprova.')
          return
        }
        impostaStato('pronto')
        if (!sospesa) vista.current.focus()
      } else if (evento.data?.tipo === 'quaderno3d:pausa' && !sospesa) {
        passaAl2D?.(evento.data.daSalvare !== false)
      } else if (evento.data?.tipo === 'quaderno3d:chiuso') chiudi()
    }
    window.addEventListener('message', ricevi)
    return () => window.removeEventListener('message', ricevi)
  }, [apri, chiudi, file, passaAl2D, sospesa, collegamento])

  return createPortal(
    <dialog ref={pannello} data-quaderno-3d="" className={css.pannello} aria-label="Quaderno 3D" onCancel={e => {
      e.preventDefault()
      if (stato !== 'pronto') chiudi()
      else vista.current?.contentWindow?.postMessage({ tipo: 'quaderno3d:esci' }, location.origin)
    }}>
      <iframe ref={vista} title="Quaderno 3D" src="/quaderno-3d/v1/index.html"
        referrerPolicy="no-referrer" onError={() => impostaStato('errore')} />
      {stato !== 'pronto' && <div className={css.attesa}>
        <p role="status">{stato === 'errore' ? 'La vista 3D non si è aperta. Chiudi e riprova.' :
          sketchup ? 'Preparo il modello SketchUp sul dispositivo…' : 'Preparo la vista 3D…'}</p>
        <button type="button" onClick={()=>chiudi()}>Chiudi 3D</button>
      </div>}
    </dialog>, document.body)
}
