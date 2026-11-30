import type { Riga } from './riepilogo'

function decimale(value: unknown): { n: bigint; scala: number } | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const s = String(value)
  if (s.length > 60 || !/^\d{1,20}(?:\.\d{1,24})?$/.test(s)) return null
  const [intero, frazione = ''] = s.split('.')
  return { n: BigInt(intero + frazione), scala: frazione.length }
}
/** Same rule as the domain writer: sum exact historic costs, then round once per report. */
export function costoStoricoRapporto(righe: readonly Riga[]): number | null {
  let somma = BigInt(0), scala = 0
  for (const r of righe) {
    const ore = decimale(r.ore), costo = decimale(r.costo_orario_interno_storico)
    if (!ore || !costo || ore.n <= BigInt(0)) return null
    const s = ore.scala + costo.scala, nuova = Math.max(s, scala)
    somma = somma * BigInt(10) ** BigInt(nuova - scala) + ore.n * costo.n * BigInt(10) ** BigInt(nuova - s)
    scala = nuova
  }
  const divisore = BigInt(10) ** BigInt(scala)
  const centesimi = Number((somma * BigInt(100) * BigInt(2) + divisore) / (divisore * BigInt(2)))
  return Number.isSafeInteger(centesimi) ? centesimi : null
}
