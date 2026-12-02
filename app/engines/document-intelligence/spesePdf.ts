import { createWorker, OEM } from 'tesseract.js'
import { verificaPdfFiscale } from '../contabilita-ditta/documentiFiscali'
import type { PaginaSpesa } from './spese'
type TokenPdf = { str: string; transform: number[]; width: number }
export function righePdfSpesa(items: readonly TokenPdf[]): string {
 const rows = new Map<number, TokenPdf[]>()
 for (const t of items) { const y = [...rows.keys()].find(y => Math.abs(y - t.transform[5]) <= 3) ?? t.transform[5]; rows.set(y, [...(rows.get(y) || []), t]) }
 return [...rows].sort(([a], [b]) => b - a).map(([, tokens]) => {
  const sorted = tokens.sort((a, b) => a.transform[4] - b.transform[4]); let last = 0
  return sorted.map((t, i) => { const gap = i ? t.transform[4] - last : 0; last = t.transform[4] + t.width; return (gap > 24 ? ' | ' : i ? ' ' : '') + t.str }).join('')
 }).join('\n')
}
/** Official receipt layout, recognized by labels; never by taxpayer names or observed UUIDs. */
export function quietanzaAdeSpesa(items: readonly TokenPdf[]): string | null {
 const anchor = (label: string) => items.find(t => t.str.trim().toUpperCase() === label.toUpperCase())
 const titolo = anchor('QUIETANZA DI VERSAMENTO'), saldoLabel = anchor('Saldo delega'), protocollo = anchor('PROTOCOLLO TELEMATICO'), data = anchor('DATA DEL VERSAMENTO'), debit = anchor('importo a debito'), credit = anchor('importo a credito'), codice = anchor('codice')
 if (!titolo || !saldoLabel || !protocollo || !data || !debit || !credit || !codice) return null
 const cell = (y: number, x1: number, x2: number) => items.filter(t => Math.abs(t.transform[5] - y) <= 4 && t.transform[4] >= x1 && t.transform[4] < x2).sort((a, b) => a.transform[4] - b.transform[4]).map(t => t.str.trim()).join('').replace(/\s/g, '')
 const money = (s: string) => { const clean = s.replace(/\s/g, ''); return !clean ? '0,00' : /^\d{1,3}(?:\.\d{3})*,\d{2}$/.test(clean) || /^\d+,\d{2}$/.test(clean) ? clean : null }
 const saldo = money(cell(saldoLabel.transform[5], saldoLabel.transform[4] + saldoLabel.width + 3, 10000))
 const ref = cell(protocollo.transform[5], protocollo.transform[4] + protocollo.width + 4, saldoLabel.transform[4] - 8)
 const rawData = cell(data.transform[5], data.transform[4] + data.width + 8, saldoLabel.transform[4] - 15).replace(/\D/g, '')
 const cfLabel = items.filter(t => t.str.trim() === 'CODICE FISCALE').sort((a, b) => b.transform[5] - a.transform[5])[0]
 const cf = cfLabel ? cell(cfLabel.transform[5], cfLabel.transform[4] + cfLabel.width + 8, saldoLabel.transform[4] - 8) : ''
 const sezioni = items.filter(t => /^(ERARIO|INPS|INAIL|REGIONI|IMU|ALTRI ENTI PREVIDENZIALI)$/i.test(t.str.trim()) && t.transform[5] < debit.transform[5] - 5 && t.transform[4] < codice.transform[4] - 10)
 const rows: string[] = []
 for (const s of sezioni) {
  const debito = money(cell(s.transform[5], debit.transform[4] - 15, credit.transform[4] - 15)), credito = money(cell(s.transform[5], credit.transform[4] - 15, 10000))
  const codiceRiga = cell(s.transform[5], codice.transform[4] - 10, codice.transform[4] + 80).replace(/[^A-Z0-9|/-]/gi, '').toUpperCase()
  // Year is not derived from payment date. Missing reference stays explicitly undetermined.
  const periodo = items.find(t => t.str.trim().toLowerCase() === 'periodo di riferimento')
  const anno = periodo ? cell(s.transform[5], periodo.transform[4] - 10, debit.transform[4] - 20).match(/(?:^|\D)(20\d{2})(?:\D|$)/)?.[1] : undefined
  if (!debito || !credito || !codiceRiga) return null
  if (s.str.trim().toUpperCase() === 'INPS') {
   const causale = anchor('causale'), estremi = anchor('estremi identificativi')
   if (!causale || !estremi || !periodo) return null
   const sede = cell(s.transform[5], codice.transform[4] - 10, causale.transform[4] - 15)
   const causa = cell(s.transform[5], causale.transform[4] - 15, estremi.transform[4] - 35).toUpperCase()
   const identificativo = cell(s.transform[5], estremi.transform[4] - 35, periodo.transform[4] - 15)
   const riferimenti = cell(s.transform[5], periodo.transform[4] - 15, debit.transform[4] - 20)
   const mesi = riferimenti.match(/\d{2}\/?\d{4}/g) || []
   if (!/^\d{4}$/.test(sede) || !/^[A-Z]{1,6}$/.test(causa) || !/^[A-Z0-9/-]{1,40}$/.test(identificativo) || mesi.length !== 2 || mesi.join('') !== riferimenti) return null
   rows.push(`Componente INPS | ${sede} | ${causa} | ${identificativo} | ${mesi[0]} | ${mesi[1]} | ${debito} | ${credito}`)
  } else {
   rows.push(`${s.str.trim().toUpperCase()} | ${codiceRiga} | ${anno || '-'} | ${debito} | ${credito}`)
   if (s.str.trim().toUpperCase() === 'INAIL') {
    const causale = anchor('causale'), estremi = anchor('estremi identificativi')
    if (causale && estremi && periodo) rows.push(`Dettaglio INAIL: codice=${cell(s.transform[5], codice.transform[4] - 10, causale.transform[4] - 15)}; causale=${cell(s.transform[5], causale.transform[4] - 15, estremi.transform[4] - 35)}; identificativo=${cell(s.transform[5], estremi.transform[4] - 35, periodo.transform[4] - 15)}`)
   }
  }
 }
 if (!rows.length || !saldo || !ref || !/^[A-Z0-9]{11,16}$/.test(cf) || rawData.length !== 8) return null
 return ['F24 QUIETANZA DI VERSAMENTO', `Contribuente CF: ${cf}`, `Protocollo: ${ref}`, `Data pagamento: ${rawData.slice(0, 2)}/${rawData.slice(2, 4)}/${rawData.slice(4)}`, `Saldo F24: ${saldo}`, `Descrizione: Quietanza di versamento F24`, ...rows].join('\n')
}
/** Local bytes only. No OCR defaults/CDN, provider calls, document logs or accounting effects. */
export async function leggiPdfSpesa(file: File, signal?: AbortSignal): Promise<{ pagine: PaginaSpesa[]; sha256: string }> {
 await verificaPdfFiscale(file)
 const bytes = await file.arrayBuffer(), digest = await crypto.subtle.digest('SHA-256', bytes)
 const sha256 = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
 const pdfjs = await import('pdfjs-dist/build/pdf.min.mjs')
 pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'
 const loading = pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, stopAtErrors: true, verbosity: 0, useSystemFonts: false, disableFontFace: true })
 let ocr: Awaited<ReturnType<typeof createWorker>> | undefined
 const cancel = () => { void loading.destroy(); void ocr?.terminate() }
 signal?.addEventListener('abort', cancel, { once: true })
 try {
  const pdf = await loading.promise
  if (pdf.numPages > 40) throw Error('PDF oltre 40 pagine: suddividi il documento.')
  const pagine: PaginaSpesa[] = []
  for (let n = 1; n <= pdf.numPages; n++) {
   signal?.throwIfAborted()
   const page = await pdf.getPage(n), content = await page.getTextContent()
   const tokens = content.items.filter((t): t is typeof t & TokenPdf => 'str' in t)
   const ade = quietanzaAdeSpesa(tokens)
   if (!ade && tokens.some(t => /^LEGENDA$/i.test(t.str.trim()))) { pagine.push({ pagina: n, testo: 'LEGENDA (istruzioni, nessun movimento)', provenienza: 'testo_pdf' }); page.cleanup(); continue }
   let testo = ade || righePdfSpesa(tokens), provenienza: PaginaSpesa['provenienza'] = 'testo_pdf'
   if (testo.replace(/\s/g, '').length < 32) {
    ocr ??= await createWorker('ita', OEM.LSTM_ONLY, { workerPath: '/ocr/worker.min.js', corePath: '/ocr/tesseract-core-lstm.wasm.js', langPath: '/ocr', workerBlobURL: false, gzip: true, cacheMethod: 'none', logger: () => {}, errorHandler: () => {} })
    const raw = page.getViewport({ scale: 1 }), scale = Math.min(2, Math.sqrt(12000000 / (raw.width * raw.height))), viewport = page.getViewport({ scale }), canvas = document.createElement('canvas'), context = canvas.getContext('2d')
    if (!context) throw Error('Pagina non leggibile.')
    canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height)
    await page.render({ canvas, canvasContext: context, viewport }).promise
    testo = (await ocr.recognize(canvas)).data.text; provenienza = 'ocr_locale'; canvas.width = 0; canvas.height = 0
   }
   if (testo.length > 100000) throw Error('Testo pagina oltre il limite.')
   pagine.push({ pagina: n, testo, provenienza }); page.cleanup()
  }
  return { pagine, sha256 }
 } finally { signal?.removeEventListener('abort', cancel); await ocr?.terminate(); await loading.destroy() }
}
