/* eslint-disable @typescript-eslint/no-require-imports -- Test del modulo TypeScript reale. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')

function carica() {
  if (process.features.typescript) return require('./modelloSopralluogo3d.ts')
  const ts = require('typescript')
  const src = require('node:fs').readFileSync(__dirname + '/modelloSopralluogo3d.ts', 'utf8')
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
  const exports = {}
  new Function('exports', js.outputText)(exports)
  return exports
}
const { aggiornaRaccolta, verificaRaccolta, creaModello, leggiModello, conModello } = carica()
const modello = name => JSON.stringify({ formato: 'ARTECNA-MODELLO-3', scene: { name, items: [] } })
const rilievo = modello('Stato di fatto'), variante = modello('Variante')

test('Il disegno esistente conserva nome, contenuto e revisione quando si aggiunge una variante', () => {
  const prima = Object.freeze(creaModello(rilievo))
  const id = randomUUID()
  const raccolta = aggiornaRaccolta(prima, variante, id)
  assert.equal(raccolta.versione, 2)
  assert.deepEqual(raccolta.disegni[0], { ...prima, id: 'originale', nome: 'Stato di fatto', aggiornato: '' })
  assert.equal(raccolta.disegni[1].id, id)
  assert.equal(raccolta.disegni[1].json, variante)
  const rinominato = aggiornaRaccolta(raccolta, modello('Rilievo'), 'originale', prima.revisione)
  assert.equal(rinominato.disegni[0].nome, 'Rilievo')
  assert.notEqual(rinominato.disegni[0].revisione, prima.revisione)
  assert.equal(rinominato.disegni[1], raccolta.disegni[1])
  assert.equal(raccolta.disegni[0].json, rilievo)
})

test('Creazione, aggiornamento per ID e cambio della prima pagina 2D mantengono gli altri disegni', () => {
  const id = randomUUID()
  const a = aggiornaRaccolta(undefined, rilievo, randomUUID())
  const b = aggiornaRaccolta(a, variante, id)
  const c = aggiornaRaccolta(b, modello('VARIANTE'), id, b.disegni[1].revisione)
  assert.equal(c.disegni.length, 2)
  assert.equal(c.disegni[0], a.disegni[0])
  assert.equal(c.disegni[1].id, id)
  assert.equal(c.disegni[1].nome, 'VARIANTE')
  assert.ok(Number.isFinite(Date.parse(c.disegni[1].aggiornato)))
  const pagine = conModello([{ id: 'p1' }, { id: 'p2' }], c)
  assert.deepEqual(leggiModello(conModello(pagine.slice(1), leggiModello(pagine))), c)
})

test('Un nome duplicato o non valido non produce sovrascritture', () => {
  const prima = creaModello(rilievo)
  assert.throws(() => aggiornaRaccolta(prima, modello('  STATO DI FATTO  '), randomUUID()), /già/)
  const id = randomUUID(), b = aggiornaRaccolta(prima, variante, id)
  assert.throws(() => aggiornaRaccolta(b, rilievo, id, b.disegni[1].revisione), /già/)
  for (const nome of ['  ', 'a'.repeat(91), 'Bagno\n1'])
    assert.throws(() => aggiornaRaccolta(b, modello(nome), randomUUID()), /nome/)
  assert.equal(b.disegni[1].json, variante)
})

test('Nessuna apertura o modifica con ID riservato, revisione mancante o non corrispondente', () => {
  const id = randomUUID(), raccolta = aggiornaRaccolta(undefined, rilievo, id)
  for (const base of [undefined, '', randomUUID()])
    assert.throws(() => aggiornaRaccolta(raccolta, variante, id, base), /^Error: Conflitto\./)
  assert.throws(() => aggiornaRaccolta(raccolta, variante, randomUUID(), raccolta.disegni[0].revisione), /Conflitto/)
  const recupero = aggiornaRaccolta(undefined, variante, 'originale')
  assert.equal(recupero.disegni[0].id, 'originale')
  assert.throws(() => aggiornaRaccolta(raccolta, variante, 'originale'), /Conflitto/)
  assert.throws(() => aggiornaRaccolta(creaModello(rilievo), variante, 'originale'), /Conflitto/)
  assert.throws(() => aggiornaRaccolta(raccolta, variante, '__proto__'), /Identificativo/)
})

test('Raccolte corrotte e versioni sconosciute restano inalterate', () => {
  const a = aggiornaRaccolta(undefined, rilievo, randomUUID()), d = a.disegni[0]
  for (const valore of [null, {}, { versione: 3, disegni: [] }, { versione: 2 },
    { ...a, disegni: [d, d] }, { ...a, disegni: [{ ...d, nome: 'Altro' }] },
    { ...a, disegni: [{ ...d, json: '{' }] }, { ...a, disegni: [{ ...d, revisione: '' }] }]) {
    const copia = structuredClone(valore)
    assert.throws(() => aggiornaRaccolta(valore, variante, randomUUID()), /non leggibile/)
    assert.deepEqual(valore, copia)
  }
})

test('La conferma verifica account, sopralluogo e ogni disegno indipendentemente dall’ordine dei campi JSONB', () => {
  const a = aggiornaRaccolta(creaModello(rilievo), variante, randomUUID())
  const nota = { id: 'n', updated_at: '2026-12-29', user_id: 'u', sopralluogo_id: 's',
    disegni: [{ quaderno3D: { disegni: a.disegni.map(d => Object.fromEntries(Object.entries(d).reverse())), versione: 2 } }] }
  verificaRaccolta(nota, 'u', 's', a)
  const rifiuta = n => assert.throws(() => verificaRaccolta(n, 'u', 's', a), /non confermato/)
  rifiuta({ ...nota, user_id: 'v' })
  rifiuta({ ...nota, sopralluogo_id: 't' })
  rifiuta({ ...nota, updated_at: null })
  rifiuta({ ...nota, disegni: [{ quaderno3D: { ...a, disegni: a.disegni.slice(1) } }] })
  for (const campo of ['id', 'nome', 'versione', 'revisione', 'aggiornato', 'json']) {
    const copia = structuredClone(nota)
    copia.disegni[0].quaderno3D.disegni[0][campo] = 'alterato'
    rifiuta(copia)
  }
})
