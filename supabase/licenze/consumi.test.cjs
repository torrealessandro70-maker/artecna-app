/* eslint-disable @typescript-eslint/no-require-imports -- PostgreSQL isolato con node:test. */
const test=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {PGlite}=require('@electric-sql/pglite')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const ddl=nome=>readFileSync(join(__dirname,nome+'.sql'),'utf8')
const tabelle=["agenda_attivita","note_allegati","note_sopralluogo","quaderno_allegati","quaderno_copie_allegati","quaderno_gestioni","quaderno_progetti","quaderno_richiami_sopralluogo","variante_osservatore_analisi"]

test('Consumi di impresa su PostgreSQL',async t=>{
  const db=new PGlite()
  t.after(()=>db.close())
  const [capo,a,b,p,anon,eliminato]=Array.from({length:6},()=>randomUUID())
  const righe=async(sql,v=[])=> (await db.query(sql,v)).rows
  const rpc=async(utente,azione,dati={})=>(await righe('select public.artecna_consumi_v1($1::jsonb) as r',
    [JSON.stringify({utente,azione,...dati})]))[0].r
  const quadro=async()=> (await rpc(capo,'consumi')).quadro
  const riepilogo=async chiave=>(await quadro()).imprese.find(i=>i.chiave===chiave)
  const associa=(account,persona,precedente=null)=>rpc(capo,'associaConsumi',{account,persona,precedente})
  const limite=(chiave,versione,spazio,traffico)=>rpc(capo,'limitiConsumi',{chiave,versione,spazio,traffico})
  const traffico=(u,byte,id=randomUUID())=>rpc(u,'traffico',{byte,id})
  const ok={ok:true},conflitto={ok:false,errore:'conflittoConsumi'},negato={ok:false,errore:'negato'}
  await db.exec([
    'create role service_role bypassrls','create role anon','create role authenticated',
    'create schema auth','create schema storage','create table auth.users(id uuid primary key,email text,is_anonymous boolean,deleted_at timestamptz)',
    'create table storage.objects(owner_id text,metadata jsonb)',
    ...tabelle.map(n=>'create table public.'+n+'(user_id uuid,disegni text)'),
    'alter default privileges grant all on tables to anon,authenticated,service_role',
    'alter default privileges grant execute on functions to anon,authenticated,service_role'
  ].join(';'))
  for(const [i,id] of [capo,a,b,anon,eliminato].entries())
    await righe('insert into auth.users values($1,$2,$3,$4)',[id,'utente'+i+'@example.invalid',id===anon,id===eliminato?new Date():null])
  await db.exec(ddl('registro'))
  await db.exec(ddl('anagrafica'))
  await righe('insert into artecna_licenze.titolare values($1)',[capo])
  await righe('insert into artecna_licenze.persone values($1,\'A\',\'B\',\'d@example.invalid\',\'\',\'Impresa Demo\',\'\',\'\',\'\',null)',[p])
  await righe('insert into public.note_sopralluogo values ($1,repeat(\'abc\',30000)), ($1,\'\'), ($2,\'demo\')',[a,b])
  await righe('insert into public.quaderno_progetti values ($1,\'progetto\')',[a])
  for(const [id,n] of [[a,800],[a,200],[b,400],[anon,1],[null,100],[eliminato,3],['esterno',5]])
    await righe('insert into storage.objects values($1,$2::jsonb)',[id,JSON.stringify({size:n})])
  await db.exec(ddl('consumi'))
  await t.test('Seconda installazione annullata senza scritture, RLS e accessi diretti negati',async()=>{
    await assert.rejects(db.exec(ddl('consumi')),{code:'42P07'})
    await db.exec('rollback')
    const protette=['gruppi_consumi','limiti_consumi','traffico_mese','lotti_consumi']
    assert.equal((await righe("select count(*)::int as n from pg_class where relnamespace='artecna_licenze'::regnamespace and relrowsecurity and relname=any($1)",[protette]))[0].n,4)
    for(const ruolo of ['anon','authenticated','service_role']){
      await db.exec('set role '+ruolo)
      if(ruolo!=='service_role'){
        await assert.rejects(quadro(),{code:'42501'})
        await assert.rejects(righe("select artecna_licenze.consumi_v1('{}')"),{code:'42501'})
      }
      for(const tabella of protette)await assert.rejects(righe('select * from artecna_licenze.'+tabella),{code:'42501'})
      await db.exec('reset role')
    }
    await db.exec('set role service_role')
  })
  await t.test('Solo il titolare può leggere, impostare limiti o raggruppare',async()=>{
    for(const az of ['consumi','limitiConsumi','associaConsumi'])
      for(const id of [a,b,null])assert.deepEqual(await rpc(id,az),negato)
    for(const id of [anon,eliminato,randomUUID()])assert.deepEqual(await traffico(id,123),negato)
  })
  await t.test('Archivi con più file, più righe e schede senza account',async()=>{
    const q=await quadro()
    assert.equal(q.imprese.length,4)
    assert.equal(q.nonAttribuiti,109)
    assert.match(q.mese,/^\d{4}-\d{2}$/)
    const x=await riepilogo('a:'+a)
    assert.equal(x.file,1000)
    assert(x.dati>100)
    assert.equal(x.traffico,null)
    assert.equal(x.dal,null)
    assert.deepEqual((await riepilogo('p:'+p)).account,[])
  })
  await t.test('Traffico per mese civile italiano, retry e identificativi distinti per account',async()=>{
    const id=randomUUID()
    for(const n of [0,-1,null,1073741825])assert.equal((await traffico(a,n)).errore,'dati')
    assert.deepEqual(await traffico(a,400,id),ok)
    assert.deepEqual(await traffico(a,400,id),ok)
    assert.deepEqual(await traffico(b,350,id),ok)
    assert.deepEqual(await traffico(a,600),ok)
    await db.exec('reset role')
    await righe("insert into artecna_licenze.traffico_mese values ($1, date_trunc('month',now() at time zone 'Europe/Rome')-interval '1 month',12345,now()-interval '1 month')",[a])
    await db.exec('set role service_role')
    assert.equal((await riepilogo('a:'+a)).traffico,1000)
    assert.equal((await riepilogo('a:'+b)).traffico,350)
  })
  await t.test('Limiti, cancellazione e conflitto tra due dispositivi',async()=>{
    assert.deepEqual(await limite('a:'+a,0,500,700),ok)
    assert.deepEqual(await limite('a:'+a,0,80,40),conflitto)
    assert.equal((await riepilogo('a:'+a)).limiteTraffico,700)
    assert.deepEqual(await limite('p:'+p,0,1000,1500),ok)
    assert.deepEqual(await limite('a:'+b,0,1500,null),ok)
    assert.deepEqual(await limite('a:'+b,1,null,null),ok)
    assert.equal((await riepilogo('a:'+b)).limiteSpazio,null)
  })
  await t.test('Gruppo esplicito, somme stabili, nessuna duplicazione, separazione reversibile',async()=>{
    const prima=await quadro()
    const tot=prima.imprese.reduce((n,i)=>n+i.dati,0)
    assert.deepEqual(await associa(a,p),ok)
    assert.deepEqual(await associa(a,p),conflitto)
    assert.deepEqual(await associa(b,p),ok)
    assert.deepEqual(await limite('a:'+a,1,700,400),conflitto)
    const x=await riepilogo('p:'+p)
    assert.equal(x.nome,'Impresa Demo')
    assert.equal(x.account.length,2)
    assert.equal(x.traffico,1350)
    assert.equal(x.file,1400)
    assert.equal(x.dati,tot)
    assert.equal(x.limiteSpazio,1000)
    assert.equal((await quadro()).imprese.length,2)
    assert.deepEqual(await associa(a,null,randomUUID()),conflitto)
    assert.deepEqual(await associa(a,null,p),ok)
    assert.equal((await riepilogo('a:'+a)).limiteSpazio,500)
    assert.equal((await riepilogo('p:'+p)).traffico,350)
    assert.deepEqual(await associa(b,null,p),ok)
    assert.deepEqual((await quadro()).imprese,prima.imprese)
  })
})
