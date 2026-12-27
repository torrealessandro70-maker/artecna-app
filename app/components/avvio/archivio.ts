// Il formato v1 fissa tutti i parametri, incluso il costo della derivazione.
// L'intestazione è autenticata. Il campo dati contiene sale, IV e cifrato con tag.
export const MAX_FILE = 90 * 1024 * 1024
const MAX_DATI = 64 * 1024 * 1024
const ITERAZIONI = 600_000
const SALE = 16, IV = 12, TAG = 16
const INIZIO = `{"formato":"ARTECNA-BACKUP-1","cifratura":"AES-256-GCM","kdf":"PBKDF2-SHA256","iterazioni":${ITERAZIONI},"dati":"`
const FINE = '"}'
const FORMATO = 'Scegli un file .artecna-backup valido creato da ARTECNA OS.'
const GRANDE = 'Il backup supera il limite di 64 MB di dati. Riduci il contenuto e riprova.'
const utf8 = new TextEncoder()

function verificaPassword(password: string) {
  if (typeof password !== 'string' || password.length > 2048 ||
      Array.from(password).length < 12 || Array.from(password).length > 1024) {
    throw new Error('Usa una password di backup da 12 a 1024 caratteri, spazi compresi.')
  }
  if (!globalThis.crypto?.subtle) throw new Error('Apri ARTECNA in HTTPS con un browser aggiornato.')
}

async function chiave(password: string, sale: Uint8Array<ArrayBuffer>) {
  const origine = await crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: sale, hash: 'SHA-256', iterations: ITERAZIONI },
    origine, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  )
}

// Blocchi multipli di tre, per evitare una stringa binaria grande quanto l'intero file.
function base64(bytes: Uint8Array) {
  const blocchi = []
  for (let i = 0; i < bytes.length; i += 12288) {
    blocchi.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 12288))))
  }
  return blocchi.join('')
}

function contenuto(testo: string) {
  if (typeof testo !== 'string' || testo.length > MAX_FILE || !testo.startsWith(INIZIO) || !testo.endsWith(FINE)) {
    throw new Error(FORMATO)
  }
  const dati = testo.slice(INIZIO.length, -FINE.length)
  const byte = dati.length / 4 * 3 - (dati.endsWith('==') ? 2 : dati.endsWith('=') ? 1 : 0)
  if (dati.length % 4 || byte <= SALE + IV + TAG || byte > SALE + IV + TAG + MAX_DATI) throw new Error(FORMATO)
  return { dati, byte }
}

function decodifica(testo: string) {
  const { dati, byte } = contenuto(testo)
  const bytes = new Uint8Array(byte)
  try {
    for (let i = 0; i < dati.length; i += 16384) {
      const blocco = dati.slice(i, i + 16384)
      const binario = atob(blocco)
      if (btoa(binario) !== blocco || (i + blocco.length < dati.length && blocco.endsWith('='))) throw new Error()
      for (let j = 0; j < binario.length; j++) bytes[i / 4 * 3 + j] = binario.charCodeAt(j)
    }
  } catch {
    throw new Error(FORMATO)
  }
  return bytes
}

export async function cifra(dati: unknown, password: string): Promise<string> {
  verificaPassword(password)
  let testo: string
  try {
    testo = JSON.stringify(dati)
  } catch {
    throw new Error('I dati non possono essere salvati nel backup.')
  }
  if (!testo) throw new Error('Mancano i dati per creare il backup.')
  if (testo.length > MAX_DATI) throw new Error(GRANDE)
  const originale = utf8.encode(testo)
  if (originale.length > MAX_DATI) throw new Error(GRANDE)
  const sale = crypto.getRandomValues(new Uint8Array(SALE))
  const iv = crypto.getRandomValues(new Uint8Array(IV))
  const chiaveFile = await chiave(password, sale)
  const cifrato = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: utf8.encode(INIZIO), tagLength: TAG * 8 }, chiaveFile, originale,
  )
  const bytes = new Uint8Array(SALE + IV + cifrato.byteLength)
  bytes.set(sale)
  bytes.set(iv, SALE)
  bytes.set(new Uint8Array(cifrato), SALE + IV)
  return INIZIO + base64(bytes) + FINE
}

export async function decifra(testo: string, password: string): Promise<unknown> {
  verificaPassword(password)
  const bytes = decodifica(testo)
  const chiaveFile = await chiave(password, bytes.subarray(0, SALE))
  const iv = bytes.subarray(SALE, SALE + IV)
  try {
    const dati = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: utf8.encode(INIZIO), tagLength: TAG * 8 },
      chiaveFile, bytes.subarray(SALE + IV),
    )
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(dati)) as unknown
  } catch {
    throw new Error('Password di backup errata o file danneggiato.')
  }
}

export type VoceLocale = { id: string, titolo: string, modificato: string, rev: number }
const INDICE = 'indice', ARCHIVI = 'archivi'
const ERRORE_DB = 'Archivio locale non disponibile. Controlla lo spazio libero e le autorizzazioni del browser.'
const MANCANTE = 'Archivio non trovato. Riapri l’elenco e riprova.'

// L'elenco non carica i file cifrati. Tutte le scritture sull'indice e sui
// contenuti sono atomiche e vengono confermate solo alla fine della transazione.
function transazione<T>(
  modo: IDBTransactionMode,
  usa: (indice: IDBObjectStore, archivi: IDBObjectStore, esito: (risultato: T) => void, fallisci: (motivo: string) => void) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const errore = () => reject(new Error(ERRORE_DB))
    let apertura: IDBOpenDBRequest
    try { apertura = indexedDB.open('artecna-archivi-locali', 1) } catch { return errore() }
    let bloccata = false
    apertura.onblocked = () => {
      bloccata = true
      reject(new Error('Chiudi le altre finestre di ARTECNA e riprova.'))
    }
    apertura.onerror = errore
    apertura.onupgradeneeded = () => {
      apertura.result.createObjectStore(INDICE, { keyPath: 'id' })
      apertura.result.createObjectStore(ARCHIVI)
    }
    apertura.onsuccess = () => {
      const db = apertura.result
      if (bloccata) return db.close()
      let tx: IDBTransaction
      try { tx = db.transaction([INDICE, ARCHIVI], modo) } catch { db.close(); return errore() }
      db.close()
      let risultato: T
      let motivo = ERRORE_DB
      const fallisci = (messaggio: string) => { motivo = messaggio; tx.abort() }
      tx.oncomplete = () => resolve(risultato)
      tx.onabort = () => reject(new Error(motivo))
      try {
        usa(tx.objectStore(INDICE), tx.objectStore(ARCHIVI), valore => { risultato = valore }, fallisci)
      } catch {
        fallisci(ERRORE_DB)
      }
    }
  })
}

export function elenco(): Promise<VoceLocale[]> {
  return transazione('readonly', (indice, _, esito) => {
    const richiesta = indice.getAll()
    richiesta.onsuccess = () => esito(richiesta.result.sort((a, b) => b.modificato.localeCompare(a.modificato)))
  })
}

export function leggi(id: string): Promise<VoceLocale & { testo: string }> {
  return transazione('readonly', (indice, archivi, esito, fallisci) => {
    const voce = indice.get(id)
    const file = archivi.get(id)
    file.onsuccess = () => {
      if (!voce.result || typeof file.result !== 'string') return fallisci(MANCANTE)
      esito({ ...voce.result, testo: file.result })
    }
  })
}

async function scrivi(titolo: string, testo: string, precedente?: VoceLocale): Promise<VoceLocale> {
  contenuto(testo)
  const nome = Array.from(titolo.trim().replace(/\s+/gu, ' ')).slice(0, 64).join('')
  if (!nome) throw new Error('Indica un nome per l’archivio.')
  const id = precedente?.id ?? crypto.randomUUID()
  return transazione('readwrite', (indice, archivi, esito, fallisci) => {
    const registra = (rev: number) => {
      const voce = { id, titolo: nome, modificato: new Date().toISOString(), rev }
      if (precedente) {
        indice.put(voce)
        archivi.put(testo, id)
      } else {
        indice.add(voce)
        archivi.add(testo, id)
      }
      esito(voce)
    }
    if (!precedente) return registra(1)
    const corrente = indice.get(id)
    corrente.onsuccess = () => {
      if (!corrente.result) return fallisci(MANCANTE)
      if (corrente.result.rev !== precedente.rev) {
        return fallisci('Un’altra finestra ha modificato questo archivio. Riaprilo prima di salvare.')
      }
      try { registra(precedente.rev + 1) } catch { fallisci(ERRORE_DB) }
    }
  })
}

export function aggiungi(titolo: string, testo: string): Promise<VoceLocale> {
  return scrivi(titolo, testo)
}

export function aggiorna(voce: VoceLocale, titolo: string, testo: string): Promise<VoceLocale> {
  return scrivi(titolo, testo, voce)
}
