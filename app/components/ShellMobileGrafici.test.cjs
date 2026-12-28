/* eslint-disable @typescript-eslint/no-require-imports -- Offline layout/measurement regressions. */
const { test } = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript'), cp = require('node:child_process')
const read = p => fs.readFileSync(p, 'utf8').replace(/\r/g, '')
const compile = s => ts.transpileModule(s, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText
const page = read('app/page.tsx')
const css = require('postcss').parse(read('app/navigation/navigation.css'))
function rule(selector, media) {
  const values = {}
  css.walkRules(selector, r => {
    if (media ? r.parent.params !== media : r.parent.type !== 'root') return
    r.walkDecls(d => { values[d.prop] = d.value })
  })
  assert(Object.keys(values).length, selector)
  return values
}
function shell(width, mobileOpen = false, expanded = true) {
  const calls = [], effects = [], exports = {}
  const jsx = (type, props) => ({ type, props })
  const main = { inert: false }, document = { getElementById(id) { assert.equal(id, 'area-lavoro-principale'); return main } }
  vm.runInNewContext(compile(read('app/navigation/ApplicationNavigation.tsx')), {
    exports, document,
    require(id) {
      if (id === 'react') return { useRef: current => ({ current }), useEffect: fn => effects.push(fn), useLayoutEffect: fn => fn() }
      if (id === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'fragment' }
      if (id === './useNavigationPreferences') return { useNavigationPreferences: () => ({ ready: false }) }
      if (id === '../components/avvio/InstallaApp' || id === '../guida/PulsanteGuida') return {}
      if (id === 'lucide-react' || id === './navigation.css' || id === '../branding/BrandLogo') return {}
      throw Error('Dipendenza non prevista: ' + id)
    },
  })
  const tree = exports.default({ mobile: width < 768, mobileOpen, expanded,
    onMobileOpen: value => calls.push(['mobile', value]), onExpandedChange: value => calls.push(['desktop', value]) })
  const find = name => tree.props.children.find(n => n?.props?.className === name)
  const aside = find('ao-navigation').props, header = find('ao-app-header')
  const toggle = header.props.children.find(n => n.type === 'button').props
  assert.equal(toggle['aria-controls'], aside.id)
  assert.equal(toggle['aria-expanded'], width < 768 ? mobileOpen : expanded)
  const cleanup = effects.map(fn => fn())
  return { calls, aside, toggle, backdrop: find('ao-nav-backdrop'), main, cleanup: () => cleanup.forEach(fn => fn?.()) }
}
const mobile = '(max-width:767px)'
for (const width of [480, 720, 767]) test('menu mobile a ' + width + ' sovrapposto alla griglia e chiudibile', () => {
  assert.equal(rule('.ao-app-shell', mobile)['grid-template-columns'], 'minmax(0,1fr)')
  assert.equal(rule('.ao-app-shell>#area-lavoro-principale', mobile).padding, '10px 8px')
  const nav = rule('.ao-navigation', mobile)
  assert.equal(nav.position, 'fixed')
  assert.equal(nav.width, 'min(286px,calc(100vw - 42px))')
  assert.equal(nav.visibility, 'hidden')
  assert.equal(rule('.ao-navigation[data-mobile-open=true]', mobile).visibility, 'visible')
  assert(Number(nav['z-index']) > Number(rule('.ao-nav-backdrop')['z-index']))
  for (const open of [false, true]) {
    const s = shell(width, open)
    assert.equal(s.aside.inert, !open)
    assert.equal(s.aside['data-mobile-open'], open)
    assert.equal(s.aside['aria-modal'], open ? true : undefined)
    assert.equal(s.main.inert, open)
    assert.equal(Boolean(s.backdrop), open)
    if (open) s.backdrop.props.onClick()
    else s.toggle.onClick()
    assert.deepEqual(s.calls, [['mobile', !open]])
    s.cleanup()
    assert.equal(s.main.inert, false)
  }
})
for (const width of [768, 1024, 1600]) test('menu desktop a ' + width + ' mantiene la colonna e il cambio larghezza', () => {
  const tablet = '(max-width:1024px) and (min-width:768px)'
  assert.equal(rule('.ao-app-shell')['grid-template-columns'], 'var(--ao-navigation-size) minmax(0,1fr)')
  const query = width <= 1024 ? tablet : undefined
  assert.equal(rule('.ao-app-shell', query)['--ao-navigation-size'], width <= 1024 ? '224px' : '248px')
  assert.equal(rule('.ao-app-shell:has(>.ao-navigation[data-expanded=false])')['--ao-navigation-size'], '72px')
  assert.equal(rule('.ao-app-shell>#area-lavoro-principale', query).padding, width <= 1024 ? '14px' : '16px 20px')
  for (const expanded of [true, false]) {
    const s = shell(width, true, expanded)
    assert.equal(s.aside['data-expanded'], expanded)
    assert.equal(s.aside.inert, false)
    assert.equal(s.backdrop, undefined)
    assert.equal(s.main.inert, false)
    s.toggle.onClick()
    assert.deepEqual(s.calls, [['desktop', !expanded]])
  }
})
test('Escape chiude solo il menu mobile aperto e rispetta le finestre modali', () => {
  assert.match(page, /setIsMobile\(window\.innerWidth < 768\)/)
  assert.match(page, /<ApplicationNavigation [^\n]*mobile=\{isMobile\} mobileOpen=\{menuMobileAperto\} onMobileOpen=\{setMenuMobileAperto\}/)
  assert.match(page, /<main id="area-lavoro-principale"[^\n]*minWidth:\s*0/)
  for (const [width, open, dialog] of [[480, true, false], [480, false, false], [480, true, true], [1024, true, false]]) {
    const s = shell(width, open)
    let prevented = false
    s.aside.onKeyDown({ key: 'Escape', preventDefault() { prevented = true },
      target: { closest(selector) { assert.equal(selector, 'dialog[open]'); return dialog } } })
    const close = width < 768 && open && !dialog
    assert.equal(prevented, close)
    assert.deepEqual(s.calls, close ? [['mobile', false]] : [])
    s.cleanup()
  }
})
function mountChart() {
  let size = null, effect, observer, cleanup, closed = true, rect = { width: 0, height: 0 }
  const listeners = new Map()
  class Details { addEventListener(n, f) { listeners.set(n, f) } removeEventListener(n) { listeners.delete(n) } }
  const details = new Details()
  const element = { parentElement: details, getBoundingClientRect: () => rect, closest: () => closed ? details : null }
  const child = { type: 'chart', props: { data: [{ nome: 'Utile', valore: 125 }] } }, exports = {}
  vm.runInNewContext(compile(read('app/components/GraficoDimensionato.tsx')), {
    exports, Number, Math, HTMLDetailsElement: Details,
    ResizeObserver: class { constructor(fn) { observer = fn } observe() {} disconnect() { observer = null } },
    require(id) {
      if (id === 'react') return { useRef: () => ({ current: element }), useState: () => [size, value => size = typeof value === 'function' ? value(size) : value], useEffect: fn => effect ||= fn }
      if (id === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }) }
      if (id === 'recharts') return { ResponsiveContainer: 'ResponsiveContainer' }
      throw Error('Unexpected IO: ' + id)
    },
  })
  const render = () => exports.default({ children: child })
  render(); cleanup = effect()
  return { render, child, listeners, resize(width, height) { rect = { width, height }; observer() }, toggle(open) { closed = !open; listeners.get('toggle')() }, cleanup() { cleanup() }, observed: () => observer }
}
test('grafico assente finché details è chiuso, anche con rettangolo residuo positivo', () => {
  const m = mountChart(); assert.equal(m.render().props.children, null)
  m.resize(600, 238); assert.equal(m.render().props.children, null)
  m.toggle(true); const chart = m.render().props.children
  assert.equal(chart.type, 'ResponsiveContainer'); assert.equal(chart.props.width, 600); assert.equal(chart.props.height, 238)
  assert.strictEqual(chart.props.children, m.child)
})
test('zero, valori negativi e non finiti non montano Recharts; apertura successiva recupera', () => {
  const m = mountChart(); m.toggle(true)
  for (const [width, height] of [[0, 0], [-1, -1], [600, 0], [0, 238], [NaN, 238], [Infinity, 238]]) {
    m.resize(width, height); assert.equal(m.render().props.children, null)
  }
  m.resize(480, 238); assert(m.render().props.children)
  m.toggle(false); assert.equal(m.render().props.children, null)
  m.toggle(true); assert(m.render().props.children)
  m.cleanup(); assert.equal(m.listeners.size, 0); assert.equal(m.observed(), null)
})
test('grafici ricevono solo dimensioni reali; nessun valore iniziale fittizio né silenziamento console', () => {
  const s = read('app/components/GraficoDimensionato.tsx')
  assert(s.includes('width={dimensioni.width} height={dimensioni.height}'))
  assert(!/console\.|initialDimension|minHeight|supabase|fetch\(/.test(s))
})
test('dati, KPI, colori e click dei due grafici sono identici alla Production', () => {
  const file = 'app/components/EconomiaGraficiPanel.tsx'
  const normalize = s => s.replace("import GraficoDimensionato from './GraficoDimensionato'\n", '')
    .replace('  ResponsiveContainer,\n', '').replaceAll('<ResponsiveContainer width="100%" height="100%">', '<GraficoDimensionato>')
    .replaceAll('</ResponsiveContainer>', '</GraficoDimensionato>').trimEnd()
  // 8fb2ed60 → a4571c6b: dati, click e palette invariati. Solo lo sfondo
  // e il bordo delle due schede sono poi passati alle variabili del tema.
  const source = normalize(read(file)).replaceAll("background: 'var(--ao-surface)'", "background: '#fff'")
    .replaceAll("border: '1px solid var(--ao-divider)'", "border: '1px solid #ddd'")
    .replaceAll("borderRadius: 'var(--ao-radius)'", 'borderRadius: 12')
  assert.equal(require('node:crypto').createHash('sha256').update(source).digest('hex'),
    '484a824d7ed3c45e4c9f604ecaeaa04eddfd23862c49436d9d2b1200ea9662da')
})
test('la shell non modifica i pannelli condivisi, i dati o le RPC', () => {
  const scope = ['app/components/VistaOperativa.tsx', 'app/components/AttrezzatureCaricatePanel.tsx',
    'app/components/AttrezzatureCantierePanel.tsx', 'lib', 'supabase', 'app/utils', 'app/engines']
  for (const file of scope.slice(0, 3)) {
    assert.equal(read(file), cp.execFileSync('git', ['show', 'HEAD:' + file], { encoding: 'utf8' }).replace(/\r/g, ''))
  }
  cp.execFileSync('git', ['diff', '--exit-code', '--name-only', 'HEAD', '--', ...scope])
  assert.equal(cp.execFileSync('git', ['ls-files', '--others', '--exclude-standard', '--', ...scope], { encoding: 'utf8' }), '')
})
