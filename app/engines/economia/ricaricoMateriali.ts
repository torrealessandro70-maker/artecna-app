import { costoNettoQuota } from './riepilogoEconomico'
import { prezzoClienteMateriale, salvaPrezzoMateriale, totaleClienteMateriale, type RigaPrezzoMateriale } from './prezzoMaterialeCliente'

export type RigaRicarico = RigaPrezzoMateriale & { tipo: string; totale: number | null }
export type BozzaRicarico = { id: string; stato: string; revisione: number; totale: number | null; nonValorizzate: number }
type Modifica = { riga: RigaRicarico; prezzo: string; totale: number }
type Anteprima = {
  modifiche: Modifica[]; escluse: number; senzaBase: number[]; invariate: number
  personalizzate: number; attuale: number; nuovo: number; totaleBozza: number; parziale: boolean
}

// Il prezzo unitario ha sei decimali. L'arrotondamento ai centesimi avviene solo dopo la moltiplicazione per la quantità.
function prezzoRicaricato(base: number, puntiBase: bigint): string {
  const origine = prezzoClienteMateriale(String(base))
  if (!origine) throw Error('Prezzo originario non valido. Controlla la riga del materiale.')
  const [unita, frazione = ''] = origine.split('.')
  const milionesimi = BigInt(unita + frazione.padEnd(6, '0'))
  const risultato = ((milionesimi * (BigInt(10000) + puntiBase) + BigInt(5000)) / BigInt(10000)).toString().padStart(7, '0')
  const prezzo = risultato.slice(0, -6) + '.' + risultato.slice(-6)
  if (!prezzoClienteMateriale(prezzo) || Number(prezzo).toFixed(6) !== prezzo) throw Error('Prezzo fuori limite. Riduci la percentuale.')
  return prezzo
}

function centesimi(n: number) {
  const c = Math.round(n * 100)
  if (!Number.isSafeInteger(c) || c < 0 || c / 100 !== n) throw Error('Totale non verificabile. Rileggi la raccolta.')
  return c
}

export function anteprimaRicarico(raccolta: BozzaRicarico, righe: readonly RigaRicarico[], percentuale: string): Anteprima {
  if (raccolta.stato !== 'bozza' || !raccolta.id || !Number.isSafeInteger(raccolta.revisione) || raccolta.revisione < 0)
    throw Error('Apri una raccolta in bozza per applicare il ricarico.')
  const testo = percentuale.trim().replace(',', '.')
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(testo)) throw Error('Inserisci una percentuale da zero in su, con al massimo due decimali.')
  const [parte, decimali = ''] = testo.split('.')
  const puntiBase = BigInt(parte + decimali.padEnd(2, '0'))
  const modifiche: Modifica[] = [], senzaBase: number[] = []
  const visti = new Set<string>()
  let attuale = 0, nuovo = 0, escluse = 0, invariate = 0, personalizzate = 0, mancanti = raccolta.nonValorizzate
  for (const riga of righe) {
    if (riga.tipo !== 'materiale') continue
    if (!riga.id || visti.has(riga.id)) throw Error('Materiale mancante o ripetuto. Rileggi la raccolta.')
    visti.add(riga.id)
    if (riga.esclusa_proposta) { escluse++; continue }
    if (!prezzoClienteMateriale(String(riga.quantita)) || (riga.prezzo === null
      ? riga.totale !== null
      : riga.totale !== costoNettoQuota(riga.quantita, riga.prezzo))) {
      throw Error(`Dati incoerenti alla riga ${riga.ordine}. Rileggi la raccolta.`)
    }
    const prima = centesimi(riga.totale ?? 0)
    attuale += prima
    if (riga.prezzoOrigine === null || riga.prezzoOrigine === 0) {
      senzaBase.push(riga.ordine)
      nuovo += prima
      continue
    }
    const prezzo = prezzoRicaricato(riga.prezzoOrigine, puntiBase)
    const totale = totaleClienteMateriale(riga.quantita, prezzo)
    if (totale === null) throw Error(`Controlla quantità e importo della riga ${riga.ordine}.`)
    nuovo += centesimi(totale)
    if (riga.prezzo === Number(prezzo)) { invariate++; continue }
    if (riga.prezzo === null) mancanti--
    else if (riga.prezzo !== riga.prezzoOrigine) personalizzate++
    modifiche.push({ riga, prezzo, totale })
  }
  const resto = centesimi(raccolta.totale ?? 0) - attuale
  if (resto < 0 || mancanti < 0 || !Number.isSafeInteger(nuovo + resto) || !Number.isSafeInteger(raccolta.revisione + modifiche.length))
    throw Error('Importi o revisione non verificabili. Rileggi la raccolta.')
  return { modifiche, escluse, senzaBase, invariate, personalizzate, attuale: attuale / 100, nuovo: nuovo / 100,
    totaleBozza: (resto + nuovo) / 100, parziale: mancanti > 0 }
}

// Ogni risposta validata dal salvataggio singolo conferma esattamente una nuova revisione.
export async function salvaRicarico(client: Parameters<typeof salvaPrezzoMateriale>[0], raccolta: BozzaRicarico,
  righe: readonly RigaRicarico[], percentuale: string, attiva: () => boolean, progresso: (n: number) => void) {
  const { modifiche } = anteprimaRicarico(raccolta, righe, percentuale)
  let confermate = 0
  for (const { riga, prezzo } of modifiche) {
    if (!attiva()) break
    try {
      await salvaPrezzoMateriale(client, { ...raccolta, revisione: raccolta.revisione + confermate }, riga, prezzo)
    } catch (e) {
      const motivo = e instanceof Error && e.message.startsWith('La Raccolta è cambiata') ? 'La raccolta è cambiata.' : 'Salvataggio interrotto.'
      return `${motivo} Righe confermate · ${confermate} su ${modifiche.length}. Controlla la riga ${riga.ordine} dopo la rilettura. I prezzi già salvati restano validi.`
    }
    confermate++
    if (attiva()) progresso(confermate)
  }
  return `Prezzi cliente confermati · ${confermate} su ${modifiche.length}. La raccolta resta in bozza.`
}
