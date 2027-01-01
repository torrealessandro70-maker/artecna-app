import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { buildSync } from 'esbuild'

const bundle = buildSync({ entryPoints: [fileURLToPath(new URL('./storicoAssegnazioniFattura.ts', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'esm' })
const { leggiStoricoCompleto, coperturaStorico } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const fattura = id(1), autorizzato = id(2)
const riga = n => ({ fattura_riga_id: id(n), quantita_originale: '1', quantita_assegnata: '1',
  quantita_residua: '0', gia_presente_nella_raccolta: false, stato: 'assegnata' })
const economia = n => ({ id: id(n + 100), destinazione: 'economia', quantita: '1', unita_misura: 'cad',
  cantiere_id: id(3), cantiere: 'Cantiere di prova', raccolta_id: id(4), raccolta: 'Raccolta di prova',
  prezzo_unitario: '1', totale: '1', data: '2027-01-01T10:00:00Z' })
const base = (...righe) => ({
  storico: Object.fromEntries(righe.map(r => [r.fattura_riga_id, { assegnazioni: [], ...r }])),
  disponibilita: Object.fromEntries(righe.map(r => [r.fattura_riga_id, r])),
})
const intera = n => ({ ...riga(n), quantita_assegnata_economia: '1', quantita_assegnata_cantiere: '0', quantita_assegnata_impresa: '0' })
const impresa = { ...economia(30), destinazione: 'impresa', categoria: 'magazzino', cantiere_id: null, cantiere: null,
  raccolta_id: null, raccolta: null, quantita: '0.1', totale: '0.10' }
const mista = { ...riga(10), quantita_assegnata_economia: '0.700001', quantita_assegnata_cantiere: '0.199999',
  quantita_assegnata_impresa: '0.1', assegnazioni: [impresa] }
const voceCantiere = { ...economia(40), destinazione: 'cantiere', cantiere_id: id(5), cantiere: 'Altro cantiere',
  raccolta_id: null, raccolta: null, quantita: '0.199999', totale: '0.20' }
const voceEconomia = { ...economia(50), quantita: '0.700001', totale: '0.70' }

function simula(dati) {
  const chiamate = []
  const client = createClient('https://test.invalid', 'test', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, init) => {
      chiamate.push({ rpc: new URL(url).pathname.split('/').pop(), argomenti: JSON.parse(init.body) })
      return Response.json(dati)
    } },
  })
  return { client, chiamate }
}

test('una sola lettura per le 12 righe in Economia, senza dedurre il cantiere da quello autorizzante', async () => {
  const righe = Array.from({ length: 12 }, (_, i) => i + 10)
  const { client, chiamate } = simula(righe.map(n => ({ ...riga(n), assegnazioni: [economia(n)] })))
  const dati = base(...righe.map(intera))
  const storico = await leggiStoricoCompleto(client, fattura, autorizzato, dati, new AbortController().signal)
  assert.deepEqual(chiamate, [{ rpc: 'leggi_assegnazioni_materiali_fattura', argomenti: { p_fattura_id: fattura, p_cantiere_id: autorizzato } }])
  for (const n of righe) {
    const r = storico[id(n)]
    assert.equal(coperturaStorico(dati.disponibilita[id(n)], r.assegnazioni), 'completo')
    assert.equal(r.assegnazioni[0].cantiere_id, id(3))
    assert.equal(r.assegnazioni[0].raccolta_id, id(4))
    assert.deepEqual(dati.storico[id(n)].assegnazioni, [])
  }
})

test('quote miste ed esatte al milionesimo, visibilità parziale e nessuna mutazione', async () => {
  const dati = base(mista), prima = structuredClone(dati)
  for (const [visibili, copertura] of [[[voceCantiere, voceEconomia], 'completo'], [[voceEconomia], 'parziale'], [[], 'parziale']]) {
    const { client } = simula([{ ...riga(10), assegnazioni: visibili }])
    const storico = await leggiStoricoCompleto(client, fattura, autorizzato, dati)
    const elenco = storico[id(10)].assegnazioni
    assert.equal(coperturaStorico(mista, elenco), copertura)
    assert.deepEqual(elenco.map(a => a.id), [impresa.id, ...visibili.map(a => a.id)])
    assert.deepEqual(dati, prima)
  }
  assert.equal(coperturaStorico(intera(10), []), 'assente')
  assert.equal(coperturaStorico(undefined, [voceCantiere]), 'assente')
  assert.equal(coperturaStorico({ ...riga(10), quantita_assegnata: '0.299999' }, [impresa, voceCantiere]), 'completo')
})

test('da Cantiere o Economia recupera una sola volta le quote Impresa, conservando i limiti di visibilità', async () => {
  const risposta = { ...mista, assegnazioni: [{ ...impresa, fattura_riga_id: id(10), created_at: impresa.data }] }
  for (const visibili of [[voceCantiere, voceEconomia], [voceCantiere]]) {
    const { client, chiamate } = simula([risposta])
    const dati = base({ ...riga(10), assegnazioni: visibili })
    const storico = await leggiStoricoCompleto(client, fattura, '', dati)
    assert.deepEqual(chiamate, [{ rpc: 'leggi_assegnazioni_materiali_fattura', argomenti: { p_fattura_id: fattura, p_cantiere_id: null } }])
    const r = storico[id(10)]
    assert.deepEqual(r.assegnazioni.map(a => a.id), [...visibili.map(a => a.id), impresa.id])
    assert.equal(coperturaStorico(r, r.assegnazioni), visibili.length === 2 ? 'completo' : 'parziale')
  }
  const { client, chiamate } = simula([{ ...risposta, quantita_originale: '2', quantita_residua: '1', stato: 'parzialmente_assegnata' }])
  const completa = base({ ...riga(10), assegnazioni: [economia(10)] })
  assert.deepEqual(await leggiStoricoCompleto(client, fattura, '', completa), completa.storico)
  assert.equal(chiamate.length, 0)
  await assert.rejects(leggiStoricoCompleto(client, fattura, '', base({ ...riga(10), assegnazioni: [voceCantiere] })))
})

test('rifiuta righe mancanti, incongruenze tra letture e quote eccedenti anche per singola destinazione', async () => {
  for (const risposta of [[], [{ ...riga(11), assegnazioni: [] }],
    [{ ...riga(10), quantita_originale: '2', quantita_residua: '1', stato: 'parzialmente_assegnata', assegnazioni: [] }],
    [{ ...riga(10), assegnazioni: [{ ...voceCantiere, quantita: '0.2' }] }],
    [{ ...riga(10), assegnazioni: [{ ...voceEconomia, raccolta_id: null }] }]]) {
    await assert.rejects(leggiStoricoCompleto(simula(risposta).client, fattura, autorizzato, base(mista)))
  }
  const doppio = [10, 11].map(n => ({ ...riga(n), assegnazioni: [economia(10)] }))
  await assert.rejects(leggiStoricoCompleto(simula(doppio).client, fattura, autorizzato, base(intera(10), intera(11))))
})

test('nessuna chiamata superflua per sola Impresa, fatture libere o letture annullate', async () => {
  const { client, chiamate } = simula([])
  const soloImpresa = { ...intera(10), quantita_assegnata_economia: '0', quantita_assegnata_impresa: '1',
    assegnazioni: [{ ...impresa, quantita: '1', totale: '1' }] }
  const libera = { ...intera(11), stato: 'da_assegnare', quantita_assegnata: '0', quantita_residua: '1', quantita_assegnata_economia: '0' }
  const dati = base(soloImpresa, libera)
  assert.deepEqual(await leggiStoricoCompleto(client, fattura, '', dati), dati.storico)
  await assert.rejects(leggiStoricoCompleto(client, fattura, autorizzato, base(mista), AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(chiamate.length, 0)
})
