/* eslint-disable @typescript-eslint/no-require-imports -- Offline UI tests only. */
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

// Reuse transpiled code only. Every mount gets separate exports, hooks and fixtures.
const scripts = new Map()
function compile(file) {
  if (!scripts.has(file)) {
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      fileName: file,
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
    })
    scripts.set(file, new vm.Script(outputText, { filename: file }))
  }
  return scripts.get(file)
}

module.exports = function caricaVistaEconomia({ react, jsx, overrides = {}, globals = {} }) {
  const cache = new Map()
  const hooks = {
    createContext: value => ({ value, Provider: 'Provider' }),
    useContext: context => context.value,
    ...react,
  }
  function load(file) {
    const full = path.resolve(__dirname, file)
    if (cache.has(full)) return cache.get(full)
    const out = {}
    cache.set(full, out)
    compile(full).runInNewContext({ ...globals, exports: out, require(id) {
      if (Object.hasOwn(overrides, id)) return overrides[id]
      if (id === 'react') return hooks
      if (id === 'react/jsx-runtime') return { jsx, jsxs: jsx }
      if (id === 'lucide-react') return require('lucide-react')
      if (id.endsWith('.module.css')) return { default: new Proxy({}, { get: (_, k) => String(k) }) }
      if (id === './VistaOperativa' || id === './AccontoCompilazioneVista') return { default: id.slice(2) }
      if (!id.startsWith('./') && !id.startsWith('../')) throw Error('Unexpected package in offline test: ' + id)
      const base = path.resolve(path.dirname(full), id)
      const target = [base + '.ts', base + '.tsx'].find(f => fs.existsSync(f))
      if (!target) throw Error('Cannot resolve ' + id + ' from ' + full)
      return load(target)
    } })
    return out
  }
  return load
}
