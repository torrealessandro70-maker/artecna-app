/* eslint-disable @typescript-eslint/no-require-imports -- Prove eseguibili con node --test. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const file = fs.readFileSync(path.join(__dirname, 'logo.ts'), 'utf8')
const script = new vm.Script(ts.transpileModule(file, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)

function ambiente() {
  const segni = [], tele = [], urls = [], api = {}
  const document = {
    createElement(tag) {
      assert.equal(tag, 'canvas')
      const canvas = {
        toDataURL(tipo) {
          assert.equal(tipo, 'image/png')
          return 'data:image/png;base64,' + 'A'.repeat(canvas.width > 640 ? 200000 : 100)
        },
        getContext() {
          return {
            canvas, beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
            fill() {}, fillRect() {}, rect() {}, stroke() {},
            measureText(t) { return { width: Array.from(t).length * 45 } },
            fillText(...args) { segni.push(args) },
            drawImage(...args) { segni.push(args.slice(1)) },
          }
        },
      }
      tele.push(canvas)
      return canvas
    },
  }
  const URL = { createObjectURL() { return 'blob:logo' }, revokeObjectURL(src) { urls.push(src) } }
  class Image {
    naturalWidth = 100
    naturalHeight = 100
    async decode() {}
  }
  script.runInNewContext({ exports: api, document, URL, Image })
  return { api, segni, tele, urls }
}

test('Le iniziali rispettano lettere accentate, numeri e nomi di una parola', () => {
  const { api } = ambiente()
  assert.equal(api.iniziali('  Èdil  Nuova '), 'ÈN')
  assert.equal(api.iniziali('Impresa'), 'IM')
  assert.equal(api.iniziali('Ristrutturazioni 24'), 'R2')
  assert.equal(api.iniziali(''), '')
})

test('Nuovo logo con simbolo e solo testo, colori e caratteri diversi, formato 4:1 entro il limite', () => {
  const nome = 'Edil Nova', sottotitolo = 'Costruzioni e restauri'
  for (const simbolo of ['iniziali', 'casa', 'edificio', 'testo']) {
    for (const carattere of ['moderno', 'classico', 'tecnico']) {
      const { api, segni, tele } = ambiente()
      for (let colori = 0; colori < 4; colori++) {
        const png = api.creaLogo({ nome, sottotitolo, simbolo, carattere, colori })
        assert.match(png, /^data:image\/png;base64,/)
        assert.ok(png.length <= 190000)
      }
      assert.equal(segni.some(s => s[0] === 'EN'), simbolo === 'iniziali')
      assert.ok(segni.some(s => s[0] === 'EDIL NOVA'))
      assert.ok(segni.some(s => s[0] === 'COSTRUZIONI E RESTAURI'))
      assert.ok(tele.every(t => t.width === 4 * t.height))
      assert.equal(tele[0].width, 800)
      assert.equal(tele[1].width, 640)
    }
  }
})

test('Il nome lungo va a capo senza perdere parole', () => {
  const { api, segni } = ambiente()
  const nome = 'COOPERATIVA EDILIZIA PER IL RESTAURO CONSERVATIVO'
  api.creaLogo({ nome, sottotitolo: '', simbolo: 'testo', carattere: 'classico', colori: 2 })
  assert.equal(segni.slice(0, 2).map(s => s[0]).join(' '), nome)
})

test('Rifiuta file oltre soglia, falsi PNG, SVG e URL esterni senza decodificarli', async () => {
  const { api, tele } = ambiente()
  await assert.rejects(api.leggiLogo({ size: 5242881 }), /5 MB/)
  await assert.rejects(api.leggiLogo(new Blob(['<svg>'], { type: 'image/png' })), /5 MB/)
  await assert.rejects(api.normalizzaLogoProfilo('data:image/svg+xml;base64,AAAA'), /non valido/)
  await assert.rejects(api.normalizzaLogoProfilo('https://example.invalid/logo.png'), /non valido/)
  assert.equal(tele.length, 0)
})

test('Il caricamento conserva le proporzioni del logo e rilascia il file locale', async () => {
  const { api, segni, urls } = ambiente()
  const dati = new Blob([Uint8Array.of(255, 216, 255)], { type: 'image/jpeg' })
  await api.leggiLogo(dati)
  assert.deepEqual(segni[0], [0, 0, 200, 200])
  assert.deepEqual(urls, ['blob:logo'])
})
