import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID, createHash } from 'node:crypto'
import { buildSync } from 'esbuild'
import { postgresLocale } from './support/postgresLocale.mjs'

const leggi = path => readFileSync(new URL('../' + path, import.meta.url),'utf8').replaceAll('\r\n','\n')
const base = leggi('supabase/validators/cantiere-prerequisiti/baseline.sql')
const protezione = leggi('supabase/migrations/20270101000100_timbra_privata.sql')
function tabella(nome) {
  const inizio = base.indexOf('CREATE TABLE "public"."' + nome + '"(')
  assert.ok(inizio >= 0)
  return base.slice(inizio,base.indexOf(');',inizio)+2)
}

const cantiere = randomUUID(), chiuso = randomUUID(), operaio = randomUUID(), impresa = randomUUID()
const origine = createHash('sha256').update('locale').digest('hex')
const pin = '0123'
const query = 'SELECT artecna_presenze.timbra($1,$2,$3,$4) AS esito'
const oggi = "to_char(clock_timestamp() AT TIME ZONE 'Europe/Rome','YYYY-MM-DD')"
const backend = client => async (codice,azione,sede,fonte) =>
  (await client.query(query,[codice,azione,sede,fonte])).rows[0].esito

// L'adapter di produzione è l'unico modulo sostituito. Le prove non usano la rete.
function servizio(presenzaPostgres) {
  const codice = buildSync({ entryPoints:['app/api/timbra/route.ts'],platform:'node',format:'cjs',write:false }).outputFiles[0].text
  const modulo = {exports:{}}
  new Function('module','require',codice)(modulo, nome => {
    if (nome === 'node:crypto') return { createHash }
    assert.ok(nome.endsWith('adapterPortalePostgres.server'))
    return {presenzaPostgres}
  })
  return modulo.exports.POST
}
const richiesta = (body,headers={}) => new Request('https://esempio.invalid/api/timbra', {
  method:'POST',headers:{'content-type':'application/json',origin:'https://esempio.invalid',...headers},body:JSON.stringify(body),
})

test('Timbratura · il browser invia il PIN al portale senza permessi diretti sulle tabelle', () => {
  const client = leggi('app/timbra/page.tsx')
  assert.doesNotMatch(client,/supabase|localStorage|sessionStorage|console\.|\.from\(/i)
  assert.match(client,/type="password"/)
  assert.match(client,/fetch\('\/api\/timbra'/)
  assert.match(client,/get\('cantiere'\)/)
  assert.match(client,/trovati.length === 1/)
})

test('Timbratura · la route filtra richieste, campi di risposta e messaggi del driver',async()=>{
  let chiamate = 0
  const post = servizio(async (codice,azione,sede,fonte) => {
    chiamate++
    assert.deepEqual([codice,azione,sede],[pin,'elenco',null])
    assert.match(fonte,/^[0-9a-f]{64}$/)
    return {esito:'elenco',pin,cantieri:[{id:cantiere,nome:'Prova',nota:'riservato'}]}
  })
  const accesso = {pin,azione:'elenco'}
  for (const [req,status] of [
    [richiesta(accesso,{origin:'https://esterno.invalid'}),403],
    [richiesta(accesso,{'sec-fetch-site':'cross-site'}),403],
    [richiesta(accesso,{'content-type':'text/plain'}),415],
    [richiesta({...accesso,pin:' '}),400],[richiesta({...accesso,pin:'a'.repeat(101)}),400],
    [richiesta({...accesso,azione:'uscita'}),400],[richiesta({...accesso,azione:'entrata',cantiere:'no'}),400],
    [richiesta({...accesso,cantiere}),400],[richiesta({...accesso,ora:'09:45'}),400],
  ]) assert.equal((await post(req)).status,status)
  assert.equal(chiamate,0)
  const elenco = await post(richiesta(accesso))
  assert.equal(chiamate,1)
  assert.match(elenco.headers.get('cache-control'),/no-store/)
  assert.deepEqual(await elenco.json(),{cantieri:[{id:cantiere,nome:'Prova'}]})
  const errore = await servizio(() => { throw Error('riservato ' + pin) })(richiesta(accesso))
  assert.equal(errore.status,503)
  assert.doesNotMatch(await errore.text(),/riservato|0123/)
})

test('Timbratura · PostgreSQL 17 e servizio, accesso dedicato e registrazioni atomiche',async t=>{
  const connetti = await postgresLocale(t)
  const db = await connetti()
  await db.query(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE ROLE artecna_rapportini_backend LOGIN;
    CREATE SCHEMA extensions; CREATE FUNCTION extensions.uuid_generate_v4() RETURNS uuid LANGUAGE sql AS $$ SELECT gen_random_uuid() $$;
    CREATE SCHEMA artecna_contabilita;
    CREATE TABLE artecna_contabilita.imprese_contabili(id uuid PRIMARY KEY,attiva boolean NOT NULL);
    ${['cantieri','operai','timbrature'].map(tabella).join('\n')}
    ALTER TABLE public.cantieri ADD COLUMN contabilita_impresa_id uuid NOT NULL;
    ALTER TABLE public.cantieri ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.operai ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.timbrature ENABLE ROW LEVEL SECURITY;
  `)
  await db.query('INSERT INTO artecna_contabilita.imprese_contabili VALUES($1,true)',[impresa])
  await db.query(`INSERT INTO public.cantieri(id,nome,lavori_conclusi,contabilita_impresa_id)
    VALUES($1,'Aperto',false,$3),($2,'Concluso',true,$3),($4,'Altro',false,$5)`,[cantiere,chiuso,impresa,randomUUID(),randomUUID()])
  await db.query(`INSERT INTO public.operai(id,nome,pin,accesso_portale,stato)
    VALUES($1,'Prova',$2,false,'attivo'),(gen_random_uuid(),'Sospeso','9999',true,'sospeso'),
          (gen_random_uuid(),'Uno','3333',false,'attivo'),(gen_random_uuid(),'Due','3333',true,'attivo')`,[operaio,pin])
  await db.query(protezione)
  const connessione = async ruolo => {
    const client = await connetti()
    await client.query('SET SESSION AUTHORIZATION ' + ruolo)
    return client
  }
  const client = await connessione('artecna_rapportini_backend')
  const esegui = backend(client)
  const altraIstanza = backend(await connessione('artecna_rapportini_backend'))
  const post = servizio(esegui)
  const operazione = (azione, sede=cantiere) => esegui(pin,azione,sede,origine).then(r=>r.esito)
  const conteggio = async () => (await db.query('SELECT count(*)::int n FROM public.timbrature')).rows[0].n
  await t.test('Solo il ruolo backend può invocare la funzione e non ha accesso alle tabelle',async()=>{
    for (const ruolo of ['anon','authenticated','service_role']) {
      const altro = await connessione(ruolo)
      await assert.rejects(backend(altro)(pin,'elenco',null,origine),{code:'42501'})
    }
    await assert.rejects(backend(db)(pin,'elenco',null,origine),{code:'42501'})
    for (const tab of ['public.cantieri','public.operai','public.timbrature','artecna_presenze.tentativi']) {
      await assert.rejects(client.query('SELECT * FROM '+tab),{code:'42501'})
    }
  })
  await t.test('PIN assente, sospeso, duplicato e tentativi ripetuti non consentono elenchi né scritture',async()=>{
    assert.equal((await esegui(' ','elenco',null,origine)).esito,'richiesta')
    for (const codice of ['9999','3333','non-valido','errato','errato','errato']) {
      assert.deepEqual(await esegui(codice,'entrata',cantiere,origine),{esito:'negato'})
    }
    assert.equal((await esegui(pin,'elenco',null,origine)).esito,'limite')
    assert.equal((await altraIstanza(pin,'entrata',cantiere,origine)).esito,'limite')
    assert.equal(await conteggio(),0)
    await db.query("UPDATE artecna_presenze.tentativi SET istante=now()-interval '11 minutes'")
    const r = await post(richiesta({pin,azione:'elenco'}))
    assert.deepEqual(await r.json(),{cantieri:[{id:cantiere,nome:'Aperto'}]})
    assert.equal((await db.query('SELECT * FROM artecna_presenze.tentativi')).rowCount,0)
    assert.equal(await operazione('entrata',chiuso),'cantiere')
    assert.equal(await operazione('entrata',randomUUID()),'cantiere')
  })
  await t.test('Entrate concorrenti, fuso italiano e chiusura esattamente una volta',async()=>{
    const r = await Promise.all([esegui,altraIstanza].map(f=>f(pin,'entrata',cantiere,origine)))
    assert.deepEqual(r.map(e=>e.esito).sort(),['aperta','registrata'])
    assert.equal(await conteggio(),1)
    const registrata = (await db.query(`SELECT operaio_id,stato,data=${oggi} oggi,ora_entrata FROM public.timbrature`)).rows[0]
    assert.equal(registrata.operaio_id,operaio)
    assert.equal(registrata.stato,'aperto')
    assert.equal(registrata.oggi,true)
    assert.match(registrata.ora_entrata,/^\d\d:\d\d$/)
    assert.deepEqual(await (await post(richiesta({pin,azione:'uscita',cantiere}))).json(),{ok:true})
    assert.equal(await operazione('uscita'),'assente')
  })
  await t.test('Le entrate preesistenti senza ID si possono chiudere. In caso di omonimia nessuna viene alterata',async()=>{
    await db.query(`INSERT INTO public.timbrature(operaio_nome,cantiere_id,cantiere,data,stato)
      VALUES('Prova',$1,'Concluso',${oggi},'aperto')`,[chiuso])
    assert.equal((await esegui(pin,'elenco',null,origine)).cantieri[1].id,chiuso)
    await db.query("INSERT INTO public.operai(nome,pin) VALUES('Prova','abcd')")
    assert.equal(await operazione('uscita',chiuso),'verificare')
    await db.query("DELETE FROM public.operai WHERE pin='abcd'")
    assert.equal(await operazione('uscita',chiuso),'registrata')
    assert.equal((await db.query("SELECT FROM public.timbrature WHERE operaio_id=$1 AND stato='chiuso'",[operaio])).rowCount,2)
  })
  await t.test('Il PIN viene ricontrollato alla conferma. Una seconda impresa blocca gli accessi allo storico',async()=>{
    await db.query("UPDATE public.operai SET stato='sospeso' WHERE id=$1",[operaio])
    assert.equal(await operazione('entrata'),'negato')
    await db.query("UPDATE public.operai SET stato='attivo' WHERE id=$1",[operaio])
    await db.query('INSERT INTO artecna_contabilita.imprese_contabili VALUES(gen_random_uuid(),true)')
    assert.equal(await operazione('entrata'),'servizio')
    assert.deepEqual(await esegui(pin,'elenco',null,origine),{esito:'servizio'})
    assert.equal(await conteggio(),2)
  })
})
