/* eslint-disable @typescript-eslint/no-require-imports -- Test isolati con node:test. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const { randomBytes } = require('node:crypto')
const ts = require('typescript')
const push = require('web-push')

const codice = ts.transpileModule(readFileSync(join(__dirname, 'trasporto.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText
const avviso = { id: 'nuova-prova', categoria: 'rapportini', numero: 3 }
const servizi = [
  'https://fcm.googleapis.com/fcm/send/abc:123456',
  'https://web.push.apple.com/ABC_123-456',
  'https://wns2-db5p.notify.windows.com/w/?token=abc%2F123%3D',
  'https://updates.push.services.mozilla.com/wpush/v2/ABC123',
]
function avvia() {
  const chiavi = push.generateVAPIDKeys()
  const env = { ARTECNA_PUSH_PUBLIC_KEY: chiavi.publicKey, ARTECNA_PUSH_PRIVATE_KEY: chiavi.privateKey }
  const iscrizione = {
    endpoint: servizi[0], expirationTime: null,
    keys: { auth: randomBytes(16).toString('base64url'), p256dh: push.generateVAPIDKeys().publicKey },
  }
  const richieste = [], api = {}
  let risposta = new Response(null, { status: 201 })
  let corpo
  const libreria = {
    generateRequestDetails(s, payload, options) {
      corpo = JSON.parse(payload)
      return push.generateRequestDetails(s, payload, options)
    }
  }
  const fetch = async (url, init) => {
    richieste.push({ url, init, corpo })
    if (!risposta) throw new Error('dettagli privati del provider')
    return risposta
  }
  runInNewContext(codice, {
    exports: api, require: x => x === 'server-only' ? {} : x === 'web-push' ? libreria : require(x),
    fetch, process: { env }, AbortSignal, URL, Buffer, Uint8Array
  })
  return { api, richieste, iscrizione, env, rispondi: r => { risposta = r } }
}

test('Push · pubblica la chiave VAPID solo se la coppia è configurata e coerente', async () => {
  const { api, richieste, iscrizione, env } = avvia()
  assert.equal(api.chiavePubblica(), env.ARTECNA_PUSH_PUBLIC_KEY)
  for (const valore of ['', 'errata', Buffer.alloc(32).toString('base64url'), push.generateVAPIDKeys().privateKey]) {
    env.ARTECNA_PUSH_PRIVATE_KEY = valore
    assert.equal(api.chiavePubblica(), '')
    assert.equal(await api.inviaPush(iscrizione, avviso), 'riprova')
  }
  assert.equal(richieste.length, 0)
})

test('Push · rifiuta endpoint estranei, alterati o con credenziali prima di inviare', async () => {
  const { api, richieste, iscrizione } = avvia()
  for (const endpoint of [null, 123, '', 'https://example.invalid/', 'http://fcm.googleapis.com/fcm/send/ABC',
    'https://fcm.googleapis.com:444/fcm/send/ABC', 'https://utente@web.push.apple.com/ABC',
    'https://fcm.googleapis.com.example.invalid/fcm/send/ABC', 'https://fcm.googleapis.com/altro',
    'https://example.invalid/notify.windows.com/w/?token=abc', 'https://notpush.apple.com/ABC',
    'https://updates.push.services.mozilla.com/wpush/v2/abc#frammento', servizi[0] + 'a'.repeat(4096)]) {
    const s = { ...iscrizione, endpoint }
    assert.equal(api.validaIscrizione(s), false)
    assert.equal(await api.inviaPush(s, avviso), 'scaduta')
  }
  assert.equal(richieste.length, 0)
})

test('Push · controlla formato, dimensioni e chiavi del browser', () => {
  const { api, iscrizione } = avvia()
  const { keys } = iscrizione
  for (const strano of [undefined, null, {}, [], { ...keys, auth: keys.auth + '=' },
    { ...keys, p256dh: 'AB' }, { ...keys, p256dh: Buffer.alloc(65, 4).toString('base64url') }]) {
    assert.equal(api.validaIscrizione({ ...iscrizione, keys: strano }), false)
  }
  assert.equal(api.validaIscrizione(null), false)
})

test('Push · cifra un avviso minimo con Web Push reale e simula la rete dei quattro provider', async () => {
  const { api, iscrizione, richieste, env } = avvia()
  for (const endpoint of servizi) {
    const s = { ...iscrizione, endpoint }
    assert(api.validaIscrizione(s))
    assert.equal(await api.inviaPush(s, { ...avviso, note: 'riservate' }), 'ok')
    const { url, init, corpo } = richieste.at(-1)
    assert.equal(url, endpoint)
    assert.deepEqual(corpo, avviso)
    assert.equal(init.redirect, 'error')
    assert.equal(init.method, 'POST')
    assert.equal(init.cache, 'no-store')
    assert(init.signal instanceof AbortSignal)
    assert.equal(init.headers['Content-Encoding'], 'aes128gcm')
    assert.equal(init.headers['X-WNS-Type'], endpoint === servizi[2] ? 'wns/raw' : undefined)
    assert.match(init.headers.Authorization, /^vapid t=/)
    assert(init.headers.Authorization.endsWith(env.ARTECNA_PUSH_PUBLIC_KEY))
    assert(!JSON.stringify(init.headers).includes(env.ARTECNA_PUSH_PRIVATE_KEY))
    assert(!Buffer.from(init.body).includes(avviso.id))
    assert(init.headers.TTL > 0)
  }
  assert.equal(richieste.length, servizi.length)
})

test('Push · revoca soltanto iscrizioni scadute e gestisce gli errori senza inoltri o dettagli privati', async () => {
  const { api, rispondi, richieste, iscrizione } = avvia()
  for (const status of [200, 201, 202, 302, 400, 401, 403, 404, 410, 429, 503]) {
    rispondi(new Response(null, { status }))
    const esito = status < 300 ? 'ok' : status === 404 || status === 410 ? 'scaduta' : 'riprova'
    assert.equal(await api.inviaPush(iscrizione, avviso), esito)
  }
  rispondi(new Response(null, { headers: { 'X-WNS-NotificationStatus': 'dropped' } }))
  assert.equal(await api.inviaPush({ ...iscrizione, endpoint: servizi[2] }, avviso), 'riprova')
  rispondi(null)
  assert.equal(await api.inviaPush(iscrizione, avviso), 'riprova')
  assert.equal(richieste.length, 13)
})

test('Promemoria accodati · un solo topic generico per iscrizione, prove separate', async () => {
  const { api, iscrizione, richieste } = avvia()
  for (const categoria of ['interventi', 'manutenzioni', 'riepilogo', 'prova', 'agenda']) {
    assert.equal(await api.inviaPush(iscrizione, { ...avviso, categoria }), 'ok')
    const { init, corpo } = richieste.at(-1)
    assert.equal(init.headers.Topic, ['prova', 'agenda'].includes(categoria) ? undefined : 'artecna-avvisi')
    assert.deepEqual(corpo, { ...avviso, categoria })
  }
})
