import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import { createRequire } from 'node:module'
const load = createRequire(import.meta.url)
load.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, f)
const { leggiPersonaleProtetto } = load('./personaleProtetto.ts'), { costoStoricoRapporto } = load('./costoPersonale.ts'), { leggiFonteM1 } = load('./contabilitaGeneraleLettura.ts')
const id = n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`
function fixture() {
  const rows = Array.from({ length: 108 }, (_, i) => ({ id: id(i + 1), rapportino_id: id(1000 + Math.floor(i / 3)), cantiere_id: id(8000), data: '2026-02-01', versione_prestazioni: 1, stato_operativo: 'chiuso', ore: '1', costo_orario_interno_storico: '10.00', rimossa_at: i % 18 === 0 ? '2026-03-01T00:00:00Z' : null, revisione: '0', eleggibile: i % 18 !== 0, importo_rapporto: Math.floor(i / 3) % 6 === 0 ? '20.00' : '30.00' }))
  const pages = Array.from({ length: 3 }, (_, i) => ({ versione: 1, impresa: id(9000), autore: id(9001), totale: 108, attive: 102, rimosse: 6, incomplete: 0, impronta: 'a'.repeat(64), righe: rows.slice(i * 40, (i + 1) * 40), successivo: i < 2 ? rows[(i + 1) * 40 - 1].id : null }))
  const calls = []
  const client = { rpc: async (name, args) => { calls.push({ name, args }); return { data: pages[calls.length - 1], error: null } }, from: () => { throw Error('Forbidden direct SELECT') } }
  return { pages, calls, client }
}
test('108 rows covered by guarded RPC, active/removed separate, no direct query', async () => {
  const f = fixture(), r = await leggiPersonaleProtetto(f.client)
  assert.equal(r.prestazioni.stato, 'pronta'); assert.equal(r.prestazioni.righe.length, 108); assert.equal(r.rapporti.righe.length, 36)
  assert.equal(f.calls.length, 3); assert.equal(f.calls[1].args.p_impresa, id(9000)); assert.equal(f.calls[1].args.p_impronta, 'a'.repeat(64))
})
test('round numeric costs once per report, no inferred wage, no floating penny loss', () => {
  const rows = Array.from({ length: 3 }, () => ({ ore: '0.01666666666666666667', costo_orario_interno_storico: '10.00' }))
  assert.equal(costoStoricoRapporto(rows), 50)
  assert.equal(costoStoricoRapporto([{ ore: '7.5', costo_orario_interno_storico: '12.34' }]), 9255)
  assert.equal(costoStoricoRapporto([{ ore: '1', costo_orario_interno_storico: null }]), null)
  assert.equal(costoStoricoRapporto([{ ore: 'NaN', costo_orario_interno_storico: '10' }]), null)
})
for (const [name, mutate] of [
  ['duplicate page', p => { p[1].righe[0] = p[0].righe[0] }],
  ['missing row', p => { p[2].righe.pop() }],
  ['hash changed despite same count', p => { p[1].impronta = 'b'.repeat(64) }],
  ['identity changed', p => { p[1].autore = id(9999) }],
  ['company changed', p => { p[1].impresa = id(9999) }],
  ['same report contradictory context', p => { p[0].righe[1].data = '2026-03-01' }],
  ['amount inconsistent with historical cost', p => { p.forEach(v => v.righe.filter(r => r.rapportino_id === id(1000)).forEach(r => { r.importo_rapporto = '21.00' })) }],
  ['active row lacks historical cost', p => { p[0].righe[1].costo_orario_interno_storico = null }],
  ['unexpected personal field', p => { p[0].righe[0].pin = 'never permitted' }],
  ['truncated empty page', p => { p[1].righe = [] }],
]) test(name + ': unavailable, never partial zero', async () => {
  const f = fixture(); mutate(f.pages); const r = await leggiPersonaleProtetto(f.client)
  assert.equal(r.prestazioni.stato, 'errore'); assert.equal(r.prestazioni.righe.length, 0); assert(r.prestazioni.limite)
})
test('denied or missing RPC: stop, no fallback or automatic retry', async () => {
  let calls = 0
  const r = await leggiPersonaleProtetto({ rpc: () => { calls++; return { data: null, error: { code: '42501' } } }, from: () => { throw Error('No fallback') } })
  assert.equal(calls, 1); assert.equal(r.prestazioni.stato, 'errore')
  const direct = await leggiFonteM1({ from: () => { throw Error('No SELECT') } }, 'rapportino_prestazioni')
  assert.equal(direct.stato, 'errore')
})
