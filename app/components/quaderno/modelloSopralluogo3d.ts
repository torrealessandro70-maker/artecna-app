// La prima pagina ospita i metadati del documento. Il modello non appartiene
// alla pagina e resta fuori da copia, annulla e riordino del disegno 2D.
export type Modello3D = { versione: 1; revisione: string; json: string }

export function creaModello(json: string): Modello3D {
  if (new Blob([json]).size > 16e6) throw Error('Modello oltre 16 MB. Riduci il disegno.')
  const dati = JSON.parse(json)
  if (dati?.formato !== 'ARTECNA-MODELLO-3' || !Array.isArray(dati.scene?.items) || typeof dati.scene.name !== 'string')
    throw Error('Modello 3D non valido.')
  return { versione: 1, revisione: crypto.randomUUID(), json }
}

export function leggiModello(pagine: unknown): unknown {
  return Array.isArray(pagine) ? pagine[0]?.quaderno3D : undefined
}

export function conModello<T>(pagine: T[], modello: unknown): T[] {
  if (modello !== undefined && !pagine.length) throw Error('Manca la pagina del sopralluogo.')
  return pagine.map((pagina, i) => {
    if (!pagina || typeof pagina !== 'object') return pagina
    if (i === 0 && modello !== undefined) return { ...pagina, quaderno3D: modello }
    if (!('quaderno3D' in pagina)) return pagina
    const copia: T & { quaderno3D?: unknown } = { ...pagina }
    delete copia.quaderno3D
    return copia
  })
}

export function verificaModello(nota: { id: string; updated_at: string; user_id?: string; sopralluogo_id?: string; disegni?: unknown },
    utente: string, sopralluogo: string, modello: Modello3D) {
  const copia = leggiModello(nota?.disegni) as Partial<Modello3D> | undefined
  if (!nota?.id || !nota.updated_at || nota.user_id !== utente || nota.sopralluogo_id !== sopralluogo ||
      copia?.versione !== 1 || copia.revisione !== modello.revisione || copia.json !== modello.json)
    throw Error('Salvataggio 3D non confermato. Riapri il sopralluogo per verificare.')
}
