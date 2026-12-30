/* eslint-disable @typescript-eslint/no-require-imports -- Prove isolate della guida con node:test. */
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

// L'esercizio può usare solo i componenti grafici e i dati inventati della guida.
function carica(file, dipendenze = {}) {
  const sorgente = readFileSync(join(__dirname, file), 'utf8')
  const js = ts.transpileModule(sorgente, { fileName: file, compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } })
  const api = {}
  runInNewContext(js.outputText, { exports: api, require: nome => {
    assert.ok(Object.hasOwn(dipendenze, nome), 'Dipendenza inattesa ' + nome)
    return dipendenze[nome]
  } })
  return api
}

const piani = carica('esempiPiani.ts')
const { default: Esercitazione } = carica('Esercitazione.tsx', {
  'react': React, 'react/jsx-runtime': require('react/jsx-runtime'), 'lucide-react': require('lucide-react'),
  './esempiG3': carica('esempiG3.ts'), './esempiG4': carica('esempiG4.ts'),
  './esempiPiani': piani, './esercitazione.css': {},
})

for (const [area, nome] of [['pos', 'POS'], ['pimus', 'PiMUS']]) {
  const passi = piani.esempiPiani[area]
  test(nome + ' · prova manuale e dimostrazione isolate dalla pagina aziendale', () => {
    for (const automatico of [false, true]) {
      const html = renderToStaticMarkup(React.createElement(Esercitazione, { area, automatico, onFine() {} }))
      assert.ok(html.includes('Crea ' + nome))
      assert.ok(html.includes('Passaggio 1 di ' + passi.length))
      assert.ok(html.includes(automatico ? 'Mostrami' : 'Guidami'))
      assert.ok(html.includes('Nessun invio all’AI'))
      assert.equal(html.includes('ges-cursore'), automatico)
      assert.doesNotMatch(html, /<form|type="file"|href=|download=/)
    }
  })

  test(nome + ' · risposte accessibili ed esempio da verificare prima del salvataggio simulato', () => {
    for (const passo of passi) {
      if (passo.campo === 'scelta') assert.ok(passo.alternativa && passo.alternativa !== passo.risposta)
      if (passo.campo === 'testo') assert.ok(passo.risposta.length <= 65)
      if (passo.campo) assert.ok(passo.risposta && passo.testo.includes(passo.risposta))
    }
    const comandi = passi.map(p => p.comando)
    assert.equal(comandi[0], 'Seleziona il cantiere')
    assert.ok(comandi.includes(area === 'pos' ? 'Attività, zona e addetti' : 'Disegno esecutivo, revisione e firmatario'))
    const proposta = comandi.indexOf('Prepara bozza con AI')
    assert.ok(proposta > 0)
    assert.equal(comandi[proposta + 1], 'Scarta proposta')
    assert.equal(comandi.at(-2), 'Mostra cosa manca')
    assert.equal(comandi.at(-1), 'Salva bozza')
  })
}
