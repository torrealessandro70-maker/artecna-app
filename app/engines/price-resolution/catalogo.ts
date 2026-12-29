import type { SupabaseClient } from '@supabase/supabase-js'
import type { PriceKnowledgeItem } from './types'
import type { VocePrezzarioSic24 } from '../price-import/prezzario-sic24'

// Mantieni l'ordine del DB, anche con descrizioni o codici uguali.
// Se cambia il criterio servono solo gli id ordinati e non altre 12.000 descrizioni.
type Ordine = 'codice' | 'descrizione'
type Riga = PriceKnowledgeItem & {
  id: string
  incidenza_manodopera: number | null
  prezzo_manodopera: number | null
}
type Versione = { utente: string; totale: number; versione: string }
type Copia = Versione & { righe: Riga[]; ordine: Ordine; altroOrdine?: string[] }
type Volo = { utente: string; ordine: Ordine; promessa: Promise<Riga[]> }
const inCorso = new WeakMap<SupabaseClient, Volo>()
const incoerente = () => Error('Il prezzario è cambiato durante la lettura. Riprova.')
const campi = 'id,codice,descrizione,unita_misura,prezzo_unitario,fonte,regione,anno,versione,tipo_prezzo,incidenza_manodopera,prezzo_manodopera'
const chiave = (utente: string) => (process.env.NEXT_PUBLIC_ARTECNA_LAB_MODE === 'true' ? 'lab:' : 'app:') + utente

// La copia è facoltativa. Se il dispositivo la blocca, si prosegue con il server.
function archivio(utente: string, valore?: Copia | null): Promise<Copia | undefined> {
  return new Promise<Copia | undefined>((resolve, reject) => {
    const apertura = indexedDB.open('artecna-prezzi-v1', 1)
    apertura.onupgradeneeded = () => apertura.result.createObjectStore('listini')
    apertura.onblocked = apertura.onerror = () => reject()
    apertura.onsuccess = () => {
      const db = apertura.result
      try {
        const tx = db.transaction('listini', valore === undefined ? 'readonly' : 'readwrite')
        const lista = tx.objectStore('listini')
        const key = chiave(utente)
        const richiesta = valore === undefined ? lista.get(key) : valore === null ? lista.delete(key) : lista.put(valore, key)
        tx.oncomplete = () => resolve(valore === undefined ? richiesta.result : undefined)
        tx.onabort = tx.onerror = () => reject()
      } catch (e) { reject(e) } finally { db.close() }
    }
  }).catch(() => undefined)
}

async function utenteAttivo(db: SupabaseClient) {
  const { data, error } = await db.auth.getSession()
  if (error || !data.session?.user.id) throw Error('Accedi per leggere il prezzario.')
  return data.session.user.id
}

async function verifica(db: SupabaseClient, utente: string): Promise<Versione | undefined> {
  // Se la funzione non è ancora installata non servire mai una copia non verificata.
  let esito
  try { esito = await db.rpc('versione_prezzi_artecna') }
  catch { return }
  if (esito.error || !esito.data) return
  const v = esito.data as Versione
  if (v.utente !== utente || !Number.isSafeInteger(v.totale) || v.totale < 0 ||
      typeof v.versione !== 'string' || !/^[0-9a-f]{32}$/.test(v.versione)) throw incoerente()
  return v
}

async function scarica(db: SupabaseClient, ordine: Ordine, colonne: string, attese?: number) {
  const righe: Riga[] = []
  const ids = new Set<string>()
  const passo = 1000
  for (;;) {
    const da = righe.length
    const { data, error, count } = await db.from('prezzi_lavorazioni')
      .select(colonne, da === 0 && attese === undefined ? { count: 'exact' } : {})
      .order(ordine, { ascending: true }).order('id', { ascending: true }).range(da, da + passo - 1)
    if (error || !Array.isArray(data)) throw Error('Prezzario non disponibile. Riprova.')
    if (attese === undefined && count != null) attese = count
    for (const r of data as unknown as Riga[]) {
      if (!r.id || ids.has(r.id)) throw incoerente()
      ids.add(r.id)
      righe.push(r)
    }
    if (attese !== undefined ? righe.length === attese : data.length < passo) return righe
    if (!data.length || (attese !== undefined && righe.length > attese)) throw incoerente()
  }
}

async function carica(db: SupabaseClient, utente: string, ordine: Ordine) {
  const v = await verifica(db, utente)
  const copia = v && await archivio(utente)
  let elenco: Riga[]
  let aggiornata: Copia | undefined
  if (v && copia?.utente === utente && copia.versione === v.versione &&
      (copia.ordine === 'codice' || copia.ordine === 'descrizione') &&
      Array.isArray(copia.righe) && copia.righe.length === v.totale &&
      copia.righe.every(r => typeof r?.id === 'string') &&
      new Set(copia.righe.map(r => r.id)).size === v.totale) {
    if (copia.ordine === ordine) elenco = copia.righe
    else {
      const mappa = new Map(copia.righe.map(r => [r.id, r]))
      let indice = copia.altroOrdine
      if (!Array.isArray(indice) || indice.length !== v.totale || new Set(indice).size !== v.totale ||
          !indice.every(id => mappa.has(id))) {
        indice = (await scarica(db, ordine, 'id', v.totale)).map(r => r.id)
        aggiornata = { ...copia, altroOrdine: indice }
      }
      elenco = indice.map(id => {
        const r = mappa.get(id)
        if (!r) throw incoerente()
        return r
      })
    }
  } else {
    elenco = await scarica(db, ordine, campi, v?.totale)
    if (v) aggiornata = { ...v, righe: elenco, ordine }
  }
  if (aggiornata) {
    const fine = await verifica(db, utente)
    if (fine && (fine.versione !== aggiornata.versione || fine.totale !== aggiornata.totale)) throw incoerente()
    if (fine) await archivio(utente, aggiornata)
  }
  if (await utenteAttivo(db) !== utente) throw incoerente()
  return elenco
}

export async function leggiCatalogo(db: SupabaseClient, ordine: Ordine, atteso?: string): Promise<Riga[]> {
  const utente = await utenteAttivo(db)
  if (atteso && atteso !== utente) throw incoerente()
  const avviata = inCorso.get(db)
  if (avviata?.utente === utente) {
    if (avviata.ordine === ordine) return avviata.promessa
    await avviata.promessa
    return leggiCatalogo(db, ordine, utente)
  }
  const promessa: Promise<Riga[]> = carica(db, utente, ordine).then(dati => {
    if (inCorso.get(db)?.promessa !== promessa) throw incoerente()
    return dati
  }).finally(() => {
    if (inCorso.get(db)?.promessa === promessa) inCorso.delete(db)
  })
  inCorso.set(db, { utente, ordine, promessa })
  return promessa
}

export async function invalidaCatalogo(db: SupabaseClient, utente: string) {
  if (inCorso.get(db)?.utente === utente) inCorso.delete(db)
  await archivio(utente, null)
}

export async function leggiRegionale(db: SupabaseClient): Promise<VocePrezzarioSic24[]> {
  const righe = await leggiCatalogo(db, 'codice')
  return righe.filter(r => r.fonte === 'Regione Sicilia' && r.tipo_prezzo === 'regional_price_list' &&
    r.versione === 'SIC24' && r.codice?.startsWith('SIC24_')) as VocePrezzarioSic24[]
}
