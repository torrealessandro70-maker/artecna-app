'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Download, X } from 'lucide-react'
import css from './InstallaApp.module.css'

type Esito = { outcome: 'accepted' | 'dismissed' }
type Invito = Event & {
  prompt: () => Promise<Esito | void>
  userChoice?: Promise<Esito>
}

// L'invito è monouso. Lo conserviamo anche se si passa dalla schermata
// iniziale all'accesso e poi alle impostazioni prima di usarlo.
let invito: Invito | null = null
let installataQui = false
const modalitaApp = typeof window !== 'undefined'
  ? window.matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay)')
  : null
const osservatori = new Set<() => void>()
function aggiorna() {
  osservatori.forEach(notifica => notifica())
}
function osserva(notifica: () => void) {
  osservatori.add(notifica)
  return () => { osservatori.delete(notifica) }
}
function completata() {
  invito = null
  installataQui = true
  aggiorna()
}
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', evento => {
    if (typeof (evento as Invito).prompt !== 'function') return
    evento.preventDefault()
    invito = evento as Invito
    installataQui = false
    aggiorna()
  })
  window.addEventListener('appinstalled', completata)
  modalitaApp?.addEventListener?.('change', aggiorna)
}

export function useInstallata() {
  return useSyncExternalStore(osserva, () => Boolean(
    modalitaApp?.matches || (navigator as Navigator & { standalone?: boolean }).standalone
  ), () => false)
}

const guide = {
  edge: {
    nome: 'PC · Microsoft Edge',
    passi: [
      <>Apri il menu <strong>⋯</strong> in alto a destra in Edge.</>,
      <>Scegli <strong>Altri strumenti</strong> e poi <strong>Applicazioni</strong>.</>,
      <>Seleziona <strong>Installa questo sito come app</strong> e conferma.</>,
    ],
  },
  chrome: {
    nome: 'Computer · Google Chrome',
    passi: [
      <>Apri ARTECNA OS in Chrome e fai clic sul menu <strong>⋮</strong> in alto a destra.</>,
      <>Scegli <strong>Trasmetti, salva e condividi</strong>.</>,
      <>Seleziona <strong>Installa questa pagina come app</strong> e conferma.</>,
    ],
  },
  android: {
    nome: 'Android · Google Chrome',
    passi: [
      <>Apri ARTECNA OS in Chrome e tocca il menu <strong>⋮</strong>.</>,
      <>Tocca <strong>Installa e crea scorciatoia</strong> oppure <strong>Aggiungi a schermata Home</strong>.</>,
      <>Scegli <strong>Installa</strong> e conferma.</>,
    ],
  },
  apple: {
    nome: 'iPad e iPhone · Safari',
    passi: [
      <>Apri ARTECNA OS in Safari e tocca <strong>Condividi</strong>.</>,
      <>Scegli <strong>Aggiungi alla schermata Home</strong>. Se serve, tocca prima <strong>Visualizza altro</strong>.</>,
      <>Attiva <strong>Apri come app web</strong> se presente, poi tocca <strong>Aggiungi</strong>.</>,
    ],
  },
}
type Guida = keyof typeof guide
function rileva(): Guida {
  const { userAgent, maxTouchPoints } = navigator
  if (/iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 0)) return 'apple'
  if (/Android/.test(userAgent)) return 'android'
  return /Edg\//.test(userAgent) ? 'edge' : 'chrome'
}

export default function InstallaApp({ compact = false }: { compact?: boolean }) {
  const inApp = useInstallata()
  const installata = useSyncExternalStore(osserva, () => installataQui, () => false)
  const disponibile = useSyncExternalStore(osserva, () => !!invito, () => false)
  const [guida, scegli] = useState<Guida | null>(null)
  const [inCorso, attendi] = useState(false)
  const finestra = useRef<HTMLDialogElement>(null)
  const titolo = useId()
  useEffect(() => {
    if (guida && !finestra.current?.open) finestra.current?.showModal()
  }, [guida])

  if (inApp || installata) return null

  async function installa() {
    if (!invito) return scegli(rileva())
    const richiesta = invito
    invito = null
    aggiorna()
    attendi(true)
    try {
      const esito = await richiesta.prompt() ?? await richiesta.userChoice
      if (esito?.outcome === 'accepted') completata()
    } catch {
      scegli(rileva())
    } finally {
      attendi(false)
    }
  }

  return <>
    <button className={compact ? css.compatto : css.avvia} type="button" disabled={inCorso}
      onClick={installa} aria-label="Installa app" title="Installa ARTECNA OS">
      <Download size={18} aria-hidden="true" /><span>Installa app</span>
    </button>
    {guida && createPortal(
      <dialog className={css.finestra} ref={finestra} aria-labelledby={titolo}
        onClose={() => scegli(null)} onClick={e => e.stopPropagation()}>
        <div className={css.testata}>
          <h2 id={titolo}>Installa ARTECNA OS</h2>
          <button type="button" className={css.chiudi} onClick={() => finestra.current?.close()}
            aria-label="Chiudi istruzioni"><X size={21} aria-hidden="true" /></button>
        </div>
        <label className={css.piattaforma}>Dispositivo e browser
          <select value={guida} onChange={e => scegli(e.target.value as Guida)}>
            {Object.entries(guide).map(([id, opzione]) => <option key={id} value={id}>{opzione.nome}</option>)}
          </select>
        </label>
        <ol aria-live="polite">
          {guide[guida].passi.map((passo, i) => <li key={i}>{passo}</li>)}
        </ol>
        {disponibile && guida === rileva() && <button className={css.avvia} type="button" onClick={installa}>
          <Download size={18} aria-hidden="true" />Installa ora
        </button>}
      </dialog>, document.body)}
  </>
}
