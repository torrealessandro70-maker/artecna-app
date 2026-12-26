/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
require('./supporto-tsx.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createElement } = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const Panel = require('../../components/PreventiviEconomiaPanel').default
const { impostaPreventivoContrattuale } = require('../../utils/preventivoContrattuale')
const { mappaPreventiviElenco, totalePreventivoElenco } = require('../../utils/cantiereElenco')

const cantiere = { id: 'c1', nome: 'Prova', preventivo: 900 }
const base = { id: 'p1', cantiere_id: 'c1', natura: 'contrattuale', nome_file: 'Base', importo_totale: 1000 }
const extra = { ...base, id: 'p2', natura: 'integrativo', nome_file: 'Variante 1', importo_totale: 80 }

function vista(preventivi, preventivoId = null) {
  return renderToStaticMarkup(createElement(Panel, {
    contratto: { cantiereId: cantiere.id, preventivoId }, preventivi,
    mostraPreventiviCantiere: true, formatMoney: String, parseImporto: Number,
  }))
}

test('Economia mostra l’integrativo senza proporlo come contratto, anche se già collegato per errore', () => {
  const html = vista([extra])
  assert.match(html, /Variante 1/)
  assert.doesNotMatch(html, /Imposta come contrattuale/)
  assert.match(vista([base, extra], extra.id), /Preventivo contrattuale non disponibile/)
  assert.equal(vista([base, extra]).match(/Imposta come contrattuale/g)?.length, 1)
  assert.match(vista([base, extra], base.id), /role="status"[^>]*>Preventivo contrattuale</)
  assert.match(vista([{ ...base, natura: null }]), /Imposta come contrattuale/)
})

test('Elenco cantieri distingue contratto, documento storico, variante e più preventivi base', () => {
  const totale = (documenti, id) => totalePreventivoElenco(
    { ...cantiere, preventivo_contrattuale_id: id }, mappaPreventiviElenco(documenti))
  assert.equal(totale([extra]), 900)
  assert.equal(totale([base, extra]), 1000)
  assert.equal(totale([base, extra], base.id), 1000)
  assert.equal(totale([base, extra], extra.id), undefined)
  assert.equal(totale([extra, { ...base, natura: null }]), 1000)
  assert.equal(totale([base, { ...base, id: 'p3' }, extra]), null)
  assert.equal(totale([{ ...base, cantiere_id: 'c2' }], base.id), undefined)
})

function archivio(documento) {
  const tabelle = [], scritture = []
  return { tabelle, scritture, from(tabella) {
    tabelle.push(tabella)
    const query = {
      select(campi) {
        if (tabella === 'preventivi_cantiere') assert.match(campi, /\bnatura\b/)
        return query
      },
      eq: () => query, or: () => query, order: () => query,
      range: async () => ({ data: [], count: 0 }),
      update(modifica) { scritture.push(modifica); return query },
      single: async () => ({ data: tabella === 'preventivi_cantiere' ? documento : { id: 'c1', ...scritture[0] } }),
    }
    return query
  } }
}

test('La rilettura blocca un documento integrativo prima di qualsiasi modifica al cantiere', async () => {
  const db = archivio(extra)
  await assert.rejects(impostaPreventivoContrattuale(db, cantiere.id, extra.id), /integrativo/)
  assert.deepEqual(db.tabelle, ['preventivi_cantiere'])
  assert.deepEqual(db.scritture, [])
})

test('Il documento base resta selezionabile dopo il controllo SAL anche con natura storica nulla', async () => {
  for (const natura of ['contrattuale', null]) {
    const db = archivio({ ...base, natura })
    const risultato = await impostaPreventivoContrattuale(db, cantiere.id, base.id)
    assert.equal(risultato.preventivo_contrattuale_id, base.id)
    assert.deepEqual(db.tabelle, ['preventivi_cantiere', 'sal_lavorazioni', 'cantieri'])
    assert.deepEqual(db.scritture, [{ preventivo_contrattuale_id: base.id }])
  }
})
