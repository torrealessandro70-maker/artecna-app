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

test('Abbonamenti per impresa su PostgreSQL',async t=>{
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
  for(const script of ['registro','anagrafica','consumi','quote','verifica-traffico'])await db.exec(ddl(script))
  await righe('insert into artecna_licenze.titolare values($1)',[capo])
  await righe("insert into artecna_licenze.persone values($1,'A','B','d@example.invalid','','Impresa Demo','','','',null)",[p])
  const richiesta=async(u,path='/agenda_attivita',method='GET',role='authenticated',jwt=role)=>{
    await db.exec('set role '+role)
    try{
      await righe("select set_config('request.jwt.claims',$1,false),set_config('request.path',$2,false),set_config('request.method',$3,false)",
        [JSON.stringify({sub:u,role:jwt}),path,method])
      await righe('select public.verifica_traffico_artecna()')
    }finally{await db.exec('reset role')}
  }
  const quadro=async()=> (await rpc(capo,'consumi')).quadro
  const quota=async id=> (await rpc(id,'quotaTraffico')).quota
  const azienda=async(chiave=gruppo)=>(await quadro()).imprese.find(i=>i.chiave===chiave)
  const associa=(account,persona,precedente=null)=>rpc(capo,'associaConsumi',{account,persona,precedente})
  for(const account of [a,b])assert.deepEqual(await associa(account,p),ok)
  const originale={chiave:gruppo,versione:0,spazio:150,traffico:1000,modalita:'parziale'}
  assert.deepEqual(await rpc(capo,'limitiConsumi',originale),ok)
  await rpc(a,'traffico',{id:randomUUID(),byte:650})
  const prima=await quota(a)
  const installa=ddl('abbonamenti')
  await t.test('Transazione annullabile, installazione unica, limiti e consumi iniziali invariati',async()=>{
    assert.match(installa,/commit;\s*$/)
    await db.exec(installa.replace(/commit;\s*$/,'rollback;'))
    assert.deepEqual(await quota(a),prima)
    await db.exec(installa)
    await assert.rejects(db.exec(installa),{code:'42P07'})
    await db.exec('rollback')
    assert.deepEqual(await quota(a),{...prima,abbonamento:null})
    assert.equal((await azienda()).abbonamento,null)
  })
  const codici=['base','professional','premium']
  const moduli=['creaPreventivo','creaPos','creaPimus','prezzari','quaderno3D','rapportini','attivita','economia','registro','pagamenti','operai','agenda']
  const iniziali=codici.map(codice=>({codice,versione:1,attivo:false,mensile:null,annuale:null,spazio:null,traffico:null,moduli}))
  const base={...iniziali[0],attivo:true,mensile:0,annuale:4999,spazio:555,traffico:900,moduli:['rapportini','agenda']}
  const professional={...iniziali[1],attivo:true,annuale:20000,spazio:1000,traffico:5000,moduli:[]}
  const premium={...iniziali[2],attivo:true,mensile:3500}
  const presente={ok:false,errore:'pianoAttivo'},assente={ok:false,errore:'pianoAssente'}
  const salva=piano=>rpc(capo,'salvaPiano',piano)
  const assegna=(versione,campi={})=>rpc(capo,'assegnaPiano',{chiave:gruppo,versione,codice:'base',versionePiano:2,
    periodicita:'mensile',modalita:'parziale',rinnovo:false,...campi})
  const rimuovi=(versione,chiave=gruppo)=>rpc(capo,'rimuoviPiano',{chiave,versione})
  const log=async()=>(await righe('select count(*)::int as n from artecna_licenze.storico_abbonamenti'))[0].n
  await t.test('Registro isolato anche con privilegi predefiniti permissivi e RLS abilitata',async()=>{
    const protette=['piani','abbonamenti','storico_abbonamenti']
    assert.equal((await righe("select count(*)::int as n from pg_class where relnamespace='artecna_licenze'::regnamespace and relrowsecurity and relname=any($1)",[protette]))[0].n,3)
    for(const ruolo of ['anon','authenticated','service_role']){
      await db.exec('set role '+ruolo)
      if(ruolo!=='service_role'){
        await assert.rejects(rpc(capo,'consumi'),{code:'42501'})
        await assert.rejects(righe("select artecna_licenze.consumi_con_piani('{}')"),{code:'42501'})
      }
      for(const tabella of protette)await assert.rejects(righe('select * from artecna_licenze.'+tabella),{code:'42501'})
      assert.deepEqual(await righe("select has_function_privilege(oid,'EXECUTE') as accesso from pg_proc where proname='scheda_abbonamento'"),[{accesso:false}])
      await db.exec('reset role')
    }
    await db.exec('set role service_role')
    for(const u of [null,anon,eliminato,a,b,c,randomUUID()]){
      for(const az of ['salvaPiano','assegnaPiano','rimuoviPiano','consumi','limitiConsumi','associaConsumi'])
        assert.deepEqual(await rpc(u,az,{...base,titolare:true}),negato)
    }
    assert.deepEqual((await quadro()).piani,iniziali)
    assert.equal((await rpc(a,'offerteTraffico')).piani,undefined)
    assert.deepEqual(await assegna(1,{versionePiano:1}),assente)
    assert.deepEqual(await rimuovi(1),assente)
    await db.exec('reset role')
    assert.equal(await log(),0)
  })
  await t.test('Controlli server su prezzi, limiti, moduli, stato e versioni',async()=>{
    for(const errato of [{codice:'extra'},{attivo:1},{attivo:'true'},{moduli:[] ,mensile:null,annuale:null},
      {mensile:1.55},{annuale:-1},{mensile:100000001},{annuale:'00'},{spazio:0},{spazio:1e15+1},{traffico:0},
      {traffico:-1},{traffico:'5'},{traffico:0.01},{moduli:null},{moduli:{}},{moduli:[null]},{moduli:['admin']},
      {moduli:['agenda','agenda']},{versione:null},{mensile:undefined},{versione:undefined}]){
      assert.deepEqual(await salva({...base,...errato}),dati,JSON.stringify(errato))
    }
    assert.deepEqual((await quadro()).piani,iniziali)
    for(const piano of [base,professional,premium])assert.deepEqual(await salva(piano),ok)
    assert.deepEqual(await salva({...base,mensile:4500}),conflitto)
    assert.deepEqual((await quadro()).piani,[base,professional,premium].map(p=>({...p,versione:2})))
    assert.equal(await log(),3)
  })
  await t.test('Solo imprese online, controllo sui due numeri di versione e sulla periodicità',async()=>{
    const vuota=randomUUID()
    await righe("insert into artecna_licenze.persone values($1,'Z','B','z@example.invalid','','Impresa Demo','','','',null)",[vuota])
    for(const chiave of ['p:'+vuota,'a:'+capo,'a:'+a,'a:'+anon,'a:'+eliminato,'a:'+randomUUID()])
      assert.deepEqual(await assegna(0,{chiave}),conflitto)
    assert.deepEqual(await associa(capo,p),ok)
    assert.deepEqual(await assegna(1),conflitto)
    assert.deepEqual(await associa(capo,null,p),ok)
    for(const errato of [{modalita:'immediata'},{periodicita:'giornaliera'},{rinnovo:null},{rinnovo:'false'},
      {chiave:'a:'+c.toUpperCase()+'z'},{versionePiano:'2'},{codice:'speciale'},{versione:undefined}])
      assert.deepEqual(await assegna(1,errato),dati)
    assert.deepEqual(await assegna(0),conflitto)
    assert.deepEqual(await assegna(1,{versionePiano:1}),conflitto)
    assert.deepEqual(await assegna(1,{rinnovo:true}),assente)
    assert.deepEqual(await assegna(1,{codice:'professional'}),assente)
    assert.deepEqual(await assegna(1,{codice:'premium'}),{ok:false,errore:'limiteAssente'})
    assert.equal(await log(),3)
    assert.deepEqual(await quota(a),{...prima,abbonamento:null})
  })
  const giorno=(await righe("select (statement_timestamp() at time zone 'Europe/Rome')::date::text as data"))[0].data
  const futuro=async (giorno,mesi=1)=>(await righe('select ($1::date+make_interval(months=>$2))::date::text as data',[giorno,mesi]))[0].data
  const scheda={codice:'base',versione:2,periodicita:'mensile',centesimi:0,spazio:555,traffico:900,moduli:base.moduli,
    dal:giorno,scadenza:await futuro(giorno),scaduto:false}
  await t.test('Stesse condizioni su entrambi gli account, mai su un’altra impresa e nessun dato accettato dal client',async()=>{
    await db.exec('set role service_role')
    assert.deepEqual(await assegna(1,{centesimi:1000,spazio:15,traffico:5,moduli:[],scadenza:'2200-01-01'}),ok)
    assert.deepEqual(await assegna(1),conflitto)
    const q={...prima,limiteTraffico:900,limiteEffettivo:900,abbonamento:scheda}
    assert.deepEqual(await quota(a),q)
    assert.deepEqual((await rpc(b,'offerteTraffico',{chiave:altra})).quota,q)
    assert.deepEqual((await rpc(c,'offerteTraffico',{chiave:gruppo})).quota.abbonamento,null)
    assert.deepEqual((await azienda()).abbonamento,scheda)
    assert.equal((await azienda()).limiteSpazio,555)
    assert.equal((await azienda()).versione,2)
    assert.equal((await azienda(altra)).abbonamento,null)
    assert.equal((await quota(capo)).abbonamento,null)
    assert.deepEqual((await rpc(a,'traffico',{byte:250,id:randomUUID()})).quota,{...q,traffico:900,stato:'parziale'})
    await db.exec('reset role')
  })
  const escluso={code:'PT403',message:'ARTECNA_MODULO_ESCLUSO'}
  await t.test('Scritture dei moduli esclusi, letture condivise e soglia parziale',async()=>{
    for(const metodo of ['POST','PATCH','DELETE','PUT']){
      for(const percorso of ['/operai','/pagamenti_operai','/rest/v1/prezzi_lavorazioni/?select=id']){
        await assert.rejects(richiesta(a,percorso,metodo),escluso)
        await richiesta(c,percorso,metodo)
        await richiesta(capo,percorso,metodo)
      }
      await richiesta(a,'/rapportini',metodo)
      await richiesta(a,'/operai_altro',metodo)
    }
    await richiesta(b,'/rpc/elimina_rapportino_legacy_senza_allegati','POST')
    await richiesta(a,'/operai')
    await richiesta(b,'/pagamenti_operai','HEAD')
    await assert.rejects(richiesta(a,'/prezzi_lavorazioni'),{code:'PT429',message:'ARTECNA_TRAFFICO_PARZIALE'})
  })
  await t.test('Modalità modificabile, soglie protette e ultimo account collegato preservato',async()=>{
    assert.deepEqual(await rpc(capo,'limitiConsumi',{...originale,versione:2}),presente)
    assert.deepEqual(await rpc(capo,'limitiConsumi',{chiave:gruppo,versione:2,spazio:555,traffico:900,modalita:'blocco'}),ok)
    await assert.rejects(richiesta(a),{code:'PT429',message:'ARTECNA_TRAFFICO_BLOCCO'})
    assert.deepEqual(await associa(capo,p),presente)
    assert.deepEqual(await associa(a,null,p),ok)
    assert.equal((await quota(a)).abbonamento,null)
    assert.deepEqual(await associa(b,null,p),presente)
    assert.deepEqual(await associa(a,p),ok)
    assert.deepEqual((await quota(a)).abbonamento,scheda)
    assert.deepEqual(await rimuovi(2),conflitto)
  })
  await t.test('Rinnovo anticipato una sola volta dalla scadenza, anche con due schede aperte',async()=>{
    assert.deepEqual(await assegna(3,{periodicita:'annuale',rinnovo:true}),conflitto)
    assert.deepEqual(await assegna(3,{codice:'professional',periodicita:'annuale',rinnovo:true}),conflitto)
    const rinnovi=await Promise.all([assegna(3,{rinnovo:true}),assegna(3,{rinnovo:true})])
    assert.deepEqual(rinnovi,[ok,conflitto])
    assert.deepEqual((await quota(b)).abbonamento,{...scheda,scadenza:await futuro(scheda.scadenza)})
    assert.equal(await log(),5)
  })
  await t.test('Scadenza italiana esclusiva con sospensione, nessun acquisto e rinnovo dal giorno corrente',async()=>{
    await righe("update artecna_licenze.abbonamenti set dal=$1::date-30,scadenza=$1 where chiave=$2",[giorno,gruppo])
    assert.equal((await quota(a)).abbonamento.scaduto,true)
    assert.equal((await azienda()).abbonamento.scaduto,true)
    const sospeso={code:'PT403',message:'ARTECNA_ABBONAMENTO_SCADUTO'}
    await assert.rejects(richiesta(a),sospeso)
    await assert.rejects(richiesta(b,'/rpc/operazione','POST'),sospeso)
    await richiesta(c)
    await richiesta(capo)
    await richiesta(a,'/operai','POST','service_role')
    await richiesta(a,'/operai','POST','authenticated','anon')
    assert.deepEqual(await rpc(a,'ordinaTraffico',{chiave:altra}),{ok:false,errore:'pianoScaduto'})
    await righe("update artecna_licenze.abbonamenti set scadenza=$1::date-3 where chiave=$2",[giorno,gruppo])
    assert.deepEqual(await assegna(4,{rinnovo:true}),ok)
    assert.deepEqual((await quota(a)).abbonamento,scheda)
    await richiesta(a)
  })
  await t.test('Il nuovo listino non cambia prezzo, durata o moduli degli abbonamenti già assegnati',async()=>{
    assert.deepEqual(await salva({...base,versione:2,mensile:5930,moduli:[],attivo:false,spazio:null,traffico:null}),ok)
    assert.deepEqual(await assegna(5,{rinnovo:true}),conflitto)
    assert.deepEqual(await assegna(5,{rinnovo:true,versionePiano:3}),assente)
    assert.deepEqual(await salva({...base,versione:3,mensile:5930,moduli:[]}),ok)
    assert.deepEqual(await assegna(5,{rinnovo:true,versionePiano:4}),conflitto)
    assert.deepEqual((await quota(a)).abbonamento,scheda)
    await richiesta(a,'/rapportini','POST')
    assert.deepEqual(await assegna(5,{codice:'professional',periodicita:'annuale'}),ok)
    assert.deepEqual((await quota(a)).abbonamento,{...scheda,codice:'professional',moduli:[],spazio:1000,traffico:5000,
      centesimi:20000,periodicita:'annuale',scadenza:await futuro(giorno,12)})
    await assert.rejects(richiesta(a,'/rpc/elimina_rapportino_legacy_senza_allegati','POST'),escluso)
    assert.deepEqual(await rimuovi(6),ok)
    assert.deepEqual(await quota(b),{...prima,traffico:900,abbonamento:null})
    assert.equal((await azienda()).limiteSpazio,150)
    assert.equal((await azienda()).versione,7)
    await richiesta(a,'/operai','POST')
    assert.equal(await log(),10)
  })
  await t.test('Account singolo, pacchetti ordinati e acquistati, ripristino senza perdere il credito',async()=>{
    assert.deepEqual(await assegna(0,{chiave:altra,codice:'professional',periodicita:'annuale'}),ok)
    assert.deepEqual(await associa(c,p),presente)
    const id=randomUUID(),pacchetto=randomUUID()
    assert.deepEqual(await rpc(capo,'creaPacchetto',{id:pacchetto,byte:500,centesimi:450}),ok)
    assert.deepEqual(await rpc(c,'ordinaTraffico',{id,chiave:altra,pacchetto,versione:1}),{ok:true,id})
    assert.deepEqual(await rimuovi(1,altra),{ok:false,errore:'ordineAperto'})
    const cambia=()=>assegna(1,{chiave:altra,codice:'premium',modalita:'avviso'})
    assert.deepEqual(await cambia(),{ok:false,errore:'ordineAperto'})
    assert.deepEqual(await rpc(capo,'esitoOrdine',{id,chiave:altra,stato:'accreditato'}),ok)
    assert.equal((await quota(c)).limiteEffettivo,5500)
    assert.deepEqual(await cambia(),{ok:false,errore:'extraAttivo'})
    assert.deepEqual(await rimuovi(1,altra),{ok:false,errore:'extraAttivo'})
    assert.equal((await quota(c)).limiteEffettivo,5500)
    await db.exec(`update artecna_licenze.ordini_traffico set concluso=concluso-interval '31 days',
      mese=date_trunc('month',(concluso-interval '31 days') at time zone 'Europe/Rome')::date`)
    assert.equal((await quota(c)).limiteEffettivo,5000)
    assert.deepEqual(await cambia(),ok)
    assert.equal((await quota(c)).limiteTraffico,null)
    assert.deepEqual((await quota(c)).abbonamento.moduli,moduli)
    assert.deepEqual(await rimuovi(2,altra),ok)
    assert.equal((await quota(c)).abbonamento,null)
    assert.equal((await quota(c)).limiteTraffico,null)
    assert.deepEqual(await associa(c,p),ok)
    assert.equal(await log(),13)
  })
})
