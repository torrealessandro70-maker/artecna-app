/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const { webcrypto } = require('node:crypto')
const ts = require('typescript')
const codice = ts.transpileModule(readFileSync(join(__dirname, 'archivio.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

function carica(crypto = webcrypto) {
  const api = {}
  runInNewContext(codice, { exports: api, crypto, btoa, atob, TextEncoder, TextDecoder, JSON })
  return api
}
const { cifra, decifra, MAX_FILE } = carica()
const password = '  prova locale  '
const dati = { nome: 'Impresa di prova', note: 'aç√👷'.repeat(7000), importi: [0, 0.1, null] }

test('Backup · cifratura e ripristino Unicode su più blocchi con sale e IV nuovi', async () => {
  const primo = await cifra(dati, password)
  const secondo = await cifra(dati, password)
  const byte = file => Buffer.from(JSON.parse(file).dati, 'base64')
  assert.notDeepEqual(byte(primo).subarray(0, 16), byte(secondo).subarray(0, 16))
  assert.notDeepEqual(byte(primo).subarray(16, 28), byte(secondo).subarray(16, 28))
  assert.equal(primo.includes(dati.nome), false)
  assert.equal(primo.includes(password), false)
  assert.deepEqual(await decifra(primo, password), dati)
  assert.deepEqual(await decifra(secondo, password), dati)
  await assert.rejects(decifra(primo, password.trim()), /Password di backup errata/)
})

test('Backup · una modifica al file impedisce il ripristino', async () => {
  const file = JSON.parse(await cifra({ azienda: 'A' }, password))
  const bytes = Buffer.from(file.dati, 'base64')
  bytes[bytes.length - 1] ^= 1
  await assert.rejects(decifra(JSON.stringify({ ...file, dati: bytes.toString('base64') }), password), /file danneggiato/)
})

test('Backup · formato, dimensioni e parametri inattesi sono respinti prima della derivazione', async () => {
  const valido = await cifra({ prova: true }, '123456789012')
  const api = carica({ subtle: {} })
  for (const testo of [
    '{}', 'ARTECNA-MODELLO-3', valido.slice(0, -4),
    valido.replace('600000', '9999999999'), valido.replace('BACKUP-1', 'BACKUP-9'),
    valido.replace('"dati":"', '"dati":"%%%%'), 'x'.repeat(MAX_FILE + 1),
  ]) await assert.rejects(api.decifra(testo, password), /backup valido/)
  for (const chiave of ['12345678901', '💡'.repeat(11), 'a'.repeat(1025)]) {
    await assert.rejects(api.cifra({}, chiave), /12 a 1024/)
    await assert.rejects(api.decifra(valido, chiave), /12 a 1024/)
  }
})

test('Archivio locale · nessuna scrittura simulata se IndexedDB non è disponibile', async () => {
  const api = carica()
  await assert.rejects(api.elenco(), /Archivio locale non disponibile/)
  await assert.rejects(api.aggiungi('Esempio', '{}'), /backup valido/)
  await assert.rejects(api.aggiungi('   ', await cifra({}, password)), /nome per l’archivio/)
})
