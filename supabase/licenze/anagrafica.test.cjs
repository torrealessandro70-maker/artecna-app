/* eslint-disable @typescript-eslint/no-require-imports -- PostgreSQL isolato con node:test. */
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { randomUUID, randomBytes } = require('node:crypto')
const { PGlite } = require('@electric-sql/pglite')

const ddl = nome => readFileSync(join(__dirname,nome+'.sql'),'utf8')
const titolare = randomUUID(), altro = randomUUID()
const impronta = () => randomBytes(32).toString('hex')
const ok = {ok:true}
const no = errore => ({ok:false,errore})
const persona = {
  nome:'Anna', cognome:'Esempio', email:'  TEST@Example.org ',
  telefono:'+39 000', ragioneSociale:'Impresa Demo', partitaIva:'IT-Prova', citta:'Catania', note:'Solo titolare'
}
const sintetica = {nome:'Mario',cognome:'Prova',email:'m.prova@example.org'}
const crea = (dati={}) => ({limite:2,hashCodice:impronta(),giorni:15,...dati})
const richiesta = (licenza,email='TEST@example.org',dispositivo=impronta()) => ({
  id:randomUUID(), hashDispositivo:dispositivo, hashCodice:licenza.hashCodice, email, nome:'Tablet prova', hashOtp:impronta()
})

test('Anagrafica, storico e verifica email per ogni dispositivo',async t=>{
  const db=new PGlite()
  t.after(()=>db.close())
  const rows=async(sql,valori=[]) => (await db.query(sql,valori)).rows
  const rpc=async(azione,dati={},versione=2) =>
    (await rows('select public.artecna_licenze_v'+versione+'($1::jsonb) as r',[JSON.stringify({azione,...dati})]))[0].r
  const admin=(azione,dati={},versione=2)=>rpc(azione,{utente:titolare,...dati},versione)
  const elenco=()=>admin('elenco')
  const leggi=async id=>(await elenco()).licenze.find(l=>l.id===id)
  const invia=async q=>{
    const risposta=await rpc('richiediOtp',q)
    assert.equal(risposta.ok,true,JSON.stringify(risposta))
    assert.equal(risposta.id,q.id)
    assert.equal(risposta.pronta,true)
    assert.equal(risposta.email,q.email.toLowerCase().trim())
    assert.ok(Math.abs(Date.parse(risposta.scadenza)-Date.now()-600000)<5000)
    return risposta
  }
  const conferma=(q,dati={})=>rpc('confermaOtp',{id:q.id,hashDispositivo:q.hashDispositivo,hashOtp:q.hashOtp,...dati})
  const verifica=(q,v=2)=>rpc('verifica',{hashDispositivo:q.hashDispositivo},v)
  const tempo=()=>db.exec("update artecna_licenze.richieste set creata=creata-interval '61 seconds'")
  const apri=async dati=>{
    const r=await admin('crea',dati)
    assert.equal(r.ok,true)
    return {...dati,id:r.id}
  }
  await db.exec([
    'create role anon','create role authenticated','create role service_role bypassrls','create schema auth',
    'create table auth.users(id uuid primary key)',"insert into auth.users values ('"+titolare+"'),('"+altro+"')",
    'alter default privileges grant all on tables to anon,authenticated,service_role',
    'alter default privileges grant execute on functions to anon,authenticated,service_role'
  ].join(';'))
  await db.exec(ddl('registro'))
  await db.query('insert into artecna_licenze.titolare(utente) values($1)',[titolare])
  await db.exec('set role service_role')
  const vecchia=crea({nome:'Licenza esistente',giorni:30})
  const v1=await admin('crea',vecchia,1)
  const ereditato=richiesta(vecchia)
  const precedente=await rpc('attiva',ereditato,1)
  assert.equal(precedente.ok,true)
  await db.exec('reset role')
  await db.exec(ddl('anagrafica'))

  await t.test('Transazione unica e privilegi ristretti anche con i privilegi predefiniti di Supabase',async()=>{
    await assert.rejects(db.exec(ddl('anagrafica')),{code:'42P07'})
    await db.exec('rollback')
    const rls=await rows("select count(*)::int as n from pg_class where relnamespace='artecna_licenze'::regnamespace and relrowsecurity")
    assert.equal(rls[0].n,6)
    for(const ruolo of ['anon','authenticated']){
      await db.exec('set role '+ruolo)
      for(const v of [1,2])await assert.rejects(admin('elenco',{},v),{code:'42501'})
      for(const tabella of ['persone','richieste','storico'])
        await assert.rejects(rows('select * from artecna_licenze.'+tabella),{code:'42501'})
      await db.exec('reset role')
    }
    await db.exec('set role service_role')
    for(const azione of ['elenco','crea','salvaPersona','associa','rinnova','statoLicenza','statoDispositivo','sostituisci'])
      for(const utente of [undefined,altro])assert.deepEqual(await rpc(azione,{utente}),no('negato'))
    assert.deepEqual(await admin('titolare'),{ok:true,titolare:true})
    assert.deepEqual(await rpc('titolare',{utente:altro}),{ok:true,titolare:false})
  })

  await t.test('V1 conserva le attivazioni, ma non permette più di attivare o modificare licenze',async()=>{
    for(const v of [1,2]){
      assert.deepEqual(await verifica(ereditato,v),precedente)
      assert.deepEqual(await rpc('attiva',richiesta(vecchia),v),no('negato'))
    }
    assert.deepEqual(await admin('crea',vecchia,1),no('negato'))
    assert.deepEqual(await admin('statoLicenza',{id:v1.id,attiva:false},1),no('negato'))
    assert.equal((await admin('elenco',{},1)).licenze[0].personaId,undefined)
    const l=await leggi(v1.id)
    assert.equal(l.personaId,null)
    assert.equal(l.dispositivi.length,1)
    assert.deepEqual(await rpc('richiediOtp',richiesta(vecchia)),no('anagrafica'))
  })

  await t.test('Nessuna registrazione parziale se i campi sono assenti, non validi o eccedono il limite',async()=>{
    for(const dati of [
      {},{personaId:randomUUID(),persona},{persona,giorni:90},{persona,giorni:'365'},{persona,limite:21},
      {persona:null},{persona:{...persona,nome:' '}},{persona:{...persona,cognome:null}},
      {persona:{...persona,email:'a@b'}},{persona:{...persona,email:'a\r\n@example.org'}},
      {persona:{...persona,telefono:'0'.repeat(36)}},{persona:{...persona,note:'x'.repeat(1001)}},
    ])assert.deepEqual(await admin('crea',crea(dati)),no('dati'))
    assert.equal((await elenco()).persone.length,0)
    assert.equal((await elenco()).licenze.length,1)
  })

  const demo=await apri(crea({persona}))
  const personaId=(await leggi(demo.id)).personaId
  await t.test('Scheda unica, email normalizzata, note riservate, associazione delle licenze precedenti',async()=>{
    const a=await elenco()
    assert.deepEqual(a.persone,[{...persona,id:personaId,email:'test@example.org',verificataIl:null}])
    assert.equal(a.licenze[0].tipo,'demo')
    assert.equal(Date.parse(a.licenze[0].scadenza)-Date.parse(a.licenze[0].creata),15*86400000)
    assert.deepEqual(await admin('crea',crea({persona:{...persona,email:'test@example.org'}})),no('duplicata'))
    assert.deepEqual(await admin('salvaPersona',{persona}),no('duplicata'))
    assert.equal((await admin('associa',{id:v1.id,personaId})).ok,true)
    assert.deepEqual(await admin('associa',{id:v1.id,personaId}),no('assente'))
    assert.equal((await leggi(v1.id)).personaId,personaId)
    assert.deepEqual(await verifica(ereditato),precedente)
    assert(!JSON.stringify(await admin('elenco',{},1)).includes(persona.note))
    const altroId=(await admin('salvaPersona',{persona:sintetica})).id
    const altro=(await elenco()).persone.find(p=>p.id===altroId)
    assert.equal(altro.telefono,'')
    assert.equal(altro.note,'')
    assert.deepEqual(await admin('salvaPersona',{id:altroId,persona}),no('duplicata'))
  })

  await t.test('Annuale di 12 mesi, incluso il 29 febbraio, rinnovo dal termine residuo e passaggio a permanente',async()=>{
    const annua=await apri(crea({personaId,giorni:365}))
    assert.equal((await leggi(annua.id)).tipo,'annuale')
    const permanente=await apri(crea({personaId,giorni:0}))
    assert.equal((await leggi(permanente.id)).scadenza,null)
    assert.equal((await leggi(permanente.id)).tipo,'permanente')
    await rows("update artecna_licenze.licenze set scadenza='2040-02-29 08:42+00' where id=$1",[annua.id])
    assert.deepEqual(await admin('rinnova',{id:annua.id,giorni:365}),ok)
    assert.equal(Date.parse((await leggi(annua.id)).scadenza),Date.parse('2041-02-28T08:42:00Z'))
    await rows("update artecna_licenze.licenze set scadenza='2043-10-12 08:42+00' where id=$1",[annua.id])
    await admin('rinnova',{id:annua.id,giorni:365})
    assert.equal(Date.parse((await leggi(annua.id)).scadenza),Date.parse('2044-10-12T08:42:00Z'))
    await admin('rinnova',{id:annua.id,giorni:0})
    const l=await leggi(annua.id)
    assert.equal(l.scadenza,null)
    assert.equal(l.tipo,'permanente')
    assert.match(l.storico[1].evento,/12 mesi/)
    assert.equal((await elenco()).persone.length,2)
  })

  const tablet=richiesta(demo)
  await t.test('Prima dell’OTP controlla indirizzo, dati, codice, disponibilità e frequenza. Nessun posto occupato',async()=>{
    for(const opzione of [{email:'diversa@example.org'},{hashCodice:impronta()}])
      assert.deepEqual(await rpc('richiediOtp',{...tablet,...opzione}),no('codice'))
    assert.deepEqual(await rpc('richiediOtp',{...tablet,hashOtp:undefined}),no('dati'))
    await invia(tablet)
    const a=await elenco()
    assert(!JSON.stringify(a).includes(tablet.hashOtp))
    assert(!JSON.stringify(a).includes(tablet.hashDispositivo))
    assert(!JSON.stringify(a).includes(tablet.hashCodice))
    assert.equal(a.richieste[0].pronta,true)
    assert.equal((await leggi(demo.id)).dispositivi.length,0)
    assert.deepEqual(await verifica(tablet),no('attivazione'))
    assert.deepEqual(await rpc('richiediOtp',richiesta(demo)),no('frequenza'))
  })

  await t.test('Conferma vincolata al browser, monouso, email verificata solo dopo il successo',async()=>{
    assert.deepEqual(await conferma(tablet,{hashDispositivo:impronta()}),no('scadutoOtp'))
    assert.deepEqual(await conferma(tablet,{hashOtp:impronta()}),no('otp'))
    const stato=await conferma(tablet)
    assert.equal(stato.ok,true)
    assert.deepEqual(await verifica(tablet),stato)
    assert.deepEqual(await conferma(tablet),no('scadutoOtp'))
    assert.equal((await elenco()).richieste.length,0)
    assert.ok((await elenco()).persone.find(p=>p.id===personaId).verificataIl)
    assert.equal((await leggi(demo.id)).dispositivi.length,1)
  })

  await t.test('Scadenza, annullamento per invio fallito e 5 tentativi massimi, compreso il limite di invii per licenza',async()=>{
    for(let i=0;i<4;i++){
      await tempo()
      const q=richiesta(demo)
      await invia(q)
      if(i===0)await rows("update artecna_licenze.richieste set scadenza=clock_timestamp()-interval '1 second' where id=$1",[q.id])
      if(i===1){
        assert.deepEqual(await rpc('annullaOtp',{id:q.id,hashDispositivo:impronta()}),ok)
        assert.equal((await elenco()).richieste.length,1)
        assert.deepEqual(await rpc('annullaOtp',{id:q.id,hashDispositivo:q.hashDispositivo}),ok)
      }
      if(i===2){
        for(let tenta=1;tenta<=5;tenta++)
          assert.deepEqual(await conferma(q,{hashOtp:impronta()}),no(tenta<5?'otp':'tentativi'))
      }
      if(i===3)await rpc('annullaOtp',{id:q.id,hashDispositivo:q.hashDispositivo})
      assert.deepEqual(await conferma(q),no('scadutoOtp'))
    }
    await tempo()
    assert.deepEqual(await rpc('richiediOtp',richiesta(demo)),no('frequenza'))
    await db.exec("update artecna_licenze.richieste set creata=creata-interval '16 minutes'")
    await invia(richiesta(demo))
    assert.equal((await rows('select id from artecna_licenze.richieste')).length,1)
  })

  await t.test('Una richiesta nuova annulla la precedente. Cambio email su più licenze senza cancellare posti esistenti',async()=>{
    const prima=richiesta(vecchia)
    await invia(prima)
    await tempo()
    const seconda=richiesta(vecchia,prima.email,prima.hashDispositivo)
    await invia(seconda)
    assert.deepEqual(await conferma(prima),no('scadutoOtp'))
    const nominativo={...persona,nome:'Anna Maria'}
    await admin('salvaPersona',{id:personaId,persona:nominativo})
    assert.ok((await elenco()).persone.find(p=>p.id===personaId).verificataIl)
    await admin('salvaPersona',{id:personaId,persona:{...nominativo,email:'nuova@example.org'}})
    const a=await elenco()
    assert.equal(a.persone.find(p=>p.id===personaId).verificataIl,null)
    assert(a.licenze.every(l=>l.nome==='Anna Maria Esempio'))
    assert.equal(a.richieste.length,0)
    assert.deepEqual(await conferma(seconda),no('scadutoOtp'))
    assert.equal((await verifica(tablet)).ok,true)
  })

  await t.test('Blocco, riattivazione, annullamento dei codici in corso e cronologia',async()=>{
    const lic=await apri(crea({personaId,giorni:30}))
    const domanda=()=>richiesta(lic,'nuova@example.org')
    const un=domanda()
    await invia(un)
    assert.equal((await conferma(un)).ok,true)
    const d=(await leggi(lic.id)).dispositivi[0]
    for(const [azione,id] of [['statoDispositivo',d.id],['statoLicenza',lic.id]]){
      await tempo()
      const q={...domanda(),hashDispositivo:un.hashDispositivo}
      await invia(q)
      await admin(azione,{id,attiva:false})
      assert.deepEqual(await verifica(un),no('bloccata'))
      await admin(azione,{id,attiva:true})
      assert.deepEqual(await conferma(q),no('scadutoOtp'))
      assert.equal((await verifica(un)).ok,true)
    }
    await tempo()
    const fine=domanda()
    await invia(fine)
    await admin('sostituisci',{id:lic.id,hashCodice:impronta()})
    assert.deepEqual(await conferma(fine),no('scadutoOtp'))
    assert.deepEqual(await rpc('richiediOtp',domanda()),no('codice'))
    const cronologia=(await leggi(lic.id)).storico.map(e=>e.evento)
    assert.equal(cronologia.length,7)
    assert.match(cronologia[0],/Sostituzione/)
    assert.match(cronologia[1],/Riattivazione licenza/)
    assert.match(cronologia[4],/Blocco dispositivo/)
  })

  await t.test('Ultimo posto disponibile e scadenza ricontrollati anche dopo l’invio',async()=>{
    const lic=await apri(crea({personaId,limite:1}))
    const q1=richiesta(lic,'nuova@example.org'),q2=richiesta(lic,q1.email)
    await invia(q1)
    await tempo()
    await invia(q2)
    assert.equal((await conferma(q1)).ok,true)
    assert.deepEqual(await conferma(q2),no('limite'))
    assert.equal((await leggi(lic.id)).dispositivi.length,1)
    assert.deepEqual(await verifica(q2),no('attivazione'))
    const nuova=await apri(crea({personaId}))
    const q=richiesta(nuova,q1.email)
    await invia(q)
    await rows("update artecna_licenze.licenze set scadenza=clock_timestamp()-interval '1 second' where id=$1",[nuova.id])
    assert.deepEqual(await conferma(q),no('scaduta'))
    assert.deepEqual(await verifica(q),no('attivazione'))
  })
})
