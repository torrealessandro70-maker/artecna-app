/* eslint-disable @typescript-eslint/no-require-imports -- Prova locale del registro esistente e della migrazione. */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID,randomBytes}=require('node:crypto')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {setTimeout:pausa}=require('node:timers/promises')
const {PGlite}=require('@electric-sql/pglite')

const ddl=nome=>readFileSync(join(__dirname,nome),'utf8')
const titolare=randomUUID(),altro=randomUUID(),impresa=randomUUID()
const canali=['interventi','manutenzioni']
const dati=utente=>({utente,impronta:randomBytes(32).toString('hex'),iscrizione:{endpoint:'https://test.invalid/'+randomUUID()}})
const pc=dati(titolare),tel=dati(titolare),estraneo=dati(altro)
const base=`
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $q$
    select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
  $q$;
  create table auth.users(id uuid primary key);
  insert into auth.users values ('${titolare}'),('${altro}');
  create schema artecna_licenze;
  create table artecna_licenze.titolare(utente uuid primary key);
  insert into artecna_licenze.titolare values ('${altro}');
  create table artecna_licenze.storico(licenza uuid, data timestamptz, evento text);
  create schema artecna_notifiche;
  create table artecna_notifiche.preferenze_notifiche(user_id uuid primary key, generali boolean not null default true);
  create table agenda(id uuid primary key,utente uuid,pubblicata timestamptz default clock_timestamp());
  create function artecna_notifiche.visibili(p_user uuid)
    returns table(id uuid, modulo text, record_id uuid, published_at timestamptz, attiva bool, read_at timestamptz)
    language sql stable as $q$
      select id,'agenda',id,pubblicata,true,null::timestamptz from public.agenda where utente=p_user
    $q$;
  create function artecna_notifiche.rinvio_attivo(p_id uuid) returns boolean language sql stable as 'select false';
  create table public.foto_cantiere(id uuid,cantiere_id uuid,created_at timestamptz);
  create table public.rapportini(id uuid,cantiere_id uuid,created_at timestamptz,compilato_da_operaio_id uuid);
  create table public.utenti_cantiere(user_id uuid,cantiere_id uuid,ruolo text);
  create schema artecna_guardie;
  create function artecna_guardie.utente_puo_modificare_cantiere(u uuid,c uuid) returns boolean language sql stable as 'select false';
  create table public.utenti_impresa(user_id uuid primary key,attivo boolean,ruolo text);
  insert into public.utenti_impresa values ('${titolare}',true,'titolare'),('${altro}',true,'operaio');
  create function artecna_guardie.utente_puo_operare_impresa(u uuid) returns boolean language sql stable as $q$
    select exists(select from public.utenti_impresa where user_id=u and attivo and ruolo='titolare')
  $q$;
  create schema artecna_contabilita;
  create table artecna_contabilita.imprese_contabili(id uuid primary key,attiva boolean);
  create table artecna_contabilita.operatori_contabili(user_id uuid,impresa_id uuid,attivo boolean);
  insert into artecna_contabilita.imprese_contabili values ('${impresa}',true);
  insert into artecna_contabilita.operatori_contabili values ('${titolare}','${impresa}',true),('${altro}','${impresa}',true);
  create table artecna_contabilita.interventi_chiamata(impresa_id uuid,id uuid,revisione int,giorno date,stato text,primary key(impresa_id,id,revisione));
  create table public.impostazioni_app(chiave text primary key,valore text);
  alter table artecna_contabilita.interventi_chiamata enable row level security;
  alter table public.impostazioni_app enable row level security;
  alter default privileges grant all on tables to anon,authenticated,service_role;
  alter default privileges grant execute on functions to anon,authenticated,service_role;
`

async function ambiente(t) {
  const db=new PGlite()
  t.after(()=>db.close())
  const esegui=sql=>db.exec(sql)
  const query=async (sql,args)=>(await db.query(sql,args)).rows
  const chiama=async p=>(await query('select public.artecna_push_v1($1::jsonb) v',[JSON.stringify(p)]))[0].v
  async function rpc(azione,d={},campi={}) {
    await esegui('set role service_role')
    try {return await chiama({azione,...d,...campi})} finally {await esegui('reset role')}
  }
  const scegli=(d,categorie)=>rpc('salva',d,{categorie})
  const stato=d=>rpc('stato',d)
  const leggi=(d,risposta)=>rpc('lette',d,{fino:risposta.fino})
  const ritira=async ()=>(await rpc('ritira',{id:randomUUID()})).invii
  const esiti=invii=>rpc('esiti',{esiti:invii.map(({id})=>({id,esito:'ok'}))})
  const intervento=(id,revisione=1,giorno='2020-01-01',stato='da_eseguire',azienda=impresa)=>
    query('insert into artecna_contabilita.interventi_chiamata values($1,$2,$3,$4,$5)',[azienda,id,revisione,giorno,stato])
  const piano=(id,patch={},utente=titolare)=>query(
    'insert into public.impostazioni_app values($1,$2) on conflict(chiave) do update set valore=excluded.valore',
    ['manutenzione.v1.'+utente+'.'+id,typeof patch==='string'?patch:JSON.stringify({
      revisione:1,id,cliente:'Cliente privato',indirizzo:'Indirizzo privato',lavoro:'Manutenzione privata',telefono:'',
      email:'',prossima:'2020-01-01',anticipo:15,mesi:12,ultima:'',attiva:true,avvisata:'',...patch,
    })])
  await esegui(base)
  await esegui(ddl('push.sql'))
  const prima=await scegli(pc,['agenda'])
  const selezione=async ()=>(await query('select dal from artecna_push.dispositivi'))[0].dal
  const dal=await selezione()
  await esegui(ddl('registri.sql'))
  await esegui(ddl('registri.sql'))

  return {esegui,query,chiama,scegli,stato,leggi,ritira,esiti,intervento,piano,prima,selezione,dal}
}

test('Push privati per interventi e manutenzioni',async t=>{
  const {esegui,query,chiama,scegli,stato,leggi,ritira,esiti,intervento,piano,prima,selezione,dal}=await ambiente(t)
  await t.test('Due esecuzioni lasciano iscrizione e canali invariati, senza attivazioni automatiche',async()=>{
    assert.deepEqual(await selezione(),dal)
    assert.deepEqual((await stato(pc)).categorie,prima.categorie)
    assert.equal((await stato(pc)).registri,true)
    assert.equal((await stato({utente:titolare})).registri,true)
    assert.equal((await stato(estraneo)).registri,false)
    assert.equal((await scegli(estraneo,canali)).errore,'negato')
    assert.equal((await scegli(pc,[...canali,'ignota'])).errore,'negato')
    assert.equal((await stato({...pc,utente:altro})).errore,'negato')
    assert.deepEqual(await ritira(),[])
  })

  await t.test('Solo il server può eseguire la RPC. Le funzioni ausiliarie e le tabelle restano private',async()=>{
    for(const ruolo of ['anon','authenticated','service_role']){
      await esegui('set role '+ruolo)
      try {
        if(ruolo!=='service_role') await assert.rejects(chiama({azione:'stato',...pc}),{code:'42501'})
        await assert.rejects(query('select * from artecna_push.dispositivi'),{code:'42501'})
        assert.deepEqual(await query(`select proname from pg_proc where pronamespace='artecna_push'::regnamespace
          and has_function_privilege(current_user,oid,'execute')`),[])
      } finally {await esegui('reset role')}
    }
  })

  await t.test('Dalle 08:00 di Roma, ora solare e legale, anticipo e mese corto inclusi',async()=>{
    await scegli(pc,canali)
    const occorrenze=async quando=>query(`select categoria from artecna_push.dispositivi d
      cross join lateral artecna_push.occorrenze(d,$1) order by categoria`,[quando])
    for(const [giorno,prima,dopo,scadenza] of [
      ['2024-02-29','06:59:59','07:00:00','2024-03-15'],
      ['2024-03-31','05:59:59','06:00:00','2024-04-15'],
      ['2024-10-27','06:59:59','07:00:00','2024-11-11'],
    ]){
      await intervento(randomUUID(),1,giorno)
      await piano(randomUUID(),{prossima:scadenza})
      assert.deepEqual(await occorrenze(giorno+'T'+prima+'Z'),[])
      assert.deepEqual(await occorrenze(giorno+'T'+dopo+'Z'),canali.map(categoria=>({categoria})))
      await esegui('truncate artecna_contabilita.interventi_chiamata,public.impostazioni_app')
    }
  })

  await t.test('Ultima revisione, isolamento impresa e utente, record incompleti o sospesi esclusi',async()=>{
    for(const stato of ['da_fatturare','fatturato','incassato']){
      const id=randomUUID()
      await intervento(id)
      await intervento(id,2,'2020-01-01',stato)
    }
    await intervento(randomUUID(),1,'2020-01-01','da_eseguire',randomUUID())
    await intervento(randomUUID(),1,'9999-12-31')
    await piano(randomUUID(),{},altro)
    for (const patch of ['{}','{','{"revisione":1,"id":"x"','null',{id:randomUUID()},{attiva:false},{attiva:'true'},
      {avvisata:'2020-01-01'},{prossima:'9999-12-31'},{prossima:'2019-02-29'},{ultima:'2022-01-01'},
      {anticipo:-1},{mesi:null},{cliente:''},{prossima:'infinity'},{anticipo:'abc'},{anticipo:9999999999999}])
      await piano(randomUUID(),patch)
    assert.equal((await stato(pc)).numero,0)
    assert.deepEqual(await ritira(),[])
  })

  await t.test('Preferenze indipendenti, conteggio aggregato e nessun dettaglio cliente nel push',async()=>{
    const i=randomUUID(),m=randomUUID()
    await intervento(i)
    await piano(m)
    await scegli(pc,['interventi','agenda'])
    await scegli(tel,['manutenzioni'])
    assert.equal((await stato(pc)).extra.interventi,1)
    assert.equal((await stato(pc)).extra.manutenzioni,0)
    assert.equal((await stato(tel)).extra.interventi,0)
    assert.equal((await stato(tel)).extra.manutenzioni,1)
    const inviati=await ritira()
    assert.deepEqual(inviati.map(x=>x.categoria).sort(),canali)
    assert.doesNotMatch(JSON.stringify(inviati),/Cliente|Indirizzo|privat/)
    assert.equal(JSON.stringify(inviati).includes(i),false)
    assert.equal(JSON.stringify(inviati).includes(m),false)
    await esiti(inviati)
    await intervento(i,2)
    await piano(m,{revisione:2,cliente:'Correzione'})
    assert.deepEqual(await ritira(),[])
    await scegli(pc,[...canali,'agenda'])
    const misto=await ritira()
    assert.equal(misto.length,1)
    assert.equal(misto[0].categoria,'riepilogo')
    assert.equal(misto[0].numero,2)
    await esiti(misto)
    assert.equal((await leggi(pc,await stato(pc))).numero,0)
    assert.equal((await stato(tel)).numero,1)
    assert.deepEqual(await ritira(),[])
    await piano(m,{revisione:3,prossima:'2020-02-01'})
    const rinnovi=await ritira()
    assert.equal(rinnovi.length,2)
    await esiti(rinnovi)
    await piano(m,{revisione:4,prossima:'2020-02-01',avvisata:'2020-02-01'})
    assert.equal((await stato(tel)).numero,0)
    assert.equal((await stato(pc)).numero,0)
  })

  await t.test('Una lettura non nasconde le nuove scadenze arrivate dopo l’apertura del Centro',async()=>{
    await intervento(randomUUID())
    const aperta=await stato(pc)
    await intervento(randomUUID())
    assert.equal((await leggi(pc,aperta)).extra.interventi,1)
    const seconda=await stato(pc)
    await pausa(8)
    await intervento(randomUUID())
    assert.equal((await stato(pc)).extra.interventi,2)
    assert.equal((await leggi(pc,seconda)).extra.interventi,2)
    assert.equal((await leggi(pc,await stato(pc))).numero,0)
  })

  await t.test('Revoca operatore, seconda impresa e notifiche generali disattivate bloccano i richiami',async()=>{
    await intervento(randomUUID())
    assert.equal((await stato(pc)).numero,1)
    for(const [revoca,ripristino] of [
      ['update artecna_contabilita.operatori_contabili set attivo=false','update artecna_contabilita.operatori_contabili set attivo=true'],
      ['update public.utenti_impresa set attivo=false','update public.utenti_impresa set attivo=true'],
      ['update artecna_contabilita.imprese_contabili set attiva=false','update artecna_contabilita.imprese_contabili set attiva=true'],
      ['insert into artecna_contabilita.imprese_contabili values(gen_random_uuid(),true)',"delete from artecna_contabilita.imprese_contabili where id<>'"+impresa+"'"],
    ]){
      await esegui(revoca)
      assert.equal((await stato(pc)).registri,false)
      assert.equal((await stato(pc)).numero,0)
      assert.deepEqual(await ritira(),[])
      assert.equal((await scegli(pc,canali)).errore,'negato')
      await esegui(ripristino)
    }
    await query('insert into artecna_notifiche.preferenze_notifiche values($1,false)',[titolare])
    assert.equal((await stato(pc)).numero,0)
    assert.deepEqual(await ritira(),[])
    await esegui('delete from artecna_notifiche.preferenze_notifiche')
    await query('insert into public.agenda(id,utente) values(gen_random_uuid(),$1)',[titolare])
    const misto=await stato(pc)
    assert.equal(misto.numero,2)
    assert.equal((await leggi(pc,misto)).numero,1)
    assert.equal((await stato(pc)).extra.interventi,0)
  })
})

test('Promemoria del registro · orari, ripetizioni e presa visione',async t=>{
  const {esegui,query,scegli,stato,leggi,ritira,esiti,intervento,piano}=await ambiente(t)
  const giorno='2024-02-29'
  const i=randomUUID(),m=randomUUID()
  const occorrenze=async (istante,dispositivo=pc)=>query(`select categoria,chiave from artecna_push.dispositivi d
    cross join lateral artecna_push.occorrenze(d,$1) where d.impronta=$2 order by categoria`,[istante,dispositivo.impronta])
  async function promemoria(tipo,id,{azione='leggi',revisione,data,modo,da,ogni,fino,utente=titolare}={}) {
    await query("select set_config('request.jwt.claim.sub',$1,false)",[utente])
    await esegui('set role authenticated')
    try {
      return (await query('select public.promemoria_registro_v1($1,$2,$3,$4,$5,$6,$7,$8,$9) v',
        [tipo,id,azione,revisione??null,data??null,modo??null,da??null,ogni??null,fino??null]))[0].v
    } finally {await esegui('reset role')}
  }
  const opzioni={azione:'salva',revisione:0,data:giorno,modo:'personalizzato',da:giorno+'T08:30',ogni:15,fino:giorno+'T09:00'}
  const regolaI=opzioni=>promemoria('interventi',i,opzioni)
  const regolaM=opzioni=>promemoria('manutenzioni',m,opzioni)
  await scegli(pc,canali)
  await scegli(tel,['interventi'])
  await intervento(i,1,giorno)
  await piano(m,{prossima:giorno})
  const prima=await occorrenze(giorno+'T07:00Z')
  const consegnati=await ritira()
  await esiti(consegnati)
  await esegui(ddl('promemoria.sql'))

  await t.test('Aggiornamento senza nuovi invii né cambio di preferenze, anticipo o orario standard',async()=>{
    assert.deepEqual(await ritira(),[])
    assert.deepEqual((await stato(tel)).categorie,['interventi'])
    assert.deepEqual(await occorrenze(giorno+'T07:00Z'),prima)
    assert.deepEqual(await occorrenze(giorno+'T06:59:59Z'),prima.filter(o=>o.categoria==='manutenzioni'))
    assert.deepEqual(await occorrenze('2024-02-14T06:59:59Z'),[])
    assert.equal((await occorrenze('2024-02-14T07:00Z')).length,1)
    assert.deepEqual(await regolaI(),{ok:true,attivo:true,fermato:false,giorno,anticipo:0,modo:'standard',revisione:0,da:null,fino:null,ogni:0})
    assert.equal((await regolaM()).anticipo,15)
  })

  await t.test('Lettura e modifica riservate al titolare autenticato e solo per le proprie schede',async()=>{
    for (const ruolo of ['anon','authenticated','service_role']) {
      await esegui('set role '+ruolo)
      try {
        if(ruolo!=='authenticated')await assert.rejects(query("select public.promemoria_registro_v1('interventi',$1)",[i]),{code:'42501'})
        await assert.rejects(query('select * from artecna_push.promemoria'),{code:'42501'})
        assert.deepEqual(await query(`select proname from pg_proc where pronamespace='artecna_push'::regnamespace
          and has_function_privilege(current_user,oid,'execute')`),[])
      } finally {await esegui('reset role')}
    }
    const esterno=randomUUID()
    await intervento(esterno,1,giorno,'da_eseguire',randomUUID())
    await piano(esterno,{prossima:giorno},altro)
    for (const tipo of canali) {
      for (const valori of [{},opzioni]) {
        assert.equal((await promemoria(tipo,esterno,valori)).errore,'negato')
        for (const utente of ['',altro]) assert.equal((await promemoria(tipo,tipo==='interventi'?i:m,{...valori,utente})).errore,'negato')
      }
    }
    assert.equal((await regolaI()).revisione,0)
  })

  await t.test('Rifiuta intervalli e date non ammessi senza salvare dati parziali',async()=>{
    for(const patch of [
      {modo:'altro'},{ogni:-15},{ogni:7},{ogni:16},{ogni:10095},{ogni:null},
      {da:null},{da:giorno+'T08:31'},{da:giorno+'T08:30:01'},{da:'2023-02-28T08:30'},
      {da:'2024-03-31T02:15',fino:'2024-03-31T04:00'},
      {fino:null},{fino:giorno+'T08:30'},{fino:giorno+'T09:23'},{fino:'2025-03-02T09:00'},
    ])assert.equal((await regolaI({...opzioni,...patch})).errore,'dati',JSON.stringify(patch))
    assert.equal((await regolaI({...opzioni,data:'2024-02-28'})).errore,'conflitto')
    assert.equal((await regolaI()).revisione,0)
  })

  await t.test('08:30, 08:45 e 09:00 italiane · un solo richiamo maturato per scheda, anche in ritardo',async()=>{
    const salvato=await regolaI(opzioni)
    assert.equal(salvato.ok,true)
    assert.equal(salvato.revisione,1)
    assert.equal(salvato.da,opzioni.da)
    assert.equal(salvato.fino,opzioni.fino)
    assert.equal(salvato.ogni,15)
    assert.equal((await regolaI(opzioni)).errore,'conflitto')
    assert.equal((await regolaM({...opzioni,da:'2024-02-10T07:00',ogni:0,fino:null})).ok,true)
    await esegui(ddl('promemoria.sql'))
    assert.deepEqual(await regolaI(),salvato)
    assert.deepEqual(await occorrenze('2024-02-10T05:59:59Z'),[])
    const unaVolta=await occorrenze('2024-02-10T06:00Z')
    assert.deepEqual(unaVolta.map(o=>o.categoria),['manutenzioni'])
    assert.deepEqual(await occorrenze(giorno+'T07:29:59Z'),unaVolta)
    const chiavi=new Set()
    for(const ora of ['07:30','07:45','08:00']){
      const attivi=await occorrenze(giorno+'T'+ora+'Z')
      assert.deepEqual(attivi.map(o=>o.categoria),canali)
      assert.deepEqual(attivi[1],unaVolta[0])
      assert.deepEqual(await occorrenze(giorno+'T'+ora+':59Z',tel),[attivi[0]])
      chiavi.add(attivi[0].chiave)
    }
    assert.equal(chiavi.size,3)
    assert.deepEqual(await occorrenze('2024-08-03T22:00Z'),await occorrenze(giorno+'T08:00Z'))
    const invii=await ritira()
    assert.deepEqual(invii.map(v=>[v.categoria,v.numero]).sort(),[['interventi',1],['riepilogo',2]])
    assert.doesNotMatch(JSON.stringify(invii),new RegExp(i+'|'+m+'|Cliente|Collaudo|08:30'))
    await esiti(invii)
    assert.deepEqual(await ritira(),[])
    assert.equal((await leggi(tel,await stato(tel))).numero,0)
    assert.deepEqual((await stato(pc)).extra.interventi,1)
    assert.equal((await regolaI()).fermato,false)
  })

  await t.test('Un altro titolare della stessa impresa mantiene le sue preferenze e non vede i piani privati',async()=>{
    await query("update public.utenti_impresa set ruolo='titolare' where user_id=$1",[altro])
    try {
      assert.equal((await regolaI({utente:altro})).modo,'standard')
      assert.equal((await regolaM({utente:altro})).errore,'negato')
      const salvato=await regolaI({utente:altro,azione:'salva',modo:'spento',data:giorno,revisione:0})
      assert.equal(salvato.modo,'spento')
      assert.equal((await regolaI()).modo,'personalizzato')
    } finally {await query("update public.utenti_impresa set ruolo='operaio' where user_id=$1",[altro])}
  })

  await t.test('Presa visione valida sul proprio account fino al cambio data, blocco delle modifiche obsolete',async()=>{
    const ferma={azione:'ferma',revisione:1,data:giorno}
    assert.equal((await regolaI(ferma)).fermato,true)
    assert.equal((await regolaI(ferma)).errore,'conflitto')
    assert.equal((await stato(pc)).extra.interventi,0)
    assert.deepEqual(await occorrenze(giorno+'T08:00Z',tel),[])
    assert.equal((await regolaI({...opzioni,revisione:2})).fermato,false)
    assert.equal((await regolaI({...ferma,revisione:3})).fermato,true)
    await intervento(i,2,'2024-07-01')
    assert.equal((await regolaI({...opzioni,revisione:4})).errore,'conflitto')
    const rinviato=await regolaI()
    assert.equal(rinviato.fermato,false)
    assert.equal(rinviato.da,'2024-07-01T08:30')
    assert.equal(rinviato.fino,'2024-07-01T09:00')
    assert.deepEqual(await occorrenze('2024-07-01T06:29:59Z',tel),[])
    assert.equal((await occorrenze('2024-07-01T06:30Z',tel)).length,1)
    await intervento(i,3,'2024-07-01','da_fatturare')
    assert.deepEqual(await occorrenze('2024-07-01T07:00Z',tel),[])
    assert.equal((await stato(tel)).numero,0)
    assert.equal((await regolaI()).attivo,false)
    assert.equal((await regolaI({...ferma,revisione:4,data:'2024-07-01'})).errore,'conflitto')
  })

  await t.test('La manutenzione segue la nuova scadenza, si ferma se sospesa o se il cliente è già avvisato',async()=>{
    assert.equal((await regolaM({azione:'ferma',revisione:1,data:giorno})).fermato,true)
    assert.equal((await stato(pc)).numero,0)
    const nuova='2024-05-01'
    await piano(m,{prossima:nuova,revisione:2})
    assert.equal((await regolaM()).da,'2024-04-12T07:00')
    assert.deepEqual(await occorrenze('2024-04-12T04:59:59Z'),[])
    assert.equal((await occorrenze('2024-04-12T05:00Z')).length,1)
    for(const patch of [{attiva:false},{avvisata:nuova}]){
      await piano(m,{prossima:nuova,revisione:3,...patch})
      assert.equal((await regolaM()).attivo,false)
      assert.equal((await regolaM({azione:'salva',revisione:2,data:nuova,modo:'spento'})).errore,'conflitto')
      assert.equal((await stato(pc)).numero,0)
      assert.deepEqual(await ritira(),[])
    }
    await piano(m,{prossima:nuova,revisione:4})
    assert.equal((await regolaM({azione:'salva',revisione:2,data:nuova,modo:'spento'})).modo,'spento')
    assert.equal((await stato(pc)).numero,0)
    assert.equal((await regolaM({azione:'salva',revisione:3,data:nuova,modo:'standard'})).modo,'standard')
    assert.deepEqual(await occorrenze('2024-04-16T05:59:59Z'),[])
    assert.equal((await occorrenze('2024-04-16T06:00Z')).length,1)
  })

  await t.test('Ripetizioni giornaliere alla stessa ora locale al passaggio tra ora solare e legale',async()=>{
    const programma={...opzioni,data:'2024-05-01',revisione:4,da:'2024-03-30T08:30',ogni:1440,fino:'2024-10-28T08:30'}
    const salvato=await regolaM(programma)
    assert.equal(salvato.ok,true)
    for (const [giorno,ora] of [['2024-03-31','06'],['2024-10-27','07']]) {
      const prima=await occorrenze(giorno+'T'+ora+':29:59Z')
      const dopo=await occorrenze(giorno+'T'+ora+':30:00Z')
      assert.equal(prima.length,1)
      assert.equal(dopo.length,1)
      assert.notEqual(dopo[0].chiave,prima[0].chiave)
    }
    await query('insert into artecna_notifiche.preferenze_notifiche values($1,false)',[titolare])
    assert.equal((await stato(pc)).numero,0)
    assert.deepEqual(await ritira(),[])
    await esegui('delete from artecna_notifiche.preferenze_notifiche')
    assert.equal((await stato(pc)).numero,1)
  })

  await t.test('Quando le 02:00 ricorrono due volte, i quarti già trascorsi non ritornano come nuovi',async()=>{
    const regola={...opzioni,data:'2024-05-01',revisione:5,da:'2024-10-27T01:45',fino:'2024-10-27T03:30'}
    assert.equal((await regolaM(regola)).ok,true)
    const ultima=await occorrenze('2024-10-27T00:45Z')
    assert.equal(ultima.length,1)
    assert.deepEqual(await occorrenze('2024-10-27T01:00Z'),ultima)
    assert.deepEqual(await occorrenze('2024-10-27T01:45Z'),ultima)
    assert.notDeepEqual(await occorrenze('2024-10-27T02:00Z'),ultima)
  })

  await t.test('Il ripristino riattiva gli orari precedenti e conserva le personalizzazioni private',async()=>{
    const configurazione=await regolaM()
    assert.deepEqual(await occorrenze('2024-06-01T08:00Z'),[])
    await esegui(ddl('promemoria-rollback.sql'))
    assert.deepEqual(await occorrenze('2024-04-12T08:00Z'),[])
    assert.equal((await occorrenze('2024-04-16T06:00Z')).length,1)
    assert.deepEqual((await stato(tel)).categorie,['interventi'])
    await esegui(ddl('promemoria.sql'))
    assert.deepEqual(await regolaM(),configurazione)
  })
})
