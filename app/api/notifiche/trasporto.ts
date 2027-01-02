import 'server-only'
import { createECDH, ECDH } from 'node:crypto'
import { generateRequestDetails } from 'web-push'

export type Iscrizione = { endpoint: string, keys: { auth: string, p256dh: string } }
type Avviso = { id: string, categoria: string, numero: number }

function base64url(v: unknown, byte: number): v is string {
  return typeof v === 'string' && v.length === Math.ceil(byte * 4 / 3)
    && Buffer.from(v, 'base64url').toString('base64url') === v
}

function vapid() {
  const publicKey = process.env.ARTECNA_PUSH_PUBLIC_KEY
  const privateKey = process.env.ARTECNA_PUSH_PRIVATE_KEY
  if (!base64url(publicKey, 65) || !base64url(privateKey, 32)) return
  try {
    const coppia = createECDH('prime256v1')
    coppia.setPrivateKey(Buffer.from(privateKey, 'base64url'))
    if (coppia.getPublicKey().toString('base64url') === publicKey) {
      return { subject: 'https://artecna-app.vercel.app', publicKey, privateKey }
    }
  } catch { return }
}

export function chiavePubblica(): string {
  return vapid()?.publicKey ?? ''
}

// L'endpoint proviene dal dispositivo. Prima di firmare, ammettiamo solo URL
// canonici HTTPS dei servizi Push previsti, anche per iscrizioni già salvate.
function servizio(endpoint: string) {
  if (typeof endpoint !== 'string' || endpoint.length > 4096 || endpoint.includes('#')) return false
  const url = new URL(endpoint)
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.href !== endpoint) return false
  const { hostname, pathname } = url
  if (hostname === 'fcm.googleapis.com') return /^\/(?:fcm\/send|wp)\/[^/]+$/.test(pathname)
  if (hostname === 'updates.push.services.mozilla.com') return /^\/w?push\/v\d+\/[^/]+$/.test(pathname)
  if (/^[a-z0-9-]+\.push\.apple\.com$/.test(hostname)) return /^\/[^/]+$/.test(pathname)
  return /^[a-z0-9-]+\.notify\.windows\.com$/.test(hostname)
    && /^\/w\/?$/.test(pathname) && !!url.searchParams.get('token')
}

export function validaIscrizione(input: unknown): input is Iscrizione {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  const { endpoint, keys } = input as Iscrizione
  if (!base64url(keys?.auth, 16) || !base64url(keys?.p256dh, 65)) return false
  try {
    const punto = Buffer.from(keys.p256dh, 'base64url')
    return servizio(endpoint) && punto[0] === 4 && ECDH.convertKey(punto, 'prime256v1', undefined, 'hex') === punto.toString('hex')
  } catch { return false }
}

export async function inviaPush(iscrizione: Iscrizione, avviso: Avviso): Promise<'ok' | 'scaduta' | 'riprova'> {
  if (!validaIscrizione(iscrizione)) return 'scaduta'
  const vapidDetails = vapid()
  if (!vapidDetails) return 'riprova'
  try {
    const { id, categoria, numero } = avviso
    const dati = generateRequestDetails(iscrizione, JSON.stringify({ id, categoria, numero }), {
      vapidDetails, TTL: 3600, contentEncoding: 'aes128gcm', urgency: 'normal',
      // Se il dispositivo è offline basta l’ultimo riepilogo, senza identificativi.
      ...(['interventi','manutenzioni','riepilogo'].includes(categoria) ? {topic:'artecna-avvisi'} : {}),
    })
    if (new URL(iscrizione.endpoint).hostname.endsWith('.notify.windows.com')) {
      dati.headers['X-WNS-Type'] = 'wns/raw'
    }
    const risposta = await fetch(iscrizione.endpoint, {
      method: 'POST', headers: dati.headers, body: new Uint8Array(dati.body),
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(6000),
    })
    void risposta.body?.cancel().catch(() => {})
    if (risposta.status === 404 || risposta.status === 410) return 'scaduta'
    if (risposta.headers.get('x-wns-notificationstatus') === 'dropped') return 'riprova'
    return risposta.ok ? 'ok' : 'riprova'
  } catch {
    // Le eccezioni del provider possono includere l'URL privato dell'iscrizione.
    return 'riprova'
  }
}
