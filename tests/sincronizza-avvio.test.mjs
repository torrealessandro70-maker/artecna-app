import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import { postgresLocale } from './support/postgresLocale.mjs'

const migrazione = readFileSync(new URL('../supabase/migrations/20261231000700_sincronizza_avvio.sql',import.meta.url), 'utf8')
const js = buildSync({
  entryPoints:[fileURLToPath(new URL('../app/hooks/sincronizzaAvvio.ts',import.meta.url))],
  write:false,bundle:true,platform:'node',format:'cjs',
}).outputFiles[0].text
const modulo = {exports:{}}
new Function('module', js)(modulo)
const {sincronizzaAvvio} = modulo.exports
const tabelle = ['sopralluoghi','cantieri','rapportini','operai','timbrature','preventivi_cantiere',
  'materiali_cantiere','attrezzi_cantiere','pagamenti_operai','pagamenti_fornitori','fatture_emesse',
  'incassi_non_fatturati','sal_lavorazioni','preventivo_lavorazioni','spese_impresa','memoria_prezzi']
const campi = {pagamenti_operai:'data_pagamento',pagamenti_fornitori:'data_scadenza',
  fatture_emesse:'data_fattura',incassi_non_fatturati:'data_incasso',memoria_prezzi:'creato_il'}
const titolare = randomUUID(), altro = randomUUID()
const schema = `
  CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth; CREATE SCHEMA artecna_anteprime;
  GRANT USAGE ON SCHEMA auth,artecna_anteprime TO authenticated;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
  $$;
  CREATE FUNCTION artecna_anteprime.impresa_autorizzata() RETURNS uuid LANGUAGE plpgsql STABLE AS $$
  BEGIN
    IF auth.uid() IS DISTINCT FROM '${titolare}'::uuid THEN
      RAISE EXCEPTION 'Titolarità richiesta' USING ERRCODE='42501';
    END IF;
    RETURN auth.uid();
  END $$;
  ${tabelle.map(t=>`
    CREATE TABLE public.${t} (
      id ${['sal_lavorazioni','preventivo_lavorazioni'].includes(t)?'bigint':'uuid'} PRIMARY KEY,
      proprietario uuid NOT NULL, ${campi[t]||'created_at'} timestamptz, dettaglio jsonb, importo numeric
    );
    GRANT SELECT ON public.${t} TO authenticated;
    ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY;
    CREATE POLICY proprietario ON public.${t} FOR SELECT USING (proprietario=auth.uid());
    INSERT INTO public.${t} SELECT ${['sal_lavorazioni','preventivo_lavorazioni'].includes(t)?'n':'gen_random_uuid()'},
      CASE WHEN n>3 THEN '${altro}'::uuid ELSE '${titolare}'::uuid END, date '2026-12-01'+n,
      jsonb_build_object('testo', 'Lavoro n° '||n||' · 25 €', 'allegati',jsonb_build_array(n,'test')), 12.30+n
      FROM generate_series(1,4) n;`).join('\n')}
`

// Piccolo sostituto del solo archivio locale per eseguire il client reale con PostgreSQL.
function dispositivo(t) {
  const precedente = globalThis.indexedDB
  t.after(() => { if (precedente) globalThis.indexedDB=precedente; else delete globalThis.indexedDB })
  const dati = new Map()
  globalThis.indexedDB = {open() {
    const apertura = { result:{close(){},transaction() {
      const tx = { objectStore() {return {
        getAllKeys() { const lettura={result:[...dati.keys()]};queueMicrotask(()=>lettura.onsuccess());return lettura },
        get(k) {return {result:structuredClone(dati.get(k))}},
        put(v,k) {dati.set(k,structuredClone(v));return {}},
        delete(k) {dati.delete(k);return {}},
      }}}
      queueMicrotask(()=>queueMicrotask(()=>tx.oncomplete()))
      return tx
    }}}
    queueMicrotask(()=>apertura.onsuccess())
    return apertura
  }}
  return dati
}

test('Avvio incrementale · PostgreSQL 17 e client',async t=>{
  const locale=dispositivo(t)
  const connetti=await postgresLocale(t), db=await connetti()
  await db.query(schema)
  await db.query(migrazione)
  const sessione=await connetti()
  await sessione.query("SET ROLE authenticated; SET request.jwt.claim.sub='"+titolare+"'")
  const sql='SELECT public.sincronizza_avvio_artecna($1::jsonb) AS risposta'
  let evento, risposta, chiamate=0
  const client={auth:{
    getSession: async()=>({data:{session:{user:{id:titolare}}}}),
    onAuthStateChange: fn=>{evento=fn},
  }, rpc:async (nome,parametri)=>{
    assert.equal(nome,'sincronizza_avvio_artecna')
    chiamate++
    const {rows}=await sessione.query(sql,[parametri.p_firme])
    risposta=rows[0].risposta.elenchi
    return {data:rows[0].risposta}
  }}
  const avvia=()=>sincronizzaAvvio(client,titolare)
  await t.test('Esecuzione riservata, guardia aziendale, nessuna elevazione di privilegi', async()=>{
    const r=await db.query(`select prosecdef,provolatile,has_function_privilege('authenticated',oid,'execute') titolare,
      has_function_privilege('anon',oid,'execute') anon,has_function_privilege('service_role',oid,'execute') servizio
      from pg_proc where oid='public.sincronizza_avvio_artecna(jsonb)'::regprocedure`)
    assert.deepEqual(r.rows[0],{prosecdef:false,provolatile:'s',titolare:true,anon:false,servizio:false})
    await assert.rejects(sessione.query(sql,[{cantieri:new Array(1001).fill('X')}]),{code:'22023'})
    await sessione.query("SET request.jwt.claim.sub='"+altro+"'")
    await assert.rejects(sessione.query(sql,[{}]),{code:'42501'})
    await sessione.query("SET request.jwt.claim.sub='"+titolare+"'")
  })
  await t.test('Un solo avvio concorrente, corrispondenza con i 16 elenchi e RLS, ordine e tipi preservati',async()=>{
    locale.set(altro,{cantieri:['dato precedente']})
    const [prima,seconda]=await Promise.all([avvia(),avvia()])
    assert.equal(chiamate,1)
    assert.equal(locale.has(altro),false)
    assert.deepEqual(prima,seconda)
    for(const nome of tabelle){
      const attese=await sessione.query('SELECT row_to_json(t) r FROM public.'+nome+' t ORDER BY '+(campi[nome]||'created_at')+
        (nome==='pagamenti_fornitori'?' ASC':' DESC')+',id LIMIT 1000')
      assert.equal(attese.rows.length,3)
      assert.deepEqual(prima[nome],attese.rows.map(x=>x.r))
    }
    const riletta=await avvia()
    assert.deepEqual(riletta,prima)
    assert.ok(tabelle.every(nome=>risposta[nome]===null))
  })
  await t.test('Aggiornamenti, nuovi record, rimozioni, permessi revocati e spostamenti di riga',async()=>{
    await db.query(`
      UPDATE public.rapportini SET importo=70 WHERE importo=13.30;
      INSERT INTO public.rapportini VALUES(gen_random_uuid(),'${titolare}',now(),'{}',88);
      DELETE FROM public.operai WHERE importo=14.30;
      UPDATE public.cantieri SET proprietario='${altro}' WHERE importo=15.30;
      DELETE FROM public.spese_impresa;`)
    const dati=await avvia()
    assert.deepEqual(dati.rapportini.map(r=>r.importo),[88,15.3,14.3,70])
    assert.deepEqual(risposta.rapportini.slice(1,3),[0,1])
    assert.equal(risposta.rapportini.filter(x=>typeof x==='string').length,2)
    assert.deepEqual(risposta.operai,[0,2])
    assert.deepEqual(risposta.cantieri,[1,2])
    assert.deepEqual(dati.spese_impresa,[])
    assert.equal(risposta.timbrature,null)
    assert.deepEqual(await avvia(),dati)
  })
  await t.test('Una copia alterata viene corretta dal server. Con rete assente nessuna copia è pubblicata',async()=>{
    locale.get(titolare).rapportini[1]='{"id":"falso"}'
    const dati=await avvia()
    assert.equal(dati.rapportini[1].importo,15.3)
    assert.equal(risposta.rapportini.filter(x=>typeof x==='string').length,1)
    const precedente=client.rpc
    client.rpc=async()=>{throw Error('offline')}
    assert.equal(await avvia(),null)
    client.rpc=async()=>({data:{utente:titolare,elenchi:{...risposta,operai:[300]}}})
    assert.equal(await avvia(),null)
    client.rpc=async()=>({error:{code:'42501'}})
    assert.equal(await avvia(),null)
    assert.equal(locale.has(titolare),false)
    client.rpc=precedente
  })
  await t.test('Limite identico anche per chiavi numeriche, pulizia all’uscita e niente copia senza disco',async()=>{
    await db.query(`INSERT INTO public.sal_lavorazioni SELECT n,'${titolare}',now(),'{}',n FROM generate_series(10,1099) n`)
    const prima=await avvia()
    assert.equal(prima.sal_lavorazioni.length,1000)
    assert.deepEqual(await avvia(),prima)
    evento('SIGNED_OUT',null)
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(locale.has(titolare),false)
    delete globalThis.indexedDB
    assert.deepEqual(await avvia(),prima)
    assert.equal(risposta.sal_lavorazioni.length,1000)
  })
})

test('Avvio della pagina: nessun secondo caricamento, eliminazioni e risposte tardive rispettate', async()=>{
  const pagina=readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8')
  const inizio=pagina.lastIndexOf('useEffect(() => {',pagina.indexOf('void sincronizzaAvvio('))
  const effetto=pagina.slice(inizio,pagina.indexOf('}, [utente.id])',inizio)+15)
  const codice=buildSync({stdin:{contents:effetto,loader:'tsx'},write:false,platform:'node',format:'cjs'}).outputFiles[0].text
  const lettori=Array.from(effetto.matchAll(/void (carica\w+)\(/g),m=>m[1])
  assert.equal(lettori.length,14)
  const elenchi=Object.fromEntries(tabelle.map(nome=>[nome,[{id:nome}]]))
  const mappa=Array.from(effetto.matchAll(/(set\w+)\(iniziale\((\w+), dati\.(\w+)/g),m=>m.slice(1))
  assert.deepEqual(mappa.map(r=>r[2]),tabelle)
  async function esegui(risposta,smonta){
    const aggiornati={},fallback=[]
    let fine
    const ambiente={
      utente:{id:titolare},supabase:{},cantieriEliminatiRef:{current:new Set(['cantieri'])},
      useEffect:fn=>{fine=fn()},sincronizzaAvvio:async(db,id)=>{assert.equal(id,titolare);return risposta},
    }
    for(const nome of lettori)ambiente[nome]=()=>fallback.push(nome)
    for(const [setter,stato,tabella] of mappa){
      ambiente[stato]=[]
      ambiente[setter]=fn=>{aggiornati[tabella]=fn(stato==='pagamentiFornitori'?[{id:'più recente'}]:ambiente[stato])}
    }
    for(const nome of ['setStatoSopralluoghi','setStatoCantieri','setFontiCosti','setUltimoRapportino']){
      ambiente[nome]=fn=>{aggiornati[nome]=fn(nome==='setStatoCantieri'?'caricamento':undefined)}
    }
    ambiente.elenchiIniziali={current:{...ambiente}}
    new Function(...Object.keys(ambiente),codice)(...Object.values(ambiente))
    if(smonta)fine()
    await new Promise(resolve=>setImmediate(resolve))
    return {aggiornati,fallback}
  }
  assert.deepEqual(await esegui(elenchi,true),{aggiornati:{},fallback:[]})
  assert.deepEqual(await esegui(null,false),{aggiornati:{},fallback:lettori})
  const {aggiornati,fallback}=await esegui(elenchi,false)
  assert.deepEqual(fallback,[])
  assert.deepEqual(aggiornati,{...elenchi,cantieri:[],pagamenti_fornitori:[{id:'più recente'}],
    setStatoCantieri:'pronto',setStatoSopralluoghi:true,setUltimoRapportino:{id:'rapportini'},
    setFontiCosti:{operai:true,rapportini:true,timbrature:true,economia:true}})
})
