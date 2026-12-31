import type { Worksheet } from 'exceljs'
import { neutra, pngLogo, type Intestazione } from '../../modello/tipi'

type VoceExcel = {
  descrizione?: string | null
  unita_misura?: string | null
  quantita?: number | string | null
  prezzo_unitario?: number | string | null
  operazione?: string | null
  riferimento_preventivo_lavorazione_id?: string | number | null
}

const primaVoce = 22
const ultimaVoceModello = 45
const euro = '#,##0.00 "€"'

// Excel ROUND e le variazioni contrattuali arrotondano i mezzi centesimi
// lontano da zero anche nelle riduzioni. Excel conserva 15 cifre significative.
export function inCentesimi(importo: number) {
  const centesimi = Math.round(Number((Math.abs(importo) * 100).toPrecision(15)))
  return centesimi === 0 ? 0 : Math.sign(importo) * centesimi
}

// PostgreSQL usa numeric e arrotonda il prodotto esatto, anche nelle riduzioni.
// Due valori in milionesimi producono 12 decimali, di cui 10 oltre il centesimo.
export function centesimiVariante(quantita: number, prezzo: number): number {
  const milionesimi = (n: number) => {
    const testo = String(Math.abs(n))
    if (!/^\d+(?:\.\d{1,6})?$/.test(testo)) return null
    const [intero, frazione = ''] = testo.split('.')
    return BigInt(intero + frazione.padEnd(6, '0'))
  }
  const q = milionesimi(quantita)
  const p = milionesimi(prezzo)
  if (q === null || p === null) return NaN
  const cent = Number((q * p + BigInt(5000000000)) / BigInt(10000000000))
  if (!Number.isSafeInteger(cent)) return NaN
  return cent === 0 ? 0 : Math.sign(quantita) * Math.sign(prezzo) * cent
}

export function totaleVociExcel(voci: readonly VoceExcel[], integrativo = false) {
  if (integrativo) {
    const cent = voci.reduce((somma, v) =>
      somma + centesimiVariante(Number(v.quantita ?? 0), Number(v.prezzo_unitario ?? 0)), 0)
    return Number.isSafeInteger(cent) ? cent / 100 : NaN
  }
  return inCentesimi(voci.reduce((somma, v) =>
    somma + Number(v.quantita ?? 0) * Number(v.prezzo_unitario ?? 0), 0)) / 100
}

export class PrecisioneExcelInsufficiente extends Error {
  constructor() { super('Excel non può riprodurre questo importo con la precisione richiesta.') }
}

export function formulaImportoVariante(riga: number, quantita: number, prezzo: number) {
  const q = `D${riga}`, p = `E${riga}`
  const cent = centesimiVariante(quantita, prezzo)
  const cifre = (n: number) => String(Math.abs(n)).replace('.', '').replace(/^0+|0+$/g, '').length
  if (!Number.isSafeInteger(cent) || Math.abs(cent) >= 1e15 || cifre(quantita) > 15 || cifre(prezzo) > 15)
    throw new PrecisioneExcelInsufficiente()
  if (cifre(quantita) + cifre(prezzo) <= 15 && inCentesimi(quantita * prezzo) === cent)
    return `ROUND(${q}*${p},2)`

  // Il prodotto diretto può perdere le ultime cifre prima di ROUND. Separiamo
  // ciascun fattore in milionesimi in due blocchi di base 100000. Tutti i
  // prodotti parziali e i resti sono interi di al massimo 15 cifre in Excel.
  if (Math.abs(quantita) >= 1e9 || Math.abs(prezzo) >= 1e9) throw new PrecisioneExcelInsufficiente()
  const blocchi = (cella: string) => {
    const n = `ROUND(ABS(${cella})*1000000,0)`
    return [`INT(${n}/100000)`, `MOD(${n},100000)`]
  }
  const [a, b] = blocchi(q)
  const [c, d] = blocchi(p)
  const x = `${a}*${d}`, y = `${b}*${c}`
  const resto = `(MOD(${x},100000)+MOD(${y},100000))*100000+${b}*${d}`
  return `SIGN(${q})*SIGN(${p})*(${a}*${c}+INT(${x}/100000)+INT(${y}/100000)+INT((${resto}+5000000000)/10000000000))/100`
}

function estendiModello(ws: Worksheet, extra: number) {
  // ExcelJS non sposta in modo affidabile le unioni durante un inserimento.
  // Duplichiamo l'ultima riga formattata e ricreiamo solo le unioni del fondo.
  const unioni = ws.model.merges.filter(range => Number(range.match(/\d+/)?.[0]) > ultimaVoceModello)
  for (const range of unioni) ws.unMergeCells(range)
  ws.duplicateRow(ultimaVoceModello, extra, true)
  for (const range of unioni) {
    ws.mergeCellsWithoutStyle(range.replace(/\d+/g, riga => String(Number(riga) + extra)))
  }
}

function impostaImporto(ws: Worksheet, riga: number, formula: string, result: number) {
  if (!Number.isFinite(result)) throw new Error(`Importo Excel non valido alla riga ${riga}`)
  const cella = ws.getCell(`F${riga}`)
  cella.value = { formula, result }
  cella.style = { ...cella.style, numFmt: euro }
}

function compilaPagamenti(ws: Worksheet, extra: number, totale: number) {
  const totaleExcel = `F${48 + extra}`
  const centesimi = inCentesimi(totale)
  const quota = (percentuale: number) =>
    Math.sign(centesimi) * Math.round(Math.abs(centesimi) * percentuale / 100)
  const acconto = quota(30)
  const avanzamento = quota(65)

  ws.getCell(`A${59 + extra}`).value = 'Acconto iniziale 30%'
  impostaImporto(ws, 59 + extra, `ROUND(${totaleExcel}*0.30,2)`, acconto / 100)
  ws.getCell(`A${60 + extra}`).value = 'Stato avanzamento lavori 65%'
  impostaImporto(ws, 60 + extra, `ROUND(${totaleExcel}*0.65,2)`, avanzamento / 100)

  // Il saldo assorbe l'eventuale centesimo di arrotondamento delle prime due rate.
  ws.getCell(`A${61 + extra}`).value = 'Saldo finale 5% a fine lavori'
  impostaImporto(ws, 61 + extra, `ROUND(${totaleExcel}-F${59 + extra}-F${60 + extra},2)`,
    (centesimi - acconto - avanzamento) / 100)
  ws.getCell(`A${63 + extra}`).value = 'Pagamenti tramite bonifico bancario o modalità concordata.'
}

// Le prime sette righe restano sopra i dati cliente. I campi del foglio
// originale vanno sostituiti anche se il profilo nuovo è ancora vuoto.
export function testataExcel(i: Intestazione) {
  const m = i.modello
  const png = pngLogo(m)
  const righe = m ? [
    [m.nome, (!png || m.origine === 'carica') && m.sottotitolo].filter(Boolean).join(' · '),
    m.indirizzo,
    m.piva && 'P. IVA ' + m.piva,
    [m.telefono && 'Tel. ' + m.telefono, m.email].filter(Boolean).join(' · '),
  ] : ['', '', '', '']
  return { png, righe }
}

export function logoExcel(ws: Worksheet, png: string, riga: number) {
  const id = ws.workbook.addImage({ base64: png, extension: 'png' })
  ws.addImage(id, {
    tl: { col: 1, row: riga - 1 }, ext: { width: 300, height: 75 }, editAs: 'oneCell',
  })
}

function personalizzaTestata(ws: Worksheet, i: Intestazione) {
  const { png, righe } = testataExcel(i)
  ws.getCell('A1').value = 'OFFERTA TECNICO ECONOMICA'
  righe.forEach((testo, indice) => {
    const riga = indice + 4
    const originale = ws.getCell('A' + riga)
    if (png) {
      // Colonne A e B riservate al PNG. I recapiti possono occupare più righe.
      ws.unMergeCells(`A${riga}:F${riga}`)
      originale.value = null
      ws.mergeCells(`C${riga}:F${riga}`)
    }
    const cella = ws.getCell((png ? 'C' : 'A') + riga)
    cella.style = { ...originale.style, alignment: {
      horizontal: png ? 'left' : 'center', vertical: 'middle', wrapText: true,
    } }
    cella.value = testo || null
    const linee = Math.ceil(testo.length / (png ? 35 : 85))
    ws.getRow(riga).height = Math.max(png ? 18 : 15, 17 * linee)
  })
  if (png) logoExcel(ws, png, 4)
}

export function compilaVociExcelPreventivo(
  ws: Worksheet,
  voci: readonly VoceExcel[],
  integrativo: boolean,
  rapido = false,
  intestazione: Intestazione = neutra,
) {
  if (!voci.length) throw new Error('Nessuna voce da esportare')
  if (ws.getCell('A48').text.trim() !== 'TOTALE OFFERTA IVA ESCLUSA') {
    throw new Error('Modello Excel del preventivo non riconosciuto')
  }
  const ultimaVoce = primaVoce + voci.length - 1
  const extra = Math.max(0, ultimaVoce - ultimaVoceModello)
  if (extra) estendiModello(ws, extra)
  if (!intestazione.originale) personalizzaTestata(ws, intestazione)
  ws.pageSetup.printArea = `A1:F${65 + extra}`
  ws.pageSetup.fitToPage = true
  ws.pageSetup.fitToWidth = 1
  ws.pageSetup.fitToHeight = 0

  const totale = totaleVociExcel(voci, integrativo)
  voci.forEach((voce, index) => {
    const riga = primaVoce + index
    const quantita = Number(voce.quantita ?? 0)
    const prezzo = Number(voce.prezzo_unitario ?? 0)
    const descrizione = integrativo
      ? `[${voce.operazione || 'da verificare'}]${voce.riferimento_preventivo_lavorazione_id ? ' Rif. contratto #' + voce.riferimento_preventivo_lavorazione_id : ''} ${voce.descrizione || ''}`
      : voce.descrizione || ''
    const unita = voce.unita_misura || 'a corpo'
    ws.getCell(`A${riga}`).value = index + 1
    ws.getCell(`B${riga}`).value = descrizione
    ws.getCell(`C${riga}`).value = unita.toLowerCase().includes('intervento') ? 'a corpo' : unita
    ws.getCell(`D${riga}`).value = quantita
    const unitario = ws.getCell(`E${riga}`)
    unitario.value = prezzo
    unitario.style = { ...unitario.style, numFmt: '0.00#### "€"' }
    const formula = integrativo ? formulaImportoVariante(riga, quantita, prezzo) : `D${riga}*E${riga}`
    impostaImporto(ws, riga, formula, integrativo ? centesimiVariante(quantita, prezzo) / 100 : quantita * prezzo)
    ws.getRow(riga).height = Math.min(409, Math.max(25, descrizione.length * 0.35))
  })
  for (let r = ultimaVoce + 1; r <= ultimaVoceModello; r++) ws.getRow(r).hidden = true
  impostaImporto(ws, 48 + extra, `ROUND(SUM(F${primaVoce}:F${ultimaVoce}),2)`, totale)

  // Il percorso rapido lascia vuoti durata, pagamenti e garanzia come nel modello.
  if (rapido) return
  const giorniStimati = Math.max(2, Math.ceil(voci.length * 1.5))
  const cronoprogramma = integrativo
    ? 'Durata da definire. Documento delle sole variazioni; il contratto resta il riferimento separato.'
    : `Durata stimata lavori: circa ${giorniStimati} giorni lavorativi.

Le lavorazioni verranno eseguite secondo la seguente sequenza operativa:
- preparazione e protezione delle aree interessate
- eventuali demolizioni, rimozioni o saggi
- preparazione dei supporti
- posa dei materiali e realizzazione delle lavorazioni previste
- finiture, controllo finale e pulizia dell’area di lavoro.`

  const garanzia = integrativo
    ? 'Garanzia: da definire.'
    : `${intestazione.originale ? 'ARTECNA' : intestazione.modello?.nome || 'L’impresa'} garantisce le lavorazioni eseguite a regola d’arte e secondo le normative vigenti.

La garanzia copre esclusivamente eventuali difetti derivanti dall’esecuzione delle opere indicate nel presente preventivo.

Restano escluse problematiche dovute a supporti preesistenti, infiltrazioni pregresse, movimenti strutturali, materiali forniti dal committente o cause non rilevabili in fase di sopralluogo.`

  ws.getCell(`A${53 + extra}`).value = cronoprogramma
  ws.getRow(53 + extra).height = Math.max(45, cronoprogramma.length * 0.35)
  ws.getCell(`A${65 + extra}`).value = garanzia
  ws.getRow(65 + extra).height = Math.max(45, garanzia.length * 0.35)

  if (integrativo) ws.getCell(`A${59 + extra}`).value = 'Pagamenti: da definire.'
  else compilaPagamenti(ws, extra, totale)
  for (const r of [59, 60, 61, 63]) {
    ws.mergeCells(`A${r + extra}:E${r + extra}`)
    ws.getRow(r + extra).height = r === 63 ? 30 : 24
  }
}
