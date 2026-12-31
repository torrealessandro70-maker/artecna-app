import type { SupabaseClient } from '@supabase/supabase-js'

const tabelle = [
  'sopralluoghi', 'cantieri', 'rapportini', 'operai', 'timbrature', 'preventivi_cantiere',
  'materiali_cantiere', 'attrezzi_cantiere', 'pagamenti_operai', 'pagamenti_fornitori',
  'fatture_emesse', 'incassi_non_fatturati', 'sal_lavorazioni', 'preventivo_lavorazioni',
  'spese_impresa', 'memoria_prezzi',
] as const
type Tabella = typeof tabelle[number]
export type DatiAvvio = Record<Tabella, Record<string, unknown>[]>
type Copia = Record<Tabella, string[]>
type Sessione = {
  utente: string
  richiesta?: Promise<DatiAvvio | null>
  valida: boolean
}
const sessioni = new WeakMap<SupabaseClient, Sessione>()
const archivio = process.env.NEXT_PUBLIC_ARTECNA_LAB_MODE === 'true'
  ? 'artecna-avvio-laboratorio' : 'artecna-avvio'

// Il disco è facoltativo. Se non è disponibile o è pieno si può comunque
// ricevere uno snapshot completo autorizzato, senza attendere lo sblocco.
async function disco(sessione: Sessione, valore?: Copia | null): Promise<Copia | undefined> {
  if (typeof indexedDB === 'undefined') return
  return new Promise<Copia | undefined>(resolve => {
    let scaduto = false
    const timer = setTimeout(() => { scaduto = true; resolve(undefined) }, 1500)
    const fine = (dati?: Copia) => { clearTimeout(timer); resolve(dati) }
    const richiesta = indexedDB.open(archivio, 1)
    richiesta.onupgradeneeded = () => richiesta.result.createObjectStore('elenchi')
    richiesta.onerror = richiesta.onblocked = () => fine()
    richiesta.onsuccess = () => {
      const db = richiesta.result
      try {
        if (scaduto || (!sessione.valida && valore !== null)) return fine()
        const tx = db.transaction('elenchi', 'readwrite')
        const store = tx.objectStore('elenchi')
        const chiave = sessione.utente
        if (valore === undefined) {
          // Anche al primo avvio dopo la chiusura del browser, senza alcun
          // evento di logout ricevuto, elimina gli altri account per chiave.
          const chiavi = store.getAllKeys()
          chiavi.onsuccess = () => {
            for (const altra of chiavi.result) if (altra !== chiave) store.delete(altra)
          }
        }
        const operazione = valore === undefined ? store.get(chiave)
          : valore === null ? store.delete(chiave) : store.put(valore, chiave)
        tx.oncomplete = () => fine(valore === undefined ? operazione.result : undefined)
        tx.onabort = tx.onerror = () => fine()
      } catch { fine() } finally { db.close() }
    }
  }).catch(() => undefined)
}

function sessionePer(db: SupabaseClient, utente: string) {
  const precedente = sessioni.get(db)
  if (precedente?.valida && precedente.utente === utente) return precedente
  // Un solo osservatore per client. Il cambio di account invalida anche le
  // richieste avviate prima della disconnessione.
  if (!precedente) {
    db.auth.onAuthStateChange((evento, valore) => {
      const corrente = sessioni.get(db)
      if (corrente?.valida && (evento === 'SIGNED_OUT' || valore?.user.id !== corrente.utente)) {
        corrente.valida = false
        void disco(corrente, null)
      }
    })
  } else if (precedente.valida) {
    precedente.valida = false
    void disco(precedente, null)
  }
  const nuova: Sessione = { utente, valida: true }
  sessioni.set(db, nuova)
  return nuova
}

async function impronte(copia?: Copia) {
  const firme: Partial<Copia> = {}
  if (!copia || !globalThis.crypto?.subtle) return firme
  const utf8 = new TextEncoder()
  for (const nome of tabelle) {
    const voci = copia[nome]
    if (!Array.isArray(voci) || voci.length > 1000 || !voci.every(v => typeof v === 'string')) continue
    // Ricalcola sulle righe effettivamente lette dal dispositivo. Un indice
    // scaduto o una copia alterata non possono confermarsi da soli.
    firme[nome] = await Promise.all(voci.map(async testo => {
      const firma = await crypto.subtle.digest('SHA-256', utf8.encode(testo))
      return btoa(String.fromCharCode(...new Uint8Array(firma)))
    }))
  }
  return firme
}

async function leggi(db: SupabaseClient, sessione: Sessione): Promise<DatiAvvio | null> {
  const valida = async () => {
    const { data, error } = await db.auth.getSession()
    return sessione.valida && !error && data.session?.user.id === sessione.utente
  }
  if (!await valida()) return null
  const copia = await disco(sessione)
  const firme = await impronte(copia)
  if (!sessione.valida) return null
  const { data, error } = await db.rpc('sincronizza_avvio_artecna', { p_firme: firme })
  if (error?.code === '42501' || (!error && data?.utente !== sessione.utente)) {
    await disco(sessione, null)
    return null
  }
  if (error || !data?.elenchi || !await valida()) return null

  const confermata = {} as Copia
  const dati = {} as DatiAvvio
  let cambiata = false
  for (const nome of tabelle) {
    // null conferma l'intera lista, [] la svuota. Una lista mista indica
    // l'ordine corrente, con indici locali per le sole righe riconfermate.
    const elenco: unknown = data.elenchi[nome]
    const note = firme[nome] ? copia?.[nome] : undefined
    if (elenco === null && note) confermata[nome] = note
    else {
      if (!Array.isArray(elenco) || elenco.length > 1000) return null
      cambiata = true
      confermata[nome] = elenco.map(voce => {
        if (typeof voce === 'string') return voce
        if (Number.isSafeInteger(voce) && note?.[voce]) return note[voce]
        throw Error('Riferimento locale non valido')
      })
    }
    const ids = new Set<string>()
    dati[nome] = confermata[nome].map(testo => {
      const riga = JSON.parse(testo)
      const id = riga?.id
      if (!(typeof id === 'string' && id || Number.isSafeInteger(id)) || ids.has(String(id)))
        throw Error('Elenco di avvio non verificabile')
      ids.add(String(id))
      return riga
    })
  }
  if (cambiata) await disco(sessione, confermata)
  return sessione.valida ? dati : null
}

// Un errore non valorizza mai l'app con la sola copia locale. Il chiamante
// può riusare i loader precedenti, anche durante il rilascio della funzione.
export async function sincronizzaAvvio(db: SupabaseClient, utente: string): Promise<DatiAvvio | null> {
  try {
    const sessione = sessionePer(db, utente)
    sessione.richiesta ??= leggi(db, sessione).finally(() => { sessione.richiesta = undefined })
    return await sessione.richiesta
  } catch { return null }
}
