import 'server-only'
import { randomUUID } from 'node:crypto'
import { after } from 'next/server'

const progetto = 'https://axuiaiglbahygsmeoypy.supabase.co'
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const intero = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
const oggetto = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}

// Copia solo i contatori della risposta del provider. Non conservare né inoltrare
// prompt, output, URL, file, token di sessione o nomi modello liberi.
function conteggi(risposta: unknown, audio: boolean) {
  const dati = oggetto(risposta)
  const uso = oggetto(dati.usage)
  if (audio) {
    const durata = uso.seconds ?? dati.duration
    const secondi = typeof durata === 'number' && Number.isFinite(durata) && durata > 0
      ? Math.round(durata * 1000) / 1000 : 0
    return { modello: 'whisper-1', ingresso: 0, cache: 0, uscita: 0, web: 0, secondi, incompleta: !secondi }
  }
  const nome = typeof dati.model === 'string' ? dati.model : ''
  const modello = /^(gpt-4\.1-mini|gpt-6\.1-sol)(?:-\d{4}-\d{2}-\d{2})?$/.exec(nome)?.[1] ?? 'altro'
  const input = uso.input_tokens ?? uso.prompt_tokens
  const output = uso.output_tokens ?? uso.completion_tokens
  const cached = oggetto(uso.input_tokens_details ?? uso.prompt_tokens_details).cached_tokens ?? 0
  const ingresso = intero(input) ? input : 0
  const uscita = intero(output) ? output : 0
  const cacheValida = intero(cached) && cached <= ingresso
  const web = Array.isArray(dati.output)
    ? dati.output.filter(item => oggetto(item).type === 'web_search_call').length : 0
  return {
    modello, ingresso, uscita, web, cache: cacheValida ? cached : 0, secondi: 0,
    incompleta: modello === 'altro' || !intero(input) || !intero(output) || !cacheValida,
  }
}

// Gli endpoint che hanno già eseguito getUser passano l'id verificato. Negli
// altri casi verifica il Bearer con GoTrue una sola volta per richiesta API.
async function identifica(origine: Request | string | null, chiave: string): Promise<string | null> {
  if (typeof origine === 'string') return uuid.test(origine) ? origine : null
  const token = origine?.headers.get('authorization')
  if (!token || !/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(token)) return null
  try {
    const r = await fetch(progetto + '/auth/v1/user', {
      headers: { apikey: chiave, Authorization: token },
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4000),
    })
    if (!r.ok) return null
    const utente = await r.json()
    return typeof utente.id === 'string' && uuid.test(utente.id) && !utente.is_anonymous ? utente.id : null
  } catch {
    return null
  }
}

async function registra(chiave: string, p: ReturnType<typeof conteggi> & { id: string; utente: string | null }) {
  // Ripeti al massimo una volta solo la registrazione, con lo stesso ID.
  const body = JSON.stringify({ p: { azione: 'registraAi', ...p } })
  for (let tentativo = 0; tentativo < 2; tentativo++) {
    try {
      const esito = await fetch(progetto + '/rest/v1/rpc/artecna_redditivita_v1', {
        method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3500),
        headers: { apikey: chiave, Authorization: 'Bearer ' + chiave, 'Content-Type': 'application/json' },
        body,
      })
      if (esito.ok && (await esito.json())?.ok === true) return
      if (esito.status < 500 && esito.status !== 429) break
    } catch { /* Eventuale risposta persa. La RPC riconosce il duplicato. */ }
  }
  console.warn('Redditività: registrazione AI non confermata.')
}

// Un contatore per risposta, anche se la successiva lettura del JSON fallisce.
// Il completamento delle scritture non deve ritardare la risposta all'operatore.
export function misuraAI(origine: Request | string | null) {
  const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY
  let utente: Promise<string | null> | undefined
  return (risposta: unknown, audio = false) => {
    if (!chiave || process.env.VERCEL_ENV !== 'production' || process.env.NEXT_PUBLIC_ARTECNA_LAB_MODE === 'true') return
    try {
      const dati = conteggi(risposta, audio)
      const id = randomUUID()
      const identita = utente ??= identifica(origine, chiave)
      after(async () => registra(chiave, { ...dati, id, utente: await identita }))
    } catch {
      console.warn('Redditività: misura AI non disponibile.')
    }
  }
}
