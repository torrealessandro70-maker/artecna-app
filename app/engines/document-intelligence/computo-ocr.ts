import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import Tesseract from 'tesseract.js'
import { raddrizzaTabella } from './scansione-tabella'

type Opzioni = {
  attiva: () => boolean
  avanzamento: (pagina: number, totale: number) => void
}

function verifica(attiva: Opzioni['attiva']) {
  if (!attiva()) throw new DOMException('Lettura del computo annullata.', 'AbortError')
}

// Un worker terminato non sempre risolve la promise del lavoro corrente.
// Interrompere anche l'attesa, in particolare al cambio del file selezionato.
function attendi<T>(lavoro: Promise<T>, attiva: Opzioni['attiva']): Promise<T> {
  const fine = Date.now() + 90000
  return new Promise<T>((resolve, reject) => {
    const controllo = setInterval(() => {
      if (!attiva() || Date.now() > fine) {
        clearInterval(controllo)
        reject(new Error('Lettura OCR interrotta.'))
      }
    }, 250)
    lavoro.then(resolve, reject).finally(() => clearInterval(controllo))
  })
}

async function avvia(attiva: Opzioni['attiva']) {
  // Il caricamento del dizionario può fallire tramite errorHandler senza
  // respingere la promise di createWorker. Non lasciare la schermata in attesa.
  const pronto = new Promise<Tesseract.Worker>((resolve, reject) => {
    Tesseract.createWorker('ita', Tesseract.OEM.LSTM_ONLY, { errorHandler: reject })
      .then(resolve, reject)
  })
  try {
    return await attendi(pronto, attiva)
  } catch (errore) {
    void pronto.then(worker => worker.terminate()).catch(() => undefined)
    throw errore
  }
}

async function leggiScansione(pagina: PDFPageProxy, worker: Tesseract.Worker, attiva: Opzioni['attiva']) {
  const { width, height } = pagina.getViewport({ scale: 1 })
  // Non moltiplicare le dimensioni delle scansioni già ad alta risoluzione.
  const scale = Math.min(3, 3000 / Math.max(width, height), Math.sqrt(6000000 / (width * height)))
  const viewport = pagina.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  let render: ReturnType<PDFPageProxy['render']> | undefined
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Immagine PDF non disponibile.')
    render = pagina.render({ canvas, viewport, background: '#ffffff' })
    await attendi(render.promise, attiva)
    render = undefined
    verifica(attiva)
    raddrizzaTabella(ctx)
    const risultato = await attendi(worker.recognize(canvas), attiva)
    return risultato.data.text.replace(/\f/g, '\n')
  } finally {
    render?.cancel()
    canvas.width = canvas.height = 0
  }
}

// La selezione delle pagine è locale al documento. Le pagine con un livello
// testuale conservano esattamente il testo, i separatori e i prezzi PDF.js.
export async function leggiComputoPdf(pdf: PDFDocumentProxy, { attiva, avanzamento }: Opzioni) {
  const pagine: string[] = []
  const pagineOcr: number[] = []
  let worker: Tesseract.Worker | undefined
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      verifica(attiva)
      const pagina = await pdf.getPage(n)
      try {
        verifica(attiva)
        const { items } = await pagina.getTextContent()
        const testo = items.map(i => 'str' in i ? i.str + (i.hasEOL ? '\n' : ' ') : '').join('')
        verifica(attiva)
        if (testo.trim()) {
          pagine.push(testo)
          continue
        }
        avanzamento(n, pdf.numPages)
        verifica(attiva)
        try {
          if (!worker) {
            worker = await avvia(attiva)
            await attendi(worker.setParameters({
              tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK,
              user_defined_dpi: '225',
            }), attiva)
          }
          verifica(attiva)
          pagine.push(await leggiScansione(pagina, worker, attiva))
          pagineOcr.push(n)
        } catch {
          verifica(attiva)
          throw new Error('OCR non riuscito a pagina ' + n +
            '. Controlla la connessione per il primo caricamento del lettore OCR o usa Excel o un PDF con testo selezionabile.')
        }
      } finally {
        pagina.cleanup()
      }
    }
    verifica(attiva)
    const testo = pagine.join('\f')
    if (!testo.trim()) throw new Error('PDF senza testo leggibile. Prova con una scansione più nitida o con il computo Excel.')
    return { testo, pagineOcr }
  } finally {
    await worker?.terminate()
  }
}
