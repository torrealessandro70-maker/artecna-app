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
const {bozzaAgendaIntervento,cercaAppuntamento,toRow,fromRow,asTask,asItem,Popup,Scheda,Conflict,send} = mod.exports
const dato = {id:crypto.randomUUID(),numero:'INT-2026-001',cliente:'Cliente prova',giorno:'2026-12-31',
  ore:1.75,descrizione:'Riparazione',telefono:'0000',indirizzo:'Via di prova 1',costo:99,prezzo:145}
const bozza = await bozzaAgendaIntervento('utente',dato)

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

test('Due dispositivi sulla stessa chiamata generano un conflitto senza aggiornamento implicito',async()=>{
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
})

test('Scheda salvata → popup → Agenda SQL → riapertura dello stesso intervento',async t=>{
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
  const scheda=await bozzaAgendaIntervento(utente,dato)
  const apri=async()=>{
    const {esistente,conflitto}=cercaAppuntamento(scheda,await righe())
    assert.equal(conflitto,false)
    let invia, salvata
    function Ispeziona(){
      const popup=Popup({bozzaIntervento:scheda,attivitaInModifica:esistente,aperto:true,operai:[],tasks:[],
        opzioniCollegamento:[],buttonPrimary:{},buttonSecondary:{},onSalva:item=>{salvata=send(cliente,utente,{item,remove:false})}})
      invia=popup.props.children.props.onSubmit
      return popup
    }
    const vista=renderToStaticMarkup(createElement(Ispeziona))
    return {vista,conferma:()=>{invia({preventDefault(){}});return salvata}}
  }
  const iniziale=await apri()
  assert.match(iniziale.vista,/Nuova attività/)
  assert.equal((await righe()).length,0)
  const salvata=await iniziale.conferma()
  assert.deepEqual(salvata.collegamento,scheda.collegamento)
  assert.equal(salvata.id,scheda.id)
  assert.equal(salvata.oraFine,'10:45')
  assert.match((await apri()).vista,/già in Agenda/)
  const [unica,...extra]=await righe()
  assert.equal(extra.length,0)
  let destinazione
  function SchedaSalvata(){
    const contenuto=Scheda({attivita:unica,buttonSecondary:{},onApriIntervento:id=>{destinazione=id}})
    function cerca(e){
      if(Array.isArray(e))return e.forEach(cerca)
      if(!e?.props)return
      if(e.type==='button'&&e.props.children==='Apri intervento')e.props.onClick()
      else cerca(e.props.children)
    }
    cerca(contenuto)
    return contenuto
  }
  renderToStaticMarkup(createElement(SchedaSalvata))
  assert.equal(destinazione,dato.id)
  await db.exec(`SET app.utente='${crypto.randomUUID()}'`)
  assert.equal((await righe()).length,0)
})
