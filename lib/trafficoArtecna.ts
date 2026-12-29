// Stima in memoria delle sole risposte REST e Storage del client online.
// Il server verifica la sessione e ricava l'account. Il browser invia solo
// il numero di byte e un identificativo casuale per deduplicare il ritentativo.
const massimo = 1024 ** 3
const inAttesa = new Map<string, number>()
let timer: number | undefined
let ascolto = false

// Misura effimera della singola scheda. Non risente degli invii intermedi
// né della sincronizzazione dei totali del mese tra dispositivi.
let inizio: number | undefined
let byteAvvio = 0
export function misuraApertura() {
  if (inizio === undefined) return null
  return { byte: byteAvvio, conclusa: Date.now() - inizio >= 30_000 }
}

async function trasmetti(authorization: string, corpo: string, riprova: boolean) {
  try {
    const esito = await fetch(new URL('/api/licenze', window.location.origin), {
      method: 'POST', mode: 'same-origin', credentials: 'same-origin', redirect: 'error',
      headers: { authorization, 'Content-Type': 'application/json' },
      referrerPolicy: 'no-referrer', cache: 'no-store', keepalive: true,
      body: corpo, signal: AbortSignal.timeout?.(20000),
    })
    if (esito.ok) {
      // Un avviso senza credenziali né dati di un eventuale utente precedente.
      // Il pannello rilegge lo stato solo se l’impresa ha una quota configurata.
      try {
        const {quota} = await esito.json()
        if (quota?.limiteTraffico != null) window.dispatchEvent(new Event('artecna:verifica-traffico'))
      } catch { /* Il lotto è già stato ricevuto. */ }
      return
    }
    if (esito.status < 500 && esito.status !== 408) return
  } catch {
    // Anche se il server ha già ricevuto il lotto, è sicuro ritentare con lo stesso ID.
  }
  if (riprova) window.setTimeout(() => void trasmetti(authorization, corpo, false), 3000)
}

function invia() {
  window.clearTimeout(timer)
  timer = undefined
  for (const [authorization, totale] of inAttesa) {
    for (let resto = totale; resto > 0; resto -= massimo) {
      const byte = Math.min(massimo, resto)
      const corpo = JSON.stringify({ azione: 'traffico', id: window.crypto.randomUUID(), byte })
      void trasmetti(authorization, corpo, true)
    }
  }
  inAttesa.clear()
}

function aggiungi(authorization: string, byte: number) {
  if (!Number.isSafeInteger(byte) || byte <= 0) return
  inizio ??= Date.now()
  if (Date.now() - inizio < 30_000) byteAvvio += byte
  if (!ascolto) {
    document.addEventListener('visibilitychange', () => { if (document.hidden) invia() })
    window.addEventListener('pagehide', invia)
    ascolto = true
  }
  inAttesa.set(authorization, (inAttesa.get(authorization) || 0) + byte)
  timer ??= window.setTimeout(invia, 30000)
}

async function contaFlusso(lettore: ReadableStreamDefaultReader<Uint8Array>, authorization: string) {
  let byte = 0
  try {
    for (;;) {
      const parte = await lettore.read()
      if (parte.done) break
      byte += parte.value.byteLength
    }
  } finally {
    lettore.releaseLock()
    // Se il trasferimento si interrompe considera solo i blocchi già ricevuti.
    aggiungi(authorization, byte)
  }
}

// Il chiamante seleziona l'origine di produzione e i percorsi REST e Storage.
export function osservaRisposta(input: RequestInfo | URL, init: RequestInit | undefined, risposta: Response): void {
  try {
    if (typeof window === 'undefined' || !window.crypto?.randomUUID || !risposta.body ||
        risposta.bodyUsed || risposta.redirected || risposta.status === 401) return
    const richiesta = input instanceof Request ? input : undefined
    if ((init?.method ?? richiesta?.method)?.toUpperCase() === 'HEAD') return
    const headers = new Headers(init?.headers ?? richiesta?.headers)
    const authorization = headers.get('authorization')
    const chiave = headers.get('apikey')
    if (!chiave || !authorization || !/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(authorization) ||
        authorization === 'Bearer ' + chiave) return

    const lunghezza = risposta.headers.get('content-length')
    // Un'intestazione anomala non deve generare una raffica di invii.
    // Per le risposte oltre un lotto conta solo quanto realmente ricevuto.
    if (lunghezza !== null && /^\d+$/.test(lunghezza) && Number(lunghezza) <= massimo) {
      aggiungi(authorization, Number(lunghezza))
      return
    }
    // Il corpo originale rimane disponibile all'app. Non decodificare né conservare i blocchi.
    const lettore = risposta.clone().body?.getReader()
    if (lettore) void contaFlusso(lettore, authorization).catch(() => {})
  } catch {
    // La misura facoltativa non deve compromettere la richiesta originale.
  }
}
