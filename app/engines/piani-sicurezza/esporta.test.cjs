/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const JSZip = require('jszip')
const { readFileSync } = require('node:fs')
require('../preventivo-generation/supporto-tsx.cjs')
const { stampaPiano, scaricaWord } = require('./esporta.ts')

const piano = {
  tipo: 'pos', cantiere: 'Prova / A&B', revisione: '02',
  sezioni: [{ titolo: 'Prova <1>', righe: [
    { etichetta: 'Controlli', valore: 'riga 1\r\nriga 2\u0003 <script>alert("a")</script>' },
    { etichetta: 'Referente', valore: '  ' },
  ] }],
}

test('la stampa segnala i popup bloccati', t => {
  global.window = { open: () => null }
  t.after(() => { delete global.window })
  assert.throws(() => stampaPiano(piano), /popup/)
})

test('stampa A4 della sola bozza, con testo protetto e numerazione', t => {
  let html, stampato = false
  const popup = {
    document: { open() {}, write(s) { html = s }, close() {} },
    focus() {}, print() { stampato = true },
  }
  global.window = { open: () => popup }
  t.after(() => { delete global.window })
  stampaPiano(piano)
  assert.equal(popup.opener, null)
  assert.ok(stampato)
  assert.match(html, /size: A4/)
  assert.match(html, /counter\(pages\)/)
  assert.match(html, /POS · BOZZA DA VERIFICARE/)
  assert.match(html, /Non valida per l’uso in cantiere/)
  assert.match(html, /class="manca">Da completare/)
  assert.match(html, /A&amp;B/)
  assert.doesNotMatch(html, /<script>|\u0003/)
})

for (const conLogo of [true, false]) {
  test(`DOCX PiMUS modificabile ${conLogo ? 'con logo' : 'anche senza rete'}`, async t => {
    let blob, clic, rimosso
    const link = { click() { clic = true }, remove() { rimosso = true } }
    global.document = { createElement: () => link, body: { append() {} } }
    global.window = { setTimeout: () => {} }
    t.after(() => { delete global.window; delete global.document })
    t.mock.method(URL, 'createObjectURL', file => { blob = file; return 'blob:prova' })
    const fetch = t.mock.method(global, 'fetch', async () => {
      if (!conLogo) throw new Error('Offline')
      return new Response(readFileSync('public/branding/artecna-original.png'), { headers: { 'Content-Type': 'image/png' } })
    })
    await scaricaWord({ ...piano, tipo: 'pimus' })
    assert.deepEqual(fetch.mock.calls.map(c => c.arguments[0]), ['/branding/artecna-original.png'])
    assert.ok(clic && rimosso)
    assert.equal(link.download, 'ARTECNA-PiMUS-Prova-A-B-rev02-bozza.docx')
    assert.match(blob.type, /wordprocessingml.document$/)
    const zip = await JSZip.loadAsync(await blob.arrayBuffer(), { checkCRC32: true })
    const xml = file => zip.file(file).async('string')
    const corpo = await xml('word/document.xml')
    const footer = await xml('word/footer1.xml')
    assert.match(await xml('_rels/.rels'), /Target="word\/document.xml"/)
    assert.match(await xml('[Content_Types].xml'), /wordprocessingml.document.main\+xml/)
    assert.equal(!!zip.file('word/media/artecna.png'), conLogo)
    assert.equal(corpo.includes('r:embed="logo"'), conLogo)
    assert.equal((await xml('word/_rels/document.xml.rels')).includes('media/artecna.png'), conLogo)
    assert.match(corpo, /Piano di montaggio, uso e smontaggio/)
    assert.match(corpo, /riga 1<\/w:t><w:br\/>/)
    assert.match(corpo, /Da completare/)
    assert.match(corpo, /&lt;script&gt;/)
    assert.doesNotMatch(corpo, /<script>|\u0003/)
    assert.match(footer, /BOZZA DA VERIFICARE/)
    assert.match(footer, /Non valida per l’uso in cantiere/)
    assert.match(footer, /w:instr="PAGE"/)
    assert.match(footer, /w:instr="NUMPAGES"/)
  })
}
