import { rifiutaRichiesta } from './quoteTraffico'
import { osservaRisposta } from './trafficoArtecna'
import { createClient } from '@supabase/supabase-js'

export function configurazioneDesktop() {
  const mode = process.env.NEXT_PUBLIC_ARTECNA_LAB_MODE
  if (mode === undefined || mode === '' || mode === 'false') {
    return { url: 'https://axuiaiglbahygsmeoypy.supabase.co', key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF4dWlhaWdsYmFoeWdzbWVveXB5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY1OTY5ODYsImV4cCI6MjA5MjE3Mjk4Nn0.UU0rZN-8utUUXiuQHfkh-Z9sbhNmfpnJBsGMBqhzSIg' }
  }
  if (mode !== 'true') throw new Error('Configurazione laboratorio Supabase non valida')

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  try {
    if (url !== 'https://rzeybsdddqsumdezkpxv.supabase.co' || !key) throw new Error()
    const parts = key.split('.')
    if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) throw new Error()
    const decode = (part: string) => JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')))
    const header = decode(parts[0]), claims = decode(parts[1])
    // Controllo di configurazione: la firma viene verificata dal servizio Supabase.
    if (header.alg !== 'HS256' || claims.role !== 'anon' || claims.ref !== 'rzeybsdddqsumdezkpxv') throw new Error()
    return { url, key }
  } catch {
    throw new Error('Configurazione laboratorio Supabase non valida')
  }
}

const config = configurazioneDesktop()

// Limita solo le richieste di autenticazione. Il client gestisce autonomamente
// i rinnovi e conserva la sessione se la rete si interrompe.
const richiesta: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input, config.url)
  if (url.origin !== new URL(config.url).origin) return fetch(input, init)
  if (!url.pathname.startsWith('/auth/v1/')) {
    const misurata = process.env.NEXT_PUBLIC_ARTECNA_LAB_MODE !== 'true' &&
      (url.pathname.startsWith('/rest/v1/') || url.pathname.startsWith('/storage/v1/'))
    if (misurata && typeof window !== 'undefined') {
      const metodo = init?.method ?? (input instanceof Request ? input.method : 'GET')
      const rifiuto = rifiutaRichiesta(url, metodo, init?.body)
      if (rifiuto) return rifiuto
    }
    const risposta = await fetch(input, init)
    if (misurata) {
      if (risposta.status === 429 && typeof window !== 'undefined')
        window.dispatchEvent(new Event('artecna:verifica-traffico'))
      osservaRisposta(input, init, risposta)
    }
    return risposta
  }
  const rinnovo = url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token'
  const segnale = init?.signal ?? (input instanceof Request ? input.signal : undefined)
  const controller = new AbortController()
  const interrompi = () => controller.abort()
  if (segnale?.aborted) interrompi()
  else segnale?.addEventListener('abort', interrompi, { once: true })
  const timer = setTimeout(interrompi, rinnovo ? 8000 : 16000)
  try {
    const risposta = await fetch(input, { ...init, signal: controller.signal })
    // Anche la ricezione del corpo JSON può bloccarsi dopo gli header.
    await risposta.clone().arrayBuffer()
    return risposta
  } finally {
    clearTimeout(timer)
    segnale?.removeEventListener('abort', interrompi)
  }
}

export const supabase = createClient(config.url, config.key, { global: { fetch: richiesta } })

// Prova manuale senza identità utente, cookie, invio di moduli o rinnovo della sessione.
export async function verificaConnessioneAccesso(): Promise<boolean> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10000)
  try {
    const risposta = await fetch(new URL('/auth/v1/health', config.url), {
      headers: { apikey: config.key },
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    return risposta.ok && risposta.headers.get('content-type')?.includes('application/json') === true
  } finally {
    clearTimeout(timer)
  }
}
