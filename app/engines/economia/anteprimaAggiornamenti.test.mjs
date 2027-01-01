import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'

const bundle = buildSync({ entryPoints: [fileURLToPath(new URL('./anteprimaAggiornamenti.ts', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'esm' })
const { leggiAnteprimaAggiornamenti } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

const raccolta = { cantiere_id: 'c', id: 'r', titolo: 'Raccolta', stato: 'bozza', numero: 1,
  numero_registrazioni: 3, numero_escluse: 1, righe_non_valorizzate: 0, totale: '124.60' }
const variante = { cantiere_id: 'c', preventivo_contrattuale_id: 'p', id: 'v', titolo: 'Extra', numero: null,
  stato: 'bozza', importo_delta_approvato: null }
const lavoro = { id: 1, variante_id: 'v', operazione: 'nuova', delta_contratto: '25.53' }

// Il vero client PostgREST legge solo risposte locali. I filtri sono verificati anche lato UI.
async function simula({ raccolte = [], varianti = [], lavori = {}, segnale = new AbortController().signal }) {
  const chiamate = []
  const client = createClient('https://prova.invalid', 'test', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, init) => {
      const { pathname, searchParams } = new URL(url)
      const nome = pathname.split('/').pop()
      const args = JSON.parse(init.body)
      chiamate.push({ nome, args, query: Object.fromEntries(searchParams) })
      const da = Number(searchParams.get('offset'))
      const a = da + Number(searchParams.get('limit'))
      if (nome === 'leggi_varianti_cantiere') return Response.json(varianti.slice(da, a))
      if (nome === 'leggi_raccolte_economia_cliente') return Response.json(raccolte)
      if (nome === 'leggi_lavorazioni_variante') return Response.json(lavori[args.p_variante_id].slice(da, a))
      throw Error('Chiamata inattesa')
    } },
  })
  return { ...await leggiAnteprimaAggiornamenti(client, 'c', 'p', segnale), chiamate }
}

test('solo bozze aperte e varianti in attesa del contratto, con riduzioni e senza doppi conteggi', async () => {
  const r = await simula({
    raccolte: [raccolta, { ...raccolta, id: 'trasferita', stato: 'chiusa', totale: '25.53' }],
    varianti: [variante, { ...variante, id: 'prop', stato: 'proposta', numero: 4 },
      { ...variante, id: 'altro', preventivo_contrattuale_id: 'altro' },
      ...['approvata', 'rifiutata', 'annullata'].map(stato => ({ ...variante, id: stato, stato }))],
    lavori: { v: [lavoro], prop: [
      { id: '2', variante_id: 'prop', operazione: 'aumento', delta_contratto: 0.1 },
      { id: 3, variante_id: 'prop', operazione: 'riduzione_residua', delta_contratto: '-30.22', riferimento_variante_lavorazione_id: 1 },
      { id: 4, variante_id: 'prop', operazione: 'eliminazione_residua', delta_contratto: -5, riferimento_preventivo_lavorazione_id: 5 },
    ] },
  })
  assert.equal(r.economia.centesimi, 12460)
  assert.equal(r.varianti.centesimi, -959)
  assert.equal(r.totale.centesimi, 11501)
  assert.equal(r.totale.parziale, false)
  assert.deepEqual(r.totale.voci.map(v => v.id), ['r', 'v', 'prop'])
  assert.deepEqual(r.chiamate.map(c => c.nome), ['leggi_varianti_cantiere', 'leggi_lavorazioni_variante', 'leggi_lavorazioni_variante', 'leggi_raccolte_economia_cliente'])
  assert.equal(r.chiamate[0].query.preventivo_contrattuale_id, 'eq.p')
  assert.equal(r.chiamate[0].query.stato, 'in.(bozza,proposta)')
  assert.equal(r.chiamate[1].query.select.includes('descrizione'), false)
})

test('righe da prezzare, bozze vuote e somme parziali non diventano zero', async () => {
  const incompleta = { ...raccolta, righe_non_valorizzate: 2, totale: null }
  const r = await simula({ raccolte: [incompleta], varianti: [variante], lavori: { v: [] } })
  assert.equal(r.totale.centesimi, null)
  assert.equal(r.totale.parziale, true)
  assert.match(r.economia.voci[0].nota, /2 righe senza prezzo/)
  assert.match(r.varianti.voci[0].nota, /Nessuna lavorazione/)
  const parziale = await simula({ raccolte: [{ ...raccolta, righe_non_valorizzate: 1 },
    { ...incompleta, id: 'escluse', numero_escluse: 3, righe_non_valorizzate: 0 }] })
  assert.equal(parziale.totale.centesimi, 12460)
  assert.equal(parziale.totale.parziale, true)
  assert.equal((await simula({})).totale.centesimi, 0)
  assert.equal((await simula({ raccolte: [{ ...raccolta, totale: 0 }] })).totale.parziale, false)
})

test('paginazione delle lavorazioni, arrotondamento in centesimi e duplicati tra pagine', async () => {
  const righe = Array.from({ length: 201 }, (_, i) => ({ ...lavoro, id: i+1, delta_contratto: '0.01' }))
  const r = await simula({ varianti: [variante], lavori: { v: righe } })
  assert.equal(r.totale.centesimi, 201)
  assert.equal(r.chiamate[2].query.offset, '200')
  const err = await simula({ varianti: [variante], lavori: { v: [...righe, { ...lavoro, id: '1' }] } })
  assert.equal(err.varianti, null)
  assert.equal(err.totale, null)
})

test('letture incoerenti rendono indisponibile solo il gruppo interessato e il totale', async () => {
  for (const l of [{ ...lavoro, variante_id: 'altra' }, { ...lavoro, delta_contratto: -2 },
    { ...lavoro, delta_contratto: '1.005' }, { ...lavoro, operazione: 'sconosciuta' }]) {
    const r = await simula({ raccolte: [raccolta], varianti: [variante], lavori: { v: [l] } })
    assert.equal(r.varianti, null)
    assert.equal(r.economia.centesimi, 12460)
    assert.equal(r.totale, null)
  }
  for (const raccolte of [[raccolta, raccolta], [{ ...raccolta, cantiere_id: 'altro' }],
    [{ ...raccolta, totale: null }], null]) {
    const r = await simula({ raccolte })
    assert.equal(r.economia, null)
    assert.equal(r.totale, null)
  }
})

test('una lettura annullata non produce importi', async () => {
  await assert.rejects(simula({ segnale: AbortSignal.abort() }), { name: 'AbortError' })
})
