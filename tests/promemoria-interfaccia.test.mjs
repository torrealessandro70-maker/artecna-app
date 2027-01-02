import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {setImmediate as prossimoTurno} from 'node:timers/promises'
import {Children,createElement as h,Fragment,isValidElement} from 'react'
import {renderToStaticMarkup as render} from 'react-dom/server'

// Intercetta anche l'import dinamico del client. Nessun accesso al database o alla rete.
const js=buildSync({stdin:{resolveDir:fileURLToPath(new URL('../app',import.meta.url)),contents:`
  export {nuovoIntervento} from './engines/interventi/chiamate'
  export {nuovoPiano} from './engines/interventi/manutenzioni'
  export {bozzaAgendaIntervento,bozzaAgendaManutenzione} from './components/agenda/interventoAgenda'
  export {default as PromemoriaRegistro} from './components/PromemoriaRegistro'
  export {InterventiChiamata} from './components/InterventiChiamata'
  export {default as Popup} from './components/agenda/PopupNuovaAttivita'
  export {default as Manutenzioni} from './components/ManutenzioniProgrammate'
`},write:false,bundle:true,platform:'node',format:'cjs',packages:'external',outfile:'prova.js',
  jsx:'transform',jsxFactory:'creaElemento',jsxFragment:'frammento',
  external:['*/supabaseClient'],supported:{'dynamic-import':false}})
const carica=new Function('module','require','creaElemento','frammento','fetch',js.outputFiles[0].text)
const richiedi=createRequire(import.meta.url)
const inatteso=()=>assert.fail('Operazione inattesa durante la prova dei promemoria')
const giorno='2027-01-02'
const testo=figli=>Children.toArray(figli).map(f=>isValidElement(f)?testo(f.props.children):f).join('')

function ambiente(){
  const modulo={exports:{}}, chiamate=[], pulsanti=[], moduli=[], promemoria=[]
  const supabase={rpc:async(nome,parametri)=>{
    chiamate.push({nome,parametri})
    return {data:{ok:true,giorno,revisione:0,modo:'standard',da:null,ogni:0,fino:null,
      fermato:false,attivo:true,anticipo:0},error:null}
  }}
  // Mantieni gli handler React reali anche dopo il rendering statico.
  function creaElemento(tipo,props,...figli){
    const elemento=h(tipo,props,...figli)
    if(tipo===modulo.exports.PromemoriaRegistro) promemoria.push(elemento.props)
    if(tipo==='form') moduli.push(elemento.props)
    if(tipo==='button' && /Avviso da/i.test(testo(figli))) pulsanti.push(elemento.props)
    return elemento
  }
  carica(modulo,nome=>nome.endsWith('/supabaseClient')?{supabase}:richiedi(nome),creaElemento,Fragment,inatteso)
  async function mostra(componente,props,numero){
    pulsanti.length=moduli.length=promemoria.length=0
    const html=render(h(componente,props))
    await prossimoTurno()
    assert.deepEqual(chiamate,[],'Nessuna richiesta al caricamento')
    assert.equal(promemoria.length,numero)
    assert.equal(pulsanti.length,numero)
    assert.equal(new Set(pulsanti.map(p=>p['aria-controls'])).size,numero)
    for(const pulsante of pulsanti){
      assert.match(testo(pulsante.children),/Avviso da.*Ripeti/i)
      assert.equal(pulsante.type,'button')
      assert.equal(pulsante['aria-expanded'],false)
      assert.ok(html.includes('id="'+pulsante['aria-controls']+'"'))
      assert.ok(!pulsante.disabled)
    }
    return html
  }
  async function apri(tipo,id,indice=0){
    // Anche un doppio tocco durante il caricamento deve produrre una sola lettura.
    pulsanti[indice].onClick()
    pulsanti[indice].onClick()
    await prossimoTurno()
    assert.deepEqual(chiamate,[{nome:'promemoria_registro_v1',parametri:{p_tipo:tipo,p_id:id,p_azione:'leggi'}}])
  }
  const intervento=Object.freeze({...modulo.exports.nuovoIntervento(),numero:'INT-2027-001',revisione:1,
    cliente:'Cliente di prova',giorno,ore:5,descrizione:'Installazione termosifone',stato:'da_eseguire'})
  return {...modulo.exports,intervento,mostra,apri,moduli,promemoria}
}

test('Interventi · comando unico sulla scheda salvata da eseguire, escluso dalle altre viste',async()=>{
  const {InterventiChiamata,intervento,mostra,apri}=ambiente()
  const props={interventi:[intervento],materiali:[],onAgenda:inatteso,onFatture:inatteso,onAnnulla:inatteso,onSalva:inatteso}
  await mostra(InterventiChiamata,props,0)
  await mostra(InterventiChiamata,{...props,apri:'nuovo'},0)
  for(const stato of ['da_fatturare','fatturato','incassato']){
    await mostra(InterventiChiamata,{...props,apri:intervento.id,interventi:[{...intervento,stato}]},0)
  }
  const html=await mostra(InterventiChiamata,{...props,apri:intervento.id},1)
  assert.match(html,/Apri in Agenda/)
  assert.match(html,/Aggiungi da fattura/)
  await apri('interventi',intervento.id)
})

test('Agenda · il comando richiede un collegamento al registro interventi',async()=>{
  const {Popup,bozzaAgendaIntervento,intervento,mostra}=ambiente()
  const bozza=await bozzaAgendaIntervento('utente',intervento)
  const base={aperto:true,operai:[],tasks:[],opzioniCollegamento:[],buttonPrimary:{},buttonSecondary:{},
    onChiudi:inatteso,onSalva:inatteso}
  await mostra(Popup,base,0)
  for(const collegamento of [undefined,{...bozza.collegamento,id:''},{tipo:'cliente',id:intervento.id,etichetta:'Cliente'}]){
    await mostra(Popup,{...base,attivitaInModifica:{...bozza,collegamento}},0)
  }
  await mostra(Popup,{...base,bozzaIntervento:bozza,aperto:false},0)
  await mostra(Popup,{...base,attivitaInModifica:bozza},1)
})

for(const modifica of [false,true]) test('Agenda · il promemoria non salva né chiude '+(modifica?'l’appuntamento esistente':'la bozza'),async()=>{
  const {Popup,bozzaAgendaIntervento,intervento,mostra,apri,moduli,promemoria}=ambiente()
  const bozza=await bozzaAgendaIntervento('utente',intervento)
  const voce=modifica?{...bozza,data:'2027-01-03',ora:'15:30',oraFine:'16:30',titolo:'Orario concordato'}:bozza
  const salvate=[]
  const html=await mostra(Popup,{aperto:true,operai:[],tasks:[],opzioniCollegamento:[],buttonPrimary:{},
    buttonSecondary:{},bozzaIntervento:bozza,attivitaInModifica:modifica?voce:null,
    onChiudi:inatteso,onSalva:dato=>salvate.push(dato)},1)
  assert.equal(moduli.length,1)
  assert.equal(html.match(/type="submit"/g)?.length,1)
  assert.match(html,modifica?/Salva modifiche/:/Salva attività/)
  assert.match(html,/Intervento collegato/)
  assert.equal(promemoria[0].appuntamento,voce.data+'T'+voce.ora)
  assert.notEqual(voce.id,intervento.id)
  await apri('interventi',intervento.id)
  assert.deepEqual(salvate,[])
  moduli[0].onSubmit({preventDefault(){}})
  assert.equal(salvate.length,1)
  for(const chiave of ['id','collegamento','data','ora','oraFine','titolo','descrizione']){
    assert.deepEqual(salvate[0][chiave],voce[chiave],chiave)
  }
})

test('Agenda · la manutenzione spostata mantiene ID e scadenza del registro per il promemoria',async()=>{
  const {Popup,nuovoPiano,bozzaAgendaManutenzione,mostra,apri,promemoria}=ambiente()
  const piano={...nuovoPiano(),revisione:1,cliente:'Prova',lavoro:'Caldaia',prossima:giorno}
  const voce=await bozzaAgendaManutenzione('utente',piano)
  await mostra(Popup,{aperto:true,operai:[],tasks:[],opzioniCollegamento:[],buttonPrimary:{},buttonSecondary:{},
    attivitaInModifica:{...voce,data:'2027-01-05',ora:'15:30',oraFine:'16:30'},onChiudi:inatteso,onSalva:inatteso},1)
  assert.equal(promemoria[0].appuntamento,'2027-01-05T15:30')
  assert.equal(promemoria[0].scadenza,piano.prossima)
  await apri('manutenzioni',piano.id)
})

test('Manutenzioni · un comando per ogni piano attivo e non avvisato, distinto dagli avvisi al cliente',async()=>{
  const {Manutenzioni,nuovoPiano,mostra,apri}=ambiente()
  const piano=(cliente,extra={})=>Object.freeze({...nuovoPiano(),revisione:1,cliente,lavoro:'Controllo',
    telefono:'3200000000',email:'esempio@example.test',prossima:giorno,...extra})
  const prima=piano('A'), seconda=piano('B'), avvisata=piano('C',{avvisata:giorno}), sospesa=piano('D',{attiva:false})
  const piani=Object.freeze([sospesa,seconda,avvisata,prima])
  const html=await mostra(Manutenzioni,{interventi:[],onIntervento:inatteso,
    archivio:{piani,caricamento:false,errore:'',salva:inatteso,ricarica:inatteso}},2)
  const righe=html.match(/<article\b[^>]*>[\s\S]*?<\/article>/g)
  assert.equal(righe.length,4)
  for(const riga of righe.slice(0,2)){
    assert.equal(riga.replace(/<[^>]*>/g,'').match(/Avviso da/gi)?.length,1)
    assert.match(riga,/Prepara avviso/)
    assert.match(riga,/Segna eseguita/)
  }
  assert.match(righe[2],/Cliente avvisato.*Gestisci avviso/)
  assert.match(righe[3],/Sospesa.*Riprendi/)
  for(const riga of righe.slice(2)) assert.doesNotMatch(riga,/Avviso da/i)
  assert.doesNotMatch(html,/wa\.me|mailto:|sms:/)
  await apri('manutenzioni',seconda.id,1)
})
