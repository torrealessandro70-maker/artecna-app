'use client'

import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js'
import { useSyncExternalStore, type ReactNode } from 'react'
import { supabase } from '../../lib/supabaseClient'
import LoginForm, { erroreDiRete, SchedaAccesso } from './LoginForm'

type Stato =
  | { fase: 'attesa' | 'accesso' | 'linkNonValido' | 'linkInterrotto' }
  | { fase: 'recupero' | 'aggiornata' | 'app', utente: User }

const iniziale: Stato = { fase: 'attesa' }
let stato: Stato = iniziale
const iscritti = new Set<() => void>()
function iscriviti(notifica: () => void) {
  iscritti.add(notifica)
  return () => { iscritti.delete(notifica) }
}

function mostra(prossimo: Stato) {
  stato = prossimo
  iscritti.forEach(notifica => notifica())
}

// L'avvio installato deve riconoscere il rientro anche dopo la pulizia dell'URL.
export let ingressoDaLink = false
function leggiCallback() {
  // createClient ha già acquisito i parametri. Rimuovili anche dalla cronologia
  // prima che la verifica asincrona dell'SDK cambi il frammento.
  const hash = new URLSearchParams(location.hash.slice(1))
  const query = new URLSearchParams(location.search)
  const recupero = hash.get('type') === 'recovery' || query.get('type') === 'recovery'
  const erroreLink = [hash, query].some(p => p.has('error') || p.has('error_code') || p.has('error_description'))
  ingressoDaLink = recupero || erroreLink
  if (recupero || erroreLink) history.replaceState(history.state, '', location.pathname)
  return { recupero, erroreLink }
}

function osservaSessione() {
  // L'URL ci dice solo di attendere. Non concede mai l'accesso al modulo.
  const { recupero, erroreLink } = leggiCallback()
  let attendeLink = recupero
  // Solo un link di recupero deve attendere la convalida prima di mostrare
  // il modulo. Il rinnovo della sessione precedente può richiedere più tentativi.
  if (!attendeLink) mostra({ fase: 'accesso' })
  const timer = attendeLink ? window.setTimeout(() => {
    if (attendeLink) linkNonValido(true)
  }, 20000) : undefined

  function linkNonValido(rete = false) {
    attendeLink = false
    clearTimeout(timer)
    mostra({ fase: rete ? 'linkInterrotto' : 'linkNonValido' })
  }

  function evento(tipo: AuthChangeEvent, sessione: Session | null) {
    const utente = sessione?.user
    if (attendeLink) {
      // INITIAL_SESSION può contenere la vecchia sessione anche con link scaduto.
      if (tipo !== 'PASSWORD_RECOVERY') return
      if (!utente?.id) return linkNonValido()
      attendeLink = false
      clearTimeout(timer)
      mostra({ fase: 'recupero', utente })
      return
    }

    if (stato.fase === 'recupero' || stato.fase === 'aggiornata') {
      if (tipo === 'SIGNED_OUT' || utente?.id !== stato.utente.id) linkNonValido()
      return
    }
    // Un evento di recupero trasmesso da un'altra scheda non abilita il cambio qui.
    if (tipo === 'PASSWORD_RECOVERY') {
      if (stato.fase === 'app' && utente?.id !== stato.utente.id) mostra({ fase: 'accesso' })
      return
    }
    if ((stato.fase === 'linkNonValido' || stato.fase === 'linkInterrotto') && tipo !== 'SIGNED_IN') return
    if (tipo === 'INITIAL_SESSION' && stato.fase !== 'accesso') return
    clearTimeout(timer)
    mostra(utente?.id && tipo !== 'SIGNED_OUT' ? { fase: 'app', utente } : { fase: 'accesso' })
  }

  if (erroreLink) linkNonValido()
  supabase.auth.onAuthStateChange(evento)
  if (attendeLink) {
    void supabase.auth.initialize().then(({ error }) => {
      if (attendeLink && error) linkNonValido(erroreDiRete(error))
      // Un frammento incompleto non produrrà alcun evento di recupero.
      else if (attendeLink) window.setTimeout(() => { if (attendeLink) linkNonValido() }, 1500)
    }).catch(causa => { if (attendeLink) linkNonValido(erroreDiRete(causa)) })
  }
}

// Una sola iscrizione per client, anche se l'evento arriva prima dell'idratazione React.
if (typeof window !== 'undefined') osservaSessione()

export default function AccessoArtecna({ children }: { children: (utente: User) => ReactNode }) {
  const vista = useSyncExternalStore(iscriviti, () => stato, () => iniziale)
  if (vista.fase === 'app') return children(vista.utente)
  if (vista.fase === 'attesa') return <SchedaAccesso><p role="status">Verifica della sessione…</p></SchedaAccesso>
  if (vista.fase === 'aggiornata') return (
    <SchedaAccesso>
      <p role="status">Password aggiornata. Al prossimo accesso usa la nuova password.</p>
      <button className="ao-portale-primario" onClick={() => {
        if (stato === vista) mostra({ fase: 'app', utente: vista.utente })
      }}>Entra in ARTECNA</button>
    </SchedaAccesso>
  )
  return (
    <LoginForm key={vista.fase}
      accessoRiuscito={utente => {
        // Il rinnovo precedente può trattenere SIGNED_IN anche se il
        // servizio ha già restituito una nuova sessione valida.
        if (stato.fase === 'accesso' || stato.fase === 'linkNonValido' || stato.fase === 'linkInterrotto')
          mostra({ fase: 'app', utente })
      }}
      linkNonValido={vista.fase === 'linkNonValido'}
      linkInterrotto={vista.fase === 'linkInterrotto'}
      recupero={vista.fase === 'recupero' ? {
        utente: vista.utente,
        attivo: () => stato === vista,
        scaduto: () => { if (stato === vista) mostra({ fase: 'linkNonValido' }) },
        completato: () => { if (stato === vista) mostra({ fase: 'aggiornata', utente: vista.utente }) },
      } : undefined}
    />
  )
}
