// Condiviso tra endpoint e interfaccia. Nessuna dipendenza dal provider.
export type BozzaAI = {
  sintesi: string
  sezioni: { titolo: string, testo: string }[]
  verifiche: string[]
}

function nonValida(): never {
  throw new Error('Bozza non valida.')
}

function haChiavi(v: unknown, chiavi: string[]): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    && Object.keys(v).length === chiavi.length
    && chiavi.every(k => Object.prototype.hasOwnProperty.call(v, k))
}

function campo(v: unknown, max: number): string {
  if (typeof v !== 'string' || v.length > max || !v.trim() || /<\/?[a-z][^>]*>/i.test(v)) nonValida()
  return v.trim()
}

export function leggiBozzaAI(v: unknown): BozzaAI {
  if (!haChiavi(v, ['sintesi', 'sezioni', 'verifiche'])) nonValida()
  if (!Array.isArray(v.sezioni) || !v.sezioni.length || v.sezioni.length > 12) nonValida()
  if (!Array.isArray(v.verifiche) || !v.verifiche.length || v.verifiche.length > 20) nonValida()

  const sintesi = campo(v.sintesi, 900)
  const sezioni = Array.from(v.sezioni, s => {
    if (!haChiavi(s, ['titolo', 'testo'])) nonValida()
    return { titolo: campo(s.titolo, 120), testo: campo(s.testo, 2000) }
  })
  const verifiche = Array.from(v.verifiche, s => campo(s, 450))
  return { sintesi, sezioni, verifiche }
}
