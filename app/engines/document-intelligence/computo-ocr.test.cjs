/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
/* eslint-enable @typescript-eslint/no-require-imports */

function modulo(nome, moduli = {}, cartella = __dirname) {
  if (nome in moduli) return moduli[nome]
  const file = path.resolve(cartella, nome + '.ts')
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  })
  const exports = {}
  new Function('exports', 'require', 'document', outputText)(
    exports, p => modulo(p, moduli, path.dirname(file)), moduli.document)
  return exports
}

const { parsePreventivoItems } = modulo('preventivo-items')
const leggi = (testo, pagine = [1]) => parsePreventivoItems(testo, Number, true, pagine)
const attiva = () => true

function ambiente(testi, lettura = async () => ({ data: { text: '1 Opera mq 3' } })) {
  const log = [], canvas = []
  const worker = {
    setParameters: async () => log.push('configura'),
    recognize: async c => {
      assert.ok(c.width * c.height <= 6010000)
      assert.ok(Math.max(c.width, c.height) <= 3000)
      log.push('leggi')
      return lettura()
    },
    terminate: async () => log.push('termina'),
  }
  const tesseract = {
    OEM: { LSTM_ONLY: 1 }, PSM: { SINGLE_BLOCK: '6' },
    createWorker: async lingua => { log.push(lingua); return worker },
  }
  const doc = { createElement: () => {
    const c = { getContext: () => ({}) }
    canvas.push(c)
    return c
  } }
  const { leggiComputoPdf } = modulo('computo-ocr', {
    'tesseract.js': tesseract, document: doc, './scansione-tabella': { raddrizzaTabella() {} },
  })
  const pdf = { numPages: testi.length, getPage: async n => ({
    getTextContent: async () => ({ items: [{ str: testi[n - 1], hasEOL: true }, { type: 'endMarkedContent' }] }),
    getViewport: ({ scale }) => ({ width: 9000 * scale, height: 11000 * scale }),
    render: () => ({ promise: Promise.resolve() }),
    cleanup: () => log.push('chiudi' + n),
  }) }
  const avanzamento = (i, n) => log.push(i + '/' + n)
  return { log, canvas, tesseract, leggi: (verifica = attiva) => leggiComputoPdf(pdf, { attiva: verifica, avanzamento }) }
}

test('PDF testuale invariato, nessun worker né canvas', async () => {
  const prova = ambiente(['1 Taglio ml 5', '2 Posa cad 2 5 10'])
  const risultato = await prova.leggi()
  assert.deepEqual(risultato, { testo: '1 Taglio ml 5\n\f2 Posa cad 2 5 10\n', pagineOcr: [] })
  assert.deepEqual(prova.log, ['chiudi1', 'chiudi2'])
  assert.deepEqual(prova.canvas, [])
})

test('Un solo worker per le scansioni, pagine miste in ordine e risorse liberate', async () => {
  const prova = ambiente(['1 Pittura mq 5', '', '3 Porta cad 1', ' '])
  const risultato = await prova.leggi()
  assert.deepEqual(risultato.pagineOcr, [2, 4])
  assert.deepEqual(leggi(risultato.testo, risultato.pagineOcr).map(v => v.contestoTecnicoDocumento.paginaPdf), ['1', '2', '3', '4'])
  assert.deepEqual(prova.log, ['chiudi1', '2/4', 'ita', 'configura', 'leggi', 'chiudi2', 'chiudi3', '4/4', 'leggi', 'chiudi4', 'termina'])
  assert.ok(prova.canvas.every(c => c.width === 0 && c.height === 0))
})

test('Il cambio di file annulla anche un worker senza risposta', async () => {
  let corrente = true
  const prova = ambiente(['', ''], () => { corrente = false; return new Promise(() => {}) })
  await assert.rejects(prova.leggi(() => corrente), { name: 'AbortError' })
  assert.deepEqual(prova.log.slice(-2), ['chiudi1', 'termina'])
  assert.equal(prova.canvas.length, 1)
  assert.equal(prova.canvas[0].width, 0)
})

test('Un errore OCR interrompe il documento e indica la pagina, senza restituire la sola parte leggibile', async () => {
  const prova = ambiente(['1 Porta cad 1', ''], async () => { throw Error('errore') })
  await assert.rejects(prova.leggi(), /OCR non riuscito a pagina 2/)
  assert.deepEqual(prova.log.slice(-2), ['chiudi2', 'termina'])
  assert.equal(prova.canvas[0].width, 0)
  const avvio = ambiente([''])
  avvio.tesseract.createWorker = (_lingua, _tipo, opzioni) => {
    opzioni.errorHandler('dizionario assente')
    return new Promise(() => {})
  }
  await assert.rejects(avvio.leggi(), /OCR non riuscito a pagina 1/)
})

test('PDF interamente illeggibile', async () => {
  const prova = ambiente([''], async () => ({ data: { text: '  \n' } }))
  await assert.rejects(prova.leggi(), /PDF senza testo/)
  assert.deepEqual(prova.log.slice(-2), ['chiudi1', 'termina'])
})

test('SOMMANO in una scansione separa progressivo, tariffa, descrizione, misurazioni e prezzi', () => {
  const dati = ['Num. ORD DESIGNAZIONE DEI LAVORI Quantità', '1 Tracce per',
    'SIC24_11.22.1 @ tubi di diametro 14 mm', '1) posa in mattoni', 'Sala 1,000 20,000 20,00',
    'Sommano | m 20,00', '2 41.9 Posa di piastrelle', 'Bagno 4,00 5,00 20,00',
    'Sommano mq 20,00 25,00 500,00'].join('\n')
  const voci = leggi(dati)
  assert.deepEqual(voci.map(v => [v.contestoTecnicoDocumento.numeroVoce, v.codice, v.unita, v.quantita, v.prezzo, v.totale]),
    [['1', 'SIC24_11.22.1', 'm', 20, undefined, undefined], ['2', '41.9', 'mq', 20, 25, 500]])
  assert.match(voci[0].descrizione, /diametro 14 mm 1\) posa in mattoni/)
  assert.doesNotMatch(voci[0].descrizione, /Sala/)
  assert.match(voci[0].testoOrigine, /Sala/)
})

test('Le misure tecniche e i sottopunti non spezzano la lavorazione fra due pagine OCR', () => {
  const voci = leggi('1 Pavimento mq 20 25 500\f2 Formazione di tracce\nSIC24_1.2.3 | a parete\nA RIPORTARE\fProgettista: t\nRIporto\n1) su laterizio\nSommano mq/cm 31,20', [2, 3])
  assert.equal(voci.length, 2)
  assert.equal(voci[0].prezzo, 25)
  assert.equal(voci[1].codice, 'SIC24_1.2.3')
  assert.equal(voci[1].descrizione, 'Formazione di tracce a parete 1) su laterizio')
  assert.equal(voci[1].unita, 'mq/cm')
  assert.equal(voci[1].quantita, 31.2)
  assert.equal(voci[1].contestoTecnicoDocumento.paginaPdf, '3')
})

test('Bordi della tabella, unità illeggibile, quantità zero e colonne ambigue', () => {
  const voci = leggi('1 Rivestimento\n| [Sommano | ma] 30,00] I\n2 Lavori\nSommano a corpo 0,000\n3 Telo\nSommano mq 5 100')
  assert.equal(voci.length, 3)
  assert.equal(voci[0].unita, '')
  assert.equal(voci[0].quantita, 30)
  assert.equal(voci[1].quantita, 0)
  assert.equal(voci[1].unita, 'a corpo')
  assert.equal(voci[2].prezzo, undefined)
  assert.match(voci[2].testoOrigine, /5 100/)
})
