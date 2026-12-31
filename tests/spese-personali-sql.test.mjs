import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { postgresLocale } from './support/postgresLocale.mjs'

const leggi = file => readFileSync(new URL('../supabase/' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const migrazione = nome => leggi('migrations/' + nome + '.sql')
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
const parametri = {
  fattura, riga: righe[0], revisione: 0, tipo: 'personale', riferimento: 'Riferimento privato',
  quota: 0, iva: 0, costo: 0, uscita: null, motivo: 'Scelta esplicita', assegnata: 0, totale: 12.34, categoria: null,
}
function salva(client, opzioni = {}, admin = null) {
  const argomenti = Object.values({ ...parametri, ...opzioni })
  const valori = admin ? [...admin, ...argomenti] : argomenti
  const rpc = admin ? 'artecna_contabilita.registra_spesa_personale' : 'public.salva_spesa_personale'
  return interroga(client, 'SELECT ' + rpc + '(' + valori.map((_, n) => '$' + (n + 1)).join() + ') esito', valori)
}
const leggiTutte = client => interroga(client, 'SELECT public.leggi_spese_personali() esito')
const quote = client => interroga(client, 'SELECT public.quote_spese_personali() esito')
const leggiFattura = client => interroga(client, 'SELECT public.leggi_spese_personali($1) esito', [fattura])

test('PostgreSQL 17 · registro separato delle spese personali', async t => {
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
  const prima = await interroga(db, 'SELECT artecna_distruzione.hard_delete_catalog() esito')
  await db.query(sql)
  const utente = async id => {
    const client = await connetti()
    await client.query('SET SESSION AUTHORIZATION authenticator')
    await client.query('SET ROLE authenticated')
    await client.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[id])
    return client
  }
  const api = await utente(titolare)

  await t.test('firma attesa invariata, trigger inclusi nel catalogo, nessuna FK o modifica alle sorgenti', async () => {
    assert.equal(await interroga(db, 'SELECT signature esito FROM artecna_distruzione.hard_delete_catalog_expected'), 'divergenza-preesistente')
    assert.notEqual(await interroga(db, 'SELECT artecna_distruzione.hard_delete_catalog() esito'), prima)
    assert.equal(await interroga(db, `SELECT count(*)::int esito FROM pg_constraint WHERE contype='f'
      AND conrelid='artecna_contabilita.spese_personali_righe'::regclass`),0)
    assert.equal(await interroga(db, `SELECT count(*)::int esito FROM pg_trigger
      WHERE tgfoid='artecna_guardie.proteggi_spese_personali()'::regprocedure`),7)
    const funzioni = (await db.query(`SELECT n.nspname, p.proname, pg_get_userbyid(p.proowner) proprietario,
      has_function_privilege('authenticated',p.oid,'execute') utente,
      has_function_privilege('anon',p.oid,'execute') ospite,
      has_function_privilege('service_role',p.oid,'execute') servizio
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.proname LIKE '%spes%personal%'`)).rows
    assert.equal(funzioni.length,7)
    for (const f of funzioni) {
      assert.equal(f.proprietario,'postgres')
      assert.equal(f.utente,f.nspname==='public')
      assert.equal(f.ospite,false)
      assert.equal(f.servizio,false)
    }
    assert.deepEqual(await leggiTutte(api), [])
    assert.deepEqual(await quote(api), [])
  })
  await t.test('nessun accesso alle tabelle private, ruolo inattivo, estraneo, senza JWT, operatore e seconda impresa', async () => {
    for (const id of [altro, randomUUID(), '']) {
      const esterno = await utente(id)
      await assert.rejects(leggiTutte(esterno), {code: '42501'})
      await assert.rejects(quote(esterno), {code: '42501'})
      await assert.rejects(salva(esterno), {code: '42501'})
    }
    await assert.rejects(api.query('SELECT * FROM artecna_contabilita.spese_personali_righe'),{code:'42501'})
    await assert.rejects(salva(api, {}, [impresa,titolare]), {code:'42501'})
    await assert.rejects(salva(db, {}, [impresa,altro]), {code:'42501'})
    await assert.rejects(salva(db, {}, [randomUUID(),titolare]), {code:'42501'})
    for (const ruolo of ['anon','service_role']) {
      const anonimo = await connetti()
      await anonimo.query('SET ROLE ' + ruolo)
      await assert.rejects(salva(anonimo), {code:'42501'})
      await assert.rejects(leggiTutte(anonimo), {code:'42501'})
      await assert.rejects(quote(anonimo), {code:'42501'})
    }
    await db.query('UPDATE artecna_contabilita.operatori_contabili SET attivo=false')
    await assert.rejects(salva(api), {code:'42501'})
    await assert.rejects(leggiTutte(api), {code:'42501'})
    assert.deepEqual(await quote(api), [])
    await db.query('UPDATE artecna_contabilita.operatori_contabili SET attivo=true')
    await db.query("INSERT INTO artecna_contabilita.imprese_contabili(progetto,denominazione,origine) VALUES ('altro','Impresa','test')")
    await assert.rejects(salva(api), {code:'42501'})
    await assert.rejects(leggiTutte(api), {code:'42501'})
    await assert.rejects(quote(api), {code:'42501'})
    await db.query("DELETE FROM artecna_contabilita.imprese_contabili WHERE progetto='altro'")
  })
  await t.test('controlli di versione, identità, importi, percentuali e testo prima della prima registrazione', async () => {
    for (const valori of [{revisione:1},{revisione:null},{assegnata:null},{assegnata:1},{totale:12.341},
      {totale:null},{categoria:''},{categoria:'spesa_generale'}]) {
      await assert.rejects(salva(api,valori),{code:'40001'})
    }
    await assert.rejects(salva(api,{fattura:randomUUID()}),{code:'22023'})
    await assert.rejects(salva(api,{tipo:'ripristina'}),{code:'22023'})
    for (const valori of [{tipo:'altro'},{riferimento:' '},{riferimento:'a'.repeat(101)},{motivo:'\t'},{motivo:'a'.repeat(251)},
      {uscita:-1},{uscita:0.111},{uscita:'NaN'},{uscita:1e9},{quota:null},{iva:null},{costo:1},
      {tipo:'da_verificare'},{tipo:'promiscuo',quota:0},{tipo:'promiscuo',quota:100},
      {tipo:'promiscuo',quota:10.333},{tipo:'promiscuo',quota:10,iva:null},
      {tipo:'promiscuo',quota:10,iva:101},{tipo:'promiscuo',quota:10,costo:-1}]) {
      await assert.rejects(salva(api,valori),{code:'23514'})
    }
    assert.deepEqual(await leggiTutte(api), [])
  })
  await t.test('riga nuova e riga già assegnata, fotografie immutabili, storico e visibilità ridotta',async () => {
    const nuova = await salva(api)
    assert.equal(nuova.totale,12.34)
    assert.equal(nuova.revisione,1)
    assert.equal(nuova.descrizione,'Materiale dimostrativo')
    assert.deepEqual(await leggiTutte(api),[nuova])
    assert.deepEqual(await quote(api),[{riga_id:righe[0],quota:0,tipo:'personale'}])
    await assert.rejects(salva(api),{code:'40001'})
    const promiscua = await salva(api,{revisione:1,tipo:'promiscuo',quota:65.15,iva:90,costo:20,uscita:15.05})
    assert.deepEqual(await leggiFattura(api),[{...promiscua,storico:[promiscua,nuova]}])
    assert.deepEqual(await quote(api),[{riga_id:righe[0],quota:65.15,tipo:'promiscuo'}])
    await db.query("INSERT INTO public.materiali_cantiere(cantiere,quantita,fattura_riga_id) VALUES ('A',2,$1)",[righe[1]])
    await db.query("UPDATE public.fatture_fornitori_righe SET categoria_economica='materiale_cantiere' WHERE id=$1",[righe[1]])
    const preesistente = await interroga(db,'SELECT to_jsonb(m) esito FROM public.materiali_cantiere m')
    const valori = {riga:righe[1],categoria:'materiale_cantiere',tipo:'da_verificare',iva:null,costo:null}
    await assert.rejects(salva(api,valori),{code:'40001'})
    await salva(db,{...valori,assegnata:2},[impresa,titolare])
    assert.equal(await interroga(db,'SELECT canale esito FROM artecna_contabilita.spese_personali_righe WHERE riga_id=$1',[righe[1]]),'amministrazione')
    assert.deepEqual(await interroga(db,'SELECT to_jsonb(m) esito FROM public.materiali_cantiere m'),preesistente)
    for (const comando of ['DELETE FROM','UPDATE','TRUNCATE']) {
      await assert.rejects(db.query(comando + ' artecna_contabilita.spese_personali_righe' + (comando==='UPDATE' ? ' SET quota=0' : '')),{code:'23514'})
    }
  })
  const gruppo = randomUUID()
  await db.query(`INSERT INTO artecna_addebiti.gruppi(richiesta,autore,cantiere_id,variante_id,input,anteprima,netto)
    VALUES ($1,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'{}','{}',1)`,[gruppo])
  const destinazioni = {
    cantiere: `INSERT INTO public.materiali_cantiere(cantiere,quantita,fattura_riga_id) VALUES ('C',1,$1)`,
    impresa: `INSERT INTO public.materiali_impresa(fattura_riga_id,categoria,quantita,unita_misura,prezzo_unitario,totale,created_by,richiesta_id)
      VALUES ($1,'magazzino',1,'PZ',12,12,gen_random_uuid(),gen_random_uuid())`,
    economia: `INSERT INTO public.economia_righe(fattura_riga_id,raccolta_id,ordine,descrizione,unita_misura,quantita,origine,created_by)
      VALUES ($1,gen_random_uuid(),1,'Prova','PZ',1,'fattura',gen_random_uuid())`,
    singolo: `INSERT INTO artecna_addebiti.richieste(richiesta,autore,materiale_id,fattura_riga_id,cantiere_id,variante_id,lavorazione_id,quantita,netto,input,snapshot)
      VALUES (gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),$1,gen_random_uuid(),gen_random_uuid(),1,1,1,'{}','{}')`,
    multiplo: `INSERT INTO artecna_addebiti.righe_gruppo(richiesta,materiale_id,fattura_riga_id,cantiere_id,variante_id,lavorazione_id,quantita,netto,snapshot)
      VALUES ('${gruppo}',gen_random_uuid(),$1,gen_random_uuid(),gen_random_uuid(),1,1,1,'{}')`,
    rettifica: `INSERT INTO public.fornitori_rettifiche(nota_id,nota_riga_id,origine_id,origine_riga_id,categoria,quantita,importo_netto,importo_costo,
      data_nota,richiesta_id,richiesta,fotografia,created_by)
      VALUES (gen_random_uuid(),$2,gen_random_uuid(),$1,'magazzino',1,-1,-1,current_date,gen_random_uuid(),'{}','{}',gen_random_uuid())`,
  }
  await t.test('blocca solo la riga attiva, protegge riferimenti, valori, cancellazione e collegamenti successivi', async () => {
    for (const q of Object.values(destinazioni)) {
      await assert.rejects(db.query(q, q===destinazioni.rettifica ? [righe[0],righe[2]] : [righe[0]]), {code:'23514'})
    }
    await assert.rejects(db.query(destinazioni.rettifica,[righe[3],righe[1]]),{code:'23514'})
    for (const campo of ["categoria_economica='magazzino'","cantiere='Cambio'","totale_riga=20",
      "descrizione='Modificata'",'quantita=3','prezzo_unitario=5','fattura_id=gen_random_uuid()','id=gen_random_uuid()']) {
      await assert.rejects(db.query('UPDATE public.fatture_fornitori_righe SET ' + campo + ' WHERE id=$1',[righe[0]]),{code:'23514'})
    }
    await assert.rejects(db.query('DELETE FROM public.fatture_fornitori_righe WHERE id=$1',[righe[0]]),{code:'23514'})
    await db.query(`UPDATE public.fatture_fornitori_righe SET stato='assegnata',categoria_economica=categoria_economica,
      cantiere=cantiere WHERE fattura_id=$1`,[fattura])
    await db.query(`UPDATE public.fatture_fornitori_righe SET categoria_economica='spesa_generale' WHERE id=$1`,[righe[2]])
    await db.query('INSERT INTO public.spese_impresa(fattura_id,riga_fattura_id,importo) VALUES ($1,$2,12.34),($1,NULL,5)',[fattura,righe[2]])
    await db.query(destinazioni.cantiere,[null])
    await db.query(destinazioni.cantiere,[righe[3]])
    await assert.rejects(db.query('UPDATE public.materiali_cantiere SET fattura_riga_id=$1 WHERE fattura_riga_id=$2',[righe[0],righe[3]]),{code:'23514'})
    await db.query('DELETE FROM public.fatture_fornitori_righe WHERE id=$1',[righe[23]])
  })
  await t.test('rifiuta storni, TD04, note, rettifiche, economia, addebiti singoli o di gruppo e quote archiviate',async () => {
    const riga = righe[4]
    await db.query("UPDATE public.fatture_fornitori SET tipo_documento='TD04'")
    await assert.rejects(salva(api,{riga}),{code:'23514'})
    await db.query(`UPDATE public.fatture_fornitori SET tipo_documento='TD01',xml_testo=
      '<FatturaElettronicaBody><DatiGeneraliDocumento><TipoDocumento>TD04</TipoDocumento></DatiGeneraliDocumento></FatturaElettronicaBody>'`)
    await assert.rejects(salva(api,{riga}),{code:'23514'})
    await db.query("UPDATE public.fatture_fornitori SET xml_testo=NULL")
    await db.query("UPDATE public.fatture_fornitori_righe SET categoria_economica='storno_escluso' WHERE id=$1",[riga])
    await assert.rejects(salva(api,{riga,categoria:'storno_escluso'}),{code:'23514'})
    await db.query('UPDATE public.fatture_fornitori_righe SET totale_riga=-1 WHERE id=$1',[righe[5]])
    await assert.rejects(salva(api,{riga:righe[5],totale:-1}),{code:'23514'})
    await db.query(destinazioni.rettifica,[righe[6],righe[7]])
    await db.query(destinazioni.economia,[righe[8]])
    await db.query(destinazioni.singolo,[righe[9]])
    await db.query(destinazioni.multiplo,[righe[10]])
    await db.query(`INSERT INTO artecna_contabilita.archivio_quote(tipo,fattura_riga_id,quantita,netto,costo,descrizione)
      VALUES ('materiale',$1,1,12,12,'Storico')`,[righe[11]])
    for (const n of [6,7,8,9,10,11]) {
      await assert.rejects(salva(api,{riga:righe[n],assegnata:[8,11].includes(n) ? 1 : 0}), {code:'23514'})
    }
  })
  await t.test('ripristino reversibile, lettura delle ultime revisioni e riapertura dei collegamenti', async () => {
    const annulla = {tipo:'ripristina',revisione:2,quota:null,iva:null,costo:null,uscita:null}
    await assert.rejects(salva(api,{...annulla,quota:0}),{code:'23514'})
    const esito = await salva(api,annulla)
    assert.equal(esito.revisione,3)
    assert.deepEqual((await leggiTutte(api)).find(r=>r.riga_id===righe[0]), esito)
    assert.deepEqual((await leggiFattura(api)).find(r=>r.riga_id===righe[0]).storico.map(r=>r.revisione), [3,2,1])
    assert.deepEqual(await quote(api),[{riga_id:righe[1],quota:0,tipo:'da_verificare'}])
    await assert.rejects(salva(api,{...annulla,revisione:3}),{code:'22023'})
    await db.query(destinazioni.impresa,[righe[0]])
    await salva(api,{revisione:3,assegnata:1})
    assert.equal((await quote(api)).length,2)
  })
  await t.test('due connessioni, lock in entrambe le direzioni, revisioni obsolete e righe indipendenti',async () => {
    const secondo = await utente(titolare)
    const riga = righe[12]
    await api.query('BEGIN')
    await salva(api,{riga})
    await assert.rejects(salva(secondo,{riga}),{code:'55P03'})
    await assert.rejects(db.query(destinazioni.economia,[riga]),{code:'55P03'})
    await salva(secondo,{riga:righe[13]})
    await api.query('COMMIT')
    await assert.rejects(salva(secondo,{riga}),{code:'40001'})
    await assert.rejects(db.query(destinazioni.economia,[riga]),{code:'23514'})
    await db.query('BEGIN')
    await db.query(destinazioni.cantiere,[righe[14]])
    await assert.rejects(salva(secondo,{riga:righe[14]}),{code:'55P03'})
    await db.query('COMMIT')
    await assert.rejects(salva(secondo,{riga:righe[14]}),{code:'40001'})
    await salva(secondo,{riga:righe[14],assegnata:1})
  })
  await t.test('lotto amministrativo atomico senza sessione fittizia, nessun residuo dopo un errore',async () => {
    await db.query('BEGIN')
    await salva(db,{riga:righe[15]},[impresa,titolare])
    await assert.rejects(salva(db,{riga:righe[16],totale:100},[impresa,titolare]),{code:'40001'})
    await db.query('ROLLBACK')
    assert.equal((await leggiTutte(api)).some(r=>r.riga_id===righe[15]),false)
  })
})
