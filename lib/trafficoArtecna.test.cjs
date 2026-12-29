/* eslint-disable @typescript-eslint/no-require-imports -- Verifica del client senza richieste reali. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const { randomUUID } = require('node:crypto')
const ts = require('typescript')
const sorgente = ts.transpileModule(readFileSync(join(__dirname,'trafficoArtecna.ts'),'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const archivio = 'https://progetto.invalid/rest/v1/note?testo=riservato'
const app = 'https://app.invalid'
const chiave = 'chiave-di-prova-non-autenticata'
const a = { headers: { authorization: 'Bearer sessione-prova-del-primo-utente', apikey: chiave } }
const b = { headers: { Authorization: 'Bearer sessione-prova-del-secondo-utente', apikey: chiave } }
const conPeso = n => new Response('test', { headers: { 'Content-Length': String(n) } })
const dopo = () => new Promise(resolve => setImmediate(resolve))

function ambiente(...stati) {
  const api = {}, invii = [], timer = new Map(), eventi = new Map()
  const crypto = { randomUUID }
  const addEventListener = (evento, cb) => {
    assert(!eventi.has(evento))
    eventi.set(evento, cb)
  }
  const document = { hidden: false, addEventListener }
  const window = {
    location: { origin: app }, crypto, addEventListener,
    setTimeout(cb, ms) { timer.set(cb, ms); return cb },
    clearTimeout(cb) { timer.delete(cb) },
  }
  const fetch = async (url, init) => {
    invii.push({ url: String(url), init, dati: JSON.parse(init.body) })
    const status = stati.shift() ?? 200
    if (!status) throw Error('connessione interrotta')
    return new Response(null, {status})
  }
  let ora = 0
  const avanza = async ms => {
    ora += ms
    for (const [cb, durata] of [...timer]) {
      if (durata > ms) continue
      timer.delete(cb)
      cb()
    }
    await dopo()
  }
  runInNewContext(sorgente, { exports: api, Date: {now:()=>ora}, window, document, fetch, Request, Headers, AbortSignal, URL, crypto })
  return { misura: api.misuraApertura, osserva: api.osservaRisposta, invii, avanza, timer, eventi, document }
}

test('Traffico · raggruppa per sessione e conserva le risposte originali', async () => {
  const { osserva, invii, avanza, timer } = ambiente()
  const r = conPeso(120)
  r.clone = () => { throw Error('Il peso è già noto') }
  osserva(archivio, a, r)
  osserva(new Request(archivio, a), undefined, conPeso(99))
  osserva(new Request(archivio, a), b, conPeso(42))
  assert.equal(await r.text(), 'test')
  assert.equal(timer.size, 1)
  assert.equal(invii.length, 0)
  await avanza(30000)
  assert.deepEqual(invii.map(x => x.dati.byte), [219, 42])
  assert.deepEqual(invii.map(x => x.init.headers.authorization), [a.headers.authorization, b.headers.Authorization])
  for (const {url, init, dati} of invii) {
    assert.equal(url, app + '/api/licenze')
    assert.equal(init.redirect, 'error')
    assert.equal(init.mode, 'same-origin')
    assert.equal(init.credentials, 'same-origin')
    assert.equal(init.referrerPolicy, 'no-referrer')
    assert.equal(init.keepalive, true)
    assert.equal(init.method, 'POST')
    assert.match(dati.id, /^[a-f0-9-]{36}$/)
    assert.deepEqual(dati, {azione: 'traffico', byte: dati.byte, id: dati.id})
  }
})

test('Traffico · flusso senza Content-Length, UTF-8 e cambio scheda', async () => {
  const { osserva, invii, avanza, document, eventi } = ambiente()
  const testo = 'È una variante 🏠'
  const risposta = new Response(testo)
  osserva(archivio, a, risposta)
  assert.equal(risposta.bodyUsed, false)
  assert.equal(await risposta.text(), testo)
  await dopo()
  eventi.get('visibilitychange')()
  assert.equal(invii.length, 0)
  document.hidden = true
  eventi.get('visibilitychange')()
  assert.equal(invii[0].dati.byte, Buffer.byteLength(testo))
  eventi.get('pagehide')()
  await avanza(30000)
  assert.equal(invii.length, 1)
})

test('Traffico · suddivide lotti grandi senza perdere byte né riutilizzare ID', () => {
  const { osserva, invii, eventi } = ambiente()
  const massimo = 1024 ** 3
  osserva(archivio, a, conPeso(massimo - 1))
  osserva(archivio, a, conPeso(501))
  eventi.get('pagehide')()
  assert.deepEqual(invii.map(x => x.dati.byte), [massimo, 500])
  assert.notEqual(invii[0].dati.id, invii[1].dati.id)
})

test('Traffico · intestazioni anomale e interruzioni contano solo i blocchi ricevuti', async () => {
  const { osserva, invii, avanza } = ambiente()
  const r = conPeso(Number.MAX_SAFE_INTEGER)
  osserva(archivio, a, r)
  assert.equal(await r.text(), 'test')
  let controllo
  const flusso = new ReadableStream({
    start(controller) {
      controllo = controller
      controller.enqueue(new Uint8Array(30))
    },
  })
  const parziale = new Response(flusso)
  osserva(archivio, a, parziale)
  const lettore = parziale.body.getReader()
  assert.equal((await lettore.read()).value.byteLength, 30)
  await dopo()
  controllo.error(Error('interruzione simulata'))
  await assert.rejects(lettore.read(), /interruzione simulata/)
  await dopo()
  await avanza(30000)
  assert.deepEqual(invii.map(x => x.dati.byte), [34])
})

test('Traffico · nessun invio per richieste anonime, HEAD, sessione scaduta o risposte senza corpo', async () => {
  const { osserva, timer, invii, eventi } = ambiente()
  osserva(archivio, undefined, conPeso(50))
  osserva(archivio, {headers: {apikey:chiave, Authorization: 'Bearer ' + chiave}}, conPeso(50))
  osserva(archivio, {headers:{Authorization:a.headers.authorization}}, conPeso(50))
  osserva(archivio, a, new Response('sessione scaduta', {status:401}))
  osserva(archivio, a, new Response(null, {status:204}))
  osserva(archivio, {...a, method:'HEAD'}, conPeso(123))
  osserva(archivio, a, conPeso(0))
  const letta = new Response('da ignorare')
  await letta.text()
  osserva(archivio, a, letta)
  const scartata = new Response('flusso non disponibile')
  scartata.clone = () => { throw Error('non leggibile') }
  osserva(archivio, a, scartata)
  await dopo()
  assert.equal(await scartata.text(), 'flusso non disponibile')
  assert.equal(timer.size + invii.length + eventi.size, 0)
})

test('Traffico · ritenta una volta con UUID invariato solo per guasti transitori', async () => {
  for (const stato of [0, 503, 408, 401, 403, 400, 429, 200]) {
    const { osserva, avanza, invii, timer } = ambiente(stato, 503)
    osserva(archivio, a, conPeso(450))
    await avanza(30000)
    await avanza(3000)
    assert.equal(invii.length, [0, 503, 408].includes(stato) ? 2 : 1)
    assert.equal(invii.at(-1).init.body, invii[0].init.body)
    assert.equal(timer.size, 0)
  }
})

test('Traffico · nessun lavoro durante il rendering server', () => {
  const api = {}
  runInNewContext(sorgente, {exports:api})
  api.osservaRisposta(archivio, a, conPeso(120))
})

test('Apertura · primi 30 secondi della singola scheda anche con invii intermedi', async () => {
  const { osserva, misura, avanza, invii, eventi } = ambiente()
  await avanza(40_000)
  assert.equal(misura(), null)
  osserva(archivio, a, conPeso(125))
  eventi.get('pagehide')()
  await avanza(29_999)
  osserva(archivio, a, conPeso(200))
  assert.deepEqual({...misura()}, {byte:325, conclusa:false})
  await avanza(1)
  osserva(archivio, a, conPeso(500))
  await avanza(30_000)
  assert.deepEqual({...misura()}, {byte:325, conclusa:true})
  assert.deepEqual(invii.map(x => x.dati.byte), [125,700])
  assert.equal(ambiente().misura(), null)
})
