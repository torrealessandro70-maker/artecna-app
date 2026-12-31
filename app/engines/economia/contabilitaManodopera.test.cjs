/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node. */
// Eseguire: node --test app/engines/economia/contabilitaManodopera.test.cjs
// Usa il TypeScript già installato: nessuna dipendenza o modifica a package.json.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
require('../preventivo-generation/supporto-tsx.cjs')
const { contabilizzaManodopera, classificaTimbraturaContabile } = require('./contabilitaManodopera')
const contratti = require('./contrattiAggiornati')
const { riepilogoContrattiHome } = require('./classificazioneCantieri')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const fornitori = require('../../components/CostiFornitoriRettificati')
const HomeEconomiaGeneraleCard = require('../../components/HomeEconomiaGeneraleCard').default
const calcola = (rapportini, timbrature, callback = t => t.costoOperativo) =>
  contabilizzaManodopera({ rapportini, timbrature, calcolaCostoOperativoTimbratura: callback })

test('Rapportino Mario 100 + timbratura collegata 100 = 100', () => {
  const r = calcola([{ costo_manodopera: 5 * 20 }], [{ rapportino_id: 'rap-1', costoOperativo: 5 * 20 }])
  assert.equal(r.costoRapportini, 100)
  assert.equal(r.costoTimbratureIndipendenti, 0)
  assert.equal(r.costoTotaleManodoperaContabile, 100)
})
test('Rapportino 100 + timbratura indipendente 60 = 160', () => {
  const r = calcola([{ costo_manodopera: 100 }], [{ costoOperativo: 60 }])
  assert.equal(r.costoTimbratureIndipendenti, 60)
  assert.equal(r.costoTotaleManodoperaContabile, 160)
})
test('Nessun Rapportino + timbratura indipendente 100 = 100', () => {
  assert.equal(calcola([], [{ costoOperativo: 100 }]).costoTotaleManodoperaContabile, 100)
})
test('rapportino_id prevale sullo stato: zero anche senza Rapportino caricato', () => {
  const t = { rapportino_id: 42, stato: 'indipendente', costoOperativo: 100 }
  assert.equal(classificaTimbraturaContabile(t), 'rapportino')
  assert.equal(calcola([], [t], () => { throw Error('Callback non deve essere chiamato') }).costoTotaleManodoperaContabile, 0)
})
test('legacy da rapportino senza ID: zero e anomalia identificabile', () => {
  const t = { id: 'tim-1', rapportino_id: null, stato: 'da rapportino', costoOperativo: 100 }
  const r = calcola([], [t])
  assert.equal(classificaTimbraturaContabile(t), 'rapportino_legacy')
  assert.equal(r.costoTotaleManodoperaContabile, 0)
  assert.equal(r.anomalie.length, 1)
  assert.equal(r.anomalie[0].codice, 'timbratura_da_rapportino_senza_id')
  assert.equal(r.anomalie[0].indiceTimbratura, 0)
  assert.equal(r.anomalie[0].timbraturaId, 'tim-1')
})
test('timbrature indipendenti multiple: tutte contabilizzate', () => {
  assert.equal(calcola([], [20, 30, 50].map(costoOperativo => ({ costoOperativo }))).costoTotaleManodoperaContabile, 100)
})
test('stato legacy normalizzato e ID vuoto: ancora zero', () => {
  assert.equal(classificaTimbraturaContabile({ rapportino_id: ' ', stato: ' DA   RAPPORTINO ' }), 'rapportino_legacy')
})
test('stesso nome e stessi orari non attribuiscono provenienza', () => {
  const timbrature = [{ operaio_nome: 'Mario', ora_entrata: '08:00', costoOperativo: 60 }]
  assert.equal(calcola([{ costo_manodopera: 100 }], timbrature).costoTotaleManodoperaContabile, 160)
})
test('input immutati, costo operativo indipendente da contributo contabile', () => {
  const t = Object.freeze({ rapportino_id: 'rap-1', costoOperativo: 100 })
  const r = Object.freeze({ costo_manodopera: 100 })
  assert.equal(calcola(Object.freeze([r]), Object.freeze([t])).costoTotaleManodoperaContabile, 100)
  assert.equal(t.costoOperativo, 100)
})
test('array vuoti e costi Rapportino mancanti/null: zero', () => {
  assert.equal(calcola([], []).costoTotaleManodoperaContabile, 0)
  assert.equal(calcola([{}, { costo_manodopera: null }], []).costoTotaleManodoperaContabile, 0)
})
test('costo salvato numerico stringa preservato; dati invalidi rifiutati', () => {
  assert.equal(calcola([{ costo_manodopera: '100.25' }], []).costoRapportini, 100.25)
  for (const costo of ['errato', '', -1, Infinity, NaN]) {
    assert.throws(() => calcola([{ costo_manodopera: costo }], []), /Costo manodopera non valido/)
  }
  assert.throws(() => calcola([], [{ costoOperativo: NaN }]), /Costo manodopera non valido/)
})

// Esegue le dichiarazioni della pagina in ordine di origine, senza copiare formule o filtri.
// La scheda selezionata e la dashboard hanno perimetri distinti per i costi della manodopera.
const pagina = ts.createSourceFile('page.tsx', fs.readFileSync(path.join(__dirname, '../../page.tsx'), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
const app = pagina.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'AppAutenticata')
assert.ok(app?.body, 'Componente AppAutenticata assente')
const nomiKpi = [
  'storicoGiornaliero', 'controlloCostiPro', 'utileRealePerCantiere', 'storicoUtileCantieri',
  'calcolaTotaleManodoperaCantiere', 'totaleCostiCantiere', 'gestioneSchedaEconomia',
  'dashboardCantieri', 'totaleCostiImpresa', 'riepilogoHomeEconomia',
]
const daEstrarre = new Set([...nomiKpi,
  'costiRegistratiDisponibili', 'cantiereSelezionatoDaId', 'contrattiBase', 'calcolaContratto', 'contrattoEconomia',
  'occorrenzeNomi', 'esitoCosto', 'inclusoCostoEconomia', 'costiEconomiaAttribuibili',
  'totaleMaterialiEconomia', 'totaleAttrezziEconomia', 'totaleVociAnalizzate', 'totaleManodoperaCantiere',
  'riepilogoContratti', 'commercialiHome', 'statoContrattiImpresa',
])
const dichiarazioni = new Map()
for (const istruzione of app.body.statements.filter(ts.isVariableStatement)) {
  for (const nodo of istruzione.declarationList.declarations) {
    if (!ts.isIdentifier(nodo.name) || !daEstrarre.has(nodo.name.text)) continue
    assert(!dichiarazioni.has(nodo.name.text), 'Dichiarazione KPI ambigua: ' + nodo.name.text)
    dichiarazioni.set(nodo.name.text, 'const ' + nodo.getText(pagina) + ';')
  }
}
for (const nome of daEstrarre) assert(dichiarazioni.has(nome), 'KPI assente: ' + nome)
const codiceKpi = ts.transpileModule([...dichiarazioni.values()].join('\n') +
  '\nglobalThis.kpi = {' + nomiKpi.join(',') + '};', {
  fileName: 'kpi.tsx', compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
}).outputText

function eseguiKpi(rapportini, timbrature, opzioni = {}) {
  const cantieri = ['A', 'B'].map(nome => ({
    id: 'c-' + nome, nome, preventivo: 1000, preventivo_contrattuale_id: 'p-' + nome,
    destinazione_amministrativa: 'cantiere_lavori', fase_lavori: 'in_corso',
  }))
  const preventivi = cantieri.map(c => ({ id: c.preventivo_contrattuale_id, cantiere_id: c.id, importo_totale: c.preventivo }))
  const statiContratti = new Map(preventivi.map(p => [
    contratti.chiaveContratto({ cantiereId: p.cantiere_id, preventivoId: p.id }),
    { stato: 'verificato', scomposizione: { totale: 0 } },
  ]))
  const contesto = {
    ...contratti, contabilizzaManodopera, riepilogoContrattiHome,
    cantieri, preventivi, statiContratti, statoCantieri: 'pronto', cantiereScheda: 'A', cantiereIdScheda: 'c-A',
    rapportini, timbrature, materialiCantiere: [], attrezziCantiere: [], vociAnalizzate: [], includiVociAnalizzateNeiCosti: false,
    fontiCosti: { rapportini: true, operai: true, timbrature: true, economia: true },
    React, HomeEconomiaGeneraleCard, useMemo: calcolo => calcolo(), cardStyle: {}, supabase: null, formatMoney: String,
    calcolaCostoTimbratura: t => t.costoOperativo,
    economiaDataDa: '', economiaDataA: '', dataDa: '', dataA: '',
    dataStoricoUtile: '2026-09-30', oggi: '2026-09-21',
    ...opzioni,
  }
  vm.runInNewContext(codiceKpi, contesto)
  return contesto.kpi
}
const rapporto = (cantiere = 'A', data = '2026-09-21', costo_manodopera = 100) => ({ cantiere, data, costo_manodopera })
const presenza = (costoOperativo = 100, extra = {}) => ({ cantiere: 'A', data: '2026-09-21', costoOperativo, ...extra })

for (const [nome, r, t, atteso] of [
  ['Rapportino e timbratura collegata', [rapporto()], [presenza(100,{ rapportino_id: 'rap-1' })], 100],
  ['Rapportino e timbratura indipendente', [rapporto()], [presenza(60)], 160],
  ['sola timbratura indipendente', [], [presenza()], 100],
]) test('KPI reali: '+nome, () => {
  const k = eseguiKpi(r,t)
  assert.equal(k.calcolaTotaleManodoperaCantiere('A'), atteso)
  assert.equal(k.totaleCostiCantiere, atteso)
  assert.equal(k.gestioneSchedaEconomia.utile, 1000-atteso)
  assert.equal(k.controlloCostiPro()[0].costoTotale, atteso)
  assert.equal(k.dashboardCantieri[0].costoTotale, atteso)
  assert.equal(k.storicoGiornaliero()[0].costo, -atteso)
  assert.equal(k.utileRealePerCantiere().A[0].utile, 1000-atteso)
  assert.equal(k.storicoUtileCantieri[0].manodoperaGiorno, atteso)
})
test('KPI reali: due cantieri separati e totale impresa sommato una volta', t => {
  const k = eseguiKpi([rapporto(),rapporto('B','2026-09-21',200)], [presenza(100,{rapportino_id:'rap-A'}),presenza(60,{cantiere:'B'})])
  assert.equal(k.calcolaTotaleManodoperaCantiere('A'),100)
  assert.equal(k.calcolaTotaleManodoperaCantiere('B'),260)
  assert.equal(k.dashboardCantieri[0].costoTotale,100)
  assert.equal(k.dashboardCantieri[1].costoTotale,260)
  assert.equal(k.totaleCostiImpresa,360)
  // L'utile e il margine ora sono calcolati dalla scheda Home. Simula solo la lettura delle rettifiche.
  t.mock.method(fornitori, 'useCostiFornitori', () => ({ dati: { quote: [], rettifiche: [] }, errore: '' }))
  const scheda = renderToStaticMarkup(k.riepilogoHomeEconomia)
  assert.match(scheda, /Totale contratti aggiornati: 2000</)
  assert.match(scheda, /Totale costi cantieri: 360</)
  assert.match(scheda, /Utile gestionale: 1640</)
  assert.match(scheda, /Margine gestionale: 82\.0%</)
})
test('KPI reali: storico separato per giorno e limite storico utile', () => {
  const k = eseguiKpi([rapporto()], [presenza(100,{rapportino_id:'rap-1'}),presenza(60,{data:'2026-09-22'})], {dataStoricoUtile:'2026-09-21'})
  assert.equal(k.storicoGiornaliero().length,2)
  assert.equal(k.storicoGiornaliero()[0].costo,-100)
  assert.equal(k.storicoGiornaliero()[1].costo,-60)
  assert.equal(k.utileRealePerCantiere().A[1].utile,840)
  assert.equal(k.storicoUtileCantieri[0].manodoperaGiorno,100)
})
test('KPI reali: filtri periodo inclusivi e indipendenti dai totali dashboard', () => {
  const r = [rapporto('A','2026-09-20',900),rapporto(),rapporto('A','2026-09-23',800)]
  const t = [presenza(500,{data:'2026-09-20'}),presenza(100,{rapportino_id:'rap-1'}),presenza(60,{data:'2026-09-22'}),presenza(400,{data:'2026-09-23'})]
  const k = eseguiKpi(r,t,{economiaDataDa:'2026-09-21',economiaDataA:'2026-09-22',dataDa:'2026-09-21',dataA:'2026-09-22'})
  assert.equal(k.calcolaTotaleManodoperaCantiere('A'),160)
  assert.equal(k.totaleCostiCantiere,160)
  assert.equal(k.storicoGiornaliero().length,2)
  assert.equal(k.storicoGiornaliero()[0].costo,-100)
  assert.equal(k.storicoGiornaliero()[1].costo,-60)
  assert.equal(k.utileRealePerCantiere().A[1].utile,840)
  assert.equal(k.dashboardCantieri[0].costoTotale,2760)
})
test('KPI reali: timbrature restano disponibili, legacy non sommata, Economia ignorata', () => {
  const r = Object.freeze([Object.freeze(rapporto())])
  const t = Object.freeze([Object.freeze(presenza(100,{rapportino_id:'rap-1'})),Object.freeze(presenza(100,{stato:'da rapportino'}))])
  const k = eseguiKpi(r,t,{economia_righe:[{totale:3268.20}],economia_raccolte:[{numero:3}]})
  assert.equal(t.length,2)
  assert.equal(t[0].costoOperativo,100)
  assert.equal(k.calcolaTotaleManodoperaCantiere('A'),100)
  assert.equal(k.dashboardCantieri[0].costoTotale,100)
  assert.equal(k.totaleCostiImpresa,100)
})

test('KPI reali: la scheda segue l’ID cantiere anche con il vecchio nome nelle presenze', () => {
  const k = eseguiKpi([rapporto()], [presenza(60, { cantiere_id: 'c-B' })], { cantiereIdScheda: 'c-B', cantiereScheda: 'B' })
  assert.equal(k.totaleCostiCantiere, 60)
  assert.equal(k.dashboardCantieri[0].costoTotale, 100)
  assert.equal(k.dashboardCantieri[1].costoTotale, 60)
  assert.equal(k.totaleCostiImpresa, 160)
})

test('KPI reali: fonti della manodopera non pronte non producono un utile fittizio', () => {
  const k = eseguiKpi([rapporto()], [], { fontiCosti: { rapportini: true, operai: true, timbrature: false, economia: true } })
  assert.equal(k.gestioneSchedaEconomia.utile, null)
  assert.equal(k.dashboardCantieri[0].costoTotale, null)
  assert.equal(k.totaleCostiImpresa, null)
})
