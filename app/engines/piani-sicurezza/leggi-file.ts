import type JSZip from 'jszip'
import type { Worker as LettoreOCR } from 'tesseract.js'
import type { PDFPageProxy } from 'pdfjs-dist'

type Progresso = (nota: string) => void
const limiteTesto = 150_000
const mb = 1024 * 1024
const limiteOCR = 12
const verificaOCR = 'Testo da OCR locale. Verifica nomi, misure e numeri sul documento originale.'

class ErroreLettura extends Error {}

function daTesto(bytes: Uint8Array, avvisi: string[]) {
  let testo: string
  try {
    const codifica = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le'
      : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8'
    testo = new TextDecoder(codifica, { fatal: true }).decode(bytes)
  } catch {
    testo = new TextDecoder('windows-1252').decode(bytes)
    avvisi.push('Codifica del TXT stimata. Verifica gli accenti e i caratteri speciali.')
  }
  if (testo.includes('\0') || /<\s*(?:!doctype|html\b|script\b|svg\b|\?xml\b)/i.test(testo)) {
    throw new ErroreLettura('Scegli un file TXT di solo testo.')
  }
  return testo
}

// Scompatta solo il corpo. Il limite si applica ai byte effettivi, non alla dimensione dichiarata.
function corpoWord(voce: JSZip.JSZipObject): Promise<string> {
  type Voce = { internalStream(tipo: 'uint8array'): JSZip.JSZipStreamHelper<Uint8Array> }
  const flusso = (voce as JSZip.JSZipObject & Voce).internalStream('uint8array')
  return new Promise((resolve, reject) => {
    const decoder = new TextDecoder()
    let dimensione = 0, xml = ''
    flusso.on('data', parte => {
      dimensione += parte.byteLength
      if (dimensione > 5 * mb) {
        flusso.pause()
        reject(new ErroreLettura('Corpo del DOCX oltre 5 MB non compressi. Dividi il documento.'))
        return
      }
      xml += decoder.decode(parte, { stream: true })
    }).on('error', reject).on('end', () => resolve(xml + decoder.decode())).resume()
  })
}

async function daWord(bytes: Uint8Array, avvisi: string[]) {
  const { default: Zip } = await import('jszip')
  const archivio = await Zip.loadAsync(bytes)
  const voce = archivio.file('word/document.xml')
  if (!voce || !archivio.file('[Content_Types].xml') || archivio.file('word/vbaProject.bin')
      || Object.keys(archivio.files).length > 2500) throw new ErroreLettura('Usa un DOCX senza macro e con meno allegati.')
  const xml = await corpoWord(voce)
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(xml)) throw new ErroreLettura('Il documento Word contiene riferimenti XML non ammessi.')
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const ns = doc.documentElement.namespaceURI
  const body = doc.getElementsByTagNameNS(ns, 'body')[0]
  const namespaceWord = ns === 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
    || ns === 'http://purl.oclc.org/ooxml/wordprocessingml/main'
  if (!namespaceWord || !body || doc.documentElement.localName !== 'document' || doc.querySelector('parsererror')) {
    throw new ErroreLettura('Contenuto Word non leggibile. Esporta nuovamente il file in DOCX.')
  }
  const parti: string[] = []
  function visita(el: Element, livello: number) {
    if (livello > 100) throw new ErroreLettura('Struttura Word troppo complessa. Esporta in TXT.')
    if (el.namespaceURI !== ns || ['del', 'moveFrom', 'drawing', 'pict', 'object', 'altChunk'].includes(el.localName)) return
    switch (el.localName) {
      case 't': parti.push(el.textContent || ''); return
      case 'tab': parti.push(' | '); return
      case 'br': case 'cr': parti.push('\n'); return
    }
    for (const figlio of el.children) visita(figlio, livello + 1)
    if (el.localName === 'p') parti.push('\n')
    if (el.localName === 'tc') {
      if (parti.at(-1) === '\n') parti.pop()
      parti.push(' | ')
    }
    if (el.localName === 'tr') {
      if (parti.at(-1) === ' | ') parti.pop()
      parti.push('\n')
    }
  }
  visita(body, 0)
  avvisi.push('DOCX letto dal corpo del documento, comprese le tabelle. Immagini, intestazioni e piè di pagina esclusi.')
  return parti.join('')
}

function righePdf(tokens: { str: string; transform: number[]; width: number }[]) {
  // Coordinate PDF dal basso verso l’alto. Ricomponi anche le parole divise in più frammenti.
  const righe: string[] = []
  const ordinati = tokens.filter(t => t.str.trim()).sort((a, b) => b.transform[5] - a.transform[5])
  for (let i = 0; i < ordinati.length;) {
    let fine = i + 1
    while (fine < ordinati.length && ordinati[i].transform[5] - ordinati[fine].transform[5] <= 2.5) fine++
    const riga = ordinati.slice(i, fine).sort((a, b) => a.transform[4] - b.transform[4])
    righe.push(riga.map((t, j) => {
      const gap = j ? t.transform[4] - riga[j - 1].transform[4] - riga[j - 1].width : 0
      return (gap > 24 ? ' | ' : gap > 0.8 ? ' ' : '') + t.str
    }).join('').trim())
    i = fine
  }
  return righe.join('\n')
}

function scala(w: number, h: number, max: number) {
  const s = Math.min(max, 4096 / Math.max(w, h), Math.sqrt(6_000_000 / (w * h)))
  if (!(s > 0 && w * s >= 1 && h * s >= 1)) throw new ErroreLettura('Dimensioni non leggibili.')
  return s
}

async function inizializzaOCR() {
  const { createWorker, OEM } = await import('tesseract.js')
  return new Promise<LettoreOCR>((resolve, reject) => {
    let scaduto = false
    const timer = setTimeout(() => { scaduto = true; reject(new Error()) }, 45000)
    createWorker('ita', OEM.LSTM_ONLY, {
      workerPath: '/ocr/worker.min.js', corePath: '/ocr/tesseract-core-lstm.wasm.js', langPath: '/ocr',
      workerBlobURL: false, gzip: true, cacheMethod: 'none', logger: () => {}, errorHandler: reject,
    }).then(ocr => {
      if (scaduto) void ocr.terminate()
      else resolve(ocr)
    }, reject).finally(() => clearTimeout(timer))
  })
}

async function daImmagine(file: File, bytes: Uint8Array, est: string) {
  const firma = (...valori: number[]) => valori.every((n, i) => bytes[i] === n)
  const valida = est === 'png' ? firma(137, 80, 78, 71, 13, 10, 26, 10)
    : est === 'webp' ? firma(82, 73, 70, 70) && new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP'
    : firma(255, 216, 255)
  if (!valida) throw new ErroreLettura('Il contenuto non corrisponde al formato dell’immagine.')
  const url = URL.createObjectURL(file)
  const canvas = document.createElement('canvas')
  let ocr: LettoreOCR | undefined
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = reject
      img.src = url
    })
    const { naturalWidth: w, naturalHeight: h } = img
    if (w * h > 50_000_000) throw new ErroreLettura('Immagine oltre 50 megapixel. Riduci la risoluzione e riprova.')
    const s = scala(w, h, 1)
    canvas.width = Math.ceil(w * s)
    canvas.height = Math.ceil(h * s)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error()
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    ocr = await inizializzaOCR()
    return (await ocr.recognize(canvas)).data.text
  } catch (e) {
    if (e instanceof ErroreLettura) throw e
    throw new ErroreLettura('Immagine o OCR locale non disponibile. Riprova con una foto nitida o un TXT.')
  } finally {
    URL.revokeObjectURL(url)
    canvas.width = canvas.height = 0
    await ocr?.terminate()
  }
}

async function scansione(pagina: PDFPageProxy, ocr: LettoreOCR) {
  const { width, height } = pagina.getViewport({ scale: 1 })
  const viewport = pagina.getViewport({ scale: scala(width, height, 2.5) })
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  try {
    await pagina.render({ canvas, viewport, annotationMode: 0 }).promise
    return (await ocr.recognize(canvas)).data.text.trim()
  } finally {
    canvas.width = canvas.height = 0
  }
}

async function daPdf(bytes: Uint8Array, avvisi: string[], progresso: Progresso) {
  if (!new TextDecoder().decode(bytes.slice(0, 1024)).includes('%PDF-')) throw new ErroreLettura('File PDF non valido.')
  // Il worker standard richiede Uint8Array.toHex, assente in diversi browser mobili.
  // Questa distribuzione di PDF.js include il relativo worker locale e i polyfill.
  // @ts-expect-error Il punto d’ingresso webpack non dichiara i tipi della stessa API PDF.js.
  const pdfjs: typeof import('pdfjs-dist') = await import('pdfjs-dist/legacy/webpack.mjs')
  const caricamento = pdfjs.getDocument({
    data: bytes, isEvalSupported: false, useWorkerFetch: false, useWasm: false, enableXfa: false,
    disableFontFace: true, useSystemFonts: false, stopAtErrors: true, maxImageSize: 24_000_000, verbosity: 0,
  })
  let ocr: LettoreOCR | undefined
  try {
    const pdf = await caricamento.promise
    if (pdf.numPages > 80) throw new ErroreLettura('PDF oltre 80 pagine. Suddividi il documento e riprova.')
    const incomplete: number[] = []
    let scansioni = 0, testo = '', erroreOCR = false
    for (let n = 1; n <= pdf.numPages; n++) {
      progresso(`Lettura PDF · pagina ${n} di ${pdf.numPages}`)
      const pagina = await pdf.getPage(n)
      try {
        const { items } = await pagina.getTextContent()
        const righe = righePdf(items.filter(t => 'str' in t))
        let contenuto = righe
        if (righe.replace(/\s/g, '').length < 32) {
          scansioni++
          if (scansioni <= limiteOCR && !erroreOCR) {
            progresso(`OCR locale · pagina ${n} di ${pdf.numPages}`)
            try {
              ocr ??= await inizializzaOCR()
              const lettura = await scansione(pagina, ocr)
              if (!righe || lettura.length > righe.length + 10) contenuto = lettura
              if (!lettura && !righe) incomplete.push(n)
            } catch {
              erroreOCR = !ocr
              incomplete.push(n)
            }
          } else incomplete.push(n)
        }
        testo += contenuto + '\n\n'
        if (testo.length > limiteTesto) {
          if (n < pdf.numPages) avvisi.push(`Lettura interrotta alla pagina ${n} di ${pdf.numPages} per il limite di testo.`)
          break
        }
      } finally { pagina.cleanup() }
    }
    if (ocr) avvisi.push(verificaOCR)
    if (scansioni > limiteOCR) avvisi.push('OCR limitato a 12 pagine per PDF. Dividi le scansioni in file più piccoli.')
    if (incomplete.length) avvisi.push('Pagine vuote o lette solo in parte. Verifica le pagine ' + incomplete.join(', ') + '.')
    if (erroreOCR && !testo.trim()) throw new ErroreLettura('OCR locale non disponibile. Riprova o importa il testo in TXT.')
    return testo
  } finally {
    await ocr?.terminate()
    await caricamento.destroy()
  }
}

/** Estrae testo solo nel browser. Nessun caricamento del file o invio all’AI. */
export async function leggiFilePiano(file: File, progresso: Progresso): Promise<{ testo: string, avvisi: string[] }> {
  if (!file.size) throw new ErroreLettura('Il file è vuoto.')
  if (file.size > 15 * mb) throw new ErroreLettura('File oltre 15 MB. Suddividilo o riducine le dimensioni.')
  const est = /\.([a-z]+)$/i.exec(file.name)?.[1].toLowerCase() || ''
  if (!['pdf', 'docx', 'txt', 'jpg', 'jpeg', 'png', 'webp'].includes(est))
    throw new ErroreLettura('Scegli un PDF, DOCX, TXT o un’immagine JPG, PNG o WebP.')
  const avvisi: string[] = []
  progresso('Lettura locale del documento…')
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    let testo: string
    if (est === 'txt') testo = daTesto(bytes, avvisi)
    else if (est === 'docx') testo = await daWord(bytes, avvisi)
    else if (est === 'pdf') testo = await daPdf(bytes, avvisi, progresso)
    else {
      progresso('Riconoscimento del testo con OCR locale…')
      testo = await daImmagine(file, bytes, est)
      avvisi.push(verificaOCR)
    }
    testo = testo.replace(/\r\n?/g, '\n').trim()
    if (!testo) throw new ErroreLettura('Nessun testo leggibile. Prova con un TXT o una scansione più nitida.')
    if (testo.length > limiteTesto) avvisi.push('Testo limitato ai primi 150.000 caratteri. Dividi il documento per leggere il resto.')
    return { testo: testo.slice(0, limiteTesto), avvisi }
  } catch (e) {
    if (e instanceof ErroreLettura) throw e
    throw new ErroreLettura('Documento non leggibile. Verifica il formato, eventuali protezioni e l’integrità del file.')
  }
}
