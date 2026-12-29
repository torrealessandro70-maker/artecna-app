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

test('Controllo pre-request PostgREST su PostgreSQL',async t=>{
  const db=new PGlite()
  t.after(()=>db.close())
  const [capo,a,b,c,p]=Array.from({length:5},()=>randomUUID())
  const righe=async(sql,v=[])=> (await db.query(sql,v)).rows
  const rpc=async(utente,azione,dati={})=>(await righe(
    'select public.artecna_consumi_v2($1::jsonb) as r',[JSON.stringify({utente,azione,...dati})]))[0].r
  const ok={ok:true},gruppo='p:'+p,chiaveCapo='a:'+capo
  await db.exec([
    'create role service_role bypassrls','create role anon','create role authenticated',
    'create role authenticator','create role altro_ruolo',
    'create schema auth','create schema storage','create table auth.users(id uuid primary key,email text,is_anonymous boolean,deleted_at timestamptz)',
    'create table storage.objects(owner_id text,metadata jsonb)',
    "create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$",
    ...fonti.map(n=>'create table public.'+n+'(user_id uuid,disegni text)'),
    'alter default privileges grant all on tables to anon,authenticated,service_role',
    'alter default privileges grant execute on functions to anon,authenticated,service_role',
    "alter role authenticator set pgrst.altro='esistente'"
  ].join(';'))
  for(const [i,id] of [capo,a,b,c].entries())
    await righe('insert into auth.users values($1,$2,false,null)',[id,'utente'+i+'@example.invalid'])
  for(const script of ['registro','anagrafica','consumi','quote'])await db.exec(ddl(script))
  await righe('insert into artecna_licenze.titolare values($1)',[capo])
  await righe("insert into artecna_licenze.persone values($1,'A','B','d@example.invalid','','Impresa Demo','','','',null)",[p])
  const installa=ddl('verifica-traffico')
  const config=async()=>(await righe("select unnest(setconfig) as valore from pg_db_role_setting where setrole='authenticator'::regrole order by valore")).map(i=>i.valore)
  const hook=()=>righe('select public.verifica_traffico_artecna()')
  const richiesta=async(u,path='/agenda_attivita',method='GET',role='authenticated',jwt=role)=>{
    await db.exec('set role '+role)
    try{
      await righe("select set_config('request.jwt.claims',$1,false),set_config('request.path',$2,false),set_config('request.method',$3,false)",
        [JSON.stringify({sub:u,role:jwt}),path,method])
      await hook()
    }finally{await db.exec('reset role')}
  }
  const blocco={code:'PT429',message:'ARTECNA_TRAFFICO_BLOCCO'}
  const parziale={code:'PT429',message:'ARTECNA_TRAFFICO_PARZIALE'}
  const limite=async(chiave,versione,modalita,traffico=1000)=>
    assert.deepEqual(await rpc(capo,'limitiConsumi',{chiave,versione,modalita,traffico,spazio:null}),ok)
  const configura='pgrst.db_pre_request=public.verifica_traffico_artecna'
  const altro='pgrst.altro=esistente'
  await t.test('La configurazione del ruolo esistente non viene sovrascritta',async()=>{
    await db.exec("alter role authenticator set pgrst.db_pre_request='public.altra_funzione'")
    await assert.rejects(db.exec(installa),/già configurata/)
    await db.exec('rollback')
    assert.deepEqual(await config(),[altro,'pgrst.db_pre_request=public.altra_funzione'])
    await db.exec('alter role authenticator reset pgrst.db_pre_request')
    await assert.rejects(hook(),{code:'42883'})
  })
  await t.test('Un parametro preesistente nella sessione impedisce l’installazione',async()=>{
    await db.exec("set pgrst.db_pre_request='public.altra_funzione'")
    await assert.rejects(db.exec(installa),/già configurata/)
    await db.exec('rollback')
    await db.exec('reset pgrst.db_pre_request')
    assert.deepEqual(await config(),[altro])
    await assert.rejects(hook(),{code:'42883'})
  })
  await t.test('Prova in transazione annullabile, installazione unica, altri parametri invariati',async()=>{
    assert.match(installa,/commit;\s*$/)
    await db.exec(installa.replace(/commit;\s*$/,'rollback;'))
    assert.deepEqual(await config(),[altro])
    await assert.rejects(hook(),{code:'42883'})
    await db.exec(installa)
    assert.deepEqual(await config(),[altro,configura])
    await assert.rejects(db.exec(installa),/già configurata/)
    await db.exec('rollback')
    assert.deepEqual(await config(),[altro,configura])
  })
  await t.test('Nessuna estensione dei diritti su artecna_licenze e nessun dato restituito',async()=>{
    const [f]=await righe("select prosecdef,prorettype::regtype::text as tipo from pg_proc where oid='public.verifica_traffico_artecna()'::regprocedure")
    assert.deepEqual(f,{prosecdef:false,tipo:'void'})
    for(const ruolo of ['anon','authenticated','service_role','altro_ruolo']){
      await db.exec('set role '+ruolo)
      await hook()
      if(ruolo!=='authenticated')await assert.rejects(righe('select artecna_filtro.verifica_traffico_utente()'),{code:'42501'})
      if(ruolo!=='service_role')await assert.rejects(righe('select artecna_licenze.quota_traffico($1)',[capo]),{code:'42501'})
      await assert.rejects(righe('select * from artecna_licenze.ordini_traffico'),{code:'42501'})
      await db.exec('reset role')
    }
  })
  await t.test('Nessuna restrizione senza configurazione, sotto soglia e in Solo avviso',async()=>{
    await richiesta(a,'/prezzi_lavorazioni')
    for(const account of [a,b])assert.deepEqual(await rpc(capo,'associaConsumi',{account,persona:p,precedente:null}),ok)
    await limite(gruppo,0,'blocco')
    await rpc(a,'traffico',{id:randomUUID(),byte:650})
    await richiesta(a)
    await richiesta(b,'/rpc/operazione','POST')
    await limite(gruppo,1,'avviso')
    await rpc(b,'traffico',{id:randomUUID(),byte:350})
    await richiesta(b)
    await richiesta(a,'/prezzi_lavorazioni')
  })
  await t.test('Al 100% in parziale blocca solo le letture del prezzario e la RPC versione',async()=>{
    await limite(gruppo,2,'parziale')
    await assert.rejects(richiesta(a,'/prezzi_lavorazioni'),parziale)
    await assert.rejects(richiesta(b,'/rest/v1/prezzi_lavorazioni?select=*','HEAD'),parziale)
    await assert.rejects(richiesta(a,'/rpc/versione_prezzi_artecna','POST'),parziale)
    await assert.rejects(richiesta(b,'/rpc/versione_prezzi_artecna/','GET'),parziale)
    for(const metodo of ['POST','PATCH','DELETE'])await richiesta(a,'/prezzi_lavorazioni',metodo)
    await richiesta(a,'/prezzi_lavorazioni_altro')
    await richiesta(a,'/rpc/aggiorna','POST')
    await richiesta(a)
    await richiesta(c,'/prezzi_lavorazioni')
  })
  await t.test('Blocco solo con entrambe le identità authenticated e utenza eccedente',async()=>{
    await limite(gruppo,3,'blocco')
    await limite(chiaveCapo,0,'blocco',100)
    await rpc(capo,'traffico',{id:randomUUID(),byte:500})
    for(const u of [a,b]){
      await assert.rejects(richiesta(u),blocco)
      await assert.rejects(richiesta(u,'/rpc/funzione','POST'),blocco)
      for(const ruolo of ['anon','service_role','altro_ruolo','authenticator']){
        await richiesta(u,'/agenda_attivita','GET',ruolo,'authenticated')
        await richiesta(u,'/agenda_attivita','GET','authenticated',ruolo)
        await richiesta(u,'/agenda_attivita','GET',ruolo)
      }
    }
    await richiesta(capo)
    await richiesta(c)
    await richiesta(null)
    await richiesta(randomUUID())
  })
  await t.test('Il servizio può sempre ricevere ordini e accrediti durante il blocco',async()=>{
    const id=randomUUID(),pacchetto=randomUUID()
    await db.exec('set role service_role')
    assert.deepEqual(await rpc(capo,'creaPacchetto',{id:pacchetto,byte:500,centesimi:1250}),ok)
    assert.deepEqual(await rpc(a,'ordinaTraffico',{id,pacchetto,chiave:gruppo,versione:1}),{ok:true,id})
    await db.exec('reset role')
    await assert.rejects(richiesta(b),blocco)
    await db.exec('set role service_role')
    assert.deepEqual(await rpc(capo,'esitoOrdine',{id,chiave:gruppo,stato:'accreditato'}),ok)
    await db.exec('reset role')
    await richiesta(b)
    await richiesta(a,'/prezzi_lavorazioni')
  })
})
