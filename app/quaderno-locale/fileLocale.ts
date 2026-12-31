import type { QuadernoFile } from '../engines/quaderno/fileNativo'

export const formatiLocali = '.artecna,.json,.skp,application/json,application/vnd.sketchup.skp'

export function formato3D(nome: string) {
  return /\.(json|skp)$/i.test(nome)
}

type DocumentoLocale = { tipo: '2d', quaderno: QuadernoFile } | { tipo: '3d', file: File }

export async function leggiFileLocale(file: File): Promise<DocumentoLocale> {
  if (formato3D(file.name)) {
    if (/\.skp$/i.test(file.name)) {
      if (file.size > 32 * 1024 * 1024) throw Error('Il file SketchUp supera 32 MB. Esporta una parte del modello.')
    } else if (file.size > 16e6) throw Error('Il modello 3D supera il limite di 16 MB.')
    // Il lettore 3D verifica e apre il file originale una sola volta.
    return { tipo: '3d', file }
  }
  if (!/\.artecna$/i.test(file.name)) throw Error('Scegli un Quaderno .artecna, un modello 3D .json o un file SketchUp .skp.')
  if (file.size > 150 * 1024 * 1024) throw Error('Il file supera il limite di 150 MB.')
  const { apriArteCna } = await import('../engines/quaderno/fileNativo')
  return { tipo: '2d', quaderno: await apriArteCna(new Uint8Array(await file.arrayBuffer())) }
}
