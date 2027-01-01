import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { transformSync } from 'esbuild'

const sorgente = file => readFileSync(new URL('../app/' + file, import.meta.url), 'utf8')
function esegui(ts, ambiente) {
  const modulo = { exports: {} }
  const { code } = transformSync(ts, { loader: 'ts', format: 'cjs' })
  new Function('module', ...Object.keys(ambiente), code)(modulo, ...Object.values(ambiente))
  return modulo.exports
}
const completa = () => new Promise(resolve => setImmediate(resolve))

// Tempo virtuale e dati in memoria. Nessuna connessione a Supabase.
function dispositivo() {
  const window = new EventTarget()
  const document = Object.assign(new EventTarget(), { hidden: false })
  const navigator = { onLine: true }
  const timer = new Map()
  let ora = 0, id = 0
  window.setTimeout = (fn, ms) => { timer.set(++id, { fn, fine: ora + ms }); return id }
  window.clearTimeout = key => timer.delete(key)
  async function passa(ms) {
    const fine = ora + ms
    for (;;) {
      const prossimo = [...timer].sort((a,b) => a[1].fine - b[1].fine)[0]
      if (!prossimo || prossimo[1].fine > fine) break
      timer.delete(prossimo[0])
      ora = prossimo[1].fine
      prossimo[1].fn()
      await completa()
    }
    ora = fine
  }
  function visibile(si) {
    document.hidden = !si
    document.dispatchEvent(new Event('visibilitychange'))
  }
  const evento = nome => window.dispatchEvent(new Event(nome))
  const { osservaRientro } = esegui(sorgente('hooks/rientro.ts'), { window, document })
  return { window, document, navigator, passa, evento, visibile, osservaRientro }
}

test('La lettura esplicita assorbe gli eventi pendenti e conserva il controllo periodico', async () => {
  const { osservaRientro, evento, passa } = dispositivo()
  let letture = 0
  const ciclo = osservaRientro(async () => { letture++ }, { intervallo: 30000, online: false })
  evento('online')
  await passa(1000)
  assert.equal(letture, 0)
  evento('focus')
  await ciclo.forza()
  await passa(29000)
  assert.equal(letture, 1)
  ciclo.annullaAttesa()
  await passa(30000)
  assert.equal(letture, 2)
  ciclo.chiudi()
  evento('focus')
  await passa(60000)
  assert.equal(letture, 2)
})

function agenda() {
  const d = dispositivo()
  const localStorage = {
    getItem(k) { return this[k] ?? null },
    setItem(k, v) { this[k] = v },
    removeItem(k) { delete this[k] },
  }
  let stati, posizione, chiudi
  const react = {
    useRef(valore) { return stati[posizione++] ??= { current: valore } },
    useState(iniziale) {
      const stato = react.useRef(typeof iniziale === 'function' ? iniziale() : iniziale)
      return [stato.current, v => { stato.current = v }]
    },
    useEffect(fn) { chiudi ??= fn() },
    useCallback(fn) { return fn },
  }
  const api = {
    letture: 0,
    Conflict: class extends Error {},
    async fetchItems() { api.letture++; return [{ id: 'server' }] },
    async send(db, user, c) { return c.item },
  }
  const supabase = { auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }) } }
  const moduli = {
    react, '../../lib/supabase': { supabase }, '../../hooks/rientro': d, './sync': api,
    './absence': { duplicateItem: () => false }, './utils': { AGENDA_STORAGE_KEY: 'agenda' },
  }
  const { useAgendaSync: eseguiAgenda } = esegui(sorgente('components/agenda/useAgendaSync.ts'), {
    ...d, localStorage, require: nome => moduli[nome], confirm: () => true,
  })
  function pannello() {
    const valori = []
    chiudi = undefined
    const stato = () => { stati = valori; posizione = 0; return eseguiAgenda('u') }
    stato()
    return { stato, chiudi }
  }
  return { ...d, ...pannello(), pannello, api, localStorage, supabase }
}

test('Agenda · un solo elenco per avvio e per rientro, nessun timer in background', async () => {
  const { api, passa, visibile, evento, chiudi } = agenda()
  evento('focus')
  await passa(100)
  evento('online')
  await passa(200)
  assert.equal(api.letture, 1)
  await passa(29900)
  evento('focus')
  await passa(200)
  assert.equal(api.letture, 2)
  visibile(false)
  evento('focus')
  evento('online')
  await passa(90000)
  assert.equal(api.letture, 2)
  visibile(true)
  evento('focus')
  evento('online')
  await passa(200)
  assert.equal(api.letture, 3)
  await passa(30000)
  assert.equal(api.letture, 4)
  chiudi()
  await passa(30000)
  assert.equal(api.letture, 4)
})

test('Agenda · ritorno online durante una scrittura, niente doppi invii e conflitto archiviabile', async () => {
  const { api, passa, stato, navigator, evento, localStorage, chiudi } = agenda()
  navigator.onLine = false
  await passa(200)
  const item = { id: 'ferie', piano: { indisponibile: true } }
  assert.equal(await stato().commit(item), true)
  const chiave = 'artecna-agenda-a3:pending:u:ferie'
  const copia = localStorage.getItem(chiave)
  assert.ok(copia)
  assert.equal(api.letture, 0)
  let invii = 0, rifiuta
  api.send = () => { invii++; return new Promise((_, no) => { rifiuta = no }) }
  navigator.onLine = true
  evento('online')
  evento('focus')
  await passa(200)
  const manuale = stato().refresh()
  await completa()
  assert.equal(invii, 1)
  rifiuta(new api.Conflict())
  await manuale
  assert.equal(invii, 1)
  assert.equal(api.letture, 1)
  assert.equal(localStorage.getItem(chiave), copia)
  assert.deepEqual(stato().items, [{ id: 'server' }])
  assert.equal(stato().conflicts.length, 1)
  stato().resolve(stato().conflicts[0])
  await completa()
  assert.equal(stato().conflicts.length, 0)
  assert.equal(localStorage.getItem(chiave), null)
  assert.ok(Object.keys(localStorage).some(k => k.startsWith('artecna-agenda-a3:archived:u:ferie:')))
  chiudi()
})

test('Agenda e Attività insieme condividono la stessa operazione pendente e lo stesso rientro', async () => {
  const d = agenda()
  const altra = d.pannello()
  d.navigator.onLine = false
  await d.passa(200)
  assert.equal(await d.stato().commit({ id: 'nuova' }), true)
  let invii = 0, conferma, rispondi
  d.api.send = () => { invii++; return new Promise(ok => { conferma = ok }) }
  d.api.fetchItems = () => { d.api.letture++; return new Promise(ok => { rispondi = ok }) }
  d.navigator.onLine = true
  d.evento('online')
  d.evento('focus')
  await d.passa(200)
  assert.equal(invii, 1)
  conferma({ id: 'nuova' })
  await completa()
  assert.equal(d.api.letture, 1)
  rispondi([{ id: 'nuova' }])
  await completa()
  assert.deepEqual(d.stato().items, [{ id: 'nuova' }])
  assert.deepEqual(altra.stato().items, d.stato().items)
  assert.equal(d.localStorage.getItem('artecna-agenda-a3:pending:u:nuova'), null)
  altra.chiudi()
  d.chiudi()
})

test('Agenda · sospensione mentre si attende la sessione e smontaggio durante la lettura', async () => {
  const d = agenda()
  let sessione, rispondi
  d.supabase.auth.getSession = () => new Promise(ok => { sessione = ok })
  await d.passa(200)
  d.visibile(false)
  sessione({ data: { session: { user: { id: 'u' } } } })
  await completa()
  assert.equal(d.api.letture, 0)
  d.visibile(true)
  d.api.fetchItems = () => { d.api.letture++; return new Promise(ok => { rispondi = ok }) }
  await d.passa(200)
  sessione({ data: { session: { user: { id: 'u' } } } })
  await completa()
  assert.equal(d.api.letture, 1)
  d.chiudi()
  rispondi([{ id: 'non-applicare' }])
  await completa()
  assert.equal(d.localStorage.getItem('artecna-agenda-a3:cache:u'), null)
})

test('Rapportini · avvio già coperto, rientro unico, prevalgono le riletture dopo salvataggio', async () => {
  const pagina = sorgente('page.tsx')
  const effetti = pagina.slice(pagina.indexOf('const sequenzaRapportini ='), pagina.indexOf('}, [fontiLette.rapportini])') + '}, [fontiLette.rapportini])'.length)
  const lettura = pagina.slice(pagina.indexOf('const caricaRapportini = async'), pagina.indexOf('const caricaOperai = async'))
  const d = dispositivo()
  const richieste = [], applicati = [], avvia = [], fontiLette = {}
  const supabase = { from(tabella) {
    assert.equal(tabella, 'rapportini')
    return { select: () => ({ order: () => new Promise(resolve => richieste.push(resolve)) }) }
  } }
  const { caricaRapportini } = esegui(effetti + '\n' + lettura + '\nexport { caricaRapportini }', {
    ...d, supabase, fontiLette, useRef: current => ({ current }), useEffect: fn => avvia.push(fn),
    setRapportini: lista => applicati.push(lista), setUltimoRapportino() {}, setFontiCosti() {},
  })
  const chiudi = avvia[0]()
  avvia[1]()
  d.evento('focus')
  await d.passa(500)
  assert.equal(richieste.length, 0)
  fontiLette.rapportini = true
  const fermaFocus = avvia[1]()
  d.visibile(false)
  d.evento('focus')
  await d.passa(500)
  assert.equal(richieste.length, 0)
  d.visibile(true)
  d.evento('online')
  d.evento('focus')
  await d.passa(500)
  assert.equal(richieste.length, 1)
  d.evento('focus')
  const salvataggio = caricaRapportini()
  richieste[1]({ data: [{ id: 'nuovo' }] })
  await salvataggio
  richieste[0]({ data: [{ id: 'vecchio' }] })
  await completa()
  await d.passa(500)
  assert.equal(richieste.length, 2)
  assert.deepEqual(applicati, [[{ id: 'nuovo' }]])
  chiudi()
  fermaFocus()
})
