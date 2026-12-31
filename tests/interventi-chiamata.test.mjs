import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID as uuid} from 'node:crypto'
import {buildSync} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {createElement as h} from 'react'
import {renderToStaticMarkup as render} from 'react-dom/server'

const js=buildSync({stdin:{resolveDir:fileURLToPath(new URL('../app',import.meta.url)),contents:`
  export * from './engines/interventi/chiamate'
  export * from './components/InterventiChiamata'
  export {default as DettaturaNote} from './components/DettaturaNote'
  export {totaliPersonali} from './engines/fatture/spesePersonali'
`},write:false,bundle:true,platform:'node',format:'cjs',packages:'external',jsx:'automatic',outfile:'interventi.js'})
const modulo={exports:{}}
new Function('module','require',js.outputFiles[0].text)(modulo,createRequire(import.meta.url))
const {anteprima,perRiga,residuoPersonale,totaliPersonali,nuovoIntervento,prezzoMateriale,valoriIntervento,
  leggiInterventi,assegnaMateriale,annullaMateriale,InterventiChiamata,RiepilogoChiamate}=modulo.exports

const i={...nuovoIntervento(),cliente:'Cliente demo',numero:'INT-2026-001',revisione:1,descrizione:'Riparazione',
  ore:1.75,tariffa:30,costo_ora:18,diritto:20,stato:'da_fatturare',giorno:'2026-12-10'}
const r={fattura_id:uuid(),riga_id:uuid(),originale:3,totale:23.97,personale:1,origine:'personale',descrizione:'Ricambio demo'}
const s={...r,tipo:'personale',quota:0,uscita:null}
const m={...r,id:uuid(),intervento_id:i.id,data:'2026-12-12T12:15:00Z',unita:'PZ',costo:7.99,ricarico:20,quantita:1,annullato:false}
test('Dettatura nella descrizione di un intervento nuovo o esistente, anche senza servizio vocale',()=>{
  for(const voce of [nuovoIntervento(),i]){
    const form=render(h(modulo.exports.ModuloIntervento,{voce,materiali:[],onChiudi(){},onSalva(){}}))
    assert.match(form,/Descrizione del lavoro<textarea[^>]*maxLength="1000"[^>]*>/i)
    assert.match(form,/<\/textarea><\/label><div[^>]*><button type="button" data-guida="ho-detta-intervento"[^>]+disabled=""/)
    assert.equal(form.match(/Detta descrizione/g)?.length,1)
    assert.match(form,/Dettatura non disponibile.*microfono della tastiera/)
    assert.doesNotMatch(form,/Detta note/)
    if(voce.revisione) assert.match(form,/Riparazione<\/textarea>/)
  }
})
test('Nelle Attività rimangono il pulsante e la guida per le note',()=>{
  const note=render(h(modulo.exports.DettaturaNote,{onText(){},onActiveChange(){}}))
  assert.match(note,/data-guida="at-detta"/)
  assert.match(note,/Detta note/)
  assert.doesNotMatch(note,/Detta descrizione/)
})
const documento={id:uuid(),impronta:'a'.repeat(64),riga:1,tipo:'scontrino',riferimento:'Acquisto di prova',
  unita:'pz',descrizione:'Raccordo',quantita:3,costo:10.50,ricarico:20}
const tecnico={...i,telefono:'+39 (095) 123 4567',ruolo:'tecnico',addetto:'Nome di prova',documenti:[documento]}
test('Il telefono apre il numero nel dialer dal modulo e dalla scheda senza chiamate automatiche',()=>{
  const props={voce:tecnico,interventi:[tecnico],apri:i.id,materiali:[],onSalva(){},onChiudi(){}}
  for(const component of [modulo.exports.ModuloIntervento,InterventiChiamata]){
    const testo=render(h(component,props))
    assert.equal(testo.match(/href="tel:\+390951234567"/g)?.length,1)
    assert.match(testo,/aria-label="Chiama \+39 \(095\) 123 4567"/)
    assert.match(testo,/Nome di prova/)
  }
  for(const telefono of ['','testo 1234','+123;*#','123 +456','123,456','-','00']){
    assert.doesNotMatch(render(h(modulo.exports.ModuloIntervento,{...props,voce:{...tecnico,telefono}})),/href="tel:/)
  }
})
test('Google Maps riceve solo la destinazione nel modulo e nella scheda salvata',()=>{
  const indirizzo="Via dell’Unità & Libertà, 15/A + 2 #3, Città di prova"
  const voce={...tecnico,indirizzo:'  '+indirizzo+'  ',note:'Nota interna'}
  const props={voce,interventi:[voce],apri:voce.id,materiali:[],onSalva(){},onChiudi(){}}
  for(const component of [modulo.exports.ModuloIntervento,InterventiChiamata]){
    const testo=render(h(component,props))
    const links=testo.match(/<a\b[^>]*data-guida="ho-mappa-intervento"[^>]*>[\s\S]*?<\/a>/g)
    assert.equal(links?.length,1)
    const link=links[0].replaceAll('&amp;','&')
    const url=new URL(link.match(/href="([^"]+)"/)[1])
    assert.equal(url.origin+url.pathname,'https://www.google.com/maps/dir/')
    assert.equal(url.hash,'')
    assert.deepEqual([...url.searchParams],[['api','1'],['destination',indirizzo]])
    assert.match(link,/target="_blank"/)
    assert.match(link,/rel="noopener noreferrer"/)
    assert.ok(link.includes(component===InterventiChiamata ? '>'+indirizzo+'<' : '>Apri in Google Maps<'))
    assert.equal(testo.match(/href="tel:/g)?.length,1)
  }
})
test('Con indirizzo vuoto o composto solo da spazi il collegamento a Maps è assente',()=>{
  for(const indirizzo of ['', '  ', '\t\u00a0']){
    const voce={...i,indirizzo}
    for(const component of [modulo.exports.ModuloIntervento,InterventiChiamata]){
      const testo=render(h(component,{voce,interventi:[voce],apri:i.id,materiali:[],onSalva(){},onChiudi(){}}))
      assert.doesNotMatch(testo,/google\.com\/maps|ho-mappa-intervento/)
    }
  }
})
test('Registro, filtri, importazione in scheda e collegamento successivo',()=>{
  const props={interventi:[tecnico],materiali:[],onSalva(){},onAnnulla(){},onFatture(){}}
  const registro=render(h(InterventiChiamata,props))
  for(const t of ['Registro interventi su chiamata','Tecnico o operaio','Nome di prova','Dal','Al','1,75'])assert.ok(registro.includes(t),t)
  const nuovo=render(h(InterventiChiamata,{...props,apri:'nuovo'}))
  for(const t of ['Importa scontrino o fattura','Scatta foto','Salva e apri Registro fatture','Ruolo dell’addetto','Detta descrizione'])assert.ok(nuovo.includes(t),t)
  const scheda=render(h(InterventiChiamata,{...props,apri:i.id}))
  for(const t of ['Aggiungi da fattura','Raccordo','Acquisto di prova','12,60'])assert.ok(scheda.includes(t),t)
})
test('Costo totale documento una volta, ricarico solo sul cliente e prezzo fisso rispettato',()=>{
  const v=valoriIntervento({...tecnico,prezzo:60},[m])
  assert.equal(v.costoMateriali,18.49)
  assert.equal(v.venditaMateriali,22.19)
  assert.equal(v.ricavo,60)
  assert.equal(v.margine,10.01)
})
test('Il lettore blocca doppioni fra schede, dati extra, file e valori incongrui prima della scrittura',async()=>{
  const salva=async voce=>modulo.exports.salvaIntervento({rpc(){throw Error('Scrittura inattesa')}},voce)
  for (const patch of [{ruolo:''},{addetto:''},{documenti:[documento,{...documento,id:uuid()}]},
    ...[{file:'foto'},{costo:-1},{ricarico:1001},{quantita:0},{impronta:'x'},{riga:1.5}].map(delta=>({documenti:[{...documento,...delta}]}))])
    await assert.rejects(salva({...tecnico,...patch}),/Controlla/)
  const db={rpc:async()=>({data:{interventi:[tecnico,{...tecnico,id:uuid()}],materiali:[]}})}
  await assert.rejects(leggiInterventi(db),/verificabile/)
  await assert.rejects(assegnaMateriale(db,tecnico,r,undefined,1,0,uuid()),/Scegli/)
})
test('Trasferimento parziale personale, seconda chiamata, annullamento e ripristino delle quote',()=>{
  const secondo={...m,id:uuid(),intervento_id:uuid(),quantita:2,costo:15.98}
  const residuo=movimenti=>residuoPersonale(s,perRiga(movimenti).get(r.riga_id))
  assert.equal(totaliPersonali([residuo([m])]).personale,1598)
  assert.equal(residuo([m,secondo]),undefined)
  assert.equal(residuo([{...m,annullato:true},secondo]).totale,7.99)
  assert.equal(residuo([{...m,annullato:true}]).totale,23.97)
  assert.equal(residuo([{...m,origine:'libera'}]),undefined)
  assert.throws(()=>perRiga([m,secondo,{...m,id:uuid()}]),/incoerenti/)
})
test('Il costo e il ricarico non si sommano due volte e un prezzo fisso prevale sul calcolato',()=>{
  const movimenti=[m,{...m,annullato:true},{...m,intervento_id:uuid()}]
  assert.equal(prezzoMateriale(m),9.59)
  assert.deepEqual(valoriIntervento(i,movimenti),{costoMateriali:7.99,venditaMateriali:9.59,
    costoLavoro:31.5,venditaLavoro:52.5,costo:39.49,proposto:82.09,ricavo:82.09,margine:42.6})
  assert.equal(valoriIntervento({...i,prezzo:70},movimenti).margine,30.51)
  assert.equal(valoriIntervento({...i,prezzo:0},movimenti).margine,-39.49)
})
test('Solo quantità disponibili, frazioni esatte e arrotondamento del centesimo finale',()=>{
  assert.equal(anteprima({...r,totale:10.86499999999999,originale:2},undefined,1,0).costo,5.44)
  assert.equal(anteprima({...r,totale:0.01,originale:0.2},undefined,0.1,0).costo,0.01)
  const uso=perRiga([m]).get(r.riga_id)
  assert.deepEqual(anteprima(r,uso,2,20),{usata:1,costo:15.98,prezzo:19.18,residuo:0,importoResiduo:0})
  for(const [q,ric] of [[0,0],[2.01,0],[0.0000001,0],[1,-1],[1,1000.01],[1,2.001],[NaN,10]])assert.equal(anteprima(r,uso,q,ric),undefined)
})
test('Trasferimenti vietati su lavori chiusi, nessuna scrittura in caso di dati locali non validi',async()=>{
  let n=0
  const db={rpc:async()=>{n++;return {error:{code:'40001'}}}}
  for(const stato of ['fatturato','incassato']){
    await assert.rejects(assegnaMateriale(db,{...i,stato},r,undefined,1,20,m.id))
    await assert.rejects(annullaMateriale(db,m,{...i,stato}))
  }
  assert.equal(n,0)
  await assert.rejects(assegnaMateriale(db,i,r,undefined,1,20,m.id),/cambiati/)
  assert.equal(n,1)
})
test('Dati duplicati, mancanti o di altra origine non producono un registro apparentemente valido',async()=>{
  const leggi=(interventi,materiali)=>leggiInterventi({rpc:async()=>({data:{interventi,materiali}})})
  assert.deepEqual(await leggi([i],[m]),{interventi:[i],materiali:[m]})
  for(const args of [[[i,i],[]],[[i],[m,m]],[[],[m]],[[{...i,giorno:'2026-02-31'}],[]],[[i],[{...m,ricarico:1001}]]])
    await assert.rejects(leggi(...args),/verificabile/)
})
test('Home, accesso rapido, dati del cliente e blocco dei materiali fatturati',()=>{
  const props={interventi:[i],materiali:[m],onApri(){},onSalva(){},onAnnulla(){},onAgenda(){},onFatture(){}}
  const home=render(h(RiepilogoChiamate,props))
  assert.match(home,/42,60/);assert.match(home,/Nuovo intervento/)
  assert.match(render(h(InterventiChiamata,{...props,apri:'nuovo'})),/Descrizione del lavoro/)
  const dettaglio=render(h(InterventiChiamata,{...props,apri:i.id}))
  for(const t of ['Apri in Agenda','Aggiungi da fattura','Annulla trasferimento','Ricambio demo','82,09'])assert.ok(dettaglio.includes(t))
  const chiusa=render(h(InterventiChiamata,{...props,interventi:[{...i,stato:'incassato'}],apri:i.id}))
  assert.doesNotMatch(chiusa,/Aggiungi da fattura|Annulla trasferimento/)
})
