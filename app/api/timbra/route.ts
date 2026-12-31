import { createHash } from 'node:crypto'
import { presenzaPostgres } from '../../engines/rapportini/adapterPortalePostgres.server'

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const risposta = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
const errore = (error: string, status: number) => risposta({ error }, status)
const nonValida = () => errore('Richiesta non valida', 400)
const nonDisponibile = () => errore('Timbratura non disponibile. Riprova tra poco.', 503)

function record(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

export async function POST(req: Request) {
  const origine = req.headers.get('origin')
  if ((origine && origine !== new URL(req.url).origin) || req.headers.get('sec-fetch-site') === 'cross-site') {
    return errore('Origine non consentita', 403)
  }
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return errore('Formato non valido', 415)
  }
  if (Number(req.headers.get('content-length')) > 2048) return nonValida()

  let body: unknown
  try {
    const testo = await req.text()
    if (testo.length > 2048) return nonValida()
    body = JSON.parse(testo)
  } catch {
    return nonValida()
  }
  if (!record(body) || Object.keys(body).some(k => !['pin','azione','cantiere'].includes(k))) return nonValida()
  const { pin, azione, cantiere = null } = body
  if (typeof pin !== 'string' || !pin.trim() || pin.length > 100 || pin.includes('\0')
    || (azione !== 'elenco' && azione !== 'entrata' && azione !== 'uscita')
    || (azione === 'elenco' ? cantiere !== null : typeof cantiere !== 'string' || !uuid.test(cantiere))) {
    return nonValida()
  }

  try {
    // Solo l'intestazione impostata dalla piattaforma. Se manca, i tentativi
    // condividono un unico limite. Al database arriva solo un'impronta.
    const indirizzo = process.env.VERCEL === '1' ? req.headers.get('x-vercel-forwarded-for') : null
    const impronta = createHash('sha256').update('presenze/' + (indirizzo || 'locale')).digest('hex')
    const esito = await presenzaPostgres(pin.trim(), azione, typeof cantiere === 'string' ? cantiere : null, impronta)
    if (!record(esito)) return nonDisponibile()
    switch (esito.esito) {
      case 'elenco': {
        if (azione !== 'elenco' || !Array.isArray(esito.cantieri)) return nonDisponibile()
        const cantieri = []
        for (const c of esito.cantieri) {
          if (!record(c) || typeof c.id !== 'string' || !uuid.test(c.id) || typeof c.nome !== 'string') return nonDisponibile()
          cantieri.push({ id: c.id, nome: c.nome })
        }
        return risposta({ cantieri })
      }
      case 'registrata': return azione !== 'elenco' ? risposta({ ok: true }) : nonDisponibile()
      case 'limite': return errore('Troppi tentativi. Riprova tra 10 minuti.', 429)
      case 'negato': return errore('PIN non valido o non abilitato.', 403)
      case 'cantiere': return errore('Cantiere non disponibile per questa operazione.', 409)
      case 'aperta': return errore('Esiste già una timbratura aperta in questo cantiere.', 409)
      case 'assente': return errore('Nessuna entrata aperta oggi in questo cantiere.', 409)
      case 'verificare': return errore('Timbratura da verificare con il titolare.', 409)
      case 'richiesta': return nonValida()
      default: return nonDisponibile()
    }
  } catch {
    return nonDisponibile()
  }
}
