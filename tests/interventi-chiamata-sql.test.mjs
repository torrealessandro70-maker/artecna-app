import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { postgresLocale } from './support/postgresLocale.mjs'

const leggi = file => readFileSync(new URL('../supabase/' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const migrazione = nome => leggi('migrations/' + nome + '.sql')
const chiamata = migrazione('20261231000200_interventi_chiamata')
const sql = migrazione('20261231000100_spese_personali')
const iniziale = leggi('validators/cantiere-prerequisiti/baseline.sql')
const imprese = migrazione('20261128000300_incassi_indipendenti_impresa')
const v3 = migrazione('20261108001000_cantiere_hard_delete_runtime_v3')
const guardie = migrazione('20261107000500_contabilita_guardie')

function estrai(testo, da, a) {
  const inizio = testo.indexOf(da)
  const fine = testo.indexOf(a, inizio + da.length)
  assert.ok(inizio >= 0 && fine > inizio, 'Definizione SQL mancante: ' + da)
  return testo.slice(inizio, fine + a.length)
}

// Definizioni reali delle sorgenti e delle funzioni usate. Il resto del database non è richiesto.
const tabella = nome => estrai(iniziale, 'CREATE TABLE "public"."' + nome + '"(', ');')
const funzione = nome => estrai(iniziale, 'CREATE OR REPLACE FUNCTION artecna_guardie.' + nome + '(', '$function$\n;')
const schema = `
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE ROLE authenticator NOINHERIT; GRANT authenticated TO authenticator;
 CREATE SCHEMA extensions; CREATE FUNCTION extensions.uuid_generate_v4() RETURNS uuid LANGUAGE sql AS $$ SELECT gen_random_uuid() $$;
 CREATE SCHEMA artecna_guardie; CREATE SCHEMA artecna_contabilita; CREATE SCHEMA artecna_addebiti;
 CREATE SCHEMA artecna_distruzione; CREATE SCHEMA artecna_rapportini;
 ${['utenti_impresa','utenti_cantiere','spese_impresa','fatture_fornitori','fatture_fornitori_righe','materiali_cantiere','materiali_impresa',
    'economia_righe','fornitori_rettifiche'].map(tabella).join('\n')}
 ALTER TABLE public.fatture_fornitori_righe ADD PRIMARY KEY(id);
 ${estrai(imprese, 'CREATE TABLE artecna_contabilita.imprese_contabili(', ');')}
 ${estrai(imprese, 'CREATE TABLE artecna_contabilita.operatori_contabili(', ');')}
 ${estrai(migrazione('20261107000300_contabilita_detach_prerequisiti'), 'CREATE TABLE artecna_contabilita.archivio_quote (', ');')}
 ${estrai(migrazione('20261118000100_addebiti_materiali_cliente'), 'CREATE TABLE artecna_addebiti.richieste (', ');')}
 ${estrai(migrazione('20261119000100_addebiti_materiali_gruppo'), 'CREATE TABLE artecna_addebiti.gruppi (', ');')}
 ${estrai(migrazione('20261119000100_addebiti_materiali_gruppo'), 'CREATE TABLE artecna_addebiti.righe_gruppo (', ');')}
 CREATE TABLE artecna_distruzione.quote_da_eliminare(archivio_id uuid);
 CREATE TABLE artecna_distruzione.hard_delete_runtime_queries(kind text,seq int);
 CREATE TABLE artecna_distruzione.hard_delete_catalog_expected(signature text);
 INSERT INTO artecna_distruzione.hard_delete_catalog_expected VALUES ('divergenza-preesistente');
 ${['utente_jwt_corrente','utente_puo_modificare_cantiere','utente_puo_operare_impresa','nc_testo','nc_tipo','nc_accesso'].map(funzione).join('\n')}
 ${estrai(guardie, 'CREATE OR REPLACE FUNCTION artecna_guardie.materiali_fattura_totale(', '$function$\n;')}
 ${estrai(imprese, 'CREATE FUNCTION artecna_contabilita.ha_impresa(', 'RETURN artecna_guardie.utente_jwt_corrente(); END $$;')}
 ${estrai(v3, 'CREATE OR REPLACE FUNCTION artecna_distruzione.hard_delete_catalog()', '$v3$;')}
`

const titolare = randomUUID(), altro = randomUUID(), impresa = randomUUID(), fattura = randomUUID()
const righe = Array.from({length: 24}, () => randomUUID())
const interroga = async (client, query, valori) => (await client.query(query, valori)).rows[0].esito
test('PostgreSQL 17 · interventi su chiamata', async t => {
  const connetti = await postgresLocale(t)
  const db = await connetti()
  assert.match((await db.query('SHOW server_version')).rows[0].server_version, /^17\./)
  await db.query(schema)
  await db.query(`INSERT INTO public.utenti_impresa(user_id,ruolo) VALUES ($1,'titolare'),($2,'collaboratore')`,[titolare,altro])
  await db.query(`INSERT INTO artecna_contabilita.imprese_contabili(id,progetto,denominazione,origine)
                  VALUES ($1,'locale','Prova','test')`, [impresa])
  await db.query(`INSERT INTO artecna_contabilita.operatori_contabili(impresa_id,user_id) VALUES ($1,$2),($1,$3)`,[impresa,titolare,altro])
  await db.query(`INSERT INTO public.fatture_fornitori(id,tipo_documento) VALUES ($1,'TD01')`, [fattura])
  await db.query(`INSERT INTO public.fatture_fornitori_righe(id,fattura_id,descrizione,quantita,totale_riga)
     SELECT id,$1,'Materiale dimostrativo',2,12.3400000000000001 FROM unnest($2::uuid[]) id`,[fattura,righe])
  await db.query(sql)
  const prima = await interroga(db, 'SELECT artecna_distruzione.hard_delete_catalog() esito')
  await db.query(chiamata)
  const utente = async id => {
    const client = await connetti()
    await client.query('SET SESSION AUTHORIZATION authenticator')
    await client.query('SET ROLE authenticated')
    await client.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[id])
    return client
  }
  const api = await utente(titolare)

  const leggi = (c = api) => interroga(c,'SELECT public.leggi_interventi_chiamata() esito')
  const dati = {id:randomUUID(), revisione:0, giorno:'2026-12-30', cliente:'Cliente di prova',
    descrizione:'Riparazione', ore:1.75, costo_ora:18, tariffa:40, diritto:20,
    prezzo:null, stato:'da_eseguire'}
  const salva = (patch, c = api) => interroga(c,'SELECT public.salva_intervento_chiamata($1) esito',[{...dati,...patch}])
  const trasferisci = (patch, c = api) => interroga(c,'SELECT public.assegna_materiale_chiamata($1) esito',[{
    id:randomUUID(), intervento_id:dati.id, revisione:1, fattura_id:fattura, riga_id:righe[0],
    personale:0, totale:12.34, quantita:1, originale:2, usata:0, ricarico:30,costo:6.17,...patch,
  }])
  const annulla = (id, revisione, c = api) => interroga(c,'SELECT public.annulla_materiale_chiamata($1,$2) esito',[id,revisione])
  const revisioni = (n, patch = {}) => trasferisci({riga_id:righe[n], ...patch})
  const personale = (n, patch = {}, c = api) => interroga(c,
    "SELECT public.salva_spesa_personale($1,$2,$3,$4,'Cliente',$5,$6,$7,$8,'Esempio',$9,$10,$11) esito", [
      fattura,righe[n],...Object.values({revisione:0,tipo:'personale',quota:0,iva:0,costo:0,uscita:null,
      assegnata:0,totale:12.34,categoria:null,...patch})])
  const archivio = async n => (await interroga(api,'SELECT public.leggi_spese_personali($1) esito',[fattura])).find(v=>v.riga_id===righe[n])
  const assegnaAlCantiere = n => db.query("INSERT INTO public.materiali_cantiere(cantiere,quantita,fattura_riga_id) VALUES ('C',2,$1)",[righe[n]])
  const secondo = await utente(titolare)

  await t.test('lettura vuota, firma catalogo ed elenco sorgenti invariati, storico privato', async () => {
    assert.equal(await interroga(db,'SELECT artecna_distruzione.hard_delete_catalog() esito'),prima)
    assert.equal(await interroga(db,'SELECT signature esito FROM artecna_distruzione.hard_delete_catalog_expected'),'divergenza-preesistente')
    assert.deepEqual(await leggi(),{interventi:[],materiali:[]})
    for(const tabella of ['materiali_chiamata','interventi_chiamata']){
      await assert.rejects(api.query('SELECT * FROM artecna_contabilita.'+tabella),{code:'42501'})
      for(const azione of ['DELETE FROM','TRUNCATE','UPDATE']){
        await assert.rejects(db.query(azione+' artecna_contabilita.'+tabella+(azione==='UPDATE'?' SET id=id':'')),{code:'23514'})
      }
    }
    const privilegi = (await db.query(`SELECT n.nspname,has_function_privilege('authenticated',p.oid,'execute') membro,
      has_function_privilege('anon',p.oid,'execute') ospite,has_function_privilege('service_role',p.oid,'execute') servizio
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.proname LIKE '%_chiamata'`)).rows
    assert.equal(privilegi.length,8)
    for (const p of privilegi) {
      assert.equal(p.membro,p.nspname==='public')
      assert.equal(p.ospite || p.servizio,false)
    }
  })
  await t.test('isolamento titolare, collaboratore, utente esterno, seconda impresa',async()=>{
    for (const id of [altro,randomUUID(),'']) {
      const esterno=await utente(id)
      for (const azione of [()=>leggi(esterno),()=>salva({},esterno),()=>trasferisci({},esterno),()=>annulla(randomUUID(),1,esterno)]) {
        await assert.rejects(azione(),{code:'42501'})
      }
    }
    await db.query("INSERT INTO artecna_contabilita.imprese_contabili(progetto,denominazione,origine) VALUES ('altro','Impresa','test')")
    await assert.rejects(leggi(),{code:'42501'})
    await assert.rejects(salva(),{code:'42501'})
    await db.query("DELETE FROM artecna_contabilita.imprese_contabili WHERE progetto='altro'")
  })
  await t.test('campi, numero annuale, conservazione numero, conflitto di versione',async()=>{
    for(const patch of [{cliente:' '},{cliente:'X'.repeat(161)},{descrizione:'\t'},{prezzo:-1},{ore:2.333},
      {diritto:'NaN'},{tariffa:'Infinity'},{costo_ora:-1},{stato:'incerto'}]) await assert.rejects(salva(patch),{code:'23514'})
    await assert.rejects(salva({giorno:'tomorrow'}),{code:'22023'})
    const primo=await salva({numero:'Falso'})
    assert.deepEqual(primo,{...dati,numero:'INT-2026-001',revisione:1,indirizzo:'',telefono:'',fattura:'',note:''})
    await assert.rejects(salva(),{code:'40001'})
    const secondo=await salva({id:randomUUID()})
    assert.equal(secondo.numero,'INT-2026-002')
    assert.equal((await salva({...secondo,giorno:'2027-01-01'})).numero,secondo.numero)
    assert.equal((await salva({id:randomUUID(),giorno:'2027-01-01'})).numero,'INT-2027-001')
    assert.equal((await leggi()).interventi.length,3)
  })
  await t.test('verifica riga, importo, disponibilità e classificazione prima della conferma',async()=>{
    for(const patch of [{riga_id:randomUUID()},{fattura_id:randomUUID()}])await assert.rejects(trasferisci(patch),{code:'22023'})
    for(const patch of [{revisione:0},{usata:1},{totale:12.33},{originale:3},{personale:1},{costo:6.16},{costo:null},{costo:undefined}])await assert.rejects(trasferisci(patch),{code:'40001'})
    for(const patch of [{quantita:0},{quantita:2.1},{quantita:0.0000001},{ricarico:-1},{ricarico:1000.01},{ricarico:0.123}]){
      await assert.rejects(trasferisci(patch),{code:'23514'})
    }
    await assegnaAlCantiere(1)
    await assert.rejects(revisioni(1),{code:'23514'})
    await db.query("UPDATE public.fatture_fornitori SET tipo_documento='TD04'")
    await assert.rejects(trasferisci(),{code:'23514'})
    await db.query("UPDATE public.fatture_fornitori SET tipo_documento='TD01'")
    await db.query("UPDATE public.fatture_fornitori_righe SET categoria_economica='storno_escluso' WHERE id=$1",[righe[2]])
    await db.query("INSERT INTO public.spese_impresa(fattura_id,riga_fattura_id,importo) VALUES ($1,$2,12.34)",[fattura,righe[3]])
    await db.query(`INSERT INTO public.economia_righe(fattura_riga_id,raccolta_id,ordine,descrizione,unita_misura,quantita,origine,created_by)
      VALUES ($1,gen_random_uuid(),1,'Prova','PZ',1,'fattura',gen_random_uuid())`,[righe[4]])
    await db.query(`INSERT INTO artecna_addebiti.richieste(richiesta,autore,materiale_id,fattura_riga_id,cantiere_id,variante_id,lavorazione_id,quantita,netto,input,snapshot)
      VALUES (gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),$1,gen_random_uuid(),gen_random_uuid(),1,1,1,'{}','{}')`,[righe[5]])
    await db.query(`INSERT INTO artecna_contabilita.archivio_quote(tipo,fattura_riga_id,quantita,netto,costo,descrizione)
      VALUES ('materiale',$1,1,12,12,'Storico')`,[righe[6]])
    for (const n of [2,3,4,5,6])await assert.rejects(revisioni(n),{code:'23514'})
    assert.equal(await archivio(0),undefined)
    assert.deepEqual((await leggi()).materiali,[])
  })
  await t.test('riga già assegnata e privata, modifica protetta, verifica quota dal conto, storico intatto',async()=>{
    await personale(1,{assegnata:2,uscita:6.18})
    const prova={personale:1}
    await assert.rejects(revisioni(1,prova),{code:'23514'})
    await personale(1,{assegnata:2,revisione:1,uscita:6.17})
    const prima=await archivio(1)
    const riga=await revisioni(1,{personale:2})
    assert.equal(riga.costo,6.17)
    assert.equal(riga.origine,'personale')
    assert.equal(riga.annullato,false)
    assert.deepEqual((await leggi()).materiali,[riga])
    await assert.rejects(personale(1,{assegnata:2,revisione:2}),{code:'23514'})
    await assert.rejects(revisioni(1,{personale:2,revisione:2,usata:1}),{code:'23514'})
    await assert.rejects(annulla(riga.id,1),{code:'40001'})
    assert.equal((await annulla(riga.id,2)).annullato,true)
    await assert.rejects(annulla(riga.id,3),{code:'40001'})
    assert.deepEqual(await archivio(1),prima)
    assert.equal(await interroga(db,'SELECT count(*)::int esito FROM public.materiali_cantiere WHERE fattura_riga_id=$1',[righe[1]]),1)
  })
  await t.test('divisione in tre quote, due interventi, ultimo centesimo, annullamento fuori sequenza e ripristino libero',async()=>{
    const nuovo=await salva({id:randomUUID()})
    await db.query('UPDATE public.fatture_fornitori_righe SET quantita=3,totale_riga=10 WHERE id=$1',[righe[0]])
    const base={revisione:3,totale:10,originale:3,costo:3.33}
    const a=await trasferisci(base)
    assert.equal(a.costo,3.33)
    assert.equal(a.origine,'libera')
    assert.equal((await archivio(0)).tipo,'da_verificare')
    await assert.rejects(assegnaAlCantiere(0),{code:'23514'})
    await assert.rejects(db.query('DELETE FROM public.fatture_fornitori_righe WHERE id=$1',[righe[0]]),{code:'23514'})
    await assert.rejects(personale(0,{revisione:1,totale:10}),{code:'23514'})
    const due={...base,intervento_id:nuovo.id,revisione:1,personale:1,usata:1,costo:3.34}
    await assert.rejects(trasferisci({...due,id:a.id}),{code:'23505'})
    const b=await trasferisci(due)
    assert.equal(b.costo,3.34)
    const tre={...base,revisione:4,personale:1,usata:2}
    const c=await trasferisci(tre)
    assert.equal(c.costo,3.33)
    await assert.rejects(trasferisci({...tre,revisione:5,usata:3}),{code:'23514'})
    await annulla(b.id,2)
    await assert.rejects(trasferisci({...tre,revisione:5}),{code:'40001'})
    const d=await trasferisci({...tre,revisione:5,costo:3.34})
    assert.equal(d.costo,3.34)
    await annulla(c.id,6)
    await annulla(a.id,7)
    assert.equal((await archivio(0)).tipo,'da_verificare')
    await annulla(d.id,8)
    assert.deepEqual((await archivio(0)).storico.map(r=>r.tipo),['ripristina','da_verificare'])
    assert.equal((await leggi()).materiali.filter(m=>!m.annullato).length,0)
    await assegnaAlCantiere(0)
  })
  await t.test('blocco delle operazioni su materiali fatturati e incassati',async()=>{
    const prima=await revisioni(7,{revisione:9})
    for(const [revisione,stato] of [[10,'fatturato'],[11,'incassato']]){
      await salva({revisione,stato})
      await assert.rejects(annulla(prima.id,revisione+1),{code:'23514'})
      await assert.rejects(revisioni(8,{revisione:revisione+1}),{code:'23514'})
    }
  })
  await t.test('scritture concorrenti di due operatori sulla stessa riga e sullo stesso intervento',async()=>{
    const a=await salva({id:randomUUID()})
    const b=await salva({id:randomUUID()})
    const q={riga_id:righe[9],intervento_id:a.id}
    await api.query('BEGIN')
    await trasferisci(q)
    await assert.rejects(trasferisci({...q,intervento_id:b.id},secondo),{code:'40001'})
    await assert.rejects(personale(9,{},secondo),{code:'55P03'})
    await assert.rejects(assegnaAlCantiere(9),{code:'55P03'})
    await api.query('COMMIT')
    await assert.rejects(salva(a,secondo),{code:'40001'})
    await assert.rejects(trasferisci({...q,intervento_id:b.id},secondo),{code:'40001'})
    await secondo.query('BEGIN')
    await personale(10,{},secondo)
    await assert.rejects(revisioni(10,{intervento_id:b.id}),{code:'55P03'})
    await secondo.query('COMMIT')
    await assert.rejects(revisioni(10,{intervento_id:b.id}),{code:'40001'})
    await revisioni(10,{intervento_id:b.id,personale:1,quantita:2,costo:12.34})
    assert.equal((await archivio(10)).tipo,'personale')
  })
  await t.test('normalizzazione millesimi XML vicino al mezzo centesimo, quantità e importi fuori limite',async()=>{
    const voce=await salva({id:randomUUID()})
    const intervento_id=voce.id
    for(const [originale,totale] of [[9000000001,12],[0.1234567,12],[2,9000000000001]]){
      await db.query('UPDATE public.fatture_fornitori_righe SET quantita=$2,totale_riga=$3 WHERE id=$1',[righe[12],originale,totale])
      await assert.rejects(revisioni(12,{intervento_id,originale,totale,quantita:originale}),{code:'23514'})
    }
    await db.query('UPDATE public.fatture_fornitori_righe SET quantita=2,totale_riga=10.86499999999999 WHERE id=$1',[righe[12]])
    assert.equal((await revisioni(12,{intervento_id,totale:10.865,costo:5.44})).costo,5.44)
    assert.equal((await revisioni(12,{intervento_id,totale:10.865,costo:5.43,personale:1,usata:1,revisione:2})).costo,5.43)
  })
  await t.test('contratto end-to-end con il client TypeScript, rilettura e annullamento',async()=>{
    const bundle=buildSync({entryPoints:[fileURLToPath(new URL('../app/engines/interventi/chiamate.ts',import.meta.url))],
      bundle:true,write:false,platform:'node',format:'esm'})
    const chiamate=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
    const rpc=async(nome,p)=>{
      const funzioni={
        leggi_interventi_chiamata:[],
        salva_intervento_chiamata:['p_dati'],
        assegna_materiale_chiamata:['p_dati'],
        annulla_materiale_chiamata:['p_id','p_revisione']
      }
      const argomenti=funzioni[nome]
      assert.deepEqual(Object.keys(p).sort(),[...argomenti].sort())
      const q=argomenti.map((a,n)=>a+'=> $'+(n+1)).join()
      return {data:await interroga(api,'SELECT public.'+nome+'('+q+') esito',argomenti.map(a=>p[a]))}
    }
    const voce=await chiamate.salvaIntervento({rpc},{...chiamate.nuovoIntervento(),cliente:'Esempio',descrizione:'Manutenzione'})
    const sorgente={fattura_id:fattura,riga_id:righe[11],originale:2,totale:12.34,personale:0,origine:'libera'}
    const assegnata=await chiamate.assegnaMateriale({rpc},voce,sorgente,undefined,0.5,20,randomUUID())
    assert.equal(assegnata.costo,3.09)
    assert.equal(chiamate.prezzoMateriale(assegnata),3.71)
    const ricevuto=await chiamate.leggiInterventi({rpc})
    const intervento=ricevuto.interventi.find(v=>v.id===voce.id)
    assert.equal(intervento.revisione,2)
    assert.equal(chiamate.perRiga(ricevuto.materiali).get(sorgente.riga_id).usata,0.5)
    const annullata=await chiamate.annullaMateriale({rpc},assegnata,intervento)
    assert.equal(annullata.annullato,true)
    assert.equal(chiamate.perRiga((await chiamate.leggiInterventi({rpc})).materiali).has(sorgente.riga_id),false)
  })
})
