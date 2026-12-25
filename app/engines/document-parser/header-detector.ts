export type DocumentColumnMap = {
  codice?: number
  descrizione?: number
  unitaMisura?: number
  quantita?: number
  prezzoUnitario?: number
  totale?: number
}

export type DocumentHeaderDetection = {
  headerRowIndex: number
  columns: DocumentColumnMap
  score: number
}

type DocumentColumnKey = keyof DocumentColumnMap

const HEADER_ALIASES: Record<DocumentColumnKey, string[]> = {
  codice: [
    'codice',
    'cod',
    'art',
    'articolo',
    'voce',
    'id',
    'tariffa',
    'codice tariffa',
    'codice articolo',
    'num ord tariffa',
    'n ord tariffa',
    'n',
  ],

  descrizione: [
    'descrizione',
    'descrizione lavori',
    'descrizione sintetica',
    'descrizione lavoro',
    'descrizione dei lavori',
    'descrizione delle opere',
    'descrizione delle lavorazioni',
    'designazione dei lavori',
    'designazione lavori',
    'voce di capitolato',
    'lavorazione',
    'opera',
    'prestazione',
  ],

  unitaMisura: [
    'um',
    'u m',
    'unita',
    'unita misura',
    'unita di misura',
    'misura',
  ],

  quantita: [
    'quantita',
    'qta',
    'quantita totale',
    'qty',
  ],

  prezzoUnitario: [
    'prezzo',
    'prezzo unitario',
    'prezzo unitario euro',
    'prezzo euro',
    'p u',
    'p u euro',
    'prezzo unit',
    'prezzo unit euro',
    'unitario',
  ],

  totale: [
    'totale',
    'totale euro',
    'importo',
    'tot',
    'importo euro',
    'importo totale',
    'importo totale euro',
  ],
}

const normalizzaIntestazione = (value: unknown): string => {
  if (value === null || value === undefined) {
    return ''
  }

  return String(value)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[€]/g, ' euro ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Anche le intestazioni spaziate (D E S I G N A Z I O N E ...) sono comuni nei computi.
const chiaviColonne = new Map<string, DocumentColumnKey>()
for (const key of Object.keys(HEADER_ALIASES) as DocumentColumnKey[]) {
  for (const alias of HEADER_ALIASES[key]) chiaviColonne.set(alias.replace(/ /g, ''), key)
}

export const riconosciColonna = (value: unknown): DocumentColumnKey | null =>
  chiaviColonne.get(normalizzaIntestazione(value).replace(/ /g, '')) ?? null

export const detectDocumentHeader = (
  rows: unknown[][],
  maxRowsToScan = 40,
): DocumentHeaderDetection | null => {
  const rowsToScan = rows.slice(0, maxRowsToScan)

  let bestDetection: DocumentHeaderDetection | null = null

  rowsToScan.forEach((row, rowIndex) => {
    const columns: DocumentColumnMap = {}

    row.forEach((cell, columnIndex) => {
      const columnKey = riconosciColonna(cell)

      if (!columnKey) {
        return
      }

      // N° is an ordinal fallback, never preferred over Tariffa/Codice.
      if (
        columns[columnKey] === undefined ||
        (columnKey === 'codice' &&
          normalizzaIntestazione(row[columns.codice!]) === 'n' &&
          normalizzaIntestazione(cell) !== 'n')
      ) {
        columns[columnKey] = columnIndex
      }
    })

    // Nei computi con intestazioni unite, "IMPORTI" sovrasta unitario e totale.
    const seconda = rowsToScan[rowIndex + 1]
    if (columns.descrizione !== undefined && columns.quantita !== undefined &&
        columns.prezzoUnitario === undefined && columns.totale === undefined && seconda) {
      const prezzo = seconda.findIndex(c => riconosciColonna(c) === 'prezzoUnitario')
      const totale = seconda.findIndex(c => riconosciColonna(c) === 'totale')
      if (prezzo >= 0 && totale >= 0 && normalizzaIntestazione(row[prezzo]).replace(/ /g, '').startsWith('importi') &&
          !normalizzaIntestazione(seconda[columns.descrizione]) && !normalizzaIntestazione(seconda[columns.quantita])) {
        columns.prezzoUnitario = prezzo
        columns.totale = totale
      }
    }

    const score = Object.keys(columns).length

    if (
      score >= 2 &&
      (!bestDetection || score > bestDetection.score)
    ) {
      bestDetection = {
        headerRowIndex: rowIndex,
        columns,
        score,
      }
    }
  })

  return bestDetection
}
