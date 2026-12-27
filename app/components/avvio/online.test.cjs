/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const ts = require('typescript')
const api = {}
runInNewContext(ts.transpileModule(readFileSync(join(__dirname, 'online.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: api, DOMException, TextEncoder })
const { campiOnline, leggiOnline } = api
const account = 'impresa-di-prova'
const versione = (data = [], count = data.length) => ({ data, count, error: null })
const campoAssente = nome => ({ error: { code: '42703', message: 'column cantieri.' + nome + ' does not exist' } })

// Il client fittizio espone soltanto le operazioni di lettura autorizzate.
function prova(pagina = () => versione()) {
  const controller = new AbortController()
  const stato = { server: account, locale: account, chiamate: [], tabelle: [], serverChecks: 0, chiuso: false }
  const db = {
    auth: {
      async getUser() {
        stato.serverChecks++
        return { data: { user: { id: stato.server } } }
      },
      async getSession() { return { data: { session: { user: { id: stato.locale } } } } },
      onAuthStateChange(fn) {
        stato.evento = fn
        return { data: { subscription: { unsubscribe() { stato.chiuso = true } } } }
      },
    },
    from(tabella) {
      const q = { tabella }
      return {
        select(colonne, opzioni) {
          assert.equal(opzioni.count, 'exact')
          assert.doesNotMatch(colonne, /\*|user_id|token|password|pin|firma|geolocalizzazione|file_path|_url|xml_testo|pdf_testo|disegni|allegati/)
          q.colonne = colonne.split(',')
          assert(q.colonne.includes('id'))
          assert(q.colonne.every(c => campiOnline[tabella].includes(c)))
          return this
        },
        eq(chiave, valore) { q.filtro = [chiave, valore]; return this },
        order(chiave, ordine) { assert.equal(chiave, 'id'); assert.equal(ordine.ascending, true); return this },
        range(da, a) { q.da = da; q.a = a; return this },
        async abortSignal(signal) {
          assert.equal(signal, controller.signal)
          assert(!signal.aborted)
          const personale = ['agenda_attivita', 'quaderno_progetti', 'note_sopralluogo'].includes(tabella)
          assert.deepEqual(q.filtro, personale ? ['user_id', account] : undefined)
          stato.chiamate.push(q)
          return pagina(q, stato, controller)
        },
      }
    },
  }
  return { stato, controller, leggi: () => leggiOnline(db, account, t => stato.tabelle.push(t), controller.signal) }
}

test('Backup online · 21 registri paginati e filtri personali senza PIN, file o token annidati', async () => {
  const input = {
    cantieri: Array.from({ length: 411 }, (_, i) => ({ id: i + 1, nome: 'Edificio ' + i, user_id: account })),
    operai: [{ id: 'o', nome: 'Mario', pin: 'segreto', accesso_portale: true }],
    sopralluoghi: [{ id: 's', cliente: 'Cliente', firma_cliente: 'segreto', geolocalizzazione: 'segreto' }],
    quaderno_progetti: [{ id: 'q', testo: 'nota', disegni: ['segreto'], checklist: [{ testo: 'voce', allegato: 'segreto' }] }],
    preventivi_cantiere: [{
      id: 'p', file_url: 'segreto', json_voci_ai: [{ quantita: 3, prezzo_unitario: 25, token: 'segreto' }],
      accordo_contrattuale: { autore: account, token: 'segreto', righe: [{ ordine: 1, file_path: 'segreto' }] },
    }],
    agenda_attivita: [{ id: 'a', collegamento: { tipo: 'cantiere', artecnaA3: { squadra: ['o'], token: 'segreto' } } }],
  }
  const { leggi, stato } = prova(({ tabella, da, a }) => {
    const righe = input[tabella] || []
    return versione(righe.slice(da, a + 1), righe.length)
  })
  const testo = JSON.stringify(await leggi())
  assert(!testo.includes(account))
  assert(!testo.includes('segreto'))
  const dati = JSON.parse(testo)
  assert.equal(stato.tabelle.length, 21)
  assert.deepEqual(stato.tabelle, Object.keys(campiOnline))
  assert.deepEqual(Object.keys(dati), stato.tabelle)
  assert.deepEqual(stato.chiamate.slice(0, 3).map(q => q.da), [0, 200, 400])
  assert(!stato.chiamate[0].colonne.includes('indirizzo'))
  assert(campiOnline.cantieri.includes('indirizzo'))
  assert.equal(dati.cantieri.length, 411)
  assert.equal(dati.cantieri.at(-1).nome, 'Edificio 410')
  assert.deepEqual(dati.operai, [{ id: 'o', nome: 'Mario' }])
  assert.deepEqual(dati.preventivi_cantiere[0].json_voci_ai, [{ quantita: 3, prezzo_unitario: 25 }])
  assert.deepEqual(dati.agenda_attivita[0].collegamento.artecnaA3, { squadra: ['o'] })
  assert.equal(stato.serverChecks, 2)
  assert(stato.chiuso)
})

test('Backup online · rimuove soltanto la colonna facoltativa dichiarata assente dal server', async () => {
  const { leggi, stato } = prova(q => q.tabella === 'cantieri' && q.colonne.includes('fase_lavori')
    ? campoAssente('fase_lavori') : versione())
  await leggi()
  const [iniziale, ripetuta] = stato.chiamate
  assert.equal(ripetuta.tabella, iniziale.tabella)
  assert.deepEqual(ripetuta.colonne, iniziale.colonne.filter(k => k !== 'fase_lavori'))
})

test('Backup online · JSON storico, piano e accordi sono filtrati anche quando serializzati', async () => {
  const { leggi } = prova(({ tabella, colonne }) => {
    if (tabella === 'preventivi_cantiere') {
      const assente = ['telefono_ai', 'stato_preventivo'].find(c => colonne.includes(c))
      if (assente) return { error: { code: '42703', message: 'column "preventivi_cantiere"."' + assente + '" does not exist' } }
      return versione([{
        id: 1, json_voci_ai: JSON.stringify({ voci: [{ quantita: 4, autore: 'segreto' }], token: 'segreto' }),
        accordo_contrattuale: JSON.stringify({ importo_concordato: 75, token: 'segreto', righe: { ordine: 1, password: 'segreto' } }),
      }])
    }
    if (tabella === 'agenda_attivita') return versione([{
      id: 2, checklist: JSON.stringify({ testo: 'Piastrella', token: 'segreto' }),
      collegamento: JSON.stringify({ artecnaA3: {
        squadra: [{ id: 'm', pin: 'segreto' }], indisponibile: { motivo: 'Permesso', pin: 'segreto' },
      } }),
    }, { id: 3, collegamento: { artecnaA3: { indisponibile: true } } }])
    return versione()
  })
  const testo = JSON.stringify(await leggi())
  assert(!testo.includes('segreto'))
  const dati = JSON.parse(testo)
  assert.deepEqual(dati.preventivi_cantiere[0].json_voci_ai, [{ quantita: 4 }])
  assert.deepEqual(dati.preventivi_cantiere[0].accordo_contrattuale, { importo_concordato: 75, righe: [{ ordine: 1 }] })
  assert.deepEqual(dati.agenda_attivita[0].checklist, [{ testo: 'Piastrella' }])
  assert.deepEqual(dati.agenda_attivita[0].collegamento.artecnaA3, { squadra: [{ id: 'm' }], indisponibile: { motivo: 'Permesso' } })
  assert.equal(dati.agenda_attivita[1].collegamento.artecnaA3.indisponibile, true)
})

for (const [motivo, pagina] of [
  ['autorizzazione negata', () => ({ error: { code: '42501', message: 'privato' } })],
  ['colonna obbligatoria assente', () => campoAssente('id')],
  ['riga con solo identificativo', () => versione([{ id: 1, created_at: '2026-03-10' }])],
  ['colonna di altra tabella', () => ({ error: { code: '42703', message: 'column operai.nome does not exist' } })],
  ['filtro utente mancante', () => campoAssente('user_id')],
  ['JSON danneggiato', q => q.tabella === 'agenda_attivita' ? versione([{ id: 2, checklist: '{privato' }]) : versione()],
  ['conteggio incerto', () => versione([], null)],
  ['pagina mancante', () => versione([], 1)],
  ['conteggio modificato', q => q.da === 0 ? versione([{ id: 1, nome: 'A' }], 2) : versione([{ id: 2, nome: 'B' }], 3)],
  ['id duplicato tra pagine', q => versione([{ id: q.da === 0 ? 1 : '1', nome: 'A' }], 2)],
  ['id mancante', () => versione([{ nome: 'Prova' }])],
  ['oggetto in campo di testo', () => versione([{ id: 1, nome: { password: 'privato' } }])],
  ['utente diverso durante la richiesta', (_, stato) => { stato.locale = 'altro'; return versione() }],
  ['uscita e rientro durante la richiesta', (_, stato) => {
    stato.evento('SIGNED_OUT', null)
    stato.evento('SIGNED_IN', { user: { id: account } })
    return versione()
  }],
  ['verifica finale fallita', (_, stato) => { stato.server = 'altro'; return versione() }],
  ['annullamento', (_, __, controller) => { controller.abort(); return versione() }],
]) {
  test('Backup online · nessun archivio parziale per ' + motivo, async () => {
    const { leggi, stato } = prova(pagina)
    await assert.rejects(leggi(), e => !e.message.includes('privato') && e.name !== 'AssertionError')
    assert(stato.chiuso)
  })
}

test('Backup online · nessuna query prima di verificare l’identità sul server', async () => {
  const { leggi, stato } = prova()
  stato.server = 'altro'
  await assert.rejects(leggi(), /Sessione/)
  assert.equal(stato.chiamate.length, 0)
  assert(stato.chiuso)
})
