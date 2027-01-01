import { uuidFattura } from '../economia/fattureMateriali'
import { residuoPersonale, type Impiego } from '../interventi/chiamate'
import type { RigaApertura } from './aperturaFornitore'
import { attiva, coerente, totaliPersonali, type SpesaPersonale } from './spesePersonali'

type Riparto = {
  totale: number
  ditta: number
  personali: number
  sospese: number
  escluse: number
  nonClassificate: number
}

// Le righe XML possono avere frazioni di centesimo. Conserviamo otto decimali
// come nel riparto degli interventi e arrotondiamo il documento una volta sola.
function importo(valore: unknown) {
  if (typeof valore !== 'number' && (typeof valore !== 'string' || !/^[+-]?\d+(?:\.\d+)?$/.test(valore.trim()))) return null
  const n = Number(valore)
  if (!Number.isSafeInteger(Math.round(n * 100))) return null
  return BigInt(n.toFixed(8).replace('.', ''))
}

function centesimi(n: bigint) {
  const cent = Number(((n < 0 ? -n : n) + BigInt(500000)) / BigInt(1000000))
  return n < 0 && cent ? -cent : cent
}

function impiegoCoerente(r: RigaApertura, uso: Impiego, voce: SpesaPersonale, valore: bigint) {
  const tipo = uso.origine === 'personale' ? 'personale' : uso.origine === 'libera' ? 'da_verificare' : null
  const costo = importo(uso.costo)
  return voce.tipo === tipo && uso.fattura === r.fattura_id &&
    Number.isFinite(uso.originale) && uso.originale === Number(r.quantita) &&
    Number.isFinite(uso.usata) && uso.usata > 0 && uso.usata <= uso.originale &&
    Number.isFinite(uso.costo) && costo !== null && costo >= 0 && costo % BigInt(1000000) === BigInt(0) &&
    (uso.usata === uso.originale ? centesimi(costo) === centesimi(valore) : centesimi(costo) <= centesimi(valore))
}

// Documento singolo. Ogni riga compare una sola volta, anche se ha già
// generato movimenti di cantiere, di magazzino o di un intervento.
export function ripartoAcquisti(righe: RigaApertura[], personali: ReadonlyMap<string, SpesaPersonale>,
  impieghi?: ReadonlyMap<string, Impiego>): Riparto | null {
  if (!Array.isArray(righe)) return null
  const fattura = righe[0]?.fattura_id
  if (!uuidFattura(fattura) || !personali) return null
  const viste = new Set<string>()
  const residue: SpesaPersonale[] = []
  let somma = BigInt(0), storni = BigInt(0), libere = BigInt(0)
  let daClassificare = false, classificata = false
  for (const r of righe) {
    if (!uuidFattura(r?.id) || r.fattura_id !== fattura || viste.has(r.id)) return null
    viste.add(r.id)
    const valore = importo(r.totale_riga)
    if (valore === null) return null
    somma += valore
    const registrata = personali.get(r.id)
    if (registrata && (registrata.fattura_id !== fattura || registrata.riga_id !== r.id || !coerente(registrata))) return null
    const voce = attiva(registrata)
    const uso = impieghi?.get(r.id)
    if (r.categoria_economica === 'storno_escluso') {
      if (voce || uso) return null
      storni += valore
    } else if (voce) {
      if (valore <= 0 || !Number.isFinite(voce.totale) || importo(voce.totale) !== valore ||
        (uso && !impiegoCoerente(r, uso, voce, valore))) return null
      if (uso || voce.tipo === 'promiscuo') classificata = true
      // Un materiale libero trasferito solo in parte rimane riservato. La
      // parte ancora da destinare è sospesa e non appartiene all'archivio privato.
      if (uso?.origine === 'libera' && uso.usata < uso.originale) {
        residue.push({ ...voce, totale: Math.max(0, voce.totale - uso.costo) })
      } else {
        const residuo = residuoPersonale(voce, uso)
        if (residuo) residue.push(residuo)
      }
    } else {
      if (uso) return null
      if (!r.categoria_economica) {
        daClassificare = true
        libere += valore
      } else classificata = true
    }
  }
  for (const [id, voce] of personali) {
    if (voce.fattura_id === fattura && attiva(voce) && !viste.has(id)) return null
  }
  for (const [id, uso] of impieghi ?? []) {
    if (uso.fattura === fattura && !viste.has(id)) return null
  }
  const { personale, sospeso } = totaliPersonali(residue)
  const totale = centesimi(somma), escluse = centesimi(storni)
  const ditta = totale - escluse - personale - sospeso
  // Se tutta la parte ditta è libera, il suo dettaglio comprende anche
  // l'eventuale centesimo di arrotondamento del documento.
  if (!classificata && !daClassificare && ditta !== 0) return null
  const nonClassificate = daClassificare && !classificata ? ditta : centesimi(libere)
  const riparto = { totale, ditta, personali: personale, sospese: sospeso, escluse, nonClassificate }
  return Object.values(riparto).every(Number.isSafeInteger) ? riparto : null
}
