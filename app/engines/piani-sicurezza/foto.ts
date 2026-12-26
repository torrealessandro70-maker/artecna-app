import type { SupabaseClient } from '@supabase/supabase-js'
import type { FotoCantiere } from '../../types'
import { estensioneFoto } from '../photo-storage/copiaLocale'
import { leggiStorico } from '../photo-storage/leggiStorico'
import { leggiPrivata, riferimentoAnteprima } from '../photo-storage/privato'

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/

function pertinente(foto: FotoCantiere, cantiereId: string) {
  return uuid.test(cantiereId) && foto.cantiere_id === cantiereId && uuid.test(foto.id ?? '')
    && (foto.allegato_v1_id === null || (uuid.test(foto.allegato_v1_id ?? '') && uuid.test(foto.rapportino_id ?? '')))
}

/** Selezione per identità certa, mai per nome. Nessuna lettura dell'archivio. */
export function fotoDelPiano(foto: readonly FotoCantiere[], cantiereId: string): FotoCantiere[] {
  return foto.filter(f => pertinente(f, cantiereId))
}

function controllaDimensioni(w: number, h: number) {
  if (!w || !h || w > 16384 || h > 16384 || w * h > 50_000_000) {
    throw Error('Dimensioni foto non valide. Riduci a 50 megapixel e 16.384 pixel per lato.')
  }
}

// Controlla la dimensione dichiarata prima di assegnare un URL al decodificatore.
function controllaIntestazione(buffer: ArrayBuffer, formato: string) {
  const d = new DataView(buffer)
  if (formato === 'png') return controllaDimensioni(d.getUint32(16), d.getUint32(20))
  if (formato === 'webp' && d.byteLength >= 30) {
    const variante = d.getUint8(15)
    if (variante === 88) { // VP8X
      const u24 = (n: number) => d.getUint16(n, true) + 65536 * d.getUint8(n + 2)
      return controllaDimensioni(u24(24) + 1, u24(27) + 1)
    }
    if (variante === 76) { // VP8L
      const dati = d.getUint32(21, true)
      return controllaDimensioni((dati & 16383) + 1, ((dati >>> 14) & 16383) + 1)
    }
    return controllaDimensioni(d.getUint16(26, true) & 16383, d.getUint16(28, true) & 16383)
  }
  if (formato === 'jpg') {
    // SOF contiene altezza e larghezza. Salta profili, commenti ed EXIF.
    let p = 2
    while (p + 9 < d.byteLength && d.getUint8(p) === 0xff) {
      while (p < d.byteLength && d.getUint8(p) === 0xff) p++
      if (p + 8 >= d.byteLength) break
      const tipo = d.getUint8(p++)
      const n = d.getUint16(p)
      if (n < 2 || p + n > d.byteLength || tipo === 0xda) break
      if (tipo >= 0xc0 && tipo <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(tipo)) {
        return controllaDimensioni(d.getUint16(p + 5), d.getUint16(p + 3))
      }
      p += n
    }
  }
  throw Error('Usa una foto JPEG, PNG o WebP valida.')
}

async function riduci(foto: Blob): Promise<string> {
  if (!foto.size || foto.size > 15 * 1024 * 1024) throw Error('Usa una foto non vuota fino a 15 MB.')
  const dati = await foto.arrayBuffer()
  const formato = estensioneFoto(dati, foto.type)
  controllaIntestazione(dati, formato)
  const img = new Image()
  const tela = document.createElement('canvas')
  const url = URL.createObjectURL(foto)
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(Error('Foto non leggibile. Riprova con un JPEG, PNG o WebP.'))
      img.src = url
    })
    const w = img.naturalWidth, h = img.naturalHeight
    controllaDimensioni(w, h)
    // Solo pixel orientati dal browser. Nessun metadato, nome, nota o posizione della sorgente.
    for (const limite of [1280, 960, 720]) {
      const scala = Math.min(1, limite / Math.max(w, h))
      tela.width = Math.max(1, Math.round(w * scala))
      tela.height = Math.max(1, Math.round(h * scala))
      const ctx = tela.getContext('2d')
      if (!ctx) throw Error('Impossibile elaborare questa foto sul dispositivo.')
      ctx.imageSmoothingQuality = 'high'
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, tela.width, tela.height)
      ctx.drawImage(img, 0, 0, tela.width, tela.height)
      for (const qualita of [0.85, 0.7]) {
        const risultato = tela.toDataURL('image/jpeg', qualita)
        if (!risultato.startsWith('data:image/jpeg;base64,/9j/')) throw Error('Conversione JPEG non disponibile.')
        // Limite sul risultato già codificato, comprensivo di prefisso e Base64.
        if (risultato.length <= 1_000_000) return risultato
      }
    }
    throw Error('Impossibile ridurre la foto a 1 MB. Seleziona un’immagine più piccola.')
  } finally {
    URL.revokeObjectURL(url)
    tela.width = tela.height = 0
  }
}

export async function preparaFotoPiano(file: File): Promise<string> {
  return riduci(file)
}

/** Solo lettori autorizzati della galleria. Nessun recupero da URL arbitrari o percorsi alternativi. */
export async function anteprimaFotoPiano(
  db: SupabaseClient, foto: FotoCantiere, cantiereId: string, utenteId: string, signal: AbortSignal,
): Promise<string> {
  signal.throwIfAborted()
  if (!pertinente(foto, cantiereId) || !foto.id || !uuid.test(utenteId)) {
    throw Error('Foto non disponibile per questo cantiere.')
  }
  const storica = (foto as FotoCantiere & { anteprima_storica?: string }).anteprima_storica
  const indirizzo = storica || foto.thumbnail_url
  let blob: Blob
  if (foto.allegato_v1_id === null && (storica || indirizzo?.includes('/storage/v1/object/authenticated/'))) {
    const attesa = riferimentoAnteprima(utenteId, cantiereId, foto.id)
    if (indirizzo !== attesa.thumbnail_url) throw Error('Anteprima non disponibile per questo utente o cantiere.')
    blob = await leggiPrivata(db, attesa, signal, true)
  } else {
    blob = await leggiStorico(db, foto, utenteId, signal)
  }
  signal.throwIfAborted()
  const immagine = await riduci(blob)
  signal.throwIfAborted()
  return immagine
}
