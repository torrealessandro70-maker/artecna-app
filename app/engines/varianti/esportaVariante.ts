import { colonneLavorazioni as colonne } from '../preventivo/stampa-voci'
import { vociCliente } from '../economia/stampaVariantiCliente'
import { centesimiVariante, formulaImportoVariante, logoExcel, PrecisioneExcelInsufficiente, testataExcel } from '../preventivo/excel-layout'
import { neutra, type Intestazione } from '../../modello/tipi'

type Riga = {
  variante_id: string
  numero_riga: number
  operazione: string
  descrizione: string
  unita_misura: string | null
  quantita_delta: number | string
  prezzo_unitario: number | string
  delta_contratto: number | string
  riferimento_preventivo_lavorazione_id?: string | number | null
  riferimento_variante_lavorazione_id?: string | number | null
  variante_sorgente_id?: string | null
  indice_voce_sorgente?: number | null
}

export type DatiEsportaVariante = {
  varianteId: string
  nome?: string | null
  titolo?: string | null
  numero?: number | null
  data?: string | null
  stato: string
  righe: readonly Riga[]
  totale: number
  sorgenti: readonly Record<string, unknown>[] | null
  anteprima?: true
}

type VoceAnteprima = Partial<Pick<Riga, 'operazione' | 'descrizione' | 'unita_misura' |
  'riferimento_preventivo_lavorazione_id' | 'riferimento_variante_lavorazione_id' |
  'variante_sorgente_id' | 'indice_voce_sorgente'>> & {
  quantita?: string | number | null
  prezzo_unitario?: string | number | null
}

export type AnteprimaVariante = {
  nome: string
  titolo: string
  varianteId: string
  voci: readonly VoceAnteprima[]
}

// Il riepilogo di cantiere resta il percorso per le raccolte Economia,
// le rettifiche del contratto e le varianti già approvate.
export function varianteEsportabile(d: DatiEsportaVariante) {
  return ['bozza', 'proposta'].includes(d.stato) && d.sorgenti?.length === 0 &&
    d.righe.length > 0 && d.righe.every(r => r.operazione === 'nuova' &&
      r.riferimento_preventivo_lavorazione_id == null && r.riferimento_variante_lavorazione_id == null &&
      r.variante_sorgente_id == null && r.indice_voce_sorgente == null &&
      typeof r.descrizione === 'string' && !/^Prestazione\s+Rapportino\b/i.test(r.descrizione.trim()))
}

const pulisci = (v?: string | null) => (v || '').replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi, '').trim()
function positivo(valore: string | number) {
  const testo = String(valore).trim().replace(',', '.')
  const n = Number(testo)
  if (!/^\d+(?:\.\d{1,6}0*)?$/.test(testo) || n <= 0 || !Number.isFinite(n)) throw Error('Valore non valido')
  return n
}

// In revisione si ricalcola ogni importo dai campi attuali, mai da un totale AI.
export function datiAnteprimaVariante({ nome, titolo, varianteId, voci }: AnteprimaVariante): DatiEsportaVariante | null {
  if (!voci.length || !varianteId || !pulisci(nome)) return null
  let somma = 0
  try {
    const righe = voci.map((v, i) => {
      if (v.operazione !== 'nuova' || !pulisci(v.descrizione) || !pulisci(v.unita_misura) ||
          v.riferimento_preventivo_lavorazione_id != null || v.riferimento_variante_lavorazione_id != null ||
          v.variante_sorgente_id != null || v.indice_voce_sorgente != null) throw Error('Voce non esportabile')
      const q = positivo(v.quantita ?? 0)
      const p = positivo(v.prezzo_unitario ?? 0)
      const cent = centesimiVariante(q, p)
      if (cent < 1 || !Number.isSafeInteger(cent)) throw Error('Importo non valido')
      somma += cent
      return { variante_id: varianteId, numero_riga: i + 1, operazione: v.operazione,
        descrizione: pulisci(v.descrizione), unita_misura: pulisci(v.unita_misura),
        quantita_delta: q, prezzo_unitario: p, delta_contratto: cent / 100 }
    })
    const dati: DatiEsportaVariante = { nome, titolo, varianteId, righe, totale: somma / 100,
      sorgenti: [], stato: 'bozza', anteprima: true }
    return varianteEsportabile(dati) && Number.isSafeInteger(somma) ? dati : null
  } catch {
    return null
  }
}

// Una sola proiezione delle righe per entrambi i formati.
// Non includere nel documento note, provenienze o dati del contratto.
export function preparaEsportazioneVariante(d: DatiEsportaVariante, azienda: Intestazione = neutra) {
  const nome = pulisci(d.nome)
  if (!varianteEsportabile(d) || !d.varianteId || !nome ||
    (d.numero != null && (!Number.isSafeInteger(d.numero) || d.numero < 1))) throw Error('Variante non disponibile')
  if (d.data && (!/^\d{4}-\d{2}-\d{2}$/.test(d.data) ||
      new Date(d.data).toISOString().slice(0, 10) !== d.data)) throw Error('Data non valida')
  const righe = d.righe.map((r, i) => {
    if (r.variante_id !== d.varianteId || !Number.isSafeInteger(r.numero_riga) ||
        r.numero_riga <= (i ? d.righe[i - 1].numero_riga : 0)) throw Error('Righe non coerenti')
    return { numero_riga: r.numero_riga, descrizione: r.descrizione, unita_misura: r.unita_misura,
      quantita_delta: positivo(r.quantita_delta), prezzo_unitario: positivo(r.prezzo_unitario),
      delta_contratto: positivo(r.delta_contratto) }
  })
  let somma = 0
  const voci = vociCliente(righe, []).map((r, i) => {
    if (!r.descrizione || r.prezzo == null || r.totale == null) throw Error('Voce incompleta')
    const cent = centesimiVariante(r.quantita, r.prezzo)
    if (!Number.isSafeInteger(cent) || cent / 100 !== r.totale) throw Error('Importo non coerente')
    somma += cent
    return { numero: righe[i].numero_riga, descrizione: r.descrizione, um: r.um || '—',
      quantita: r.quantita, prezzo: r.prezzo, importo: r.totale }
  })
  if (!Number.isSafeInteger(somma) || Math.abs(d.totale - somma / 100) > 0.0000001 ||
      !Number.isFinite(d.totale)) throw Error('Totale non coerente')
  const stato = d.anteprima ? 'Bozza non salvata' : d.stato === 'bozza' ? 'Bozza' : 'Proposta'
  const data = d.data?.split('-').reverse().join('/')
  const intestazione = ['Variante' + (d.numero ? ' n. ' + d.numero : ''), stato, data].filter(Boolean).join(' · ')
  const titolo = pulisci(d.titolo) || 'Lavori aggiuntivi'
  const file = [nome, titolo].map(v => v.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/gi, '-').slice(0, 64).replace(/^-|-$/g, '')).filter(Boolean).join('_')
  return { nome, titolo, intestazione, numero: d.numero, stato, data, voci, totale: somma / 100, azienda,
    nomeFile: `${azienda.originale ? 'ARTECNA_' : ''}Variante${d.numero ? '_' + d.numero : ''}_${stato.replace(/ /g, '_')}_${file}.xlsx` }
}

type Documento = ReturnType<typeof preparaEsportazioneVariante>
const totale = 'Totale variante'

export { stampaSingolaVariante } from './stampaSingolaVariante'

export async function excelSingolaVariante(d: Documento) {
  if (d.totale >= 1e13) throw new PrecisioneExcelInsufficiente()
  const { default: ExcelJS } = await import('exceljs')
  const libro = new ExcelJS.Workbook()
  libro.calcProperties.fullCalcOnLoad = true
  const foglio = libro.addWorksheet('Variante', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      printTitlesRow: '5:5', printArea: `A1:F${6 + d.voci.length}` }
  })
  foglio.columns = [6, 55, 10, 15, 19, 19].map(width => ({ width }))
  const altezza = (s: string, larghezza: number) => Math.min(409, 10 + 16 * s.split('\n').reduce(
    (n, riga) => n + Math.max(1, Math.ceil(riga.length / larghezza)), 0))
  const formato = '#,##0.00 "€"'
  const { png, righe } = testataExcel(d.azienda)
  const ragioneSociale = d.azienda.originale ? 'ARTECNA Lavori edili' : righe.filter(Boolean).join('\n')
  const intestazioni = [ragioneSociale, d.intestazione, d.titolo, 'Cantiere   ' + d.nome]
  intestazioni.forEach((testo, indice) => {
    const logo = indice === 0 && png
    const col = logo ? 'C' : 'A'
    const r = foglio.addRow([])
    foglio.mergeCells(`${col}${r.number}:F${r.number}`)
    const cella = r.getCell(col)
    cella.value = testo
    cella.font = { bold: indice !== 3, size: indice === 2 ? 14 : 11, color: { argb: 'FF113657' } }
    cella.alignment = { vertical: 'middle', wrapText: true }
    r.height = logo ? Math.max(66, altezza(testo, 43)) : altezza(testo, 76)
    if (logo) logoExcel(foglio, logo, 1)
  })
  const testa = foglio.addRow(colonne)
  testa.height = 22
  testa.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  testa.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF113657' } }
  testa.alignment = { vertical: 'middle', horizontal: 'center' }
  for (const v of d.voci) {
    const r = foglio.addRow([v.numero, v.descrizione, v.um, v.quantita, v.prezzo])
    r.height = Math.max(altezza(v.descrizione, 46), altezza(v.um, 9))
    r.getCell(6).value = { formula: formulaImportoVariante(r.number, v.quantita, v.prezzo), result: v.importo }
    r.getCell(5).numFmt = '#,##0.00#### "€"'
    r.getCell(6).numFmt = formato
    r.alignment = { vertical: 'middle', wrapText: true }
    if (r.number % 2 === 0) r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F7FC' } }
  }
  const fine = foglio.addRow([totale])
  foglio.mergeCells(`A${fine.number}:E${fine.number}`)
  fine.getCell(6).value = { formula: `ROUND(SUM(F6:F${fine.number - 1}),2)`, result: d.totale }
  fine.getCell(6).numFmt = formato
  fine.height = 24
  fine.font = { bold: true, color: { argb: 'FF113657' } }
  fine.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDFF2F8' } }
  fine.alignment = { vertical: 'middle', horizontal: 'right' }
  return libro.xlsx.writeBuffer()
}
