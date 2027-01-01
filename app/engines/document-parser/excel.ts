import * as XLSX from 'xlsx'
import { detectDocumentHeader, riconosciColonna } from './header-detector'
import { leggiQuantitaComputo, numeroComputo } from './numeri-computo'
import type { ContestoTecnicoDocumento, DocumentRow, DocumentRowType, ParsedDocument } from './types'

const testo = (value: unknown) => String(value ?? '').trim()

const etichetta = (value: unknown) => testo(value).toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const campiTecnici = {
  numeroVoce: ['n', 'numero', 'numero voce', 'num ord', 'n ord'],
  ubicazioneDimensioni: ['ubicazione dimensioni', 'ubicazione', 'dimensioni', 'misure', 'dettagli tecnici'],
  annotazioni: ['annotazioni', 'note'],
  paginaPdf: ['pagina pdf', 'pagina'],
}

function estraiContestoTecnico(header: unknown[], row: unknown[]): ContestoTecnicoDocumento {
  const contesto: ContestoTecnicoDocumento = {}
  const chiavi = Object.keys(campiTecnici) as (keyof typeof campiTecnici)[]
  header.forEach((cell, i) => {
    const label = etichetta(cell)
    const key = chiavi.find(k => campiTecnici[k].includes(label))
    const value = testo(row[i])
    if (key && value) contesto[key] = [contesto[key], value].filter(Boolean).join('\n')
  })
  return contesto
}

function estraiVoce(celle: string[], codice: string, descrizione: string) {
  const tariffa = /\bSIC\d{2}_[A-Z0-9.]+\b/i
  const indice = celle.findIndex(cella => tariffa.test(cella))
  const trovato = celle[indice]?.match(tariffa)?.[0]
  if (trovato && (!descrizione || descrizione === trovato)) descrizione = celle[indice + 1] || descrizione
  if (descrizione.includes('|')) {
    const parti = descrizione.split('|').map(testo).filter(Boolean)
    const i = parti.findIndex(parte => tariffa.test(parte))
    if (i >= 0 && parti[i + 1]) descrizione = parti[i + 1]
  }
  return { codice: codice || trovato?.toUpperCase(), descrizione }
}

// I marcatori di struttura hanno precedenza sulla presenza di numeri.
// Una riga di saldo può avere esattamente le stesse colonne di un lavoro.
function tipoSpeciale(celle: string[], codice: string, descrizione: string, tipo: string): DocumentRowType | undefined {
  const marcatore = etichetta(tipo || celle.at(-1))
  const nomi = [codice, descrizione, celle[0]].map(etichetta)
  if (marcatore === 'sommano' || nomi.some(v => /^sommano\b/.test(v))) return 'sommano'
  if (marcatore === 'misura' || nomi.some(v => /^misur[ae](?: \d+)?$/.test(v))) return 'misura'
  if (nomi.some(v => /^(?:total[ei]|sub ?totale|parziale|riepilogo|a riportare|riporto|da riportare|iva|imponibile|capitolo|categoria)\b/.test(v))) return 'altro'
  if (nomi.some(v => /^(?:\d+[ªº]?\s+)?(?:saldo|acconto|anticipo|pagament[oi]|rat[ae]|sal|s a l|stato avanzamento|condizioni di pagamento)\b/.test(v))) return 'altro'
  if (marcatore === 'voce') return 'voce'
}

function avvisa(contesto: ContestoTecnicoDocumento, avviso: string) {
  contesto.avvisoQuantita = [contesto.avvisoQuantita, avviso].filter(Boolean).join(' ')
}

// Il computo può distribuire una voce su titolo, misure e SOMMANO.
// Solo a chiusura del gruppo le misure diventano righe di supporto.
// Le righe fisiche restano disponibili a chi importa il listino.
function chiudiGruppo(righe: DocumentRow[], inizio: number, somma: DocumentRow) {
  const voce = righe[inizio]
  const dettagli = righe.slice(inizio + 1)
  const contesto = voce.contestoTecnicoDocumento!
  const chiusura = somma.contestoTecnicoDocumento!
  const unita = somma.unitaMisura || somma.descrizione.match(/^sommano[.:\s]+(m[qcl]|m[²³23]?|kg|cad|n|h|a corpo)\.?$/i)?.[1]
  voce.rowType = 'voce'
  voce.quantita = somma.quantita
  voce.unitaMisura ||= unita
  voce.prezzoUnitario = somma.prezzoUnitario ?? voce.prezzoUnitario
  voce.totale = somma.totale ?? voce.totale
  contesto.totaleDocumento = voce.totale
  contesto.quantitaOriginale = chiusura.quantitaOriginale
  contesto.avvisoQuantita = chiusura.avvisoQuantita
  contesto.ubicazioneDimensioni = [
    contesto.ubicazioneDimensioni, ...dettagli.map(r => r.rawText),
    'Riga ' + chiusura.rigaExcel + ' · ' + somma.rawText,
  ].filter(Boolean).join('\n')
  if (unita && etichetta(unita) !== etichetta(voce.unitaMisura)) {
    avvisa(contesto, 'Unità di misura diverse fra la voce e SOMMANO.')
  }
  if (dettagli.length && dettagli.every(r => r.quantita !== undefined) && somma.quantita !== undefined) {
    const sommaMisure = dettagli.reduce((s, r) => s + r.quantita!, 0)
    if (Math.abs(sommaMisure - somma.quantita) > 0.0005) {
      avvisa(contesto, 'Le misure non coincidono con SOMMANO. Verifica la quantità.')
    }
  }
  dettagli.forEach(r => { r.rowType = 'misura' })
}

function leggiFoglio(sheet: XLSX.WorkSheet, foglio: string, indice: number, warnings: string[]) {
  // Il modello ARTECNA contiene rate e condizioni dopo il totale dell'offerta.
  // Anche il modello neutro e le intestazioni personalizzate hanno le stesse
  // colonne. Un titolo generico o un totale intermedio non bastano per troncare
  // un computo di terzi: verifichiamo le sezioni che seguono il totale.
  const originale = sheet.A1?.v === 'ARTECNA - OFFERTA TECNICO ECONOMICA'
  const personalizzato = sheet.A1?.v === 'OFFERTA TECNICO ECONOMICA'
  const fineOfferta = (originale || personalizzato) &&
    sheet.B21?.v === 'Voce di capitolato' && sheet.F21?.v === 'Importo'
    ? Object.keys(sheet).find(indirizzo => {
        if (!/^A\d+$/.test(indirizzo) || sheet[indirizzo].v !== 'TOTALE OFFERTA IVA ESCLUSA') return false
        const riga = Number(indirizzo.slice(1))
        return riga > 21 && (originale || (
          sheet['A' + (riga + 4)]?.v === 'Cronoprogramma lavori' &&
          sheet['A' + (riga + 10)]?.v === 'Schema pagamenti' &&
          sheet['A' + (riga + 16)]?.v === 'Garanzia'
        ))
      })?.slice(1)
    : undefined
  const origine = XLSX.utils.decode_range(sheet['!ref'] || 'A1').s
  const righe = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1, raw: true, blankrows: true, defval: '',
    ...(fineOfferta ? { range: 'A1:F' + fineOfferta } : {}),
  })
  const rilevamento = detectDocumentHeader(righe)
  const colonne = rilevamento?.columns ?? {}
  const header = rilevamento ? righe[rilevamento.headerRowIndex] : []
  const tipo = header.findIndex(h => ['tipo', 'tipo riga'].includes(etichetta(h)))
  const colonneQuantita = header.flatMap((h, i) => riconosciColonna(h) === 'quantita' ? [i] : [])
  const quantitaAmbigua = colonneQuantita.length > 1
  const avviso = (msg: string) => warnings.push('Foglio «' + foglio + '» · ' + msg)
  if (!rilevamento) {
    avviso('Intestazione colonne non riconosciuta. Verifica la struttura del computo.')
  } else {
    const necessarie = [
      ['codice', 'Codice/Tariffa'], ['descrizione', 'Descrizione'],
      ['unitaMisura', 'U.M.'], ['quantita', 'Quantità'],
    ] as const
    const mancanti = necessarie.filter(([key]) => colonne[key] === undefined).map(([, nome]) => nome)
    if (mancanti.length) avviso('Colonne mancanti o non riconosciute: ' + mancanti.join(', ') + '.')
    if (quantitaAmbigua) avviso('Più colonne quantità. Verifica le quantità prima di procedere.')
  }

  const risultato: DocumentRow[] = []
  let inizioGruppo: number | undefined
  for (let rowIndex = (rilevamento?.headerRowIndex ?? -1) + 1; rowIndex < righe.length; rowIndex++) {
    const row = righe[rowIndex]
    const celle = row.map(testo).filter(Boolean)
    if (!celle.length) continue
    const rawText = celle.join(' | ')
    // rowIndex è relativo a !ref per l'importatore listini, rigaExcel è il numero visibile.
    const r = origine.r + rowIndex
    const cella = (col?: number): XLSX.CellObject | undefined => col === undefined
      ? undefined : sheet[XLSX.utils.encode_cell({ r, c: origine.c + col })]
    const valore = (col?: number) => col === undefined ? undefined : row[col]
    const codice = testo(cella(colonne.codice)?.w || valore(colonne.codice))
    const descrizione = testo(valore(colonne.descrizione))
    const dati = fineOfferta ? { codice: codice || undefined, descrizione } : estraiVoce(celle, codice, descrizione)
    const unitaMisura = testo(valore(colonne.unitaMisura)) || undefined
    const prezzoUnitario = numeroComputo(valore(colonne.prezzoUnitario))
    const totale = numeroComputo(valore(colonne.totale))
    const q = cella(colonne.quantita)
    const grezzo = valore(colonne.quantita)
    const lettura = leggiQuantitaComputo(grezzo)
    if (quantitaAmbigua) {
      lettura.quantita = undefined
      lettura.avvisoQuantita = 'Più colonne quantità. Scegli il dato corretto nel computo.'
    } else if (q?.t === 'e' || (q?.f && q.t === 'z')) {
      lettura.quantita = undefined
      lettura.avvisoQuantita = 'Quantità Excel in errore o senza risultato memorizzato. Verifica la cella.'
    }
    const contesto: ContestoTecnicoDocumento = {
      ...estraiContestoTecnico(header, row),
      foglioExcel: foglio, rigaExcel: String(r + 1),
      quantitaOriginale: quantitaAmbigua
        ? colonneQuantita.map(i => testo(row[i]) || '—').join(' | ')
        : testo(grezzo) || (q?.f ? '=' + q.f : q?.w),
      avvisoQuantita: lettura.avvisoQuantita, totaleDocumento: totale,
    }
    const speciale = fineOfferta ? undefined : tipoSpeciale(celle, codice, descrizione, testo(row[tipo]))
    const ripetuta = riconosciColonna(descrizione) === 'descrizione' &&
      (riconosciColonna(grezzo) === 'quantita' || riconosciColonna(unitaMisura) === 'unitaMisura')
    const haImporti = prezzoUnitario !== undefined || totale !== undefined
    const haDati = haImporti || testo(grezzo) || unitaMisura || q?.f || dati.codice || contesto.numeroVoce
    const rowType = ripetuta ? 'altro' : speciale ?? (rilevamento && dati.descrizione && haDati ? 'voce' : 'altro')
    const voce: DocumentRow = {
      id: 'excel-' + indice + '-row-' + (r + 1), source: 'excel', rowIndex, rowType,
      descrizione: dati.descrizione || rawText, codice: dati.codice,
      unitaMisura, quantita: lettura.quantita, prezzoUnitario, totale, rawText,
      contestoTecnicoDocumento: contesto,
    }

    if (rowType === 'sommano' && inizioGruppo !== undefined) {
      chiudiGruppo(risultato, inizioGruppo, voce)
      inizioGruppo = undefined
    } else if (ripetuta || speciale === 'altro' || (haImporti && speciale !== 'misura' && speciale !== 'voce')) {
      inizioGruppo = undefined
    } else if (rowType !== 'misura' && (dati.codice || contesto.numeroVoce || speciale === 'voce' ||
        inizioGruppo === undefined || (unitaMisura && testo(grezzo) && risultato[inizioGruppo].rowType === 'altro'))) {
      inizioGruppo = dati.descrizione && !testo(grezzo) ? risultato.length : undefined
    }
    risultato.push(voce)
  }

  const lavori = risultato.filter(r => r.rowType === 'voce')
  if (!lavori.length) avviso('Nessuna lavorazione riconosciuta. Verifica intestazioni e dati.')
  for (const voce of lavori) {
    const { quantita, prezzoUnitario, totale } = voce
    if (quantita !== undefined && prezzoUnitario !== undefined && totale !== undefined &&
        Math.abs(quantita * prezzoUnitario - totale) > 0.010001) {
      avvisa(voce.contestoTecnicoDocumento!, 'Quantità × prezzo non coincide con l’importo del documento.')
    }
  }
  return risultato
}

export async function elencoFogliExcel(file: File): Promise<string[]> {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', bookSheets: true })
  return workbook.SheetNames
}

export async function parseExcelDocument(file: File, fogli?: readonly string[]): Promise<ParsedDocument> {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true, sheetStubs: true })
  const selezione = fogli ?? workbook.SheetNames.slice(0, 1)
  const warnings: string[] = []
  if (!workbook.SheetNames.length) warnings.push('Nessun foglio trovato.')
  if (!fogli && workbook.SheetNames.length > 1) {
    warnings.push('Letto solo il primo foglio «' + selezione[0] + '» di ' + workbook.SheetNames.length + '.')
  }
  if (fogli && (!fogli.length || new Set(fogli).size !== fogli.length)) {
    throw Error('Seleziona almeno un foglio e verifica che non ci siano duplicati.')
  }
  const rows = selezione.flatMap(nome => {
    const indice = workbook.SheetNames.indexOf(nome)
    const sheet = workbook.Sheets[nome]
    if (indice < 0 || !sheet) throw Error('Foglio «' + nome + '» non disponibile.')
    return leggiFoglio(sheet, nome, indice, warnings)
  })
  return { source: 'excel', fileName: file.name, rows, warnings }
}
