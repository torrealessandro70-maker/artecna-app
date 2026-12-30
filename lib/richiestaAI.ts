import { supabase } from './supabaseClient'

const percorsi = ['/api/genera-preventivo-ai', '/api/analizza-rapportino', '/api/analizza-nota-ai', '/api/migliora-voce-ai'] as const

// Solo le API AI della stessa app. Le vecchie sessioni prive di token restano
// utilizzabili, ma il server separa i consumi senza un'identità verificata.
export async function richiestaAI(percorso: typeof percorsi[number], opzioni: RequestInit) {
  if (!percorsi.includes(percorso)) throw new Error('Percorso AI non valido.')
  const headers = new Headers(opzioni.headers)
  headers.delete('Authorization')
  try {
    const { data: { session }, error } = await supabase.auth.getSession()
    if (!error && session?.access_token) headers.set('Authorization', 'Bearer ' + session.access_token)
  } catch { /* Non bloccare l’operazione se la sessione non è disponibile. */ }
  return fetch(percorso, { ...opzioni, headers, mode: 'same-origin', redirect: 'error' })
}
