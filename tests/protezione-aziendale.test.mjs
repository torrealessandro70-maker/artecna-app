import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { postgresLocale } from './support/postgresLocale.mjs'

const leggi = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const migrazione = nome => leggi('supabase/migrations/' + nome + '.sql')
const base = leggi('supabase/validators/cantiere-prerequisiti/baseline.sql')
const imprese = migrazione('20261128000300_incassi_indipendenti_impresa')
const spese = migrazione('20261231000100_spese_personali')
const catalogo = migrazione('20261108001000_cantiere_hard_delete_runtime_v3')
const { relations } = JSON.parse(leggi('app/engines/preventivo-generation/production-cleanup.fixture.json'))

function estrai(sql, inizio, fine) {
  const da = sql.indexOf(inizio)
  const a = sql.indexOf(fine, da + inizio.length)
  assert.ok(da >= 0 && a > da, 'Definizione SQL mancante per ' + inizio)
  return sql.slice(da, a + fine.length)
}
const tabella = nome => estrai(base, 'CREATE TABLE "public"."' + nome + '"(', ');')
const funzione = nome => estrai(base, 'CREATE OR REPLACE FUNCTION ' + nome + '(', '$function$\n;')

const senzaRls = ['attrezzi_cantiere','cantieri','foto_cantiere','impostazioni_app','materiali_cantiere',
  'operai','pagamenti_operai','preventivi_cantiere','rapportini','timbrature']
const condivise = ['fatture_fornitori','fatture_fornitori_righe','preventivo_lavorazioni','sal_lavorazioni',
  'spese_impresa','prezzi_lavorazioni']
const personali = ['agenda_attivita','note_allegati','note_sopralluogo','quaderno_allegati','quaderno_progetti']
const riservate = ['incassi_non_fatturati','memoria_prezzi','prezziario_sicilia','variante_documenti',
  'variante_lavorazioni','variante_sorgenti','varianti_cantiere']
const tabelle = [...senzaRls,...condivise,...personali,...riservate,'pagamenti_fornitori','utilizzo_ai']
const altre = ['utenti_impresa','utenti_cantiere','sopralluoghi','foto_sopralluogo','fatture_emesse','economia_righe','economia_raccolte']

// Riproduce le policy storiche, comprese quelle inattive prima della migrazione.
// I ruoli e i dati di questa prova esistono soltanto nel cluster temporaneo.
function policy(nome) {
  const comandi = {r:'SELECT',a:'INSERT',w:'UPDATE',d:'DELETE','*':'ALL'}
  const tab = relations.find(r => r.schema==='public' && r.name===nome)
  return tab.policies.map(p => `CREATE POLICY "${p.name.replaceAll('"','""')}" ON public.${nome}
    AS ${p.permissive ? 'PERMISSIVE' : 'RESTRICTIVE'} FOR ${comandi[p.command]} TO ${p.roles.join(',')}
    ${p.using ? 'USING ('+p.using+')' : ''} ${p.check ? 'WITH CHECK ('+p.check+')' : ''};`).join('\n')
}

const schema = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE ROLE authenticator NOINHERIT; GRANT anon, authenticated TO authenticator;
  CREATE ROLE artecna_rapportini_backend LOGIN NOINHERIT;
  CREATE ROLE artecna_materiali_fattura_rpc NOLOGIN NOBYPASSRLS;
  CREATE ROLE artecna_rapportini_rpc NOLOGIN NOBYPASSRLS;
  CREATE SCHEMA auth; CREATE SCHEMA extensions; CREATE SCHEMA artecna_guardie;
  CREATE SCHEMA artecna_contabilita; CREATE SCHEMA artecna_distruzione; CREATE SCHEMA artecna_rapportini;
  CREATE FUNCTION auth.uid() RETURNS uuid STABLE LANGUAGE sql AS $$
    SELECT (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid
  $$;
  CREATE FUNCTION extensions.uuid_generate_v4() RETURNS uuid LANGUAGE sql AS $$ SELECT gen_random_uuid() $$;
  GRANT USAGE ON SCHEMA auth,extensions TO authenticated;
  ${[...tabelle,...altre].map(tabella).join('\n')}
  ${[...tabelle,...altre].filter(n => !senzaRls.includes(n)).map(n => `ALTER TABLE public.${n} ENABLE ROW LEVEL SECURITY;`).join('\n')}
  ALTER TABLE public.cantieri ADD COLUMN contabilita_impresa_id uuid NOT NULL;
  ALTER TABLE public.impostazioni_app ADD UNIQUE(chiave);
  GRANT ALL ON ${tabelle.map(n => 'public.' + n).join(',')} TO anon,authenticated,service_role;
  REVOKE ALL ON public.quaderno_progetti,public.quaderno_allegati FROM anon;
  REVOKE DELETE ON public.cantieri FROM anon,authenticated;
  REVOKE DELETE ON public.quaderno_progetti FROM authenticated;
  REVOKE INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER ON public.pagamenti_fornitori FROM anon,authenticated;
  GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon,authenticated,service_role;
  GRANT SELECT,INSERT,UPDATE,DELETE ON public.sopralluoghi,public.foto_sopralluogo,public.fatture_emesse TO authenticated;
  GRANT SELECT ON public.cantieri,public.fatture_fornitori,public.fatture_fornitori_righe TO artecna_materiali_fattura_rpc;
  GRANT SELECT(id),INSERT ON public.materiali_cantiere TO artecna_materiali_fattura_rpc;
  GRANT SELECT(id) ON public.operai TO artecna_rapportini_rpc;
  GRANT SELECT(id,cantiere_id,data,revisione_prestazioni,versione_materiali,versione_prestazioni),
    UPDATE(revisione_prestazioni,versione_materiali,versione_prestazioni) ON public.rapportini TO artecna_rapportini_rpc;
  ${tabelle.map(policy).join('\n')}
  CREATE POLICY debiti ON public.pagamenti_fornitori FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
  ${estrai(imprese, 'CREATE TABLE artecna_contabilita.imprese_contabili(', ');')}
  ${estrai(imprese, 'CREATE TABLE artecna_contabilita.operatori_contabili(', ');')}
  ${estrai(base, 'CREATE TABLE "artecna_rapportini"."sessioni_portale"(', ');')}
  ${['artecna_guardie.utente_jwt_corrente','artecna_guardie.utente_puo_operare_impresa',
    'artecna_guardie.utente_puo_modificare_cantiere','artecna_rapportini.autorizza','public.verifica_sessione_rapportino'].map(funzione).join('\n')}
  ${funzione('public.valorizza_manodopera_economia')}
  ${funzione('public.leggi_tariffe_manodopera_economia')}
  GRANT EXECUTE ON FUNCTION public.valorizza_manodopera_economia(uuid,numeric,bigint),
    public.leggi_tariffe_manodopera_economia() TO anon,authenticated;
  REVOKE ALL ON FUNCTION public.verifica_sessione_rapportino(text,uuid) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.verifica_sessione_rapportino(text,uuid) TO artecna_rapportini_backend;
  ${estrai(imprese, 'CREATE FUNCTION artecna_contabilita.ha_impresa(', 'RETURN artecna_guardie.utente_jwt_corrente(); END $$;')}
  ${estrai(spese, 'CREATE FUNCTION artecna_guardie.impresa_spese_personali()', 'END $$;')}
  CREATE TABLE artecna_distruzione.hard_delete_runtime_queries(kind text,seq int);
  CREATE TABLE artecna_distruzione.hard_delete_catalog_expected(signature text);
  ${estrai(catalogo, 'CREATE OR REPLACE FUNCTION artecna_distruzione.hard_delete_catalog()', '$v3$;')}
`

const uno = async (client, sql, args) => (await client.query(sql,args)).rows[0]
const negato = richiesta => assert.rejects(richiesta, {code:'42501'})
// RLS può escludere tutte le righe o la guardia può interrompere l'operazione.
async function nessuna(richiesta) {
  try { assert.equal((await richiesta).rowCount,0) }
  catch (errore) { if (errore.code!=='42501') throw errore }
}

test('PostgreSQL 17 · protezione aziendale e compatibilità dei permessi', async t => {
  const connetti = await postgresLocale(t)
  const db = await connetti()
  const titolare = randomUUID(), altro = randomUUID(), impresa = randomUUID(), cantiere = randomUUID()
  const operaio = randomUUID(), rapporto = randomUUID()
  const token = randomUUID().replaceAll('-','').repeat(2)
  await db.query(schema)
  await db.query(migrazione('20261231000600_anteprime_sopralluoghi'))
  await db.query(migrazione('20261231000700_sincronizza_avvio'))
  await db.query(leggi('supabase/traffico/fatture.sql'))
  await db.query(`INSERT INTO public.utenti_impresa(user_id,ruolo,attivo)
    VALUES ($1,'titolare',true),($2,'collaboratore',false)`,[titolare,altro])
  await db.query(`INSERT INTO artecna_contabilita.imprese_contabili(id,progetto,denominazione,origine)
    VALUES ($1,'locale','Prova','test')`,[impresa])
  await db.query(`INSERT INTO artecna_contabilita.operatori_contabili(impresa_id,user_id)
    VALUES ($1,$2),($1,$3)`,[impresa,titolare,altro])
  await db.query("INSERT INTO public.cantieri(id,nome,contabilita_impresa_id) VALUES ($1,'Prova',$2)",[cantiere,impresa])
  await db.query("INSERT INTO public.operai(id,nome,accesso_portale,pin) VALUES ($1,'Prova',true,'4567')",[operaio])
  await db.query("INSERT INTO public.rapportini(id,data,cantiere_id) VALUES ($1,'2026-12-31',$2)",[rapporto,cantiere])
  await db.query("INSERT INTO artecna_rapportini.sessioni_portale(token_sha256,operaio_id,scade_at) VALUES (sha256(convert_to($1,'UTF8')),$2,now()+interval '1 hour')",[token,operaio])
  await db.query(`INSERT INTO public.fatture_fornitori(fornitore) VALUES ('Prova');
    INSERT INTO public.fatture_fornitori_righe(descrizione) VALUES ('Articolo');
    INSERT INTO public.foto_cantiere(cantiere) VALUES ('Prova');
    INSERT INTO public.attrezzi_cantiere(cantiere) VALUES ('Prova');
    INSERT INTO public.materiali_cantiere(cantiere) VALUES ('Prova');
    INSERT INTO public.impostazioni_app(chiave,valore) VALUES ('temaApp','chiaro');
    INSERT INTO public.pagamenti_operai DEFAULT VALUES;
    INSERT INTO public.preventivi_cantiere(cantiere) VALUES ('Prova');
    INSERT INTO public.timbrature(operaio_nome,cantiere,data,stato) VALUES ('Prova','Prova','2026-12-31','chiuso');
    INSERT INTO public.preventivo_lavorazioni(cantiere,descrizione) VALUES ('Prova','Voce');
    INSERT INTO public.sal_lavorazioni(cantiere,descrizione) VALUES ('Prova','Voce');
    INSERT INTO public.prezzi_lavorazioni(tipo_prezzo) VALUES ('regione');
    INSERT INTO public.spese_impresa DEFAULT VALUES;
    INSERT INTO public.memoria_prezzi(descrizione) VALUES ('Riservata');
    INSERT INTO public.incassi_non_fatturati DEFAULT VALUES;
    INSERT INTO public.prezziario_sicilia(descrizione) VALUES ('Riservata')`)
  for (const id of [titolare,altro]) {
    await db.query(`INSERT INTO public.agenda_attivita(user_id,titolo,data,ora_inizio,ora_fine,tipo)
      VALUES ($1,'Prova','2026-12-31','08:00','09:00','test')`,[id])
    await db.query("INSERT INTO public.note_sopralluogo(user_id,sopralluogo_id) VALUES ($1,'Prova')",[id])
    await db.query(`INSERT INTO public.quaderno_progetti(user_id,gestione_copia) VALUES ($1,true),($1,false)`,[id])
    for (const nome of ['note_allegati','quaderno_allegati']) {
      await db.query(`INSERT INTO public.${nome}(user_id,nota_id,nome_file,tipo,storage_path,url)
        VALUES ($1,gen_random_uuid(),'a','img','prova','prova')`,[id])
    }
  }
  await db.query(migrazione('20270101000100_timbra_privata'))
  await db.query(migrazione('20270101000200_portale_legacy_privato'))
  const sql = migrazione('20270101000300_protezione_aziendale')

  const firme = () => uno(db,`SELECT signature,artecna_distruzione.hard_delete_catalog() attuale
    FROM artecna_distruzione.hard_delete_catalog_expected`)
  const dati = () => uno(db,'SELECT ' + tabelle.map(n =>
    `(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id) FROM public.${n} r) AS ${n}`).join(','))
  const prima = await dati()
  await db.query('INSERT INTO artecna_distruzione.hard_delete_catalog_expected SELECT artecna_distruzione.hard_delete_catalog()')
  await t.test('Ferma la migrazione se modificherebbe un catalogo di eliminazione allineato', async () => {
    const iniziali = await firme()
    await assert.rejects(db.query(sql), {code:'P0001',message:/catalogo/i})
    await db.query('ROLLBACK')
    assert.deepEqual(await firme(),iniziali)
  })
  await db.query("UPDATE artecna_distruzione.hard_delete_catalog_expected SET signature=md5('divergenza preesistente')")
  const precedente = await firme()
  await t.test('Un privilegio di colonna residuo fa annullare la migrazione al controllo finale', async () => {
    await db.query('GRANT SELECT(user_id) ON public.utenti_cantiere TO anon')
    await assert.rejects(db.query(sql), {code:'P0001',message:/Privilegi residui per utenti_cantiere/i})
    await db.query('ROLLBACK')
    await db.query('REVOKE SELECT(user_id) ON public.utenti_cantiere FROM anon')
    assert.equal((await uno(db,"SELECT to_regprocedure('public.accesso_aziendale_artecna()') rpc")).rpc,null)
    assert.deepEqual(await firme(),precedente)
    assert.deepEqual(await dati(),prima)
  })
  await db.query(sql)

  const sessione = async (ruolo,id,anonimo=false) => {
    const c = await connetti()
    if (['anon','authenticated'].includes(ruolo)) {
      await c.query('SET SESSION AUTHORIZATION authenticator')
      await c.query('SET ROLE '+ruolo)
      await c.query("SELECT set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:ruolo,sub:id,is_anonymous:anonimo})])
    } else await c.query('SET SESSION AUTHORIZATION '+ruolo)
    return c
  }
  const tit = await sessione('authenticated',titolare)
  const anon = await sessione('anon',titolare)
  const anonConSessione = await sessione('authenticated',titolare,true)
  const estraneo = await sessione('authenticated',randomUUID())
  const tecnico = await sessione('artecna_rapportini_backend')

  await t.test('Dati, firma attesa e blocco di eliminazione restano invariati', async () => {
    const dopo = await firme()
    assert.equal(dopo.signature,precedente.signature)
    assert.notEqual(dopo.attuale,dopo.signature)
    assert.notEqual(dopo.attuale,precedente.attuale)
    assert.deepEqual(await dati(),prima)
  })

  await t.test('Nessuna tabella aziendale leggibile da anon, nessun privilegio di manutenzione per utenti app', async () => {
    assert.equal(tabelle.length,30)
    for (const nome of tabelle) {
      assert.deepEqual(await uno(db,`SELECT relrowsecurity,
        has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') anon,
        has_any_column_privilege('anon',oid,'SELECT,INSERT,UPDATE,REFERENCES') colonne,
        has_table_privilege('authenticated',oid,'TRUNCATE,TRIGGER,REFERENCES,MAINTAIN') extra,
        has_table_privilege('service_role',oid,'SELECT') servizio FROM pg_class WHERE oid=$1::regclass`,['public.'+nome]),
      {relrowsecurity:true,anon:false,colonne:false,extra:false,servizio:true},nome)
      await negato(anon.query(`SELECT * FROM public.${nome}`))
      await negato(tecnico.query(`SELECT * FROM public.${nome}`))
    }
    await negato(anon.query('SELECT * FROM public.artecna_fornitori_sintesi_v1'))
    await negato(tit.query('TRUNCATE public.operai'))
    await negato(tit.query('DELETE FROM public.cantieri'))
    await negato(tit.query('DELETE FROM public.quaderno_progetti'))
    await negato(tit.query('INSERT INTO public.pagamenti_fornitori DEFAULT VALUES'))
  })

  await t.test('Le sequenze consentono soltanto USAGE all’app e le RPC di manodopera richiedono una sessione', async () => {
    for (const nome of ['preventivo_lavorazioni','sal_lavorazioni','impostazioni_app','variante_lavorazioni']) {
      assert.deepEqual(await uno(db,`SELECT has_sequence_privilege('anon',$1,'USAGE,SELECT,UPDATE') anon,
        has_sequence_privilege('authenticated',$1,'USAGE') uso,
        has_sequence_privilege('authenticated',$1,'UPDATE,SELECT') extra,
        has_sequence_privilege('service_role',$1,'UPDATE') servizio`,['public.'+nome+'_id_seq']),
      {anon:false,uso:true,extra:false,servizio:true},nome)
    }
    for (const rpc of ['valorizza_manodopera_economia(uuid,numeric,bigint)','leggi_tariffe_manodopera_economia()']) {
      assert.deepEqual(await uno(db,`SELECT has_function_privilege('anon',$1,'EXECUTE') anon,
        has_function_privilege('authenticated',$1,'EXECUTE') app`,['public.'+rpc]),{anon:false,app:true})
    }
  })

  const inaccessibile = async client => {
    for (const nome of [...senzaRls,...condivise,'artecna_fornitori_sintesi_v1']) {
      await nessuna(client.query(`SELECT * FROM public.${nome}`))
    }
    await negato(client.query("INSERT INTO public.operai(nome) VALUES ('Non ammesso')"))
    await negato(client.query("INSERT INTO public.utilizzo_ai(tipo) VALUES ('rapportino')"))
    await nessuna(client.query("UPDATE public.cantieri SET nome='Non ammesso'"))
    await nessuna(client.query('DELETE FROM public.fatture_fornitori'))
    assert.deepEqual(await dati(),prima)
  }
  await t.test('Nega estranei, sessioni anonime e collaboratori con accesso contabile', async () => {
    await negato(anon.query('SELECT public.accesso_aziendale_artecna()'))
    await negato(estraneo.query('SELECT public.accesso_aziendale_artecna()'))
    assert.equal((await uno(anonConSessione,'SELECT public.accesso_aziendale_artecna() ok')).ok,false)
    await inaccessibile(estraneo)
    await inaccessibile(anonConSessione)
    await db.query('UPDATE public.utenti_impresa SET attivo=true WHERE user_id=$1',[altro])
    await inaccessibile(await sessione('authenticated',altro))
    await db.query('UPDATE public.utenti_impresa SET attivo=false WHERE user_id=$1',[altro])
  })
  await t.test('Il titolare mantiene letture, scritture, vista fornitori e sincronizzazione', async () => {
    assert.equal((await uno(tit,'SELECT public.accesso_aziendale_artecna() ok')).ok,true)
    await negato(tit.query('SELECT * FROM public.utilizzo_ai'))
    await tit.query('BEGIN')
    try {
      for (const nome of [...senzaRls,...condivise,'artecna_fornitori_sintesi_v1']) {
        assert.equal((await tit.query(`SELECT * FROM public.${nome}`)).rowCount,1,nome)
      }
      const {elenchi} = await uno(tit, "SELECT public.sincronizza_avvio_artecna('{}')->'elenchi' elenchi")
      assert.equal(JSON.parse(elenchi.cantieri[0]).id,cantiere)
      assert.equal(JSON.parse(elenchi.operai[0]).id,operaio)
      assert.equal(JSON.parse(elenchi.rapportini[0]).id,rapporto)
      assert.equal((await tit.query("UPDATE public.cantieri SET nome='Aggiornato'")).rowCount,1)
      assert.equal((await tit.query("INSERT INTO public.operai(nome) VALUES ('Nuovo') RETURNING id")).rowCount,1)
      assert.equal((await tit.query("INSERT INTO public.utilizzo_ai(tipo) VALUES ('rapportino')")).rowCount,1)
      await tit.query(`INSERT INTO public.impostazioni_app(chiave,valore) VALUES ('temaApp','scuro')
        ON CONFLICT(chiave) DO UPDATE SET valore=excluded.valore`)
      assert.equal((await uno(tit,'SELECT valore FROM public.impostazioni_app')).valore,'scuro')
      assert.equal((await tit.query('DELETE FROM public.prezzi_lavorazioni')).rowCount,0)
      await tit.query("INSERT INTO public.prezzi_lavorazioni(tipo_prezzo) VALUES ('artecna')")
      assert.equal((await tit.query('DELETE FROM public.prezzi_lavorazioni')).rowCount,1)
      for (const nome of riservate) await nessuna(tit.query(`SELECT * FROM public.${nome}`))
      await negato(tit.query('INSERT INTO public.incassi_non_fatturati DEFAULT VALUES'))
    } finally { await tit.query('ROLLBACK') }
  })

  await t.test('Agenda, note e Quaderno restano individuali, incluse le copie nascoste', async () => {
    for (const nome of personali) {
      const risultato = await tit.query(`SELECT user_id FROM public.${nome}`)
      assert.deepEqual(risultato.rows,[{user_id:titolare}],nome)
      await negato(tit.query(`UPDATE public.${nome} SET user_id=$1`,[altro]))
      await nessuna(anonConSessione.query(`SELECT * FROM public.${nome}`))
    }
  })

  await t.test('Le procedure tecniche conservano i soli privilegi di tabella e colonna preesistenti', async () => {
    const materiali = await sessione('artecna_materiali_fattura_rpc')
    const rapportini = await sessione('artecna_rapportini_rpc')
    for (const nome of ['cantieri','fatture_fornitori','fatture_fornitori_righe']) {
      assert.equal((await materiali.query(`SELECT * FROM public.${nome}`)).rowCount,1)
    }
    await materiali.query('BEGIN')
    try {
      assert.equal((await materiali.query("INSERT INTO public.materiali_cantiere(cantiere) VALUES ('Prova') RETURNING id")).rowCount,1)
    } finally { await materiali.query('ROLLBACK') }
    await negato(materiali.query('SELECT * FROM public.materiali_cantiere'))
    await negato(materiali.query('DELETE FROM public.cantieri'))
    await negato(materiali.query('SELECT * FROM public.operai'))
    assert.equal((await uno(rapportini,'SELECT id FROM public.operai')).id,operaio)
    await rapportini.query('BEGIN')
    try {
      assert.equal((await uno(rapportini,`UPDATE public.rapportini SET revisione_prestazioni=revisione_prestazioni+1
        WHERE id=$1 RETURNING revisione_prestazioni`,[rapporto])).revisione_prestazioni,'1')
    } finally { await rapportini.query('ROLLBACK') }
    await negato(rapportini.query('SELECT pin FROM public.operai'))
    await negato(rapportini.query("UPDATE public.rapportini SET note='Non ammesso'"))
    await negato(rapportini.query('SELECT * FROM public.fatture_fornitori'))
  })

  await t.test('Il backend accede a timbratura e rapportino V0 tramite le sole funzioni dedicate', async () => {
    const richiesta = "SELECT artecna_presenze.timbra('4567','elenco',NULL,repeat('a',64)) AS elenco"
    const lettura = "SELECT artecna_portale_v0.rapportino($1,'leggi',$2) AS esito"
    const args = [token,{cantiere_id:cantiere,rapportino_id:rapporto,data:'2026-12-31'}]
    await negato(tit.query(richiesta))
    await negato(anon.query(richiesta))
    await negato(tit.query(lettura,args))
    await negato(anon.query(lettura,args))
    assert.deepEqual((await uno(tecnico,richiesta)).elenco.cantieri,[{id:cantiere,nome:'Prova'}])
    assert.equal((await uno(tecnico,lettura,args)).esito.rapportino.id,rapporto)
  })

  await t.test('Revoca a sessione aperta, cantieri di un’altra impresa e archivio ambiguo', async () => {
    for (const tabella of ['public.utenti_impresa','artecna_contabilita.operatori_contabili']) {
      await db.query(`UPDATE ${tabella} SET attivo=false WHERE user_id=$1`,[titolare])
      await inaccessibile(tit)
      await db.query(`UPDATE ${tabella} SET attivo=true WHERE user_id=$1`,[titolare])
    }
    const esterna = randomUUID()
    await negato(tit.query('UPDATE public.cantieri SET contabilita_impresa_id=$1',[esterna]))
    await negato(tit.query("INSERT INTO public.cantieri(nome,contabilita_impresa_id) VALUES ('Esterno',$1)",[esterna]))
    await db.query("INSERT INTO public.cantieri(nome,contabilita_impresa_id) VALUES ('Esterno',$1)",[esterna])
    assert.deepEqual((await tit.query('SELECT id FROM public.cantieri')).rows,[{id:cantiere}])
    await db.query('DELETE FROM public.cantieri WHERE contabilita_impresa_id=$1',[esterna])
    await db.query(`INSERT INTO artecna_contabilita.imprese_contabili(id,progetto,denominazione,origine)
      VALUES ($1,'esterna','Altra','test')`,[esterna])
    await inaccessibile(tit)
  })
})
