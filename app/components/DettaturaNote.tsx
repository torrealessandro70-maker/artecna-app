import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { Mic, Square } from 'lucide-react'

type Props = {
  disabled?: boolean
  campo?: 'note' | 'descrizione'
  className?: string
  onText: (chunk: string) => void
  onActiveChange: (active: boolean) => void
}

// Keep the non-standard Web Speech constructors local to this component.
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onstart: () => void
  onresult: (event: { resultIndex: number; results: SpeechRecognitionResultList }) => void
  onerror: (event: { error: string }) => void
  onend: () => void
  start(): void
  stop(): void
  abort(): void
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition
  webkitSpeechRecognition?: new () => Recognition
}

function speechApi() {
  const browser = window as SpeechWindow
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition
}
const subscribe = () => () => {}
const supported = () => Boolean(speechApi())
const server = () => false

const errors: Record<string, string> = {
  'not-allowed': 'Consenti l’uso del microfono nelle impostazioni del sito e riprova.',
  'service-not-allowed': 'Il browser ha bloccato la dettatura. Puoi usare il microfono della tastiera.',
  'audio-capture': 'Microfono non disponibile. Controlla se è in uso e riprova.',
  'no-speech': 'Nessuna voce rilevata. Riprova parlando vicino al microfono.',
  network: 'Servizio vocale non raggiungibile. Controlla la connessione o scrivi a mano.',
}
const unavailable = 'Dettatura non disponibile. Puoi scrivere o usare il microfono della tastiera.'

export default function DettaturaNote({ disabled, campo = 'note', className = 'act-row', onText, onActiveChange }: Props) {
  const campoEsteso = campo === 'descrizione' ? 'la descrizione' : 'le note'
  const interrupted = 'Dettatura interrotta. Verifica ' + campoEsteso + ' prima di continuare.'
  const available = useSyncExternalStore(subscribe, supported, server)
  const description = useId()
  const session = useRef<{ stop(): void; cancel(): void } | null>(null)
  const [phase, setPhase] = useState<'idle' | 'starting' | 'listening' | 'stopping'>('idle')
  const [message, setMessage] = useState('')
  const active = phase !== 'idle'

  useEffect(() => {
    const hide = () => { if (document.hidden) session.current?.stop() }
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      session.current?.cancel()
    }
  }, [])

  function toggle() {
    if (session.current) return session.current.stop()
    const Speech = speechApi()
    if (!Speech || disabled) return
    let recognition: Recognition
    try {
      recognition = new Speech()
    } catch {
      setMessage(unavailable)
      return
    }
    let closed = false
    let stopping = false
    let next = 0
    let received = false
    let timeout: number
    function finish(info: string, abort = false, unmount = false) {
      if (closed) return
      closed = true
      session.current = null
      window.clearTimeout(timeout)
      if (abort) {
        try { recognition.abort() } catch { /* Already stopped by the browser. */ }
      }
      onActiveChange(false)
      if (!unmount) {
        setPhase('idle')
        setMessage(info)
      }
    }
    session.current = {
      stop() {
        if (closed || stopping) return
        stopping = true
        setPhase('stopping')
        setMessage('Completo la trascrizione…')
        // stop() can deliver one last final result before the end event.
        window.clearTimeout(timeout)
        timeout = window.setTimeout(() => finish(interrupted, true), 6000)
        try { recognition.stop() } catch { finish(interrupted, true) }
      },
      cancel() { finish('', true, true) },
    }
    recognition.lang = 'it-IT'
    recognition.continuous = true
    recognition.interimResults = false
    recognition.onstart = () => {
      if (closed || stopping) return
      window.clearTimeout(timeout)
      setPhase('listening')
      setMessage('In ascolto. Parla in italiano e premi Ferma dettatura quando hai finito.')
    }
    recognition.onresult = ({ resultIndex = 0, results }) => {
      if (closed) return
      // Some engines resend previously finalized entries. Do not remove
      // intentional repetitions or change an existing manually edited note.
      for (let i = Math.max(next, resultIndex); i < results.length; i++) {
        if (!results[i].isFinal) continue
        next = i + 1
        const words = results[i][0]?.transcript.trim()
        if (words) {
          received = true
          onText(words)
        }
      }
    }
    recognition.onerror = event => finish(errors[event?.error] || interrupted, true)
    recognition.onend = () => finish(received ? 'Testo aggiunto. Controlla ' + campoEsteso + '.' : errors['no-speech'])
    setPhase('starting')
    setMessage('Avvio del microfono…')
    onActiveChange(true)
    timeout = window.setTimeout(() => finish(unavailable, true), 30000)
    try { recognition.start() } catch { finish(unavailable, true) }
  }

  return (
    <div className={className} style={{ flexWrap: 'wrap' }}>
      <button type="button" data-guida={campo === 'descrizione' ? 'ho-detta-intervento' : 'at-detta'} onClick={toggle} aria-describedby={description}
        aria-pressed={active} disabled={!available || phase === 'stopping' || (!active && disabled)}>
        {active ? <Square aria-hidden="true" /> : <Mic aria-hidden="true" />}
        {active ? 'Ferma dettatura' : 'Detta ' + campo}
      </button>
      <div id={description} style={{ flex: '1 1 190px' }}>
        <small role="status" style={{ display: 'block' }}>{available ? message : unavailable}</small>
        {available && !active && <small>Il browser può inviare l’audio al servizio di riconoscimento vocale.</small>}
      </div>
    </div>
  )
}
