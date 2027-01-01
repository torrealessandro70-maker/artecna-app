import {
  leggiStoricoMaterialiFattura, quantitaEconomia, uuidFattura,
  type AssegnazioneMateriale, type ContestoMateriali, type DisponibilitaMateriale, type StoricoMateriale,
} from './fattureMateriali'

type Client = Parameters<typeof leggiStoricoMaterialiFattura>[0]

function verifica(ok: unknown): asserts ok {
  if (!ok) throw Error('Storico non coerente con le quantità assegnate. Rileggi la fattura.')
}

// Confronto esatto anche per quantità frazionate su più destinazioni.
function milionesimi(valore: string | undefined) {
  const q = quantitaEconomia(valore)
  verifica(q !== null)
  return BigInt(q.replace('.', ''))
}

function copertura(d: DisponibilitaMateriale, assegnazioni: AssegnazioneMateriale[], viste: Set<string>) {
  const quote = { impresa: BigInt(0), cantiere: BigInt(0), economia: BigInt(0) }
  for (const a of assegnazioni) {
    const chiave = a.destinazione + ':' + a.id
    const q = milionesimi(a.quantita)
    verifica(uuidFattura(a.id) && !viste.has(chiave) && q > BigInt(0))
    viste.add(chiave)
    quote[a.destinazione] += q
  }
  const visibile = quote.impresa + quote.cantiere + quote.economia
  const totale = milionesimi(d.quantita_assegnata)
  verifica(visibile <= totale)
  if (d.quantita_assegnata_impresa !== undefined) {
    const i = milionesimi(d.quantita_assegnata_impresa)
    const c = milionesimi(d.quantita_assegnata_cantiere), e = milionesimi(d.quantita_assegnata_economia)
    verifica(i + c + e === totale && quote.impresa <= i && quote.cantiere <= c && quote.economia <= e)
  }
  return visibile === totale
}

export function coperturaStorico(d: DisponibilitaMateriale | undefined, assegnazioni: AssegnazioneMateriale[]): 'completo' | 'parziale' | 'assente' {
  if (!d || !assegnazioni.length) return 'assente'
  try {
    return copertura(d, assegnazioni, new Set()) ? 'completo' : 'parziale'
  } catch {
    return 'assente'
  }
}

function stessaRiga(d: DisponibilitaMateriale, h: StoricoMateriale) {
  verifica(h?.fattura_riga_id === d.fattura_riga_id)
  for (const campo of ['quantita_originale', 'quantita_assegnata', 'quantita_residua'] as const) {
    verifica(milionesimi(d[campo]) === milionesimi(h[campo]))
  }
}

// I due contesti riportano le stesse quantità globali ma dettagli complementari.
// Con un cantiere autorizzato la RPC legge tutti i cantieri visibili, con null
// legge le quote Impresa. Se le assegnazioni sono già complete non serve leggere.
export async function leggiStoricoCompleto(client: Client, fatturaId: string, cantiereId: string,
  base: ContestoMateriali, signal?: AbortSignal): Promise<Record<string, StoricoMateriale>> {
  signal?.throwIfAborted()
  const righe = Object.entries(base.disponibilita)
  verifica(uuidFattura(fatturaId) && righe.length === Object.keys(base.storico).length)
  const daImpresa = righe.some(([, d]) => d.quantita_assegnata_impresa !== undefined)
  const viste = new Set<string>()
  let completa = true
  for (const [id, d] of righe) {
    verifica(uuidFattura(id) && id === d.fattura_riga_id)
    verifica((d.quantita_assegnata_impresa !== undefined) === daImpresa)
    stessaRiga(d, base.storico[id])
    if (!copertura(d, base.storico[id].assegnazioni, viste)) completa = false
  }
  if (completa) return base.storico
  if (daImpresa) verifica(uuidFattura(cantiereId))
  const lettore: Client = signal ? {
    rpc: (nome, args, opzioni) => {
      const richiesta = client.rpc(nome, args, opzioni)
      return richiesta.abortSignal?.(signal) ?? richiesta
    },
  } : client
  const dettagli = await leggiStoricoMaterialiFattura(lettore, fatturaId, daImpresa ? cantiereId : null)
  signal?.throwIfAborted()
  verifica(Object.keys(dettagli).length === righe.length)
  viste.clear()
  const risultato: Record<string, StoricoMateriale> = {}
  for (const [id, d] of righe) {
    const iniziale = base.storico[id], altro = dettagli[id]
    stessaRiga(d, altro)
    verifica(iniziale.stato === altro.stato)
    const assegnazioni = [...iniziale.assegnazioni, ...altro.assegnazioni]
    copertura(daImpresa ? d : altro, assegnazioni, viste)
    assegnazioni.sort((a, b) => Date.parse(a.data) - Date.parse(b.data))
    risultato[id] = { ...(daImpresa ? iniziale : altro), assegnazioni }
  }
  return risultato
}
