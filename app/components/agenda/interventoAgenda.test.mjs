import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'

const {outputFiles} = buildSync({
  stdin: {resolveDir:fileURLToPath(new URL('.',import.meta.url)),contents:`
    export * from './interventoAgenda'
    export * from './bridge'
    export {Conflict,send} from './sync'
    export {default as Popup} from './PopupNuovaAttivita'
    export {default as Scheda} from './AgendaAttivitaCard'
  `},
  bundle:true,platform:'node',format:'cjs',packages:'external',jsx:'automatic',
  loader:{'.css':'empty'},outfile:'agenda-test.js',write:false,
})
const mod = {exports:{}}
new Function('module','require',outputFiles[0].text)(mod,createRequire(import.meta.url))
const {bozzaAgendaIntervento,bozzaAgendaManutenzione,cercaAppuntamento,toRow,fromRow,asTask,asItem,Popup,Scheda,Conflict,send} = mod.exports
const dato = {id:crypto.randomUUID(),numero:'INT-2026-001',cliente:'Cliente prova',giorno:'2026-12-31',
  ore:1.75,descrizione:'Riparazione',telefono:'0000',indirizzo:'Via di prova 1',costo:99,prezzo:145}
const bozza = await bozzaAgendaIntervento('utente',dato)
// Anche con lo stesso UUID i due registri devono restare distinti.
const piano=Object.freeze({id:dato.id,revisione:1,cliente:dato.cliente,indirizzo:dato.indirizzo,telefono:dato.telefono,
  email:'cliente@example.test',lavoro:'Controllo caldaia',prossima:dato.giorno,mesi:12,anticipo:15,attiva:true,ultima:'',avvisata:''})

test('Manutenzione in Agenda solo da un piano attivo e salvato, con i dati operativi',async()=>{
  assert.equal(await bozzaAgendaManutenzione('',piano),null)
  for(const patch of [{id:''},{revisione:0},{attiva:false},{prossima:'2026-02-29'},{lavoro:' '}]){
    assert.equal(await bozzaAgendaManutenzione('utente',{...piano,...patch}),null)
  }
  const m=await bozzaAgendaManutenzione('utente',piano)
  assert.deepEqual([m.tipo,m.stato,m.data,m.ora,m.oraFine],['Manutenzione','da_fare',piano.prossima,'09:00','10:00'])
  assert.equal(m.descrizione,'Controllo caldaia\nVia di prova 1\n0000')
  assert.ok(m.titolo.includes(piano.cliente))
  assert.ok(!JSON.stringify(m).includes(piano.email))
  assert.equal(m.revisione,undefined)
  assert.equal(m.collegamento.tipo,'manutenzione')
  assert.equal(m.collegamento.id,piano.id)
  assert.equal(m.collegamento.scadenza,piano.prossima)
  assert.equal(m.collegamento.ciclo,'iniziale')
  assert.notEqual(m.id,(await bozzaAgendaManutenzione('altro',piano)).id)
  assert.notEqual(m.id,(await bozzaAgendaManutenzione('utente',{...piano,id:crypto.randomUUID()})).id)
  assert.notEqual(m.id,bozza.id)
})

test('Un appuntamento per ciclo anche dopo spostamento in Attività e correzione della scadenza',async()=>{
  const prima=await bozzaAgendaManutenzione('utente',piano)
  const task=asTask(fromRow(toRow(prima,'utente')))
  const spostata=asItem({...task,day:'2027-01-03',worker:'A',priority:1},[])
  const salvata=fromRow(toRow(spostata,'utente'))
  assert.deepEqual(salvata.collegamento,prima.collegamento)
  assert.equal(salvata.tipo,'Manutenzione')
  const corretta=await bozzaAgendaManutenzione('utente',{...piano,revisione:2,prossima:'2027-01-04'})
  assert.equal(corretta.id,prima.id)
  const elenco=[bozza,salvata]
  assert.deepEqual(cercaAppuntamento(corretta,elenco),{esistente:salvata,conflitto:false})
  assert.deepEqual(cercaAppuntamento(bozza,elenco),{esistente:bozza,conflitto:false})
  assert.ok(cercaAppuntamento(prima,[...elenco,{...salvata,id:crypto.randomUUID()}]).conflitto)
  assert.ok(cercaAppuntamento(prima,[{...bozza,id:prima.id}]).conflitto)
  const prossima=await bozzaAgendaManutenzione('utente',{...piano,revisione:3,ultima:'2027-01-03',prossima:'2028-01-03'})
  assert.equal(prossima.collegamento.ciclo,'2027-01-03')
  assert.notEqual(prossima.id,prima.id)
  assert.deepEqual(cercaAppuntamento(prossima,elenco),{esistente:undefined,conflitto:false})
  assert.deepEqual(cercaAppuntamento(prossima,[...elenco,prossima]),{esistente:prossima,conflitto:false})
})

function apriPopup(bozzaIntervento,attivitaInModifica,salva){
  let invia, salvata
  function Ispeziona(){
    const popup=Popup({bozzaIntervento,attivitaInModifica,aperto:true,operai:[],tasks:[],
      opzioniCollegamento:[],buttonPrimary:{},buttonSecondary:{},onSalva:item=>{salvata=salva(item)}})
    invia=popup.props.children.props.onSubmit
    return popup
  }
  const vista=renderToStaticMarkup(createElement(Ispeziona))
  assert.equal(salvata,undefined)
  return {vista,conferma:()=>{invia({preventDefault(){}});return salvata}}
}

test('La rettifica aggiorna il riferimento alla scadenza solo alla conferma, preservando l’appuntamento concordato',async()=>{
  const prima=await bozzaAgendaManutenzione('utente',piano)
  const esistente=fromRow(toRow({...prima,data:'2027-01-03',ora:'14:30',oraFine:'15:45',descrizione:'Note concordate'},'utente'))
  const corretta=await bozzaAgendaManutenzione('utente',{...piano,revisione:2,prossima:'2027-01-04'})
  const {vista,conferma}=apriPopup(corretta,esistente,item=>item)
  assert.match(vista,/Avviso da · Ripeti/)
  assert.match(vista,/Salva modifiche/)
  const salvata=conferma()
  assert.deepEqual(salvata.collegamento,corretta.collegamento)
  for(const campo of ['id','data','ora','oraFine','descrizione','revisione'])assert.equal(salvata[campo],esistente[campo],campo)
})

test('Una bozza operativa per utente e intervento, senza importi o cantiere',async()=>{
  assert.equal(bozza.id,(await bozzaAgendaIntervento('utente',{...dato,descrizione:'Correzione',ore:2})).id)
  assert.notEqual(bozza.id,(await bozzaAgendaIntervento('altro',dato)).id)
  assert.notEqual(bozza.id,(await bozzaAgendaIntervento('utente',{...dato,id:crypto.randomUUID()})).id)
  assert.deepEqual([bozza.ora,bozza.oraFine,bozza.data],['09:00','10:45',dato.giorno])
  assert.equal(bozza.descrizione,'Riparazione\nVia di prova 1\n0000')
  assert.equal(bozza.revisione,undefined)
  assert.equal(bozza.collegamento.id,dato.id)
  assert.doesNotMatch(JSON.stringify(bozza),/prezzo|costo|materiali/)
})

test('Date inesistenti, ore negative e schede senza identità non aprono la bozza',async()=>{
  for (const patch of [{id:''},{numero:null},{giorno:'2026-02-29'},{ore:NaN},{ore:-1},{cliente:' '}])
    assert.equal(await bozzaAgendaIntervento('utente',{...dato,...patch}),null)
  for(const ore of [0,15,24])assert.equal((await bozzaAgendaIntervento('utente',{...dato,ore})).oraFine,'10:00')
})

test('L’associazione rimane stabile tra Agenda, Attività e ritorno dal server',()=>{
  const privata={...bozza,titolo:'Titolo modificato',data:'2027-01-03',piano:{operaio:'A',priorita:1,livello:1}}
  const salvata=fromRow(toRow(privata,'utente'))
  const task=asTask(salvata)
  assert.equal(task.site,'')
  assert.deepEqual(asItem(task,[]).collegamento,bozza.collegamento)
  assert.equal(salvata.tipo,'Intervento su chiamata')
  assert.equal(cercaAppuntamento(bozza,[salvata]).esistente,salvata)
  assert.ok(cercaAppuntamento(bozza,[salvata,{...salvata,id:crypto.randomUUID()}]).conflitto)
  assert.ok(cercaAppuntamento(bozza,[{...salvata,collegamento:undefined}]).conflitto)
})

test('Consenso prima del salvataggio, nessuna sovrascrittura dei dati di un appuntamento esistente',()=>{
  const base={aperto:true,operai:[],tasks:[],opzioniCollegamento:[],buttonPrimary:{},buttonSecondary:{},
    onSalva:()=>assert.fail('Nessuna scrittura all’apertura')}
  const html=props=>renderToStaticMarkup(createElement(Popup,{...base,...props}))
  assert.match(html({}),/Nessun collegamento/)
  const nuova=html({bozzaIntervento:bozza})
  assert.match(nuova,/Salva attività/)
  assert.match(nuova,/INT-2026-001 · Cliente prova/)
  assert.doesNotMatch(nuova,/Salva modifiche|Nessun collegamento/)
  const esistente=html({bozzaIntervento:bozza,attivitaInModifica:{...bozza,titolo:'Esistente',ora:'14:30',oraFine:'15:45'}})
  assert.match(esistente,/già in Agenda/)
  assert.match(esistente,/Salva modifiche/)
  assert.match(esistente,/value="Esistente"/)
  assert.match(esistente,/value="14:30"/)
  const scheda=props=>renderToStaticMarkup(createElement(Scheda,{...base,attivita:bozza,...props}))
  assert.match(scheda({onApriIntervento:()=>{}}),/Apri intervento/)
  assert.doesNotMatch(scheda({}),/Apri intervento/)
})

test('Due dispositivi sulla stessa chiamata o manutenzione generano un conflitto senza aggiornamento implicito',async()=>{
  const ids=new Set()
  const db={from:tabella=>{
    assert.equal(tabella,'agenda_attivita')
    return {insert:row=>({select:()=>{
      if(ids.has(row.id))return {error:{code:'23505'}}
      ids.add(row.id)
      return {data:[row]}
    }})}
  }}
  await send(db,'utente',{item:bozza,remove:false})
  const seconda=await bozzaAgendaIntervento('utente',dato)
  await assert.rejects(send(db,'utente',{item:seconda,remove:false}),Conflict)
  assert.equal(ids.size,1)
  const m=await bozzaAgendaManutenzione('utente',piano)
  await send(db,'utente',{item:m,remove:false})
  const altra=await bozzaAgendaManutenzione('utente',{...piano,revisione:2,prossima:'2027-01-04'})
  await assert.rejects(send(db,'utente',{item:altra,remove:false}),Conflict)
  assert.equal(ids.size,2)
})

for(const manutenzione of [false,true]) test('Scheda salvata → popup → Agenda SQL → riapertura '+
  (manutenzione?'della stessa manutenzione':'dello stesso intervento'),async t=>{
  const {PGlite}=await import('@electric-sql/pglite')
  const {readFileSync}=await import('node:fs')
  const db=new PGlite()
  t.after(()=>db.close())
  const utente=crypto.randomUUID()
  const sql=readFileSync(new URL('../../../supabase/migrations/20260618_agenda_attivita.sql',import.meta.url),'utf8')
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    INSERT INTO auth.users VALUES ('${utente}');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE SQL STABLE AS $$SELECT current_setting('app.utente')::uuid$$;
    ${sql}
    GRANT SELECT, INSERT ON public.agenda_attivita TO authenticated;
    SET ROLE authenticated;
    SET app.utente='${utente}';
  `)
  const righe=async()=> (await db.query('SELECT to_jsonb(a) AS r FROM public.agenda_attivita a')).rows.map(({r})=>fromRow(r))
  const cliente={from:tabella=>{
    assert.equal(tabella,'agenda_attivita')
    return {insert:r=>({select:async()=>{
      await db.query('INSERT INTO public.agenda_attivita SELECT * FROM jsonb_populate_record(NULL::public.agenda_attivita,$1)',[JSON.stringify(r)])
      return {data:(await db.query('SELECT to_jsonb(a) AS r FROM public.agenda_attivita a')).rows.map(({r})=>r)}
    }})}
  }}
  const scheda=manutenzione?await bozzaAgendaManutenzione(utente,piano):await bozzaAgendaIntervento(utente,dato)
  const apri=async()=>{
    const {esistente,conflitto}=cercaAppuntamento(scheda,await righe())
    assert.equal(conflitto,false)
    return apriPopup(scheda,esistente,item=>send(cliente,utente,{item,remove:false}))
  }
  const iniziale=await apri()
  assert.match(iniziale.vista,/Nuova attività/)
  assert.doesNotMatch(iniziale.vista,/Nessun collegamento/)
  if(manutenzione) assert.match(iniziale.vista,/Manutenzione collegata/)
  assert.equal((await righe()).length,0)
  const salvata=await iniziale.conferma()
  assert.deepEqual(salvata.collegamento,scheda.collegamento)
  assert.equal(salvata.id,scheda.id)
  assert.equal(salvata.oraFine,manutenzione?'10:00':'10:45')
  assert.match((await apri()).vista,/già in Agenda/)
  const [unica,...extra]=await righe()
  assert.equal(extra.length,0)
  const attivita={...unica,data:'2027-01-03'}
  assert.doesNotMatch(renderToStaticMarkup(createElement(Scheda,{attivita,buttonSecondary:{}})),/Apri manutenzione|Apri intervento/)
  const destinazioni=[]
  function SchedaSalvata(){
    const contenuto=Scheda({attivita,buttonSecondary:{},
      onApriIntervento:id=>destinazioni.push(['intervento',id]),
      onApriManutenzione:(id,scadenza)=>destinazioni.push(['manutenzione',id,scadenza])})
    function cerca(e){
      if(Array.isArray(e))return e.forEach(cerca)
      if(!e?.props)return
      if(e.type==='button'&&['Apri intervento','Apri manutenzione'].includes(e.props.children))e.props.onClick()
      else cerca(e.props.children)
    }
    cerca(contenuto)
    return contenuto
  }
  renderToStaticMarkup(createElement(SchedaSalvata))
  assert.deepEqual(destinazioni,[manutenzione?['manutenzione',piano.id,piano.prossima]:['intervento',dato.id]])
  await db.exec(`SET app.utente='${crypto.randomUUID()}'`)
  assert.equal((await righe()).length,0)
})
