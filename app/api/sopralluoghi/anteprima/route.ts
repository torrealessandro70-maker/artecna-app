import sharp from 'sharp'
import { configurazioneDesktop } from '../../../../lib/supabaseClient'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 40

const id = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const intestazioni = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const errore = (status: number) => new Response(null, { status, headers: intestazioni })
const limite = 48 * 1024
const anteprima = (bytes: Buffer) => new Response(new Uint8Array(bytes), {
  headers: { ...intestazioni, 'Content-Type': 'image/webp' },
})

// Non inoltrare nel browser né l'originale né una risposta grezza di Supabase.
async function riduci(originale: string) {
  const prefisso = /^data:image\/(?:jpeg|jpg|webp|png|gif|avif|heic|heif);base64,/i.exec(originale)
  if (!prefisso || originale.length > 32 * 1024 * 1024) return
  const foto = sharp(Buffer.from(originale.slice(prefisso[0].length), 'base64'), {
    limitInputPixels: 64_000_000, failOn: 'error',
  })
  const { format } = await foto.metadata()
  if (!format || !['jpeg','webp','png','gif','heif','avif'].includes(format)) return
  // Orientamento EXIF applicato una sola volta, metadati GPS esclusi dall'output.
  for (const lato of [320, 192]) {
    const bytes = await foto.clone().rotate().resize(lato, lato, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 72 }).toBuffer()
    if (bytes.length <= limite) return bytes
  }
}

export async function POST(req: Request) {
  const token = req.headers.get('authorization')
  if (!token || !/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(token)) return errore(401)
  if (!req.headers.get('content-type')?.startsWith('application/json')) return errore(415)
  if (Number(req.headers.get('content-length')) > 512) return errore(413)
  let parametri: { p_foto: string; p_sopralluogo: string }
  try {
    const input = await req.text()
    if (input.length > 512) return errore(413)
    const { fotoId, sopralluogoId } = JSON.parse(input)
    if (typeof fotoId !== 'string' || typeof sopralluogoId !== 'string' || !id.test(fotoId) || !id.test(sopralluogoId))
      return errore(400)
    parametri = { p_foto: fotoId, p_sopralluogo: sopralluogoId }
  } catch { return errore(400) }
  try {
    const { url, key } = configurazioneDesktop()
    // PostgREST verifica il token. Entrambe le RPC lavorano come l'utente chiamante.
    const rpc = (nome: string, dati: Record<string, string>) => fetch(url + '/rest/v1/rpc/' + nome, {
      method: 'POST', headers: { apikey: key, Authorization: token, 'Content-Type': 'application/json' },
      cache: 'no-store', redirect: 'error', body: JSON.stringify(dati), signal: AbortSignal.timeout(15000),
    })
    const lettura = await rpc('leggi_anteprima_sopralluogo', parametri)
    if (!lettura.ok) return errore([401,403].includes(lettura.status) ? lettura.status : 503)
    const dati = await lettura.json()
    if (!dati) return errore(404)
    if (typeof dati.webp === 'string') {
      const bytes = Buffer.from(dati.webp, 'base64')
      if (bytes.length > limite || bytes.toString('ascii', 0, 4) !== 'RIFF' ||
          bytes.toString('ascii', 8, 12) !== 'WEBP') return errore(422)
      return anteprima(bytes)
    }
    if (typeof dati.originale !== 'string' || !/^[a-f0-9]{64}$/.test(dati.versione)) return errore(422)
    const bytes = await riduci(dati.originale)
    if (!bytes) return errore(422)
    const salvata = await rpc('salva_anteprima_sopralluogo', {
      ...parametri, p_webp: bytes.toString('base64'), p_versione: dati.versione,
    })
    if (!salvata.ok) return errore(503)
    // Eliminata o sostituita durante il ridimensionamento.
    if (await salvata.json() !== true) return errore(409)
    return anteprima(bytes)
  } catch { return errore(503) }
}
