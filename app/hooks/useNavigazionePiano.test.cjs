/* eslint-disable @typescript-eslint/no-require-imports -- Componenti eseguiti con Node e senza rete. */
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const leggi = file => readFileSync(join(__dirname, file), 'utf8')

function importa(file, dipendenze = {}, contesto = {}) {
  const sorgente = ts.transpileModule(leggi(file), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const api = {}
  runInNewContext(sorgente.outputText, { exports: api, require: id => dipendenze[id] ?? require(id), ...contesto })
  return api
}
const piani = importa('../../lib/abbonamenti.ts')
const permessi = importa('../components/avvio/ModuliAbbonamento.tsx', { '../../../lib/abbonamenti': piani })
const dipendenze = { '../components/avvio/ModuliAbbonamento': permessi }
const funzioni = Object.keys(piani.moduli)
const libere = ['home', 'cantieri', 'cantieri-scheda', 'cantieri-economia', 'sopralluoghi', 'quaderno']
const secondarie = {
  operai: ['operai-anagrafica', 'operai-presenze', 'operai-timbrature', 'timbrature'],
  pagamenti: ['pagamenti-operai', 'pagamenti-fornitori'],
  registro: ['preventivi', 'interventi', 'manutenzioni']
}
function sessione(moduli, pagine) {
  const { useNavigazionePiano } = importa('useNavigazionePiano.ts', dipendenze, {
    localStorage: { getItem: () => pagine }
  })
  const avvisi = []
  let stato
  function Vista() {
    stato = useNavigazionePiano()
    return null
  }
  renderToStaticMarkup(React.createElement(permessi.default, {
    abbonamento: moduli ? { moduli } : null,
    avvisa: id => avvisi.push(id)
  }, React.createElement(Vista)))
  return { ...stato, avvisi }
}

test('Moduli · il profilo senza assegnazione mantiene tutte le destinazioni', () => {
  const elenco = [...libere, ...funzioni, ...Object.values(secondarie).flat()]
  const s = sessione(null, JSON.stringify(elenco))
  assert.deepEqual([...s.pagineAperte], elenco)
  assert.ok(elenco.every(s.richiedi))
  assert.deepEqual(s.avvisi, [])
})

test('Moduli · anche con preferenze locali corrotte la Home resta accessibile', () => {
  for (const preferenza of ['{', 'null', '5', '[false,0,{"id":"agenda"}]']) {
    const s = sessione([], preferenza)
    assert.equal(s.sezioneAttiva, 'home')
    assert.equal(s.pagineAperte.length, 0)
    assert.ok(libere.every(s.richiedi))
  }
})

test('Moduli · tutte le combinazioni dei 12 moduli, pagine affiancate e scorciatoie', () => {
  const elenco = [...libere, ...funzioni, ...Object.values(secondarie).flat()]
  const { useNavigazionePiano } = importa('useNavigazionePiano.ts', dipendenze, {
    localStorage: { getItem: () => JSON.stringify(elenco) }
  })
  const avvisi = []
  let stato
  function Vista() {
    stato = useNavigazionePiano()
    return null
  }
  for (let mask = 0; mask < 2 ** funzioni.length; mask++) {
    const moduli = funzioni.filter((_, n) => mask & (1 << n))
    renderToStaticMarkup(React.createElement(permessi.default, {
      abbonamento: { moduli }, avvisa: id => avvisi.push(id)
    }, React.createElement(Vista)))
    assert.ok(libere.every(stato.richiedi))
    for (const id of funzioni) {
      const ammessa = moduli.includes(id)
      for (const pagina of [id, ...secondarie[id] || []]) {
        assert.equal(stato.pagineAperte.includes(pagina), ammessa)
        assert.equal(stato.consentita(pagina), ammessa)
        assert.equal(stato.richiedi(pagina), ammessa)
        if (!ammessa) assert.equal(avvisi.pop(), id)
      }
    }
    assert.equal(avvisi.length, 0)
  }
})

test('Moduli · un accesso negato non apre il registro, le sottoschede o una pagina singola', () => {
  const s = sessione(['agenda'], '[]')
  s.setSezioneAttiva('economia')
  s.setRegistroTab('pagamenti-operai')
  s.setRegistroTab('rapportini')
  s.setRegistroTab('interventi')
  s.setRegistroTab('manutenzioni')
  s.setSezioneAttiva('registro')
  assert.deepEqual(s.avvisi, ['economia', 'pagamenti', 'rapportini', 'registro', 'registro', 'registro'])
})

test('Quaderno · apertura 3D negata prima della lettura, ripresa ammessa per le modifiche in pausa', async () => {
  const editor = leggi('../components/SopralluogoAppunti.tsx')
  const src = editor.slice(editor.indexOf('async function apriFoglio3D()'), editor.indexOf('  useEffect(() => {', editor.indexOf('async function apriFoglio3D()')))
  for (const pausa of [false, true]) {
    const eventi = []
    const apri = runInNewContext('(' + src + ')', {
      abilitato3D: false, foglio3D: {}, bozzaInPausaRef: { current: pausa }, sceltaQuadernoAperta: undefined,
      avvisaModulo: id => eventi.push(id), setModalita: id => eventi.push(id)
    })
    await apri()
    assert.deepEqual(eventi, [pausa ? '3d' : 'quaderno3D'])
  }
})
