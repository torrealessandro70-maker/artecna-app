import type { Impiego } from '../interventi/chiamate'
import type { RigaApertura } from './aperturaFornitore'
import { xmlFattura } from './documento-fiscale'
import { ripartoAcquisti } from './ripartoAcquisti'
import { attiva, type SpesaPersonale } from './spesePersonali'

type Esclusioni = { lordo: number; iva: number | null; sospese: number; righe: number }
type Linea = { netto: bigint; iva: bigint }

const zero = BigInt(0)
const percento = BigInt(10000) // percentuale con due decimali
// PrezzoTotale ha fino a otto decimali. Ne manteniamo altri quattro per l'IVA
// e quattro per la percentuale d'uso prima di arrotondare l'intero documento.
const unCentesimo = BigInt(1000000) * percento * percento

function centesimi(importo: bigint) {
  const valore = importo < zero ? -importo : importo
  const n = Number((valore + unCentesimo / BigInt(2)) / unCentesimo)
  return importo < zero && n ? -n : n
}

function valore(linea: Element, campo: string) {
  const elementi = linea.getElementsByTagNameNS('*', campo)
  if (elementi.length !== 1) return ''
  return elementi[0].textContent?.trim() ?? ''
}

function lineeXml(xml: string) {
  const doc = xmlFattura(xml)
  const corpo = doc.getElementsByTagNameNS('*', 'FatturaElettronicaBody')[0]
  const linee = new Map<number, Linea>()
  for (const r of Array.from(corpo.getElementsByTagNameNS('*', 'DettaglioLinee'))) {
    const numero = valore(r, 'NumeroLinea')
    const prezzo = valore(r, 'PrezzoTotale')
    const aliquota = valore(r, 'AliquotaIVA')
    const id = Number(numero)
    if (!/^\d+$/.test(numero) || !Number.isSafeInteger(id) || id <= 0 || linee.has(id) ||
        !/^[+-]?\d{1,15}(?:\.\d{1,8})?$/.test(prezzo) || !/^\d{1,3}(?:\.\d{1,2})?$/.test(aliquota) ||
        Number(aliquota) > 100) return null
    const [euro, decimali = ''] = prezzo.split('.')
    const base = BigInt(euro + decimali.padEnd(8, '0'))
    const punti = BigInt(Math.round(Number(aliquota) * 100))
    linee.set(id, { netto: base * percento * percento, iva: base * punti * percento })
  }
  return linee
}

// Calcolo per una fattura già identificata. Gli importi di testata e quelli
// restituiti sono in centesimi. Il lordo escluso comprende le righe sospese.
export function esclusioniPrivate(
  righe: RigaApertura[], personali: ReadonlyMap<string, SpesaPersonale>, impieghi: ReadonlyMap<string, Impiego>,
  totaleDoc: number, ivaDoc: number | null, xml: string | null,
): Esclusioni | null {
  if (!Number.isSafeInteger(totaleDoc) || totaleDoc <= 0 ||
      (ivaDoc !== null && (!Number.isSafeInteger(ivaDoc) || ivaDoc < 0 || ivaDoc > totaleDoc)) ||
      !impieghi || !ripartoAcquisti(righe, personali, impieghi)) return null

  let linee: Map<number, Linea> | undefined
  if (xml !== null) {
    try {
      const lette = lineeXml(xml)
      if (!lette || lette.size !== righe.length) return null
      linee = lette
    } catch { return null }
  }

  let totale = zero, imposta = zero, lordo = zero, iva = zero, sospese = zero
  let numero = 0, intera = true
  for (const r of righe) {
    const originale = BigInt(Number(r.totale_riga).toFixed(8).replace('.', '')) * percento * percento
    let importo = originale, tassa = zero
    if (linee) {
      const id = r.numero_riga
      if (id == null) return null
      const linea = linee.get(id)
      if (!linea) return null
      linee.delete(id)
      importo = linea.netto + linea.iva
      tassa = linea.iva
      // I due percorsi d'importazione storici salvavano rispettivamente
      // il netto e il lordo. Il numero di linea da solo non basta.
      // Una riga unica può riportare già il lordo arrotondato della testata,
      // che viene comunque riconciliata con l'XML a fine calcolo.
      const registrato = centesimi(originale)
      if (registrato !== centesimi(importo) && registrato !== centesimi(linea.netto) &&
          !(righe.length === 1 && registrato === totaleDoc)) return null
    }
    totale += importo
    imposta += tassa
    const voce = attiva(personali.get(r.id))
    const uso = impieghi.get(r.id)
    if (!voce || (uso && uso.usata === uso.originale)) {
      if (importo !== zero) intera = false
      continue
    }
    if (originale <= zero || importo <= zero) return null
    let escluso = importo, esclusa = tassa
    if (uso) {
      // Il costo già trasferito è espresso sulla stessa base della riga
      // importata. Il solo residuo è privato o riservato agli interventi.
      const residuo = originale - BigInt(Math.round(uso.costo * 100)) * unCentesimo
      intera = false
      if (residuo <= zero) continue
      escluso = importo * residuo / originale
      esclusa = tassa * residuo / originale
    } else if (voce.tipo === 'promiscuo') {
      intera = false
      const aziendale = BigInt(Math.round(Number(voce.quota) * 100))
      const detraibile = BigInt(Math.round(Number(voce.iva) * 100))
      escluso = importo * (percento - aziendale) / percento
      esclusa = tassa * (percento - (detraibile < aziendale ? detraibile : aziendale)) / percento
    }
    if (voce.tipo === 'da_verificare') sospese += escluso
    lordo += escluso
    iva += esclusa
    numero++
  }
  // Nessuna aliquota dedotta dal solo totale. Senza XML accettiamo il
  // lordo soltanto quando le righe registrate quadrano con la testata.
  const verificaIva = linee !== undefined && ivaDoc !== null
  if (Math.abs(centesimi(totale) - totaleDoc) > 1 ||
      (verificaIva && (Math.abs(centesimi(imposta) - ivaDoc) > 1 ||
        Math.abs(centesimi(totale - imposta) - (totaleDoc - ivaDoc)) > 1))) return null
  const escluso = intera ? totaleDoc : centesimi(lordo)
  const esclusa = !verificaIva ? null : intera ? ivaDoc : centesimi(iva)
  const sospeso = sospese === lordo ? escluso : centesimi(sospese)
  if (escluso > totaleDoc || sospeso > escluso || (esclusa !== null && ivaDoc !== null && esclusa > ivaDoc)) return null
  return { lordo: escluso, iva: esclusa, sospese: sospeso, righe: numero }
}
