import type { SupabaseClient } from '@supabase/supabase-js'
import type { FotoCantiere } from '../../types'
import { leggiIndiceFoto } from './lettura'
import { creaAnteprima } from './anteprima'
import { leggiCopiaLocale, nomeCartellaFoto } from './copiaLocale'
import { leggiStorico } from './leggiStorico'
import { archivioFoto, leggiPrivata, percorsoPrivato, riferimentoAnteprima } from './privato'

type Storica = FotoCantiere & { id: string; cantiere_id: string }
export type RiepilogoAnteprime = {
  totale: number; escluse: number; create: number; presenti: number
  verificate: number; mancate: number; byte: number; daVerificare: string[]
}

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

function candidabile(f: FotoCantiere): f is Storica {
  return f.allegato_v1_id === null && !f.thumbnail_url && uuid.test(f.id ?? '') && uuid.test(f.cantiere_id ?? '')
    && !f.file_url?.includes('/storage/v1/object/authenticated/')
}

async function confermaUtente(client: SupabaseClient, utente: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const { data, error } = await client.auth.getSession()
  signal.throwIfAborted()
  if (error || data.session?.user.id !== utente) throw new DOMException('Sessione cambiata', 'AbortError')
}

async function elenco(client: SupabaseClient, utente: string, cantiere: string, signal: AbortSignal) {
  if (!uuid.test(utente) || !uuid.test(cantiere)) throw Error('Percorso anteprime non valido')
  const prefisso = 'utenti/' + utente + '/cantieri/' + cantiere + '/foto'
  const nomi = new Set<string>()
  for (let offset = 0; ; offset += 100) {
    await confermaUtente(client, utente, signal)
    const { data, error } = await client.storage.from(archivioFoto).list(prefisso,
      { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } }, { signal })
    signal.throwIfAborted()
    if (error || !Array.isArray(data)) throw Error('Elenco anteprime non disponibile')
    for (const voce of data) {
      if (nomi.has(voce.name)) throw Error('Elenco anteprime da aggiornare')
      nomi.add(voce.name)
    }
    if (data.length < 100) return nomi
  }
}

// La galleria usa il percorso privato solo se presente per l'utente e il cantiere attivi.
// Nessuna scrittura sui riferimenti originali, usati anche da backup, PDF e rapportini.
export async function conAnteprimeStoriche(client: SupabaseClient, foto: FotoCantiere[], cantiere: string, signal: AbortSignal) {
  if (!foto.some(f => f.cantiere_id === cantiere && candidabile(f))) return foto
  const utente = (await client.auth.getSession()).data.session?.user.id
  if (!utente) throw Error('Sessione non disponibile')
  const nomi = await elenco(client, utente, cantiere, signal)
  await confermaUtente(client, utente, signal)
  return foto.map(f => {
    if (!candidabile(f) || f.cantiere_id !== cantiere || !nomi.has(f.id + '.mini.jpg')) return f
    return { ...f, anteprima_storica: riferimentoAnteprima(utente, cantiere, f.id).thumbnail_url }
  })
}

async function uguali(a: Blob, b: Blob) {
  if (a.size !== b.size || a.size === 0) return false
  const x = new Uint8Array(await a.arrayBuffer())
  const y = new Uint8Array(await b.arrayBuffer())
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false
  return true
}

export async function preparaAnteprimeStoriche(client: SupabaseClient, utente: string, cartella: FileSystemDirectoryHandle,
  signal: AbortSignal, aggiorna: (stato: RiepilogoAnteprime) => void) {
  signal.throwIfAborted()
  const { data, error } = await client.auth.getUser()
  if (error || data.user?.id !== utente || !uuid.test(utente)) throw Error('Accesso non disponibile')
  const foto = await leggiIndiceFoto(client, { tipo: 'rapportini' }, signal)
  const storiche = foto.filter(candidabile)
  const stato: RiepilogoAnteprime = { totale: storiche.length, escluse: foto.length - storiche.length,
    create: 0, presenti: 0, verificate: 0, mancate: 0, byte: 0, daVerificare: [] }
  aggiorna({ ...stato })
  if (!storiche.length) return stato
  const root = await cartella.getDirectoryHandle(nomeCartellaFoto(utente), { create: false })
  const elenchi = new Map<string, Set<string>>()
  for (const sito of new Set(storiche.map(f => f.cantiere_id))) {
    elenchi.set(sito, await elenco(client, utente, sito, signal))
  }
  for (const f of storiche) {
    await confermaUtente(client, utente, signal)
    let fase = 'Lettura da disco'
    try {
      const locale = await leggiCopiaLocale(root, f, signal)
      fase = 'Confronto con l’originale online'
      const remoto = await leggiStorico(client, f, utente, signal)
      if (!await uguali(locale, remoto)) throw Error('Originali diversi')
      fase = 'Riduzione immagine'
      const mini = await creaAnteprima(locale)
      if (mini.type !== 'image/jpeg' || !mini.size || mini.size > 100000) throw Error('Anteprima non valida')
      const rif = riferimentoAnteprima(utente, f.cantiere_id, f.id)
      const path = percorsoPrivato(rif)
      const esiste = elenchi.get(f.cantiere_id)?.has(f.id + '.mini.jpg')
      if (!esiste) {
        fase = 'Invio anteprima'
        await confermaUtente(client, utente, signal)
        const carica = await client.storage.from(archivioFoto).upload(path, mini, {
          contentType: 'image/jpeg', cacheControl: '0', upsert: false
        })
        if (carica.error) throw Error('Invio non riuscito')
      }
      fase = 'Verifica anteprima privata'
      const risposta = await leggiPrivata(client, rif, signal, true)
      if (!await uguali(mini, risposta)) throw Error('Contenuto anteprima diverso')
      const immagine = await createImageBitmap(risposta)
      try {
        if (!immagine.width || !immagine.height || Math.max(immagine.width, immagine.height) > 480) throw Error('Dimensioni anteprima')
      } finally { immagine.close() }
      signal.throwIfAborted()
      stato.byte += risposta.size
      if (esiste) stato.presenti++
      else stato.create++
      stato.verificate++
    } catch (e) {
      signal.throwIfAborted()
      if (e instanceof DOMException && ['AbortError', 'NotAllowedError', 'SecurityError'].includes(e.name)) throw e
      stato.mancate++
      stato.daVerificare = [...stato.daVerificare, [f.cantiere, f.data_foto, f.id.slice(0, 8), fase].filter(Boolean).join(' · ')]
    }
    aggiorna({ ...stato })
  }
  await confermaUtente(client, utente, signal)
  return stato
}
