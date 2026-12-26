import type { SupabaseClient } from '@supabase/supabase-js'
import type { FotoCantiere } from '../../types'
import { doppioniArchivio, estensioneFoto, radiceArchivio, sha256 } from './copiaLocale'
import { leggiIndiceFoto } from './lettura'
import { controllaDestinazione, salvaPrivate, type RicevutaFoto } from './privato'

type Sito = { cantiere_id: string; cantiere: string }
type Confronto = (impronte: Set<string>, segnalaIncompleto: () => void) => Promise<Set<string>>

export async function confrontaArchivio(
  utente: string, sito: Sito, foto: readonly FotoCantiere[], impronte: Set<string>,
  segnalaIncompleto?: () => void
) {
  if (!foto.length || !impronte.size) return new Set<string>()
  const cartella = await controllaDestinazione(utente)
  const root = await radiceArchivio(cartella, utente, false)
  return doppioniArchivio(root, sito, foto, impronte, new AbortController().signal, segnalaIncompleto)
}

function leggiFoto(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) resolve(reader.result)
      else reject(new Error('Foto non leggibile'))
    }
    reader.onerror = reader.onabort = () => reject(new Error('Lettura interrotta'))
    reader.readAsDataURL(blob)
  })
}

// Una foto alla volta per non trattenere tutti i buffer originali durante la lettura.
export async function preparaSelezioneFoto(files: readonly File[], confronta: Confronto) {
  const valide = new Map<string, string>()
  let nonValide = 0
  for (const file of files) {
    try {
      if (!file.size || file.size > 50 * 1024 * 1024) { nonValide++; continue }
      const bytes = await file.arrayBuffer()
      const formato = estensioneFoto(bytes, file.type)
      const impronta = await sha256(bytes)
      if (valide.has(impronta)) continue
      const type = formato === 'jpg' ? 'image/jpeg' : 'image/' + formato
      valide.set(impronta, await leggiFoto(new Blob([bytes], { type })))
    } catch {
      nonValide++
    }
  }

  let daVerificare = false
  if (valide.size) {
    try {
      const presenti = await confronta(new Set(valide.keys()), () => { daVerificare = true })
      for (const impronta of presenti) valide.delete(impronta)
    } catch {
      // Mantieni in attesa le foto se il PC non ha ancora concesso l'accesso.
      daVerificare = true
    }
  }
  return { nuove: [...valide.values()], nonValide, daVerificare }
}

// I nomi e le date di modifica possono cambiare. Confronta solo i byte in base64.
export function unisciFoto(attuali: string[], nuove: string[]) {
  const contenuto = (foto: string) => foto.slice(foto.indexOf(',') + 1)
  const viste = new Set(attuali.map(contenuto))
  const aggiunte = nuove.filter(foto => {
    const chiave = contenuto(foto)
    if (viste.has(chiave)) return false
    viste.add(chiave)
    return true
  })
  return aggiunte.length ? [...attuali, ...aggiunte] : attuali
}

// Ripeti il controllo alla conferma anche se la cartella è stata ricollegata
// dopo la selezione o nel frattempo è stata usata un'altra scheda del PC.
export async function salvaFotoGalleria(
  client: SupabaseClient, sito: Parameters<typeof salvaPrivate>[1], foto: Blob[], nomeUnivoco?: string,
  segnalaIncompleto?: () => void, ricevute?: (salvate: RicevutaFoto[]) => void, utenteAtteso?: string
) {
  const utente = (await client.auth.getSession()).data.session?.user.id
  if (!utente) throw new Error('Accesso non disponibile. Riprova.')
  if (utenteAtteso !== undefined && utenteAtteso !== utente) throw new Error('Accesso cambiato. Riprova.')
  await controllaDestinazione(utente)
  return navigator.locks.request('artecna-galleria-' + utente + '-' + sito.cantiere_id, async () => {
    const indice = await leggiIndiceFoto(client, { tipo: 'cantiere', id: sito.cantiere_id, nomeUnivoco }, new AbortController().signal)
    const uniche = new Map<string, Blob>()
    for (const blob of foto) {
      const impronta = await sha256(await blob.arrayBuffer())
      if (!uniche.has(impronta)) uniche.set(impronta, blob)
    }
    const presenti = await confrontaArchivio(utente, sito, indice, new Set(uniche.keys()), segnalaIncompleto)
    if ((await client.auth.getSession()).data.session?.user.id !== utente) throw new Error('Accesso cambiato. Riprova.')
    for (const impronta of presenti) uniche.delete(impronta)
    return uniche.size ? salvaPrivate(client, sito, [...uniche.values()], ricevute, utente) : 0
  })
}
