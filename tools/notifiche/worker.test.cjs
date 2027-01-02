/* eslint-disable @typescript-eslint/no-require-imports -- Test isolati con node:test. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const { MessageChannel } = require('node:worker_threads')

const codice = readFileSync(join(__dirname, '../../public/artecna-push.js'), 'utf8')
const origine = 'https://app.example'
const avviso = { id: '36a1034d-538b-4aeb-93db-51d04fdd0648', categoria: 'consegne', numero: 7 }
const ingresso = '/?avvio=online&avvisi=1'

function avvia(...finestre) {
  const eventi = {}, badge = [], avvisi = [], aperte = []
  const self = {
    location: new URL(origine),
    addEventListener(tipo, fn) { eventi[tipo] = fn },
    navigator: { async setAppBadge(n) { badge.push(n) } },
    registration: { async showNotification(titolo, opzioni) { avvisi.push({ titolo, ...opzioni }) } },
    clients: {
      async matchAll() { return finestre },
      async openWindow(url) { aperte.push(url) },
    },
  }
  runInNewContext(codice, { self, URL, MessageChannel, setTimeout, clearTimeout })
  async function emetti(tipo, dati) {
    let attesa
    eventi[tipo]({ ...dati, waitUntil(p) { attesa = p } })
    assert.ok(attesa)
    await attesa
  }
  return {
    eventi, avvisi, badge, aperte, self,
    push: (dati = avviso) => emetti('push', { data: { json: () => JSON.parse(JSON.stringify(dati)) } }),
    illeggibile: () => emetti('push', { data: { json() { throw new Error() } } }),
    async clic() {
      let chiusa = false
      await emetti('notificationclick', { notification: { data: { url: 'https://esterno.example' }, close() { chiusa = true } } })
      assert.equal(chiusa, true)
    },
  }
}

function finestra(url, risposta) {
  return {
    url: new URL(url, origine).href, messaggi: [], focusRicevuto: false,
    postMessage(messaggio, porte) {
      this.messaggi.push(structuredClone(messaggio))
      if (porte && risposta !== undefined) porte[0].postMessage(risposta)
    },
    async focus() { this.focusRicevuto = true },
  }
}

test('Push ad app chiusa · badge e avviso generico con tag stabile per tutti i canali', async () => {
  const w = avvia()
  assert.equal(w.eventi.fetch, undefined)
  let numero = 0
  for (const categoria of ['licenze', 'foto', 'consegne', 'agenda', 'sopralluoghi', 'scadenziario',
    'pagamenti_fornitori', 'fatture_da_emettere', 'rapportini', 'interventi', 'manutenzioni', 'riepilogo']) {
    await w.push({ ...avviso, categoria, numero: ++numero, body: 'privato', url: 'https://esterno.example' })
    assert.equal(w.badge.at(-1), numero)
    assert.deepEqual(w.avvisi.at(-1), {
      titolo: 'ARTECNA OS', body: 'Apri ARTECNA per leggere gli avvisi.', tag: 'artecna-avvisi',
      icon: '/branding/artecna-192.png', lang: 'it',
      ...(['interventi','manutenzioni','riepilogo'].includes(categoria) ? { renotify: true } : {}),
    })
  }
  assert.equal(w.avvisi.length, numero)
  assert.equal(w.aperte.length, 0)
})

test('Push · prova e dati non validi non cambiano il numero da leggere', async () => {
  const w = avvia()
  await w.push()
  await w.push({ ...avviso, categoria: 'prova', numero: 0 })
  assert.match(w.avvisi.at(-1).body, /di prova/)
  assert.equal(w.avvisi.at(-1).tag, 'artecna-prova')
  await w.illeggibile()
  await w.push(null)
  await w.push({ ...avviso, categoria: 'sconosciuta' })
  for (const numero of [-1, 0.5, '2']) await w.push({ ...avviso, numero })
  assert.deepEqual(w.badge, [7])
  assert.equal(w.avvisi.length, 8)
})

test('Push · resta visibile quando manca il badge o il sistema lo rifiuta', async () => {
  const w = avvia()
  w.self.navigator = {}
  await w.push()
  w.self.navigator.setAppBadge = async () => { throw new Error() }
  await w.push()
  assert.equal(w.avvisi.length, 2)
})

test('Push e clic · solo finestre dell’app, senza ricaricare il lavoro aperto', async () => {
  const online = finestra('/?avvio=app', true), locale = finestra('/', false)
  const altre = [finestra('/rapportino', true), finestra('/quaderno-3d', true), finestra('https://esterno.example', true)]
  const w = avvia(...altre, locale, online)
  await w.push()
  await w.clic()
  assert.deepEqual(online.messaggi, [{ tipo: 'aggiorna-avvisi' }, { tipo: 'apri-avvisi' }])
  assert.equal(online.focusRicevuto, true)
  assert.equal(locale.focusRicevuto, false)
  for (const altra of altre) assert.deepEqual(altra.messaggi, [])
  assert.deepEqual(w.aperte, [])
})

test('Clic · apre solo la dashboard prevista se manca una finestra online o il focus fallisce', async () => {
  const chiusa = finestra('/', true)
  chiusa.focus = async () => { throw new Error() }
  for (const w of [avvia(), avvia(finestra('/?avvio=scelta')), avvia(chiusa)]) {
    await w.clic()
    assert.deepEqual(w.aperte, [ingresso])
  }
})
