import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {fileURLToPath} from 'node:url'

const modulo=buildSync({entryPoints:[fileURLToPath(new URL('../app/engines/interventi/promemoria.ts',import.meta.url))],
  write:false,bundle:true,platform:'node',format:'esm'})
const {iniziale,controlla,sposta,ripetizioni,limiteSuggerito,parametri,primaDi,dataOra}=
  await import('data:text/javascript;base64,'+Buffer.from(modulo.outputFiles[0].contents).toString('base64'))
const attivo={ok:true,modo:'standard',giorno:'2027-01-02',attivo:true,fermato:false,anticipo:0,da:null,ogni:0,fino:null}
const ripeti={modo:'personalizzato',da:'2027-01-02T08:30',ogni:15,fino:'2027-01-02T09:00'}

test('Agenda · proposta 30 min prima, ora italiana, con passaggio di anno',()=>{
  assert.equal(iniziale(attivo,'2027-01-02T09:00').da,ripeti.da)
  assert.equal(primaDi('2027-01-01T00:15',30),'2026-12-31T23:45')
  assert.equal(primaDi('2027-01-02T09:12',30),'2027-01-02T08:30')
  assert.equal(iniziale({...attivo,...ripeti},'2027-01-02T14:00').da,ripeti.da)
  assert.equal(iniziale(attivo,'T09:30').da,'2027-01-02T08:00')
  assert.equal(dataOra(ripeti.da),'02/01/2027 alle 08:30')
})
test('Manutenzione · anticipo standard e periodicità della scheda invariati',()=>{
  const annuale={...attivo,anticipo:15,mesi:12}
  assert.deepEqual(iniziale(annuale),{modo:'standard',da:'2026-12-18T08:00',ogni:0,fino:''})
  assert.equal(annuale.mesi,12)
  assert.equal(sposta('2024-02-29T08:00',1440),'2024-03-01T08:00')
  assert.equal(sposta('2027-03-27T09:00',1440),'2027-03-28T09:00')
})
test('Limite proposto dopo due richiami, anche tra due giorni o due settimane',()=>{
  assert.equal(limiteSuggerito(ripeti.da,15),ripeti.fino)
  assert.equal(limiteSuggerito('2027-01-02T23:45',30),'2027-01-03T00:45')
  assert.equal(limiteSuggerito(ripeti.da,10080),'2027-01-16T08:30')
  for(const [ogni] of ripetizioni) {
    assert.equal(controlla({...ripeti,ogni,fino:limiteSuggerito(ripeti.da,ogni)},attivo.giorno),'')
  }
})
test('Rifiuta giornate impossibili, quarti non validi, intervalli o termini incoerenti',()=>{
  for(const patch of [{da:''},{da:'2027-02-29T11:00'},{da:'2027-01-03T09:10'},{da:'2027-01-02T25:00'},
    {da:'2025-01-01T08:00',ogni:0},{ogni:10},{ogni:-15},{ogni:10095},{ogni:NaN},
    {fino:''},{fino:'2027-01-02T08:30'},{fino:'2027-01-02T09:12'},{fino:'2028-01-04T08:45'}]){
    assert.ok(controlla({...ripeti,...patch},attivo.giorno),JSON.stringify(patch))
  }
})
test('Il salvataggio contiene solo i parametri pertinenti alla nuova modalità',()=>{
  assert.deepEqual(parametri({...ripeti,cliente:'Ignorato'}),{p_modo:'personalizzato',p_da:ripeti.da,p_ogni:15,p_fino:ripeti.fino})
  assert.equal(parametri({...ripeti,ogni:0}).p_fino,null)
  for(const modo of ['standard','spento']){
    assert.deepEqual(parametri({...ripeti,modo}),{p_modo:modo,p_da:null,p_ogni:0,p_fino:null})
  }
})
