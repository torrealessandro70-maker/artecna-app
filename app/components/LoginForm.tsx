'use client'

import type { User } from '@supabase/supabase-js'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { supabase, verificaConnessioneAccesso } from '../../lib/supabaseClient'
import BrandLogo from '../branding/BrandLogo'
import InstallaApp from './avvio/InstallaApp'
import { IconaApp } from '../design/IconaApp'

type Modo = 'accesso' | 'registrazione' | 'richiesta' | 'nuova'
type Props = {
  accessoRiuscito: (utente: User) => void
  linkNonValido: boolean
  linkInterrotto: boolean
  recupero?: {
    utente: User
    attivo: () => boolean
    scaduto: () => void
    completato: () => void
  }
}

const pulsanti = {
  accesso: 'Accedi',
  registrazione: 'Crea account',
  richiesta: 'Invia link di recupero',
  nuova: 'Salva nuova password',
}
const linkScaduto = 'Il link è scaduto o non è valido. Richiedi una nuova email e usa il link più recente.'

function emailSalvata() {
  try { return localStorage.getItem('artecna_email') ?? '' } catch { return '' }
}

export function erroreDiRete(errore: unknown) {
  const { status, name } = (errore ?? {}) as { status?: number, name?: string }
  // L'SDK usa 500 anche per un link incompleto, prima di contattare il servizio.
  if (name === 'AuthImplicitGrantRedirectError') return false
  return status === 0 || (status !== undefined && status >= 500) || errore instanceof TypeError ||
    ['AbortError', 'TimeoutError', 'AuthRetryableFetchError', 'NavigatorLockAcquireTimeoutError'].includes(name ?? '')
}

function descriviErrore(errore: unknown, modo: Modo) {
  const { code, status, name } = (errore ?? {}) as { code?: string, status?: number, name?: string }
  if (status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit')
    return 'Troppi tentativi ravvicinati. Attendi qualche minuto prima di riprovare.'
  if (code === 'invalid_credentials' || (modo === 'accesso' && status === 400 && !code))
    return 'Email o password non riconosciute. Verifica l’indirizzo e la password salvati nel browser oppure scegli “Password dimenticata?”.'
  if (code === 'email_not_confirmed') return 'Conferma l’indirizzo usando il link ricevuto via email, poi riprova.'
  if (code === 'same_password') return 'Scegli una password diversa da quella attuale.'
  if (code === 'weak_password' || code === 'password_too_short')
    return 'La password è troppo debole. Prova una combinazione più lunga con lettere, numeri e simboli.'
  if (code === 'otp_expired' || code === 'session_expired' || code === 'session_not_found' ||
      name === 'AuthSessionMissingError' || (modo === 'nuova' && status === 401)) return linkScaduto
  if (erroreDiRete(errore))
    return 'Connessione al servizio di accesso interrotta. Verifica la rete e riprova.'
  return {
    accesso: 'Accesso non completato. Riprova tra poco.',
    registrazione: 'Registrazione non completata. Se hai già un account, torna al login.',
    richiesta: 'Invio del link non confermato. Controlla la posta prima di riprovare.',
    nuova: 'Modifica della password non confermata. Riprova o richiedi un nuovo link.',
  }[modo]
}

export function SchedaAccesso({ children }: { children: ReactNode }) {
  return (
    <main className="ao-portale">
      <section className="ao-portale-scheda" aria-labelledby="titolo-login">
        <header className="ao-portale-testata">
          <BrandLogo />
          <h1 id="titolo-login"><IconaApp nome="Lock" /> ARTECNA OS</h1>
          <p>Sistema operativo per imprese edili</p>
        </header>
        {children}
      </section>
    </main>
  )
}

function CampoPassword({ nuova, conferma = false }: { nuova: boolean, conferma?: boolean }) {
  const [visibile, setVisibile] = useState(false)
  const id = conferma ? 'conferma' : 'password'
  return (
    <div style={{ display: 'grid', gap: 7 }}>
      <label htmlFor={id} style={{ fontWeight: 700 }}>{conferma ? 'Conferma nuova password' : nuova ? 'Nuova password' : 'Password'}</label>
      <div style={{ position: 'relative' }}>
        <input id={id} name={id} type={visibile ? 'text' : 'password'} required
          autoComplete={nuova ? 'new-password' : 'current-password'} style={{ paddingRight: 58 }} />
        <button type="button" className="ao-portale-occhio" aria-controls={id}
          aria-label={(visibile ? 'Nascondi' : 'Mostra') + (conferma ? ' conferma password' : ' password')}
          onClick={() => setVisibile(v => !v)}
          style={{ position: 'absolute', top: '50%', right: 4, width: 44, transform: 'translateY(-50%)', border: 0, background: 'transparent' }}>
          <IconaApp nome={visibile ? 'EyeOff' : 'Eye'} />
        </button>
      </div>
    </div>
  )
}

async function verificaDalServer() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 13000)
  try {
    const risposta = await fetch('/api/accesso/stato', {
      cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
      signal: controller.signal, redirect: 'error',
    })
    if (!risposta.ok) return null
    const { disponibile } = await risposta.json()
    return typeof disponibile === 'boolean' ? disponibile : null
  } catch { return null }
  finally { clearTimeout(timer) }
}

function ControlloConnessione() {
  const [esito, setEsito] = useState<'attesa' | 'verifica' | 'ok' | 'servizio' | 'rete' | 'diretta' | 'entrambi'>('attesa')
  async function verifica() {
    setEsito('verifica')
    const diretto = await verificaConnessioneAccesso().catch(() => null)
    if (diretto) return setEsito('ok')
    const server = await verificaDalServer()
    if (server === true) setEsito('diretta')
    else if (server === false) setEsito('entrambi')
    else setEsito(diretto === false ? 'servizio' : 'rete')
  }
  return (
    <div style={{ textAlign: 'center', fontSize: '.93rem' }}>
      <button type="button" className="ao-portale-link" disabled={esito === 'verifica'} onClick={verifica}
        style={{ border: 0, background: 'transparent' }}>
        {esito === 'verifica' ? 'Verifica in corso…' : 'Verifica connessione'}
      </button>
      {esito === 'ok' && <div role="status">Il servizio di accesso risponde. Puoi riprovare.</div>}
      {esito === 'diretta' && <div role="alert">Il servizio risponde al server di ARTECNA. Il collegamento diretto dal browser non riesce. Prova con un’altra rete.</div>}
      {esito === 'entrambi' && <div role="alert">Il servizio di accesso non risponde neanche al server di ARTECNA. Riprova tra poco.</div>}
      {esito === 'servizio' && <div role="alert">Il servizio di accesso è temporaneamente indisponibile. Riprova tra poco.</div>}
      {esito === 'rete' && <div role="alert">Connessione al servizio non riuscita. Controlla la rete o prova con la connessione del telefono.</div>}
    </div>
  )
}

export default function LoginForm({ accessoRiuscito, recupero, linkNonValido, linkInterrotto }: Props) {
  const [modo, setModo] = useState<Modo>(recupero ? 'nuova' : linkNonValido || linkInterrotto ? 'richiesta' : 'accesso')
  const [messaggio, setMessaggio] = useState('')
  const [errore, setErrore] = useState(linkInterrotto
    ? 'Connessione interrotta durante la verifica del link. Controlla la rete e richiedi una nuova email.'
    : linkNonValido ? linkScaduto : '')
  const [inCorso, setInCorso] = useState(false)
  const [lento, setLento] = useState(false)
  const [email, setEmail] = useState(emailSalvata)
  const campoEmail = useRef<HTMLInputElement>(null)
  const occupato = useRef(false)

  function cambia(destinazione: Modo) {
    if (occupato.current) return
    if (campoEmail.current) setEmail(campoEmail.current.value.trim())
    setMessaggio('')
    setErrore('')
    setModo(destinazione)
  }

  async function invia(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (occupato.current || messaggio) return
    // Legge anche i valori compilati dal browser senza eventi onChange.
    const campi = new FormData(event.currentTarget)
    const indirizzo = String(campi.get('email') ?? '').trim()
    const password = String(campi.get('password') ?? '')
    if (modo !== 'nuova' && !indirizzo) return setErrore('Inserisci l’indirizzo email.')
    if (modo !== 'richiesta' && !password) return setErrore('Inserisci la password.')
    if (modo === 'nuova' && password !== campi.get('conferma')) return setErrore('Le due password non coincidono.')

    occupato.current = true
    setEmail(indirizzo)
    setInCorso(true)
    setErrore('')
    const timer = window.setTimeout(() => setLento(true), 20000)
    try {
      if (modo === 'richiesta') {
        const { error } = await supabase.auth.resetPasswordForEmail(indirizzo, {
          redirectTo: new URL('/', window.location.origin).href,
        })
        if (error) throw error
        setMessaggio('Se l’indirizzo è registrato, riceverai un’email. Apri il link più recente per scegliere la nuova password. Controlla anche la posta indesiderata.')
      } else if (modo === 'nuova' && recupero) {
        const verifica = await supabase.auth.getUser()
        if (verifica.error) throw verifica.error
        if (!recupero.attivo() || verifica.data.user?.id !== recupero.utente.id) return recupero.scaduto()
        const { data, error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        if (data.user?.id !== recupero.utente.id) return recupero.scaduto()
        recupero.completato()
      } else if (modo === 'registrazione') {
        const { data, error } = await supabase.auth.signUp({ email: indirizzo, password })
        if (error) throw error
        if (data.session?.user?.id) accessoRiuscito(data.session.user)
        else setMessaggio('Controlla la posta per confermare il tuo indirizzo, poi torna al login.')
      } else if (modo === 'accesso') {
        const { data, error } = await supabase.auth.signInWithPassword({ email: indirizzo, password })
        if (error) throw error
        if (!data.session?.user?.id) return setErrore('Sessione non avviata. Riprova tra poco.')
        try { localStorage.setItem('artecna_email', indirizzo) } catch { /* Preferenza facoltativa. */ }
        accessoRiuscito(data.session.user)
      }
    } catch (causa) {
      const descrizione = descriviErrore(causa, modo)
      if (recupero && descrizione === linkScaduto) recupero.scaduto()
      else setErrore(descrizione)
    } finally {
      clearTimeout(timer)
      occupato.current = false
      setLento(false)
      setInCorso(false)
    }
  }

  return (
    <SchedaAccesso>
      <form key={modo} className="ao-portale-campi" onSubmit={invia} aria-busy={inCorso}>
        {modo === 'richiesta' && <h2 className="ao-portale-recupero">Recupera password</h2>}
        {modo === 'registrazione' && <h2 className="ao-portale-recupero">Registrati</h2>}
        {modo === 'nuova' && <h2 className="ao-portale-recupero">Scegli la nuova password</h2>}
        {modo === 'nuova' && recupero?.utente.email && <p style={{ margin: 0 }}>{recupero.utente.email}</p>}
        {modo === 'richiesta' && !messaggio && <p style={{ margin: 0 }}>Inserisci l’email associata al tuo account.</p>}
        {modo !== 'nuova' && !messaggio && (
          <label>Email
            <input ref={campoEmail} name="email" type="email" required defaultValue={email}
              readOnly={inCorso} autoComplete={modo === 'richiesta' ? 'email' : 'username'} autoCapitalize="none" spellCheck={false} />
          </label>
        )}
        {modo !== 'richiesta' && !messaggio && <CampoPassword nuova={modo !== 'accesso'} />}
        {modo === 'nuova' && <CampoPassword nuova conferma />}
        {errore && <div role="alert" style={{ background: 'var(--ao-negative-bg)', color: 'var(--ao-negative)', padding: 12, borderRadius: 10 }}>{errore}</div>}
        {messaggio && <div role="status" style={{ background: 'var(--ao-positive-bg)', color: 'var(--ao-positive)', padding: 12, borderRadius: 10 }}>{messaggio}</div>}
        {modo === 'accesso' && (
          <button type="button" className="ao-portale-link" disabled={inCorso} onClick={() => cambia('richiesta')}
            style={{ justifySelf: 'end', border: 0, background: 'transparent', padding: '4px 0' }}>Password dimenticata?</button>
        )}
        {!messaggio && <button className="ao-portale-primario" type="submit" disabled={inCorso}>
          {inCorso ? 'Operazione in corso…' : pulsanti[modo]}
        </button>}
        {lento && <>
          <p role="alert">Il servizio non ha ancora risposto. Verifica la connessione. Puoi attendere o ricaricare la pagina.</p>
          <button type="button" className="ao-portale-secondario" onClick={() => location.reload()}>Ricarica pagina</button>
        </>}
        {modo !== 'nuova' && <button type="button" className="ao-portale-secondario" disabled={inCorso}
          onClick={() => cambia(modo === 'accesso' ? 'registrazione' : 'accesso')}>
          {modo === 'accesso' ? 'Registrati' : 'Torna al login'}
        </button>}
        {!messaggio && (!inCorso || lento) && <ControlloConnessione />}
      </form>
      {modo === 'accesso' && !inCorso && <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:10, marginTop:14}}>
        <a className="ao-portale-link" href="?avvio=scelta">Aziende e backup</a>
        <InstallaApp compact />
      </div>}
    </SchedaAccesso>
  )
}
