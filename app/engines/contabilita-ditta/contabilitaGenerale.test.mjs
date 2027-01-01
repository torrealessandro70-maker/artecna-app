import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import { createRequire } from 'node:module'
const load = createRequire(import.meta.url)
load.extensions['.ts'] = (m, file) => m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, file)
const { contabilitaGenerale: calcola, extraM1Vuoto, FONTI_M1 } = load('./contabilitaGenerale.ts')
const { leggiFonteM1, leggiExtraM1, COLONNE_M1 } = load('./contabilitaGeneraleLettura.ts')
const p = { da: '2026-01-01', a: '2026-12-31' }
const fonti = () => Object.fromEntries(['fatture_emesse', 'fatture_fornitori', 'acconti_cantiere', 'incassi_non_fatturati', 'pagamenti_operai', 'pagamenti_fornitori'].map(f => [f, { stato: 'pronta', righe: [] }]))
const extra = () => ({ ...Object.fromEntries(FONTI_M1.map(f => [f, { stato: 'pronta', righe: [] }])), scadenze: { righe: [], errore: '' } })
function fixture() {
  const f = fonti(), e = extra()
  f.fatture_fornitori.righe = [{ id: 'f', data_fattura: '2026-02-10', importo_totale: 100 }]
  f.pagamenti_fornitori.righe = [{ id: 'd', fattura_id: 'f', importo_totale: 100, importo_pagato: 40, dichiarazione_titolare: { cumulativo: 100, stato: 'interamente_pagata' } }]
  e.rapportini.righe = [{ id: 'r', data: '2026-02-10', versione_prestazioni: 1, stato_operativo: 'chiuso' }]
  e.rapportino_prestazioni.righe = [{ id: 'p', rapportino_id: 'r', ore: '7.5', costo_orario_interno_storico: '12.345', rimossa_at: null }]
  return { f, e }
}
test('39 classificazioni non aggiungono denaro agli acquisti o al pagato', () => {
  const { f, e } = fixture()
  e.fatture_fornitori_righe.righe = [{ id: 'linea', fattura_id: 'f' }]
  e.spese_impresa.righe = Array.from({ length: 39 }, (_, i) => ({ id: 's' + i, importo: 2, fattura_id: 'f', riga_fattura_id: 'linea', data_documento: '2026-02-10' }))
  const prima = JSON.stringify({ f, e }), d = calcola(f, e, p)
  assert.equal(d.quadratura.ricevuteConSegno, 10000); assert.equal(d.fornitori.pagato, 10000)
  assert.equal(d.movimenti.filter(m => m.categoria === 'Classificazioni spese').length, 39)
  assert(d.movimenti.filter(m => m.categoria === 'Classificazioni spese').every(m => !m.sommabile))
  assert.equal(JSON.stringify({ f, e }), prima)
})
test('maturato storico distinto dal pagato e da proiezioni legacy', () => {
  const { f, e } = fixture()
  f.pagamenti_operai.righe = [{ id: 'w', importo: 92.59, data_pagamento: '2026-03-01' }]
  e.timbrature.righe = [{ id: 't', data: '2026-02-10', prestazione_rapportino_id: 'p' }]
  const d = calcola(f, e, p)
  assert.equal(d.mesi[1].maturato.importo, 9259); assert.equal(d.mesi[1].operai.importo, 0); assert.equal(d.mesi[2].operai.importo, 9259)
  assert.equal(d.movimenti.filter(m => m.categoria === 'Maturato operai storico').length, 1)
  assert(!d.avvisi.some(v => v.includes('timbrature/')))
})
test('costo storico assente e legacy scollegata: incompleto, non salario corrente', () => {
  const { f, e } = fixture(); delete e.rapportino_prestazioni.righe[0].costo_orario_interno_storico
  e.timbrature.righe = [{ id: 'legacy', data: '2026-02-10' }]
  const d = calcola(f, e, p)
  assert.equal(d.mesi[1].maturato.incompleti, 1); assert(d.avvisi.some(v => v.includes('legacy')))
})
test('prestazioni rimosse, duplicate e genitore incoerente non producono costi', () => {
  const { f, e } = fixture(); e.rapportino_prestazioni.righe[0].rimossa_at = '2026-03-01'
  assert.equal(calcola(f, e, p).mesi[1].maturato.importo, 0)
  e.rapportino_prestazioni.righe[0].rimossa_at = null
  e.rapportini.righe[0].versione_prestazioni = 0
  assert.equal(calcola(f, e, p).mesi[1].maturato.incompleti, 1)
  e.rapportino_prestazioni.righe.push({ ...e.rapportino_prestazioni.righe[0] })
  assert(calcola(f, e, p).avvisi.some(v => v.includes('duplicata')))
})
test('cumulativi senza data non attribuiti al mese fattura; parziali senza duplicazioni', () => {
  const { f, e } = fixture(); let d = calcola(f, e, p)
  assert.equal(d.fornitori.pagato, 10000); assert.equal(d.mesi[1].acquisti.importo, 10000)
  assert(d.senzaData.some(m => m.fonte === 'pagamenti_fornitori' && m.importo === 10000))
  f.pagamenti_fornitori.righe[0].dichiarazione_titolare.cumulativo = 60
  d = calcola(f, e, p); assert.equal(d.fornitori.pagato, 6000); assert.equal(d.fornitori.residuo, 4000)
})
test('scadenze: previsioni separate da costi e pagamenti, F24 riepilogativo escluso', () => {
  const { f, e } = fixture()
  e.scadenze.righe = [{ id: 'a', tipo: 'INPS', periodo: 'febbraio', dataScadenza: '2026-03-16', importoCentesimi: 10000, stato: 'Da pagare', includiNeiTotali: true }, { id: 'b', dataScadenza: '2026-03-16', importoCentesimi: 10000, includiNeiTotali: false }, { id: 'c', dataScadenza: '2026-03-16', importoCentesimi: 9000, stato: 'Pagato', includiNeiTotali: true }]
  const d = calcola(f, e, p); assert.equal(d.mesi[2].previsioni.importo, 10000); assert.equal(d.mesi[2].operai.importo, 0)
})
test('note credito e intervallo multianno: segni documentali corretti e 12 mesi per anno', () => {
  const f = fonti(), e = extra()
  f.fatture_fornitori.righe = [{ id: 'n', data_fattura: '2025-11-01', importo_totale: 20, tipo_documento: 'TD04' }, { id: 'x', data_fattura: '2026-11-01', importo_totale: 100 }]
  const d = calcola(f, e, { da: '2025-01-01', a: p.a }); assert.equal(d.mesi.length, 24); assert.equal(d.mesi[10].acquisti.importo, -2000); assert.equal(d.quadratura.ricevuteConSegno, 8000)
  assert.equal(calcola(f, e, p).mesi[10].acquisti.importo, 10000)
})
test('letture incomplete non autorizzano zero certificato; intervalli invalidi bloccati', () => {
  const f = fonti(), e = extraM1Vuoto(), d = calcola(f, e, p)
  assert.equal(d.disponibilita.maturato, false); assert.equal(d.disponibilita.previsioni, false); assert.equal(d.disponibilita.incassi, false)
  assert.throws(() => calcola(f, e, { da: '', a: p.a })); assert.throws(() => calcola(f, e, { da: '2000-01-01', a: p.a }))
})
test('acconti e incassi storici rimangono consultabili senza sommarli', () => {
  const f = fonti(), e = extra(); f.acconti_cantiere.righe = [{ id: 'a', importo: 100, data_incasso: '2026-02-01' }]; f.incassi_non_fatturati.righe = [{ id: 'i', importo: 100, data_incasso: '2026-02-01' }]
  const d = calcola(f, e, p); assert.equal(d.mesi[1].incassi.importo, 0); assert(d.movimenti.every(m => !m.sommabile))
})
function client(pagine) {
  const chiamate = []
  return { chiamate, from: fonte => ({ select: colonne => { chiamate.push({ fonte, colonne }); return { order: () => ({ range: (a, b) => { chiamate.at(-1).range = [a, b]; return Promise.resolve(pagine(a)) } }) } } }) }
}
test('lettore paginato: copertura completa, selezione minima senza segreti', async () => {
  const rows = Array.from({ length: 251 }, (_, i) => ({ id: String(i) }))
  const c = client(a => ({ data: rows.slice(a, a + 250), count: 251, error: null }))
  const r = await leggiFonteM1(c, 'rapportini'); assert.equal(r.stato, 'pronta'); assert.equal(r.righe.length, 251); assert.equal(c.chiamate.length, 2)
  assert(!Object.values(COLONNE_M1).some(v => /pin|foto|note|\*/i.test(v)))
})
test('ACL rifiutata, conteggio variato e duplicazione di pagina: STOP lettura, nessun retry', async () => {
  const a = client(() => ({ data: null, error: { code: '42501' }, count: null })); assert.equal((await leggiFonteM1(a, 'rapportini')).stato, 'errore'); assert.equal(a.chiamate.length, 1)
  const rows = Array.from({ length: 250 }, (_, i) => ({ id: String(i) }))
  const b = client(offset => ({ data: offset ? [{ id: '0' }] : rows, count: 251, error: null })); assert.equal((await leggiFonteM1(b, 'rapportini')).stato, 'parziale')
  const c = client(offset => ({ data: offset ? [] : rows, count: offset ? 252 : 251, error: null })); assert.equal((await leggiFonteM1(c, 'rapportini')).stato, 'parziale')
})
test('lettura senza RPC: nessun writer e scadenziario esplicitamente non disponibile', async () => {
  const c = client(() => ({ data: [], count: 0, error: null })); const e = await leggiExtraM1(c)
  assert.equal(c.chiamate.length, 2, 'Senza spese non si scaricano righe di acquisto'); assert.match(e.scadenze.errore, /non disponibile/)
  assert.equal(e.rapportino_prestazioni.stato, 'errore')
})

function lettoreSpese(collegamenti, rispondi) {
  const richieste = []
  const c = { from(tabella) { return { select(colonne, opzioni) {
    assert.equal(colonne, COLONNE_M1[tabella])
    assert.equal(opzioni.count, 'exact')
    if (tabella === 'fatture_fornitori_righe') return { in(campo, ids) {
      assert.equal(campo, 'id')
      richieste.push(ids)
      return rispondi(ids, richieste.length)
    } }
    const data = tabella === 'spese_impresa' ? collegamenti.map((riga_fattura_id, i) =>
      ({id:'s'+i, riga_fattura_id, fattura_id:'f', importo:1, data_documento:'2026-03-01'})) : []
    return { order: () => ({range: () => ({data,count:data.length,error:null})}) }
  } } } }
  return { c, richieste }
}
const idRiga = i => '00000000-0000-4000-8000-'+String(i).padStart(12,'0')
const risposta = ids => ({ data:ids.map(id => ({id,fattura_id:'f'})), count:ids.length, error:null })

test('Home ed Economia richiedono solo le righe citate, una volta per ID e con gruppi limitati',async()=>{
  const chiavi=Array.from({length:61},(_,i)=>idRiga(i))
  const {c,richieste}=lettoreSpese([...chiavi,chiavi[0],null],risposta)
  const e=await leggiExtraM1(c)
  assert.equal(e.fatture_fornitori_righe.stato,'pronta')
  assert.deepEqual(richieste.map(r=>r.length),[60,1])
  assert.deepEqual(richieste.flat(),chiavi)
  assert.equal(e.fatture_fornitori_righe.righe.length,61)
  await leggiExtraM1(c)
  assert.deepEqual(richieste.slice(2).flat(),chiavi,'nessun riuso di dati non riconfermati')
})
test('Il quadro conserva le anomalie, anche con una riga cancellata o non accessibile',async()=>{
  const ids=[idRiga(1),idRiga(2)]
  const {c}=lettoreSpese(ids,()=>risposta([ids[0]]))
  const e=await leggiExtraM1(c)
  const { f }=fixture()
  assert(calcola(f,e,p).avvisi.some(x=>x.includes('spese_impresa/s1: collegamento da verificare')))
  for(const leggi of [()=>risposta([ids[0],ids[0]]),()=>risposta([idRiga(3)]),()=>({...risposta(ids),count:3}),()=>({error:{code:'42501'}})]){
    const dati=await leggiExtraM1(lettoreSpese(ids,leggi).c)
    assert.notEqual(dati.fatture_fornitori_righe.stato,'pronta')
  }
  const parziale=await leggiExtraM1(lettoreSpese(Array.from({length:62},(_,i)=>idRiga(i)),
    (gruppo,n)=>n===1?risposta(gruppo):{error:{code:'42501'}}).c)
  assert.equal(parziale.fatture_fornitori_righe.stato,'parziale')
  assert.equal(parziale.fatture_fornitori_righe.righe.length,60)
})
