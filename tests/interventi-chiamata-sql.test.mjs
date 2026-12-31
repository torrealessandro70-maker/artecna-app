import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { postgresLocale } from './support/postgresLocale.mjs'

const leggi = file => readFileSync(new URL('../supabase/' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const migrazione = nome => leggi('migrations/' + nome + '.sql')
const tariffe = migrazione('20261231000400_tariffa_interventi')
const diritti = migrazione('20261231000500_diritto_interventi')
const documenti = migrazione('20261231000300_documenti_interventi')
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
  const rigaDocumento = (patch={}) => ({
    id:randomUUID(), tipo:'scontrino', riferimento:'N. 123', impronta:'a'.repeat(64), riga:1,
    descrizione:'Materiale di esempio',unita:'PZ',quantita:2,costo:12.34,ricarico:20,...patch
  })
  const collega = (scheda,sostituisci,patch={},c=api) => interroga(c,'SELECT public.collega_materiale_chiamata($1) esito',[{
    id:randomUUID(),intervento_id:scheda.id,revisione:scheda.revisione,fattura_id:fattura,riga_id:righe[13],
    personale:0,totale:12.34,quantita:2,originale:2,usata:0,ricarico:20,costo:12.34,sostituisci,...patch
  }])
  const rileggi = async id => (await leggi()).interventi.find(v=>v.id===id)
  const storico = id => db.query('SELECT revisione,documenti,addetto,ruolo FROM artecna_contabilita.interventi_chiamata WHERE id=$1 ORDER BY revisione',[id]).then(r=>r.rows)
  await t.test('estensione di un registro popolato, preflight sui privilegi e dati preesistenti invariati',async()=>{
    const primaAggiornamento=await leggi()
    assert.ok(primaAggiornamento.interventi.length>0 && primaAggiornamento.materiali.length>0)
    await db.query('GRANT EXECUTE ON FUNCTION public.salva_intervento_chiamata(jsonb) TO anon')
    await assert.rejects(db.query(documenti),{code:'P0001'})
    await db.query('ROLLBACK')
    await db.query('REVOKE EXECUTE ON FUNCTION public.salva_intervento_chiamata(jsonb) FROM anon')
    assert.deepEqual(await leggi(),primaAggiornamento)
    await db.query(documenti)
    const dopo=await leggi()
    assert.deepEqual(dopo.interventi,primaAggiornamento.interventi.map(v=>({...v,ruolo:'',addetto:'',documenti:[]})))
    assert.deepEqual(dopo.materiali,primaAggiornamento.materiali)
    assert.equal(await interroga(db,'SELECT artecna_distruzione.hard_delete_catalog() esito'),prima)
    assert.equal(await interroga(db,'SELECT signature esito FROM artecna_distruzione.hard_delete_catalog_expected'),'divergenza-preesistente')
    await assert.rejects(db.query("UPDATE artecna_contabilita.interventi_chiamata SET addetto='Cambio'"),{code:'23514'})
    await assert.rejects(api.query('SELECT documenti FROM artecna_contabilita.interventi_chiamata'),{code:'42501'})
    for(const id of [altro,randomUUID(),'']) {
      const esterno=await utente(id)
      await assert.rejects(salva({documenti:[rigaDocumento()]},esterno),{code:'42501'})
      await assert.rejects(collega(dati,randomUUID(),{},esterno),{code:'42501'})
      await assert.rejects(leggi(esterno),{code:'42501'})
    }
    for (const ruolo of ['anon','service_role']) {
      for (const nome of ['collega_materiale_chiamata','salva_intervento_chiamata']) {
        assert.equal(await interroga(db,"SELECT has_function_privilege($1,$2,'execute') esito",[ruolo,'public.'+nome+'(jsonb)']),false)
      }
    }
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
        collega_materiale_chiamata:['p_dati'],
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
    const riga=rigaDocumento({impronta:'e'.repeat(64),tipo:'fattura'})
    const conDocumento=await chiamate.salvaIntervento({rpc},{
      ...chiamate.nuovoIntervento(),cliente:'Cliente dimostrativo',descrizione:'Riparazione di prova',addetto:' Nome esterno ',
      ruolo:'tecnico',documenti:[riga]
    })
    assert.equal(conDocumento.addetto,'Nome esterno')
    assert.deepEqual(conDocumento.documenti,[riga])
    const sorgenteRegistro={...sorgente,riga_id:righe[15]}
    const sostituita=await chiamate.assegnaMateriale({rpc},conDocumento,sorgenteRegistro,undefined,2,20,randomUUID(),riga.id)
    const registro=await chiamate.leggiInterventi({rpc})
    const esito=registro.interventi.find(v=>v.id===conDocumento.id)
    assert.deepEqual(esito,{...conDocumento,revisione:3,documenti:[]})
    assert.equal(chiamate.valoriIntervento(esito,registro.materiali).costoMateriali,12.34)
    assert.equal(chiamate.valoriIntervento(esito,registro.materiali).venditaMateriali,14.81)
    assert.equal(sostituita.costo,12.34)
  })
  await t.test('nome e ruolo insieme, campi ammessi, limiti e normalizzazione delle righe',async()=>{
    const id=randomUUID()
    for (const campi of [
      {addetto:'Nome'}, {ruolo:'tecnico'}, {addetto:'Nome',ruolo:'capo'}, {addetto:'A'.repeat(161),ruolo:'operaio'},
      {addetto:' \t ',ruolo:'tecnico'}, {addetto:null}, {ruolo:null}, {addetto:{nome:'Esempio'},ruolo:'operaio'},
      {documenti:null}, {documenti:{}}, {documenti:'[]'}, {documenti:[null]}, {documenti:[[]]}, {documenti:[{}]},
    ]) await assert.rejects(salva({id,...campi}),{code:'23514'})
    for (const p of [
      {id:'X'},{impronta:'a'.repeat(63)},{impronta:'A'.repeat(64)},{tipo:'ricevuta'},{allegato:'file'},
      {riga:0},{riga:1.001},{riga:1000001},{riga:'1'},{unita:''},{unita:'u'.repeat(17)},
      {riferimento:123},{riferimento:'  \n'},{riferimento:'X'.repeat(181)},
      {descrizione:'\t'},{descrizione:'y'.repeat(351)},{quantita:0},{quantita:1000001},{quantita:0.0000001},
      {costo:-1},{costo:0.001},{costo:1e9},{costo:'12.34'},{ricarico:1000.01},{ricarico:-1},{ricarico:0.001}
    ]) await assert.rejects(salva({id,documenti:[rigaDocumento(p)]}),{code:'23514'})
    for (const campo of Object.keys(rigaDocumento())) {
      for (const valore of [null,undefined]) await assert.rejects(salva({id,documenti:[rigaDocumento({[campo]:valore})]}),{code:'23514'})
    }
    const cento=Array.from({length:100},(_,j)=>rigaDocumento({riga:j+1,impronta:'b'.repeat(64)}))
    await assert.rejects(salva({id,documenti:[...cento,rigaDocumento()]}),{code:'23514'})
    assert.deepEqual(await storico(id),[])
    cento[0]=rigaDocumento({riga:1000000,tipo:'fattura',impronta:'b'.repeat(64),quantita:0.000001,
      riferimento:' \t  N. 42  ',descrizione:' Vite  ',unita:' PZ ',costo:999999999.99,ricarico:1000})
    cento[1]=rigaDocumento({riga:2,impronta:'b'.repeat(64),quantita:1000000,costo:0,ricarico:0})
    const creata=await salva({id,addetto:' Mario Esempio  ',ruolo:'tecnico',documenti:cento})
    assert.equal(creata.addetto,'Mario Esempio')
    assert.equal(creata.ruolo,'tecnico')
    assert.deepEqual(creata.documenti,[{...cento[0],riferimento:'N. 42',descrizione:'Vite',unita:'PZ'},...cento.slice(1)])
    const vecchio=await salva({id,revisione:1,note:'Aggiornato senza campi nuovi'})
    assert.deepEqual(vecchio,{...creata,revisione:2,note:'Aggiornato senza campi nuovi'})
    const assegnata=await revisioni(14,{intervento_id:id,revisione:2})
    assert.deepEqual(await rileggi(id),{...vecchio,revisione:3})
    await annulla(assegnata.id,3)
    assert.deepEqual(await rileggi(id),{...vecchio,revisione:4})
    assert.equal((await storico(id)).length,4)
  })
  await t.test('duplicati per ID e per impronta con numero riga, anche tra schede incassate e dopo la riapertura',async()=>{
    const id=randomUUID(),voce=rigaDocumento(),stessaRiga={...voce,id:randomUUID()},stessoId={...voce,id:voce.id.toUpperCase(),riga:2}
    for(const altro of [stessoId,stessaRiga])await assert.rejects(salva({id,documenti:[voce,altro]}),{code:'23514'})
    const prima=await salva({id,documenti:[voce]})
    for(const [revisione,stato] of [[1,'fatturato'],[2,'incassato']]){
      const chiusa=await salva({...prima,revisione,stato})
      for(const altro of [stessoId,stessaRiga])await assert.rejects(salva({id:randomUUID(),documenti:[altro]}),{code:'23514'})
      await assert.rejects(collega(chiusa,voce.id),{code:'23514'})
      await assert.rejects(salva({...chiusa,documenti:[]}),{code:'23514'})
      await assert.rejects(salva({...chiusa,stato:'da_fatturare',documenti:[{...voce,costo:9}]}),{code:'23514'})
      assert.deepEqual(await rileggi(id),chiusa)
    }
    const riaperta=await salva({id,revisione:3,stato:'da_fatturare'})
    assert.deepEqual(riaperta.documenti,[voce])
    await salva({...riaperta,documenti:[]})
    const trasferita=await salva({id:randomUUID(),documenti:[voce]})
    assert.deepEqual(trasferita.documenti,[voce])
    assert.deepEqual((await storico(id))[0].documenti,[voce])
  })
  await t.test('due connessioni e stessa riga importata, revisione obsoleta e ripristino su errore',async()=>{
    const voce=rigaDocumento({impronta:'c'.repeat(64)})
    const prima=await salva({id:randomUUID()})
    const seconda=await salva({id:randomUUID()})
    await api.query('BEGIN')
    try {
      await salva({...prima,documenti:[voce]})
      await assert.rejects(salva({...seconda,documenti:[voce]},secondo),{code:'40001'})
      assert.deepEqual((await leggi(secondo)).interventi.find(v=>v.id===prima.id),prima)
      await api.query('COMMIT')
    } catch (e) { await api.query('ROLLBACK'); throw e }
    await assert.rejects(salva({...seconda,documenti:[voce]},secondo),{code:'23514'})
    await assert.rejects(salva({...prima,documenti:[]},secondo),{code:'40001'})
    assert.deepEqual(await rileggi(seconda.id),seconda)
  })
  await t.test('sostituzione atomica di una sola riga, due revisioni e rollback anche dopo la riserva materiale',async()=>{
    const id=randomUUID(),documenti=[1,2,3].map(riga=>rigaDocumento({impronta:'d'.repeat(64),riga}))
    const originale=await salva({id,addetto:'Esempio',ruolo:'operaio',documenti})
    const doc=documenti[1].id
    const base=await leggi()
    await assert.rejects(collega(originale,undefined),{code:'22023'})
    await assert.rejects(collega(originale,randomUUID()),{code:'22023'})
    await assert.rejects(collega({...originale,revisione:0},doc),{code:'40001'})
    await assert.rejects(collega(originale,doc,{quantita:3}),{code:'23514'})
    await assert.rejects(collega(originale,doc,{costo:12.33}),{code:'40001'})
    await assert.rejects(collega(originale,doc,{id:base.materiali[0].id}),{code:'23505'})
    assert.deepEqual(await leggi(),base)
    assert.equal(await archivio(13),undefined)
    assert.equal((await storico(id)).length,1)
    const collegata=await collega(originale,doc)
    assert.equal(collegata.intervento_id,id)
    assert.equal(collegata.riga_id,righe[13])
    assert.equal(collegata.costo,12.34)
    assert.equal(collegata.annullato,false)
    const aggiornata=await rileggi(id)
    assert.deepEqual(aggiornata,{...originale,documenti:[documenti[0],documenti[2]],revisione:3})
    assert.deepEqual((await storico(id)).map(v=>v.documenti),[documenti,aggiornata.documenti,aggiornata.documenti])
    assert.equal((await archivio(13)).tipo,'da_verificare')
    await assert.rejects(collega(originale,doc),{code:'40001'})
    await assert.rejects(collega(aggiornata,doc),{code:'22023'})
    await annulla(collegata.id,3)
    assert.deepEqual(await rileggi(id),{...aggiornata,revisione:4})
    assert.equal((await archivio(13)).tipo,'ripristina')
  })

  const primaTariffe=await leggi()
  await db.query(tariffe)
  const tariffa=(c=api)=>interroga(c,'SELECT public.leggi_tariffa_interventi() esito')
  const imposta=(valore,revisione,c=api)=>interroga(c,'SELECT public.salva_tariffa_interventi($1,$2) esito',[valore,revisione])
  await t.test('tariffa base inizialmente assente, accesso solo dalle due funzioni e solo al titolare',async()=>{
    assert.deepEqual(await tariffa(),{tariffa:null,revisione:0})
    assert.equal(await interroga(db,'SELECT artecna_distruzione.hard_delete_catalog() esito'),prima)
    const tabella='artecna_contabilita.tariffe_interventi'
    assert.equal(await interroga(db,'SELECT relrowsecurity esito FROM pg_class WHERE oid=$1::regclass',[tabella]),true)
    await assert.rejects(api.query('SELECT * FROM '+tabella),{code:'42501'})
    for (const ruolo of ['anon','authenticated','service_role']) {
      assert.equal(await interroga(db,`SELECT has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') esito`,[ruolo,tabella]),false)
      for (const fn of ['leggi_tariffa_interventi()','salva_tariffa_interventi(numeric,integer)']) {
        assert.equal(await interroga(db,"SELECT has_function_privilege($1,$2,'execute') esito",[ruolo,'public.'+fn]),ruolo==='authenticated')
      }
    }
    for (const id of [altro,randomUUID(),'']) {
      const estraneo=await utente(id)
      await assert.rejects(tariffa(estraneo),{code:'42501'})
      await assert.rejects(imposta(31,0,estraneo),{code:'42501'})
    }
  })
  await t.test('tariffa base condivisa, conflitto tra dispositivi, zero e rimozione senza alterare le schede',async()=>{
    for(const valore of [-0.01,1e9,12.345,'NaN','Infinity']) await assert.rejects(imposta(valore,0),{code:'23514'})
    await assert.rejects(imposta(31,null),{code:'40001'})
    await api.query('BEGIN')
    try {
      assert.deepEqual(await imposta(31.75,0),{tariffa:31.75,revisione:1})
      await assert.rejects(imposta(45,0,secondo),{code:'40001'})
      assert.deepEqual(await tariffa(secondo),{tariffa:null,revisione:0})
      await api.query('COMMIT')
    } catch (e) { await api.query('ROLLBACK'); throw e }
    assert.deepEqual(await tariffa(secondo),{tariffa:31.75,revisione:1})
    await assert.rejects(imposta(45,0,secondo),{code:'40001'})
    assert.deepEqual(await imposta(0,1,secondo),{tariffa:0,revisione:2})
    assert.deepEqual(await tariffa(),{tariffa:0,revisione:2})
    assert.deepEqual(await imposta(null,2),{tariffa:null,revisione:3})
    await assert.rejects(imposta(45,0,secondo),{code:'40001'})
    assert.deepEqual(await tariffa(secondo),{tariffa:null,revisione:3})
    await assert.rejects(db.query('DELETE FROM artecna_contabilita.tariffe_interventi'),{code:'23514'})
    assert.deepEqual((await db.query('SELECT tariffa::float8 FROM artecna_contabilita.tariffe_interventi ORDER BY revisione')).rows,
      [{tariffa:31.75},{tariffa:0},{tariffa:null}])
    assert.deepEqual(await leggi(),primaTariffe)
  })

  const oraria = await imposta(30,3)
  await db.query(diritti)
  const basi = (c=api)=>interroga(c,'SELECT public.leggi_basi_interventi() esito')
  const fisso = (v,rev,c=api)=>interroga(c,'SELECT public.salva_diritto_interventi($1,$2) esito',[v,rev])
  await t.test('diritto di chiamata riservato al titolare, tariffa oraria già impostata invariata',async()=>{
    assert.deepEqual(await basi(),{...oraria,diritto:null,revisione_diritto:0})
    assert.deepEqual(await tariffa(),{tariffa:30,revisione:4})
    assert.equal(await interroga(db,'SELECT artecna_distruzione.hard_delete_catalog() esito'),prima)
    const tabella='artecna_contabilita.diritti_interventi'
    assert.equal(await interroga(db,'SELECT relrowsecurity esito FROM pg_class WHERE oid=$1::regclass',[tabella]),true)
    for (const ruolo of ['anon','authenticated','service_role']) {
      assert.equal(await interroga(db,"SELECT has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') esito",[ruolo,tabella]),false)
      for (const fn of ['leggi_basi_interventi()','salva_diritto_interventi(numeric,integer)']) {
        assert.equal(await interroga(db,"SELECT has_function_privilege($1,$2,'execute') esito",[ruolo,'public.'+fn]),ruolo==='authenticated')
      }
    }
    for (const id of [altro,randomUUID(),'']) {
      const estraneo=await utente(id)
      await assert.rejects(basi(estraneo),{code:'42501'})
      await assert.rejects(fisso(8,0,estraneo),{code:'42501'})
    }
  })
  await t.test('diritto fisso per impresa, due dispositivi, due revisioni indipendenti e nessun ricalcolo retroattivo',async()=>{
    for(const valore of [-0.01,1e9,12.345,'NaN','Infinity']) await assert.rejects(fisso(valore,0),{code:'23514'})
    await assert.rejects(fisso(8,null),{code:'40001'})
    await api.query('BEGIN')
    try {
      assert.deepEqual(await fisso(12.50,0),{diritto:12.50,revisione_diritto:1})
      await assert.rejects(fisso(5,0,secondo),{code:'40001'})
      assert.deepEqual(await basi(secondo),{...oraria,diritto:null,revisione_diritto:0})
      await api.query('COMMIT')
    } catch (e) { await api.query('ROLLBACK'); throw e }
    await assert.rejects(fisso(5,0,secondo),{code:'40001'})
    assert.deepEqual(await basi(secondo),{...oraria,diritto:12.50,revisione_diritto:1})
    assert.deepEqual(await tariffa(),oraria)
    const altra=await imposta(40,4,secondo)
    assert.deepEqual(await basi(),{...altra,diritto:12.50,revisione_diritto:1})
    assert.deepEqual(await fisso(0,1),{diritto:0,revisione_diritto:2})
    assert.deepEqual(await basi(secondo),{...altra,diritto:0,revisione_diritto:2})
    assert.deepEqual(await fisso(null,2,secondo),{diritto:null,revisione_diritto:3})
    assert.deepEqual(await basi(),{...altra,diritto:null,revisione_diritto:3})
    await assert.rejects(db.query('DELETE FROM artecna_contabilita.diritti_interventi'),{code:'23514'})
    assert.deepEqual(await leggi(),primaTariffe)
  })
})
