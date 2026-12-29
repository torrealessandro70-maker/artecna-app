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

test('Quote di traffico e vendite su PostgreSQL',async t=>{
  const db=new PGlite()
  t.after(()=>db.close())
  const [capo,a,b,c,p,anon,eliminato]=Array.from({length:7},()=>randomUUID())
  const righe=async(sql,v=[])=> (await db.query(sql,v)).rows
  const chiama=versione=>async(utente,azione,dati={})=>(await righe(
    'select public.artecna_consumi_v'+versione+'($1::jsonb) as r',[JSON.stringify({utente,azione,...dati})]))[0].r
  const v1=chiama(1),rpc=chiama(2)
  const ok={ok:true},conflitto={ok:false,errore:'conflittoConsumi'},negato={ok:false,errore:'negato'}
  await db.exec([
    'create role service_role bypassrls','create role anon','create role authenticated',
    'create schema auth','create schema storage','create table auth.users(id uuid primary key,email text,is_anonymous boolean,deleted_at timestamptz)',
    'create table storage.objects(owner_id text,metadata jsonb)',
    ...fonti.map(n=>'create table public.'+n+'(user_id uuid,disegni text)'),
    'alter default privileges grant all on tables to anon,authenticated,service_role',
    'alter default privileges grant execute on functions to anon,authenticated,service_role'
  ].join(';'))
  for(const [i,id] of [capo,a,b,c,anon,eliminato].entries())
    await righe('insert into auth.users values($1,$2,$3,$4)',[id,'utente'+i+'@example.invalid',id===anon,id===eliminato?new Date():null])
  for(const script of ['registro','anagrafica','consumi']) await db.exec(ddl(script))
  await righe('insert into artecna_licenze.titolare values($1)',[capo])
  await righe("insert into artecna_licenze.persone values($1,'A','B','d@example.invalid','','Impresa Demo','','','',null)",[p])
  const impresa='p:'+p, altra='a:'+c
  const associa=(account,persona,precedente=null)=>rpc(capo,'associaConsumi',{account,persona,precedente})
  const traffico=(u,byte,id=randomUUID())=>v1(u,'traffico',{byte,id})
  for(const account of [a,b])assert.deepEqual(await v1(capo,'associaConsumi',{account,persona:p,precedente:null}),ok)
  assert.deepEqual(await v1(capo,'limitiConsumi',{chiave:impresa,spazio:150,traffico:1000,versione:0}),ok)
  assert.deepEqual(await traffico(a,500),ok)
  assert.deepEqual(await traffico(b,300),ok)
  const prima=(await v1(capo,'consumi')).quadro
  await db.exec(ddl('quote'))
  await t.test('La migrazione è atomica, preserva limiti, misure e ruoli precedenti',async()=>{
    await assert.rejects(db.exec(ddl('quote')),{code:'42P07'})
    await db.exec('rollback')
    const dopo=(await v1(capo,'consumi')).quadro
    assert.deepEqual(dopo.imprese,prima.imprese)
    assert.equal(dopo.mese,prima.mese)
  })
  await t.test('Tabelle isolate e RPC riservate al servizio',async()=>{
    const protette=['modalita_consumi','pacchetti_traffico','ordini_traffico']
    assert.equal((await righe("select count(*)::int as n from pg_class where relnamespace='artecna_licenze'::regnamespace and relrowsecurity and relname=any($1)",[protette]))[0].n,3)
    for(const ruolo of ['anon','authenticated','service_role']){
      await db.exec('set role '+ruolo)
      if(ruolo!=='service_role'){
        await assert.rejects(rpc(capo,'consumi'),{code:'42501'})
        await assert.rejects(righe("select artecna_licenze.consumi_v2('{}')"),{code:'42501'})
      }
      for(const tabella of protette)await assert.rejects(righe('select * from artecna_licenze.'+tabella),{code:'42501'})
      await assert.rejects(righe("select artecna_licenze.extra_traffico('x')"),{code:'42501'})
      await assert.rejects(righe('select artecna_licenze.quota_traffico($1)',[a]),{code:'42501'})
      await db.exec('reset role')
    }
    await db.exec('set role service_role')
  })
  const quadro=async()=> (await rpc(capo,'consumi')).quadro
  const quota=async id=> (await rpc(id,'quotaTraffico')).quota
  const offerte=async id=>rpc(id,'offerteTraffico')
  const limite=(chiave,versione,traffico,modalita)=>rpc(capo,'limitiConsumi',{chiave,versione,traffico,modalita,spazio:150})
  const dati={ok:false,errore:'dati'},assente={ok:false,errore:'limiteAssente'}
  const aperto={ok:false,errore:'ordineAperto'},extraAttivo={ok:false,errore:'extraAttivo'}
  await t.test('Ogni ruolo operativo è verificato prima della lettura e delle modifiche',async()=>{
    for(const az of ['traffico','quotaTraffico','offerteTraffico','ordinaTraffico'])
      for(const u of [null,anon,eliminato,randomUUID()])assert.deepEqual(await rpc(u,az),negato)
    for(const az of ['consumi','limitiConsumi','associaConsumi','creaPacchetto','statoPacchetto','esitoOrdine'])
      assert.deepEqual(await rpc(a,az,{titolare:true}),negato)
  })
  await t.test('Default Solo avviso, priorità dell’identità verificata, v1 conservata',async()=>{
    const q={mese:prima.mese,chiave:impresa,titolare:false,modalita:'avviso',traffico:800,
      limiteTraffico:1000,extra:0,limiteEffettivo:1000,stato:'libero'}
    assert.deepEqual(await quota(a),q)
    assert.deepEqual(await quota(b),q)
    assert.deepEqual(await rpc(a,'offerteTraffico',{chiave:altra}),{ok:true,quota:q,pacchetti:[],ordini:[]})
    assert.deepEqual(await quota(c),{...q,chiave:altra,traffico:0,limiteTraffico:null,limiteEffettivo:null})
    const stato=await quadro()
    assert.deepEqual(stato.pacchetti,[])
    assert.deepEqual(stato.ordini,[])
    assert.deepEqual(stato.imprese,prima.imprese.map(i=>({...i,modalita:'avviso',extra:0,limiteEffettivo:i.limiteTraffico})))
    assert.equal((await quota(capo)).titolare,true)
  })
  await t.test('Soglia raggiunta esattamente, deduplica anche sui retry e letture tra dispositivi',async()=>{
    assert.deepEqual(await limite(impresa,1,1000,'altro'),dati)
    assert.deepEqual(await limite(impresa,1,null,'blocco'),assente)
    assert.deepEqual(await limite(impresa,1,1000),ok)
    assert.deepEqual(await limite(impresa,1,1000,'parziale'),conflitto)
    assert.deepEqual(await limite(impresa,2,1000,'parziale'),ok)
    assert.deepEqual(await limite(impresa,3,2000),conflitto)
    assert.deepEqual(await limite(impresa,3,null,'parziale'),assente)
    assert.equal((await quota(a)).stato,'libero')
    const lotto={id:randomUUID(),byte:200}
    const q=await rpc(b,'traffico',lotto)
    assert.equal(q.quota.stato,'parziale')
    assert.equal(q.quota.traffico,1000)
    assert.deepEqual(await rpc(b,'traffico',lotto),q)
    assert.deepEqual(await quota(a),q.quota)
    assert.deepEqual(await limite(impresa,3,1000,'avviso'),ok)
    assert.equal((await quota(a)).stato,'libero')
    assert.deepEqual(await limite(impresa,4,1000,'blocco'),ok)
    assert.equal((await quota(b)).stato,'blocco')
    assert.deepEqual(await limite('a:'+capo,0,500,'blocco'),ok)
    assert.deepEqual(await traffico(capo,1000),ok)
    assert.equal((await quota(capo)).stato,'libero')
  })
  const idPacco=randomUUID(),idOrdine=randomUUID()
  const crea=(byte=500,centesimi=1250,id=idPacco)=>rpc(capo,'creaPacchetto',{id,byte,centesimi})
  const stato=(attivo,versione,id=idPacco)=>rpc(capo,'statoPacchetto',{id,attivo,versione})
  const ordina=(u,id=idOrdine,chiave=impresa,versione=1)=>rpc(u,'ordinaTraffico',{id,chiave,pacchetto:idPacco,versione})
  const esito=(stato='accreditato',id=idOrdine,chiave=impresa)=>rpc(capo,'esitoOrdine',{id,stato,chiave})
  await t.test('Importi interi, offerte immutabili, duplicati e versioni concorrenti',async()=>{
    for(const byte of [0,null,'x',-1,2.1,1000000000001])assert.deepEqual(await crea(byte),dati)
    for(const n of [0,null,-1,2.6,100000001])assert.deepEqual(await crea(500,n),dati)
    assert.deepEqual(await crea(),ok)
    assert.deepEqual(await crea(),ok)
    assert.deepEqual(await crea(500,1250,randomUUID()),conflitto)
    assert.deepEqual(await crea(500,1300),conflitto)
    assert.deepEqual(await stato(false,0),conflitto)
    assert.deepEqual(await stato('true',1),dati)
    assert.deepEqual((await offerte(a)).pacchetti,[{id:idPacco,byte:500,centesimi:1250,attivo:true,versione:1}])
  })
  await t.test('Unico ordine per impresa, prezzo dal catalogo, nessun accesso trasversale',async()=>{
    assert.deepEqual(await ordina(a,idOrdine,altra),conflitto)
    assert.deepEqual(await ordina(c,idOrdine,altra),assente)
    assert.deepEqual(await ordina(a,idOrdine,impresa,0),conflitto)
    assert.deepEqual(await rpc(a,'ordinaTraffico',{id:idOrdine,pacchetto:idPacco,versione:1,
      chiave:impresa,byte:999999,centesimi:1,richiedente:b,stato:'accreditato'}),{ok:true,id:idOrdine})
    assert.deepEqual(await ordina(a),{ok:true,id:idOrdine})
    assert.deepEqual(await ordina(b),conflitto)
    assert.deepEqual(await ordina(b,randomUUID()),aperto)
    assert.deepEqual(await associa(a,null,p),aperto)
    assert.deepEqual(await limite(impresa,5,null,'avviso'),aperto)
    const {creato,...ordine}=(await offerte(b)).ordini[0]
    assert.ok(Number.isFinite(Date.parse(creato)))
    assert.deepEqual(ordine,{id:idOrdine,pacchetto:idPacco,chiave:impresa,byte:500,centesimi:1250,
      stato:'attesa',concluso:null,mese:null})
    assert.deepEqual((await offerte(c)).ordini,[])
    assert.deepEqual((await quadro()).ordini,[{...ordine,creato,richiedente:a}])
    assert.equal((await quota(a)).stato,'blocco')
    assert.equal((await quota(b)).extra,0)
    assert.deepEqual(await rpc(a,'esitoOrdine',{id:idOrdine,chiave:impresa,stato:'accreditato'}),negato)
    assert.deepEqual(await esito('accreditato',idOrdine,altra),conflitto)
  })
  await t.test('Il titolare può confermare una sola volta anche dopo ritiro dell’offerta',async()=>{
    assert.deepEqual(await stato(false,1),ok)
    assert.deepEqual((await offerte(a)).pacchetti,[])
    assert.equal((await quadro()).pacchetti[0].attivo,false)
    assert.deepEqual(await esito(),ok)
    assert.deepEqual(await esito(),ok)
    assert.deepEqual(await esito('annullato'),conflitto)
    assert.deepEqual(await esito('modificato'),dati)
    assert.deepEqual(await ordina(a),{ok:true,id:idOrdine})
    assert.deepEqual(await ordina(b,randomUUID(),impresa,2),conflitto)
    const q=await quota(b)
    assert.equal(q.stato,'libero')
    assert.equal(q.extra,500)
    assert.equal(q.limiteEffettivo,1500)
    assert.equal(q.limiteTraffico,1000)
    const scheda=(await quadro()).imprese.find(i=>i.chiave===impresa)
    assert.equal(scheda.limiteTraffico,1000)
    assert.equal(scheda.limiteEffettivo,1500)
    assert.equal(scheda.extra,500)
    assert.equal(scheda.modalita,'blocco')
    const [ordine]=(await offerte(a)).ordini
    assert.equal(ordine.mese,prima.mese)
    assert.ok(Number.isFinite(Date.parse(ordine.concluso)))
    assert.equal((await quota(c)).extra,0)
    assert.deepEqual(await limite(impresa,5,1e15,'avviso'),extraAttivo)
    assert.deepEqual(await limite(impresa,5,1e15-500,'avviso'),ok)
  })
  await t.test('Nuova versione, limite massimo, annullamento e vincolo di appartenenza',async()=>{
    assert.deepEqual(await stato(true,2),ok)
    assert.deepEqual(await ordina(a,randomUUID(),impresa,1),conflitto)
    assert.deepEqual(await ordina(a,randomUUID(),impresa,3),dati)
    assert.deepEqual(await limite(altra,0,500,'parziale'),ok)
    const id=randomUUID()
    assert.deepEqual(await ordina(c,id,altra,3),{ok:true,id})
    assert.deepEqual(await associa(c,p),aperto)
    assert.deepEqual(await esito('annullato',id,altra),ok)
    assert.deepEqual(await esito('accreditato',id,altra),conflitto)
    assert.deepEqual(await esito('annullato',id,altra),ok)
    assert.equal((await quota(c)).extra,0)
    assert.equal((await offerte(c)).ordini[0].mese,null)
    const ripeti=randomUUID()
    assert.deepEqual(await ordina(c,ripeti,altra,3),{ok:true,id:ripeti})
    assert.deepEqual(await esito('accreditato',ripeti,altra),ok)
    assert.deepEqual(await associa(c,p),extraAttivo)
    assert.deepEqual(await associa(a,null,p),ok)
    assert.equal((await quota(a)).extra,0)
    assert.equal((await quota(b)).extra,500)
  })
  await t.test('Al cambio del mese italiano il saldo torna alla base senza cancellare gli ordini',async()=>{
    await db.exec('reset role')
    await db.exec(`update artecna_licenze.ordini_traffico set concluso=concluso-interval '31 days',
      mese=date_trunc('month',(concluso-interval '31 days') at time zone 'Europe/Rome')::date where stato='accreditato'`)
    await db.exec('set role service_role')
    assert.equal((await quota(c)).extra,0)
    assert.equal((await quota(c)).limiteEffettivo,500)
    assert.equal((await offerte(c)).ordini.length,2)
    assert.deepEqual(await associa(c,p),ok)
  })
})
