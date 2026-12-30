/* eslint-disable @typescript-eslint/no-require-imports -- Prove dei moduli client e server con rete simulata. */
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const ts = require('typescript')

function importa(file, dipendenze, ambiente) {
  const sorgente = readFileSync(join(__dirname, file), 'utf8')
  const js = ts.transpileModule(sorgente, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
  } })
  const api = {}
  runInNewContext(js.outputText, {
    exports: api, require: id => dipendenze[id] ?? require(id), Headers, AbortSignal, File, ...ambiente,
  })
  return api
}

const account = '00000000-0000-4000-8000-000000000022'
const token = 'sessione-autenticata-di-prova'
const server = 'chiave-server-di-prova'
function banco() {
  const richieste = [], eventi = [], coda = [], avvisi = []
  const env = { SUPABASE_SERVICE_ROLE_KEY: server, VERCEL_ENV: 'production' }
  const opzioni = { account, persa: false }
  const rete = async (url, init) => {
    richieste.push([url, init])
    if (url.endsWith('/auth/v1/user')) return Response.json({ id: opzioni.account })
    eventi.push(JSON.parse(init.body).p)
    if (opzioni.persa) { opzioni.persa = false; throw Error('Risposta persa') }
    return Response.json({ ok: true })
  }
  const { misuraAI } = importa('misuraAI.server.ts', {
    'server-only': {}, 'next/server': { after: operazione => coda.push(operazione) },
  }, { process: { env }, fetch: rete, console: { warn: avviso => avvisi.push(avviso) } })
  return { misuraAI, eventi, env, opzioni, richieste, avvisi, completa: async () => {
    for (const operazione of coda.splice(0)) await operazione()
  } }
}

const ingresso = () => new Request('https://esempio.invalid/api/analizza-nota-ai', {
  method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify({ utente: 'falso' }),
})
const esempio = {
  model: 'gpt-4.1-mini-2025-04-14', usage: { input_tokens: 910, input_tokens_details: { cached_tokens: 85 }, output_tokens: 108 },
  output: [{ type: 'web_search_call', action: { query: 'riservato' } }, { type: 'message', content: 'riservato' }],
  output_text: 'riservato', user: 'falso', id: 'id-fornito-dal-provider',
}

test('AI · un’identità verificata per richiesta, una misura per risposta, nessun contenuto nel registro', async () => {
  const b = banco(), conta = b.misuraAI(ingresso())
  conta(esempio)
  conta({ model: 'gpt-6.1-sol', usage: { prompt_tokens: 400, prompt_tokens_details: { cached_tokens: 25 }, completion_tokens: 80 } })
  assert.equal(b.eventi.length, 0)
  await b.completa()
  assert.equal(b.richieste.length, 3)
  assert.equal(b.richieste[0][1].headers.Authorization, 'Bearer ' + token)
  assert.equal(b.richieste[0][1].body, undefined)
  for (const [url, init] of b.richieste.slice(1)) {
    assert.ok(url.endsWith('/rest/v1/rpc/artecna_redditivita_v1'))
    assert.equal(init.headers.Authorization, 'Bearer ' + server)
    assert.equal(init.redirect, 'error')
    assert.doesNotMatch(init.body, /riservato|falso|provider|sessione-autenticata/)
  }
  const [a, c] = b.eventi
  assert.match(a.id, /^[a-f0-9-]{36}$/)
  assert.notEqual(a.id, c.id)
  assert.deepEqual(a, { id: a.id, azione: 'registraAi', utente: account, modello: 'gpt-4.1-mini',
    ingresso: 910, cache: 85, uscita: 108, web: 1, secondi: 0, incompleta: false })
  assert.deepEqual(c, { id: c.id, azione: 'registraAi', utente: account, modello: 'gpt-6.1-sol',
    ingresso: 400, cache: 25, uscita: 80, web: 0, secondi: 0, incompleta: false })
})

test('AI · modello arbitrario e account non verificato restano separati, contatori anomali segnalati', async () => {
  const b = banco()
  b.opzioni.account = undefined
  b.misuraAI(ingresso())({ model: 'contenuto-estraneo', usage: { input_tokens: 15, output_tokens: -1, input_tokens_details: { cached_tokens: 999 } } })
  b.misuraAI(new Request('https://esempio.invalid'))({ model: 'gpt-4.1-mini' })
  b.misuraAI(null)({ text: 'registrazione' }, true)
  await b.completa()
  assert.equal(b.eventi.length, 3)
  assert.ok(b.eventi.every(e => e.utente === null && e.incompleta))
  assert.equal(b.eventi[0].modello, 'altro')
  assert.equal(b.eventi[0].cache, 0)
  assert.equal(b.eventi[0].uscita, 0)
  assert.equal(b.eventi[2].secondi, 0)
})

test('AI · la risposta persa ripete una sola misura con lo stesso identificativo', async () => {
  const b = banco()
  b.opzioni.persa = true
  b.misuraAI(account)(esempio)
  await b.completa()
  assert.equal(b.richieste.length, 2)
  assert.deepEqual(b.eventi[0], b.eventi[1])
  assert.equal(b.eventi[0].utente, account)
})

test('AI · laboratorio, anteprime e servizio assente non contattano la produzione', async () => {
  const b = banco()
  const conta = b.misuraAI(ingresso())
  b.env.VERCEL_ENV = 'preview'
  conta(esempio)
  b.env.VERCEL_ENV = 'production'
  b.env.NEXT_PUBLIC_ARTECNA_LAB_MODE = 'true'
  conta(esempio)
  delete b.env.NEXT_PUBLIC_ARTECNA_LAB_MODE
  delete b.env.SUPABASE_SERVICE_ROLE_KEY
  b.misuraAI(ingresso())(esempio)
  await b.completa()
  assert.equal(b.richieste.length, 0)
})

test('AI · misure reali del flusso note, comprese due trascrizioni e una risposta non interpretata', async () => {
  const b = banco()
  const { analizzaNotaOsservatore } = importa('../app/engines/osservatore/analizza.ts', {})
  let numero = 0
  const ai = {
    audio: { transcriptions: { create: async () => ++numero === 1
      ? { duration: 21.12345, text: 'testo riservato' }
      : { usage: { type: 'duration', seconds: 16 }, text: 'audio' } } },
    responses: { create: async () => esempio },
  }
  await assert.rejects(analizzaNotaOsservatore({ audio: [{}, {}] }, ai, async () => new Response('audio'), b.misuraAI(account)))
  await b.completa()
  assert.deepEqual(b.eventi.map(e => [e.modello, e.secondi]), [['whisper-1', 21.123], ['whisper-1', 16], ['gpt-4.1-mini', 0]])
  assert.equal(new Set(b.eventi.map(e => e.id)).size, 3)
})

test('AI · il client invia il token solo ai percorsi locali previsti e senza redirect', async () => {
  const rete = []
  const auth = { getSession: async () => ({ data: { session: { access_token: token } } }) }
  const { richiestaAI } = importa('richiestaAI.ts', { './supabaseClient': { supabase: { auth } } }, {
    fetch: async (url, init) => rete.push([url, init]),
  })
  for (const url of ['https://esempio.invalid/', '//esempio.invalid', '/api/licenze']) {
    await assert.rejects(richiestaAI(url, {}))
  }
  await richiestaAI('/api/genera-preventivo-ai', { method: 'POST', headers: { 'Content-Type': 'application/json' } })
  auth.getSession = async () => { throw Error('assente') }
  await richiestaAI('/api/analizza-rapportino', { headers: { Authorization: 'Bearer falso' } })
  assert.equal(rete.length, 2)
  assert.equal(rete[0][1].mode, 'same-origin')
  assert.equal(rete[0][1].redirect, 'error')
  assert.equal(rete[0][1].headers.get('Content-Type'), 'application/json')
  assert.equal(rete[0][1].headers.get('Authorization'), 'Bearer ' + token)
  assert.equal(rete[1][1].headers.has('Authorization'), false)
})
