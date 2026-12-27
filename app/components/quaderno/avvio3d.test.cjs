/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const vm = require('node:vm')
const { estrai } = require('../../../tools/quaderno-3d/triangolazione.cjs')
const base = path.resolve(__dirname, '../../../public/quaderno-3d/v1')
const read = file => fs.readFileSync(path.join(base, file), 'utf8').replace(/\r/g, '')

test('Avvio 3D · il Quaderno nel menu ha una chiave stabile e distinta dai pannelli adiacenti', () => {
  const file = path.resolve(__dirname, '../../page.tsx')
  const page = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  const panels = ['VistaQuaderno3D', 'PianiSicurezza', 'AgendaContainer']
  const keys = new Map()
  function visit(node) {
    if (ts.isJsxSelfClosingElement(node) && panels.includes(node.tagName.getText())) {
      const key = node.attributes.properties.find(p => ts.isJsxAttribute(p) && p.name.text === 'key')
      assert.ok(key?.initializer?.expression, node.tagName.getText())
      keys.set(node.tagName.getText(), key.initializer.expression.getText())
    }
    ts.forEachChild(node, visit)
  }
  visit(page)
  assert.equal(keys.size, panels.length)
  // Sulla pagina autenticata i due identificativi indicano lo stesso utente.
  const evaluate = id => panels.map(panel => String(vm.runInNewContext(keys.get(panel), {
    utente: { id }, idUtenteImpostazioni: id,
  })))
  const first = evaluate('utente-1')
  assert.equal(new Set(first).size, panels.length, 'Chiavi React duplicate: ' + first.join(', '))
  assert.deepEqual(evaluate('utente-1'), first)
  assert.notEqual(evaluate('utente-2')[0], first[0])
})

test('Avvio 3D · i precaricamenti corrispondono ai moduli richiesti subito dal disegno', () => {
  const html = read('index.html')
  const preloads = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map(m => m[1])
  const loaded = new Set()
  function visit(file) {
    if (loaded.has(file)) return
    loaded.add(file)
    const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, false, ts.ScriptKind.JS)
    for (const statement of source.statements) {
      if (ts.isImportDeclaration(statement)) {
        const name = statement.moduleSpecifier.text
        assert.match(name, /^\.{1,2}\//)
        visit(path.posix.join(path.posix.dirname(file), name))
      }
    }
  }
  visit('avvio.js')
  assert.deepEqual(preloads.sort(), [...loaded].sort())
  for (const optional of ['model.js', 'vendor/three.core.min.js', 'plan.js', 'canvas3d.js', 'editor/visore.js', 'editor/computo.js']) {
    assert(!loaded.has(optional), optional)
  }
  assert.match(html, /<img[^>]+artecna-original\.png"[^>]+loading="lazy"/)
})

test('Avvio 3D · la triangolazione leggera deriva dal motore completo e coincide anche con i fori', async () => {
  const file = 'vendor/three.triangulation.min.js'
  assert.equal(read(file), estrai())
  assert(read(file).length < read('vendor/three.core.min.js').length / 10)
  const full = await import('../../../public/quaderno-3d/v1/vendor/three.core.min.js')
  const lite = await import('../../../public/quaderno-3d/v1/vendor/three.triangulation.min.js')
  const triangola = ({ Vector2, ShapeUtils }, n, reverse) => {
    const poly = Array.from({ length:n }, (_, i) => {
      const t = 2 * Math.PI * i / n, r = i % 2 ? 3 : 5
      return new Vector2(r * Math.cos(t), r * Math.sin(t))
    })
    if (reverse) poly.reverse()
    poly.push(poly[0].clone())
    const hole = [[0,0],[0,1],[1,1],[1,0]].map(([x,y]) => new Vector2(x,y))
    return ShapeUtils.triangulateShape(poly, [hole])
  }
  for (const n of [6, 12, 100, 177]) for (const order of [true,false]) {
    const expected = triangola(full, n, order)
    assert(expected.length > n)
    assert.deepEqual(triangola(lite, n, order), expected)
  }
})

function apriVista() {
  const source = fs.readFileSync(path.join(__dirname, 'VistaQuaderno3D.tsx'), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
  } }).outputText
  const effects = [], calls = [], states = [], listeners = new Map(), exports = {}
  const origin = 'https://app.example', fogli = [{ stanze: 2 }]
  let closed = 0, focus = 0
  const child = { postMessage: (data, target) => calls.push({ data, target }) }
  const jsx = (type, props) => {
    if (type === 'iframe') props.ref.current = { contentWindow: child, focus: () => { focus++ } }
    if (type === 'dialog') props.ref.current = { showModal() {}, close() {} }
    return { type, props }
  }
  const dependencies = {
    react: {
      useRef: current => ({ current }), useCallback: fn => fn,
      useState: initial => [initial, s => states.push(s)], useLayoutEffect: fn => effects.push(fn),
    },
    'react-dom': { createPortal: element => element },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    './VistaQuaderno3D.module.css': { default: {} },
  }
  vm.runInNewContext(code, {
    exports, location: { origin }, document: { body: { style: {} } },
    window: {
      addEventListener: (key, fn) => listeners.set(key,fn),
      removeEventListener: key => listeners.delete(key),
      setTimeout: () => 1, clearTimeout() {},
    },
    require(name) { assert(Object.hasOwn(dependencies, name), name); return dependencies[name] },
  })
  const dialog = exports.default({ fogli, chiudi: () => { closed++ } })
  const cleanup = effects.map(fn => fn())
  const message = (tipo, source=child, host=origin) => listeners.get('message')({ source, origin:host, data:{ tipo } })
  return { message, load:dialog.props.children[0].props.onLoad, close:() => cleanup.forEach(fn => fn()),
    calls, states, fogli, origin, listeners, closed:() => closed, focus:() => focus }
}

for (const early of [false, true]) test('Avvio 3D · origine e invio unico dei fogli ' + (early ? 'prima di load' : 'con iframe precedente'), () => {
  const v = apriVista()
  v.message('quaderno3d:disponibile', {}, v.origin)
  v.message('quaderno3d:disponibile', undefined, 'https://altro.example')
  v.message('quaderno3d:chiuso', {}, v.origin)
  assert.equal(v.closed(), 0)
  assert.equal(v.calls.length, 0)
  if (early) v.message('quaderno3d:disponibile')
  assert.equal(v.calls.length, early ? 1 : 0)
  v.load()
  v.message('quaderno3d:disponibile')
  assert.equal(v.calls.length, 1)
  assert.equal(v.calls[0].target, v.origin)
  assert.equal(v.calls[0].data.tipo, 'quaderno3d:apri')
  assert.equal(v.calls[0].data.fogli, v.fogli)
  v.message('quaderno3d:pronto')
  assert.deepEqual(v.states, ['pronto'])
  assert.equal(v.focus(), 1)
  v.message('quaderno3d:chiuso')
  assert.equal(v.closed(), 1)
  v.close()
  assert.equal(v.listeners.size, 0)
})
