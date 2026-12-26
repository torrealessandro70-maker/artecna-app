/* eslint-disable @typescript-eslint/no-require-imports -- Prove Node senza servizi esterni */
require('./supporto-tsx.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { creaGeneratoreIntegrativo } = require('./servizio')
const { leggiRispostaIntegrativa } = require('./contesto')
const { id, packet, digest } = require('../variante-fonti/fixture.cjs')

const firma = digest('contesto aggiornato')
const richiesta = { tipo: 'suggerimenti_integrativo', variante_id: id(5), rielabora: true, firma }
const req = new Request('https://example.test', { headers: { authorization: 'Bearer fixture' } })
const voce = { operazione: 'nuova', descrizione: 'Rasatura', unita_misura: 'm²', quantita: 10,
  id: 'proposto', prezzo_unitario: 900, revisione_confermata: true, da_verificare: false }

function bozza() {
  const fonti = packet([])
  return { lettura: { fonti, analisi: null }, firma, lavorazioni_presenti: 2, documento_confermato: id(20),
    contratto: { id: id(14), voci: [] },
    genealogia: { cantiere_id: fonti.cantiere_id, variante_id: fonti.variante.id,
      preventivo_contrattuale_id: id(14), sopralluogo_origine_id: null } }
}

function servizio(s, voci = [voce], fine = s) {
  const chiamate = []
  const genera = creaGeneratoreIntegrativo({
    authorize: async () => ({
      read: async variante => {
        assert.equal(variante, id(5))
        chiamate.push('lettura')
        return chiamate.length === 1 ? s : fine
      },
      prices: async () => { chiamate.push('listino'); return [] },
    }),
    generate: async input => {
      chiamate.push(input)
      return { output_text: JSON.stringify({ voci, integrativo: { firma: 'finta' } }) }
    },
  })
  return { genera, chiamate }
}

test('rielabora dalle fonti salvate, ricontrolla la bozza e restituisce solo proposte da verificare', async () => {
  const s = bozza()
  s.lettura.fonti.variante.descrizione = 'Appunti aggiornati per la rasatura'
  const prima = structuredClone(s)
  const { genera, chiamate } = servizio(s)
  const r = await genera(req, richiesta)
  assert.equal(r.status, 200)
  const dati = await r.json()
  assert.equal(dati.integrativo.firma, firma)
  assert.equal(dati.integrativo.solo_suggerimenti, true)
  assert.equal(dati.integrativo.rielabora, true)
  assert.deepEqual(chiamate.map(c => typeof c === 'string' ? c : 'AI'), ['lettura', 'listino', 'AI', 'lettura'])
  assert.match(JSON.stringify(chiamate[2]), /Appunti aggiornati/)
  assert.match(JSON.stringify(chiamate[2]), /elenco completo/)
  assert.equal(dati.voci[0].prezzo_unitario, 0)
  assert.equal(dati.voci[0].revisione_confermata, false)
  assert.equal(dati.voci[0].da_verificare, true)
  assert.equal(dati.voci[0].id, undefined)
  assert.deepEqual(s, prima)
})

test('rielabora richiede identità, firma e bozza popolata, non accetta contenuto dal browser', async () => {
  const { genera, chiamate } = servizio(bozza())
  for (const campi of [{ tipo: 'integrativo' }, { rielabora: 'true' }, { firma: undefined },
    { firma: 'abc' }, { descrizione: 'Appunti diversi' }, { voci: [voce] }]) {
    assert.equal((await genera(req, { ...richiesta, ...campi })).status, 400)
  }
  assert.equal((await genera(new Request('https://example.test'), richiesta)).status, 401)
  assert.deepEqual(chiamate, [])
  assert.equal((await genera(req, { ...richiesta, firma: digest('prima') })).status, 409)
  assert.deepEqual(chiamate, ['lettura'])
  const vuota = servizio({ ...bozza(), lavorazioni_presenti: 0 })
  assert.equal((await vuota.genera(req, richiesta)).status, 409)
  assert.deepEqual(vuota.chiamate, ['lettura'])
})

test('nessuna anteprima obsoleta dopo modifiche concorrenti a fonti, documento, stato o righe', async () => {
  const proposta = bozza()
  proposta.lettura.fonti.variante.stato = 'proposta'
  for (const fine of [{ ...bozza(), firma: digest('altra') }, { ...bozza(), lavorazioni_presenti: 3 },
    { ...bozza(), documento_confermato: id(21) }, proposta]) {
    const { genera } = servizio(bozza(), [voce], fine)
    const r = await genera(req, richiesta)
    assert.equal(r.status, 409)
    assert.equal((await r.json()).voci, undefined)
  }
})

test('una voce contrattuale non può diventare una nuova lavorazione nella rielaborazione', async () => {
  for (const extra of [{ operazione: 'riduzione' }, { riferimento_preventivo_lavorazione_id: '1' }]) {
    const { genera } = servizio(bozza(), [voce, { ...voce, ...extra }])
    const r = await genera(req, richiesta)
    assert.equal(r.status, 502)
    assert.equal((await r.json()).voci, undefined)
  }
})

test('rielabora le misure aggiornate preservando i prezzi scritti negli appunti', async () => {
  const s = bozza()
  const f = s.lettura.fonti
  f.quaderni = []
  f.manifesto.quaderni = []
  f.variante.descrizione = [
    'Rasatura con stucco dolce, 340 + 110 = 450 m² a 6 €/m².',
    'Fissativo soffitto, 110 m² a 2,50 €/mq.',
    'Prepara le sole lavorazioni aggiuntive.',
  ].join('\n')
  const { genera, chiamate } = servizio(s, [{ riga: 1, quantita: 450, unita_misura: 'mq' },
    { riga: 2, quantita: 110, unita_misura: 'mq' }])
  const r = await genera(req, richiesta)
  assert.equal(r.status, 200)
  assert.equal(chiamate[1].text.format.type, 'json_schema')
  const voci = leggiRispostaIntegrativa(await r.json(), s.contratto, [], [], [], f)
  assert.deepEqual(voci.map(v => v.prezzo_unitario), [6, 2.5])
  assert.ok(voci.every(v => !v.revisione_confermata))
})
