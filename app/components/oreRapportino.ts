const formatoOre = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Solo visualizzazione. Le ore salvate possono essere numeri, stringhe decimali o testo libero. */
export function oreRapportino(valore: string | number | null | undefined, assente = '—'): string {
  const testo = String(valore ?? '').trim()
  if (!testo) return assente
  if (!/^[+-]?\d+(?:[.,]\d+)?$/.test(testo)) return testo
  const numero = Number(testo.replace(',', '.'))
  return Number.isFinite(numero) ? formatoOre.format(numero) : testo
}

/** Nei riepiloghi storici la durata è incorporata nel testo accanto agli orari di entrata e uscita. */
export function oreNelRiepilogoOperai(testo: string): string {
  return testo.replace(
    /(^|[\s(,;–-])(\d+(?:[.,]\d+)?)[ \t\u00a0]*h\b/gi,
    (_, separatore: string, ore: string) => separatore + oreRapportino(ore) + '\u00a0h',
  )
}
