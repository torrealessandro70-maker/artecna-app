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

test('Modello aziendale su PostgreSQL',async t=>{
  const db=new PGlite()
  t.after(()=>db.close())
  const [capo,a,b,c,p,anon,eliminato]=Array.from({length:7},()=>randomUUID())
  const righe=async(sql,v=[])=> (await db.query(sql,v)).rows
  const rpc=async(utente,azione,dati={})=>(await righe(
    'select public.artecna_consumi_v2($1::jsonb) as r',[JSON.stringify({utente,azione,...dati})]))[0].r
  const ok={ok:true},gruppo='p:'+p,altra='a:'+c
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
  for(const script of ['registro','anagrafica','consumi','quote','verifica-traffico'])await db.exec(ddl(script))
  await righe('insert into artecna_licenze.titolare values($1)',[capo])
  await righe("insert into artecna_licenze.persone values($1,'A','B','d@example.invalid','','Impresa Demo','','','',null)",[p])
  for(const account of [a,b])assert.deepEqual(await rpc(capo,'associaConsumi',{account,persona:p,precedente:null}),ok)
  await db.exec(ddl('abbonamenti'))
  const script=ddl('modello-aziendale')
  await db.exec(script.replace(/commit;\s*$/,'rollback;'))
  await db.exec(script)
  const chiave=u=>u===a||u===b?gruppo:'a:'+u
  async function esegui(u,campi={},ruolo='authenticated'){
    await db.exec('set role '+ruolo)
    try{
      await righe("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:u,role:ruolo})])
      return (await righe("select public.modello_aziendale_v1($1::jsonb) as r",
        [JSON.stringify({azione:'leggi',chiave:chiave(u),account:u,...campi})]))[0].r
    }finally{await db.exec('reset role')}
  }
  const modello={nome:'Ditta <A>',sottotitolo:'Edilizia',email:'',piva:'',indirizzo:'',telefono:'',
    simbolo:'iniziali',carattere:'classico',origine:'crea',colori:0,usaLogo:false,png:''}
  const dati={errore:'dati'},negato={errore:'accesso'},conflitto={errore:'conflitto'}
  const salva=(m,versione=0)=>({azione:'salva',modello:m,versione})
  await t.test('Registro privato e identità verificata',async()=>{
    await assert.rejects(esegui(a,{},'anon'),{code:'42501'})
    for(const id of [anon,eliminato,randomUUID(),null])assert.deepEqual(await esegui(id),negato)
    await db.exec('set role authenticated')
    await assert.rejects(righe('select * from artecna_licenze.modelli_aziendali'),{code:'42501'})
    await db.exec('reset role')
    assert.deepEqual(await esegui(c,{chiave:gruppo}),negato)
    assert.deepEqual(await esegui(c,{account:a,chiave:gruppo,...salva(modello)}),negato)
    assert.deepEqual((await esegui(a)).base,{nome:'Impresa Demo',piva:''})
    assert.equal((await esegui(capo)).modello,null)
  })
  await t.test('Condivisione PC e telefono, isolamento impresa e titolare, conflitti, lettura leggera',async()=>{
    assert.deepEqual((await esegui(a,salva(modello))).modello,modello)
    assert.deepEqual((await esegui(b)).modello,modello)
    assert.deepEqual(await esegui(b,salva(null)),conflitto)
    assert.deepEqual(await esegui(b,{nota:1}),{chiave:gruppo,versione:1})
    assert.deepEqual(await esegui(c),{chiave:altra,versione:0,modello:null,base:null})
    assert.equal((await esegui(capo)).modello,null)
    assert.equal((await esegui(capo,salva({...modello,nome:'Azienda titolare'}))).versione,1)
    assert.equal((await esegui(capo,salva(null,1))).modello,null)
    assert.equal((await esegui(b)).versione,1)
  })
  await t.test('Nessuna scrittura con campi estranei, dati o logo non validi',async()=>{
    for (const x of [{nome:' '},{nome:'a'.repeat(101)},{utente:a},{origine:'sito'},{colori:4},{piva:null},
      {png:'https://example.invalid'},{usaLogo:true},{png:'data:image/png;base64,iVBORw0KGgo'+'a'.repeat(160)},
      {png:'a'.repeat(200000)}])assert.deepEqual(await esegui(a,salva({...modello,...x},1)),dati)
    const png='data:image/png;base64,'+Buffer.from('89504e470d0a1a0a0000000d4948445200000320000000c8','hex').toString('base64')+'A'.repeat(48000)
    assert.equal((await esegui(a,salva({...modello,usaLogo:true,png},1))).versione,2)
    assert.equal((await esegui(b)).modello.png,png)
  })
  await t.test('Ripristino con versione, disassociazione e rifiuto del salvataggio obsoleto',async()=>{
    assert.equal((await esegui(b,salva(null,2))).versione,3)
    assert.equal((await esegui(a)).modello,null)
    assert.deepEqual(await esegui(a,salva(modello)),conflitto)
    assert.deepEqual(await rpc(capo,'associaConsumi',{account:a,persona:null,precedente:p}),ok)
    assert.deepEqual(await esegui(a,salva(modello,3)),negato)
    assert.equal((await esegui(a,{chiave:'a:'+a})).versione,0)
    assert.equal((await esegui(b)).versione,3)
  })
})
