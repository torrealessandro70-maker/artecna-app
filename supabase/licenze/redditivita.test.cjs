/* eslint-disable @typescript-eslint/no-require-imports -- PostgreSQL isolato con node:test. */
const test=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {PGlite}=require('@electric-sql/pglite')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const ddl=nome=>readFileSync(join(__dirname,nome+'.sql'),'utf8')
const fonti=['agenda_attivita','note_allegati','note_sopralluogo','quaderno_allegati','quaderno_copie_allegati',
  'quaderno_gestioni','quaderno_progetti','quaderno_richiami_sopralluogo','variante_osservatore_analisi']

test('Redditività privata per impresa su PostgreSQL',async t=>{
  const db=new PGlite()
  t.after(()=>db.close())
  const [capo,a,b,c,p,anon,eliminato]=Array.from({length:7},()=>randomUUID())
  const righe=async(sql,v=[])=> (await db.query(sql,v)).rows
  const rpc=async(utente,azione,dati={})=>(await righe(
    'select public.artecna_consumi_v2($1::jsonb) as r',[JSON.stringify({utente,azione,...dati})]))[0].r
  const ok={ok:true},gruppo='p:'+p,altra='a:'+c
  const conflitto={ok:false,errore:'conflittoConsumi'},negato={ok:false,errore:'negato'},dati={ok:false,errore:'dati'}
  await db.exec([
    'create role service_role bypassrls','create role anon','create role authenticated','create role authenticator',
    'create schema auth','create schema storage','create table auth.users(id uuid primary key,email text,is_anonymous boolean,deleted_at timestamptz)',
    'create table storage.objects(owner_id text,metadata jsonb)',
    "create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$",
    ...fonti.map(n=>'create table public.'+n+'(user_id uuid,disegni text)'),
    'alter default privileges grant all on tables to anon,authenticated,service_role',
    'alter default privileges grant execute on functions to anon,authenticated,service_role'
  ].join(';'))
  for(const [i,id] of [capo,a,b,c,anon,eliminato].entries())
    await righe('insert into auth.users values($1,$2,$3,$4)',[id,'utente'+i+'@example.invalid',id===anon,id===eliminato?new Date():null])
  for(const script of ['registro','anagrafica','consumi','quote','verifica-traffico','abbonamenti'])await db.exec(ddl(script))
  await righe('insert into artecna_licenze.titolare values($1)',[capo])
  await righe("insert into artecna_licenze.persone values($1,'A','B','d@example.invalid','','Impresa Demo','','','',null)",[p])
  const installa=ddl('redditivita')
  const chiama=async(utente,azione='redditivita',extra={})=>(await righe(
    'select public.artecna_redditivita_v1($1::jsonb) as r',[JSON.stringify({utente,azione,...extra})]))[0].r
  const misura=(utente,extra={})=>chiama(utente,'registraAi',{
    id:randomUUID(),modello:'gpt-4.1-mini',ingresso:1000,cache:600,uscita:100,secondi:0,incompleta:false,...extra})
  const quadro=async()=> (await chiama(capo)).redditivita
  const impresa=async(chiave=gruppo)=>(await quadro()).imprese.find(i=>i.chiave===chiave)
  const associa=(account,persona,precedente=null)=>rpc(capo,'associaConsumi',{account,persona,precedente})
  const parametri={cambio:1.0662,supabase:35,vercel:20,altriEuro:0,trafficoIncluso:250,trafficoGB:0.09,
    fileInclusi:100,fileGB:0.0213,discoIncluso:8,discoGB:0.125,miniIn:0.4,miniCache:0.1,miniOut:1.6,
    solIn:2,solCache:0.1,solOut:10,whisperMin:0.006,webMille:10}
  const tariffa=(versione,par=parametri)=>chiama(capo,'salvaCosti',{versione,parametri:par})
  for(const account of [a,b])assert.deepEqual(await associa(account,p),ok)
  await t.test('Installazione atomica e ripetibile, nessuna assegnazione implicita, listino disponibile',async()=>{
    await db.exec(installa.replace(/commit;\s*$/,'rollback;'))
    assert.equal((await righe("select to_regclass('artecna_licenze.misure_ai') as t"))[0].t,null)
    const prima=(await rpc(capo,'consumi')).quadro
    await db.exec(installa)
    await db.exec(installa)
    const r=await quadro()
    assert.equal(r.mese,prima.mese)
    assert.equal(r.parametri,null)
    assert.equal(r.versione,0)
    assert.ok(Date.parse(r.dal)<=Date.parse(r.al))
    assert.deepEqual(r.piani,prima.piani)
    assert.equal(r.imprese.length,3)
    assert.ok(r.imprese.every(i=>i.abbonamento===null && !i.ordini && !i.pacchetti && !i.ai.length))
    assert.equal((await impresa()).nome,'Impresa Demo')
    assert.equal((await impresa()).account,2)
    assert.equal((await impresa('a:'+capo)).titolare,true)
    assert.match((await impresa(altra)).nome,/^Account online \d+$/)
    assert.doesNotMatch(JSON.stringify(r),/@example|utente0|email/)
    assert.equal(JSON.stringify(r).includes(a),false)
    assert.deepEqual((await rpc(capo,'consumi')).quadro.imprese,prima.imprese)
  })
  await t.test('Ruoli anon e authenticated esclusi, schema privato, tabelle RLS isolate anche per service_role',async()=>{
    const tabelle=['costi','misure_ai']
    assert.equal((await righe("select count(*)::int as n from pg_class where relnamespace='artecna_licenze'::regnamespace and relrowsecurity and relname=any($1)",[tabelle]))[0].n,2)
    for(const ruolo of ['anon','authenticated','service_role']){
      await db.exec('set role '+ruolo)
      try{
        for(const tabella of tabelle){
          await assert.rejects(righe('select * from artecna_licenze.'+tabella),{code:'42501'})
          await assert.rejects(righe('insert into artecna_licenze.'+tabella+' default values'),{code:'42501'})
        }
        if(ruolo==='service_role'){
          assert.equal((await chiama(capo)).ok,true)
          for(const utente of [a,b,c,anon,eliminato,null,randomUUID()]){
            assert.deepEqual(await chiama(utente),negato)
            assert.deepEqual(await chiama(utente,'salvaCosti',{versione:0,parametri}),negato)
          }
          for(const utente of [anon,eliminato,randomUUID()])assert.deepEqual(await misura(utente),negato)
        }else{
          await assert.rejects(chiama(capo),{code:'42501'})
          await assert.rejects(misura(capo),{code:'42501'})
          await assert.rejects(misura(null),{code:'42501'})
          await assert.rejects(righe("select artecna_licenze.redditivita_v1('{}')"),{code:'42501'})
        }
      }finally{await db.exec('reset role')}
    }
    await righe('update auth.users set deleted_at=now() where id=$1',[capo])
    assert.deepEqual(await chiama(capo),negato)
    await righe('update auth.users set deleted_at=null where id=$1',[capo])
  })
  await t.test('Tariffe complete, numeriche e versionate, scritture concorrenti senza sovrascrittura',async()=>{
    for(const par of [null,{},[],{...parametri,webMille:undefined},{...parametri,extra:4},{...parametri,cambio:0},
      {...parametri,cambio:100.1},{...parametri,discoGB:-0.01},{...parametri,solCache:'2'},{...parametri,vercel:null},
      {...parametri,miniIn:1000001},{...parametri,trafficoGB:{}},{...parametri,altriEuro:true}]){
      assert.deepEqual(await tariffa(0,par),dati)
    }
    for(const v of ['0',undefined,1.3,null])assert.deepEqual(await tariffa(v),dati)
    assert.deepEqual(await tariffa(0),{ok:true,versione:1})
    assert.deepEqual(await tariffa(0,{...parametri,vercel:999}),conflitto)
    assert.deepEqual((await quadro()).parametri,parametri)
    assert.equal((await quadro()).versione,1)
  })
  await t.test('Rifiuta input AI non ammessi, incluse stringhe libere e attribuzioni scelte dal client',async()=>{
    for(const extra of [{chiave:gruppo},{persona:p},{modello:'testo riservato'},{modello:'altro'},{modello:null},
      {id:'x'},{id:null},{secondi:-1},{prompt:'x'},{cache:1001},{cache:-1},{utente:undefined},
      {uscita:null},{ingresso:1.1},{ingresso:'5'},{incompleta:0},{web:-1},{web:'1'},{secondi:[]}]){
      assert.deepEqual(await misura(a,extra),dati,JSON.stringify(extra))
    }
    assert.deepEqual((await impresa()).ai,[])
  })
  const id=randomUUID()
  await t.test('Due account, tre modelli, cache compresa, richieste duplicate e chiamate senza misura',async()=>{
    await db.exec('set role service_role')
    try{
      assert.deepEqual(await misura(a,{id}),ok)
      assert.deepEqual(await misura(a,{id}),ok)
      assert.deepEqual(await misura(b,{web:2}),ok)
      assert.deepEqual(await misura(b,{modello:'gpt-6.1-sol',cache:0,incompleta:true}),ok)
      assert.deepEqual(await misura(a,{modello:'whisper-1',ingresso:0,cache:0,uscita:0,secondi:3.251}),ok)
      assert.deepEqual(await misura(c,{modello:'altro',incompleta:true}),ok)
      assert.deepEqual(await misura(null),ok)
      assert.deepEqual(await misura(capo),ok)
    }finally{await db.exec('reset role')}
    assert.deepEqual((await impresa()).ai,[
      {modello:'gpt-4.1-mini',ingresso:2000,cache:1200,uscita:200,secondi:0,web:2,richieste:2,incomplete:0},
      {modello:'gpt-6.1-sol',ingresso:1000,cache:0,uscita:100,secondi:0,web:0,richieste:1,incomplete:1},
      {modello:'whisper-1',ingresso:0,cache:0,uscita:0,secondi:3.251,web:0,richieste:1,incomplete:0}])
    assert.equal((await impresa(altra)).ai[0].modello,'altro')
    assert.equal((await impresa('non-attribuita')).ai[0].richieste,1)
    assert.equal((await impresa('non-attribuita')).account,0)
    assert.equal((await impresa('a:'+capo)).ai[0].richieste,1)
    assert.equal((await impresa('a:'+capo)).titolare,true)
  })
  await t.test('Cambi di impresa e fine mese non spostano i costi AI già rilevati',async()=>{
    await db.exec("set timezone='Pacific/Honolulu'")
    assert.deepEqual(await associa(a,null,p),ok)
    assert.deepEqual(await misura(a,{id}),ok)
    assert.deepEqual(await misura(a),ok)
    assert.deepEqual(await associa(a,p),ok)
    const vecchio=randomUUID()
    await misura(a,{id:vecchio})
    await righe("update artecna_licenze.misure_ai set istante=(date_trunc('month',now() at time zone 'Europe/Rome')-interval '1 second') at time zone 'Europe/Rome' where id=$1",[vecchio])
    assert.deepEqual(await misura(a,{id:vecchio}),ok)
    assert.equal((await impresa()).ai[0].richieste,2)
    const storico=await impresa('a:'+a)
    assert.equal(storico.account,0)
    assert.equal(storico.ai[0].richieste,1)
    assert.match(storico.nome,/precedente/)
    await db.exec("set timezone='Europe/Rome'")
  })
  await t.test('Traffico e spazio del gruppo, piano effettivo e pacchetti accreditati senza limiti di visualizzazione',async()=>{
    await righe("insert into storage.objects values($1,'{\"size\":\"15\"}'),($2,'{\"size\":\"20\"}'),(null,'{\"size\":\"1\"}')",[a,b])
    await righe("insert into public.quaderno_progetti values($1,'x')",[a])
    for(const u of [a,b])assert.equal((await rpc(u,'traffico',{byte:100,id:randomUUID()})).ok,true)
    const piano={codice:'base',versione:1,mensile:2900,annuale:29000,attivo:true,spazio:1000,traffico:1000,moduli:[]}
    assert.deepEqual(await rpc(capo,'salvaPiano',piano),ok)
    assert.deepEqual(await rpc(capo,'assegnaPiano',{chiave:gruppo,versione:0,codice:'base',versionePiano:2,
      periodicita:'annuale',modalita:'avviso',rinnovo:false}),ok)
    assert.deepEqual(await rpc(capo,'salvaPiano',{...piano,versione:2,annuale:50000}),ok)
    const pacchetto=randomUUID()
    assert.deepEqual(await rpc(capo,'creaPacchetto',{id:pacchetto,byte:10,centesimi:400}),ok)
    await righe(`insert into artecna_licenze.ordini_traffico
      (id,chiave,richiedente,pacchetto,versione,byte,centesimi,stato,concluso,gestore,mese)
      select gen_random_uuid(),$1,$2,$3,1,10,400,'accreditato',ts,$4,date_trunc('month',ts)::date
      from (select now()-case when i=102 then interval '1 month' else interval '0' end ts from generate_series(1,102) i) x`,
      [gruppo,a,pacchetto,capo])
    for(const annulla of [true,false]){
      const numero=randomUUID()
      assert.deepEqual(await rpc(a,'ordinaTraffico',{chiave:gruppo,id:numero,pacchetto,versione:1}),{...ok,id:numero})
      if(annulla)assert.deepEqual(await rpc(capo,'esitoOrdine',{chiave:gruppo,id:numero,stato:'annullato'}),ok)
    }
    const vista=await quadro(),i=vista.imprese.find(i=>i.chiave===gruppo)
    assert.equal(i.traffico,200)
    assert.equal(i.file,35)
    assert.ok(i.dati>0)
    assert.equal(vista.nonAttribuiti,1)
    assert.equal(i.ordini,101)
    assert.equal(i.pacchetti,40400)
    assert.equal(i.abbonamento.centesimi,29000)
    assert.equal(i.abbonamento.periodicita,'annuale')
    assert.equal(vista.piani[0].annuale,50000)
    assert.equal(i.ai[0].richieste,2)
    assert.equal((await impresa(altra)).pacchetti,0)
    const quota=await rpc(a,'quotaTraffico')
    assert.doesNotMatch(JSON.stringify(quota),/parametri|redditivita|misure_ai|webMille/)
  })
  await t.test('Reinstallazione senza perdita di misure, tariffe, data iniziale e assegnazioni',async()=>{
    const prima=await quadro()
    await db.exec(installa)
    const dopo=await quadro()
    assert.deepEqual({...dopo,al:prima.al},prima)
  })
})
