import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {createElement as h} from 'react'
import {renderToStaticMarkup as render} from 'react-dom/server'

const js=buildSync({stdin:{resolveDir:fileURLToPath(new URL('../app',import.meta.url)),contents:`
  export * from './engines/interventi/manutenzioni'
  export {nuovoIntervento, valoriIntervento} from './engines/interventi/chiamate'
  export {default as ManutenzioniProgrammate} from './components/ManutenzioniProgrammate'
`},write:false,bundle:true,platform:'node',format:'cjs',packages:'external',jsx:'automatic',outfile:'manutenzioni.js'})
const modulo={exports:{}}
new Function('module','require',js.outputFiles[0].text)(modulo,createRequire(import.meta.url))
const {nuovoPiano,oggiRoma,pianoValido,statoPiano,completaPiano,bozzaDaPiano,bozzaAvviso,canaliAvviso,
  nuovoIntervento,valoriIntervento,ManutenzioniProgrammate}=modulo.exports

const piano=Object.freeze({...nuovoPiano(),cliente:'Cliente di prova',telefono:'320 000 0000',
  indirizzo:'Via di prova 1',email:'cliente+prova@example.test',lavoro:'Manutenzione caldaia',
  prossima:'2024-01-31',avvisata:'2024-01-31',revisione:2})

test('Un piano richiede cliente, lavoro e data. I recapiti sono facoltativi',()=>{
  const nuovo=nuovoPiano()
  assert.notEqual(nuovo.id,piano.id)
  assert.equal(pianoValido(nuovo),false)
  assert.equal(pianoValido({...nuovo,cliente:'Prova',lavoro:'Caldaia',prossima:'2024-02-29'}),true)
  for(const [mesi,anticipo] of [[1,0],[120,365]]) assert.ok(pianoValido({...piano,mesi,anticipo}))
  for(const campi of [
    {cliente:'  '},{lavoro:'  '},{cliente:'c'.repeat(161)},{lavoro:'l'.repeat(351)},
    {telefono:'3'.repeat(61)},{indirizzo:'a'.repeat(251)},{email:'nome senza dominio'},
    {mesi:0},{mesi:121},{mesi:1.5},{anticipo:-1},{anticipo:366},{anticipo:2.5},
    {prossima:'2023-02-29',avvisata:''},{prossima:'0000-01-01',avvisata:''},
    {ultima:piano.prossima},{ultima:'2025-01-01'},{avvisata:'2024-01-30'},
    {revisione:-1},{id:'x'},{attiva:1}
  ]) assert.equal(pianoValido({...piano,...campi}),false,JSON.stringify(campi))
})

test('Scadenze inclusive anche a cavallo dell’anno e del cambio d’ora',()=>{
  const p={...piano,prossima:'2027-01-01',anticipo:2,avvisata:''}
  assert.equal(statoPiano(p,'2026-12-29'),'futura')
  assert.equal(statoPiano(p,'2026-12-30'),'in_scadenza')
  assert.equal(statoPiano({...p,anticipo:0},'2026-12-31'),'futura')
  assert.equal(statoPiano({...p,anticipo:0},'2027-01-01'),'in_scadenza')
  assert.equal(statoPiano(p,'2027-01-02'),'scaduta')
  assert.equal(statoPiano({...p,attiva:false},'2027-01-02'),'sospesa')
  assert.equal(statoPiano({...p,prossima:'2024-10-28'},'2024-10-26'),'in_scadenza')
  assert.equal(statoPiano({...p,prossima:'2024-04-01'},'2024-03-30'),'in_scadenza')
  assert.throws(()=>statoPiano(p,'2024-04-31'))
})

test('Il rinnovo decorre dal lavoro eseguito e si ferma all’ultimo giorno dei mesi corti',()=>{
  for(const [eseguita,mesi,prossima] of [
    ['2023-01-31',1,'2023-02-28'],['2024-01-31',1,'2024-02-29'],
    ['2024-02-29',12,'2025-02-28'],['2024-02-29',48,'2028-02-29'],
    ['2024-12-31',2,'2025-02-28'],['2024-11-30',3,'2025-02-28'],
    ['2024-02-15',12,'2025-02-15'],['2024-03-31',120,'2034-03-31']
  ]) {
    const p=Object.freeze({...piano,mesi})
    const esito=completaPiano(p,eseguita)
    assert.deepEqual(esito,{...p,ultima:eseguita,prossima,avvisata:''})
    assert.ok(pianoValido(esito))
    assert.throws(()=>completaPiano(esito,eseguita))
    assert.throws(()=>completaPiano(esito,'2020-02-01'))
  }
  for(const giorno of ['','2024-04-31','9999-12-31']) assert.throws(()=>completaPiano(piano,giorno))
  assert.throws(()=>completaPiano({...piano,attiva:false},'2024-01-31'))
  assert.throws(()=>completaPiano({...piano,mesi:0},'2024-01-31'))
})

test('Il richiamo prepara una nuova scheda senza fatture, materiali, costi, ricavi o incassi ereditati',()=>{
  const voce=bozzaDaPiano({...piano,prezzo:999,ore:8,tariffa:70,diritto:35,costo_ora:45,
    fattura:'F-1',stato:'incassato',documenti:[{costo:100}],note:'Note riservate'})
  assert.notEqual(voce.id,piano.id)
  assert.deepEqual(voce,{...nuovoIntervento(),id:voce.id,cliente:piano.cliente,telefono:piano.telefono,
    indirizzo:piano.indirizzo,descrizione:piano.lavoro,giorno:piano.prossima})
  const valori=valoriIntervento(voce,[{intervento_id:piano.id,costo:20,ricarico:10}])
  assert.equal(valori.costo,0)
  assert.equal(valori.ricavo,0)
  assert.equal(valori.margine,0)
  assert.throws(()=>bozzaDaPiano({...piano,attiva:false}))
  assert.throws(()=>bozzaDaPiano({...piano,prossima:''}))
})

test('L’avviso contiene solo cliente, lavoro e scadenza. La modifica del testo non aggiunge destinatari',()=>{
  const bozza=bozzaAvviso(piano)
  for(const voce of [piano.cliente,piano.lavoro,'31/01/2024']) assert.ok(bozza.includes(voce))
  for(const voce of [piano.telefono,piano.indirizzo,piano.email,piano.id]) assert.ok(!bozza.includes(voce))
  const testo='È disponibile? A+B &bcc=terzo@example.test #3\r\nCc: terzo@example.test'
  const {sms,whatsapp,email}=canaliAvviso(piano,testo)
  for(const [link,destinatario,parametri] of [
    [sms,'sms:+393200000000',[['body',testo]]],
    [whatsapp,'https://wa.me/393200000000',[['text',testo]]],
    [email,'mailto:'+piano.email,[['subject','Promemoria manutenzione'],['body',testo]]]
  ]) {
    const url=new URL(link)
    assert.equal(link.split('?')[0],destinatario)
    assert.equal(url.hash,'')
    assert.deepEqual([...url.searchParams],parametri)
  }
  assert.deepEqual(canaliAvviso({...piano,attiva:false},testo),{})
  assert.deepEqual(canaliAvviso(piano,'   '),{})
})

test('SMS e WhatsApp usano un solo numero con prefisso internazionale, senza duplicare il +39',()=>{
  for(const [telefono,previsto] of [
    ['095/1234567','390951234567'],['+39 (095) 1234567','390951234567'],['0039 3200000000','393200000000'],
    ['393200000000','393200000000'],['391 000 0000','393910000000'],
    ['0049 (30) 0000000','49300000000'],['+44 7700 900123','447700900123']
  ]) {
    const link=canaliAvviso({...piano,telefono,email:''},'Test')
    assert.deepEqual(link,{sms:'sms:+'+previsto+'?body=Test',whatsapp:'https://wa.me/'+previsto+'?text=Test'},telefono)
  }
})

test('Recapiti multipli o manipolati non generano collegamenti',()=>{
  for(const telefono of ['','123','1234567890','3200000000,3200000001','3200000000;3200000001',
    '3200000000 / 3200000001','3200000000?body=altro','3200000000%2C3200000001']) {
    assert.deepEqual(canaliAvviso({...piano,email:'',telefono},'Prova'),{},telefono)
  }
  for(const email of ['','a@example.test,b@example.test','a@example.test;b@example.test',
    'a@example.test?bcc=b@example.test','a@example.test\r\nCc:b@example.test','a%2Cb@example.test']) {
    assert.deepEqual(canaliAvviso({...piano,email,telefono:''},'Prova'),{},email)
  }
})

test('Il registro elenca le scadenze in ordine. Nessun contatto, salvataggio o intervento automatico',()=>{
  const oggi=oggiRoma()
  const elenco=[
    {...nuovoPiano(),cliente:'Cliente B',lavoro:'Revisione',prossima:oggi},
    {...nuovoPiano(),cliente:'Cliente C',lavoro:'Controllo',prossima:'9999-12-31',attiva:false},
    {...piano,cliente:'Cliente A'}
  ]
  const inatteso=()=>assert.fail('Operazione inattesa durante l’apertura del registro')
  const markup=render(h(ManutenzioniProgrammate,{interventi:[],onIntervento:inatteso,onAgenda:inatteso,
    archivio:{piani:Object.freeze(elenco),caricamento:false,errore:'',ricarica:inatteso,salva:inatteso}}))
  const righe=markup.match(/<article\b[^>]*>[\s\S]*?<\/article>/g)
  assert.equal(righe.length,3)
  assert.match(righe[0],/Cliente A.*Scaduta.*Cliente avvisato.*Gestisci avviso/)
  assert.match(righe[1],/Cliente B.*In scadenza.*Prepara avviso.*Prepara intervento.*Segna eseguita/)
  assert.match(righe[2],/Cliente C.*Sospesa.*Riprendi/)
  assert.match(righe[0],/Apri in Agenda/)
  assert.match(righe[1],/Apri in Agenda/)
  assert.doesNotMatch(righe[2],/Apri in Agenda|Prepara avviso|Prepara intervento|Segna eseguita/)
  assert.doesNotMatch(markup,/href=|wa\.me|mailto:|sms:/)
})

test('Ritorno dall’Agenda per ID anche con omonimi, scadenze precedenti e piani sospesi',()=>{
  const inatteso=()=>assert.fail('Nessuna operazione automatica')
  const sospesa={...piano,id:crypto.randomUUID(),attiva:false,lavoro:'Manutenzione impianto'}
  const mostra=id=>render(h(ManutenzioniProgrammate,{interventi:[],onAgenda:inatteso,onIntervento:inatteso,
    daAgenda:{id,scadenza:'2023-01-31',chiudi:inatteso},
    archivio:{piani:[piano,sospesa],caricamento:false,errore:'',ricarica:inatteso,salva:inatteso}}))
  const vista=mostra(sospesa.id)
  assert.match(vista,/Mostra tutte le manutenzioni/)
  assert.match(vista,/31\/01\/2023.*31\/01\/2024/)
  assert.match(vista,/Manutenzione impianto/)
  assert.doesNotMatch(vista,/Apri in Agenda|Manutenzione caldaia/)
  const assente=mostra(crypto.randomUUID())
  assert.match(assente,/non è disponibile nel registro/)
  assert.doesNotMatch(assente,/<article/)
})
