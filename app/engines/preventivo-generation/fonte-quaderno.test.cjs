/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
/* eslint-enable @typescript-eslint/no-require-imports */

const sorgente = fs.readFileSync(path.resolve(__dirname, 'fonte-quaderno.ts'), 'utf8')
const modulo = {}
new Function('exports', ts.transpileModule(sorgente, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(modulo)
const leggi = modulo.leggiFonteQuadernoPreventivo
const fonte = { id: 'quaderno', titolo: 'Prova', testo: 'Pittura 30 m²', updated_at: '2026-12-25T10:00:00.123456+00:00' }
const record = { ...fonte, disegni: ['privato'], checklist: ['privata'] }

function client(data, error = null) {
  const filtro = {}
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'utente' } } }) },
    from(tabella) {
      assert.equal(tabella, 'quaderno_progetti')
      return {
        select(campi) { assert.equal(campi, 'id,titolo,testo,updated_at'); return this },
        eq(chiave, valore) { filtro[chiave] = valore; return this },
        is(chiave, valore) { filtro[chiave] = valore; return this },
        async maybeSingle() {
          assert.deepEqual(filtro, { user_id: 'utente', id: fonte.id, updated_at: fonte.updated_at, gestione_id: null, gestione_copia: false })
          return { data, error }
        },
      }
    },
  }
}

test('Dal Quaderno al preventivo passano solo i dati della versione salvata di proprietà dell’utente', async () => {
  assert.deepEqual(await leggi(client(record), fonte.id, fonte.updated_at, () => true), fonte)
})

test('Un progetto non disponibile, sostituito o modificato altrove non diventa fonte del preventivo', async () => {
  for (const data of [null, { ...record, id: 'altro' }, { ...record, updated_at: '2026-12-25T10:00:00.123457+00:00' }]) {
    await assert.rejects(leggi(client(data), fonte.id, fonte.updated_at, () => true), /modificato altrove/)
  }
  await assert.rejects(leggi(client(record, { message: 'rete' }), fonte.id, fonte.updated_at, () => true), /Verifica/)
})

test('Il passaggio viene annullato se ci sono modifiche locali prima o durante la verifica', async () => {
  await assert.rejects(leggi({}, fonte.id, fonte.updated_at, () => false), /modifiche/)
  let controlli = 0
  await assert.rejects(leggi(client(record), fonte.id, fonte.updated_at, () => ++controlli === 1), /modifiche/)
})
