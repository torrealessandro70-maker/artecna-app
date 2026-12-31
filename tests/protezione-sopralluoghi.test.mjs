import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { postgresLocale } from './support/postgresLocale.mjs'

const leggi = file => readFileSync(new URL('../supabase/' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const migrazione = nome => leggi('migrations/' + nome + '.sql')
const base = leggi('validators/cantiere-prerequisiti/baseline.sql')
const imprese = migrazione('20261128000300_incassi_indipendenti_impresa')
const notifiche = migrazione('20261112000400_notifiche_sopralluoghi')
const spese = migrazione('20261231000100_spese_personali')
const catalogo = migrazione('20261108001000_cantiere_hard_delete_runtime_v3')

function estrai(sql, inizio, fine) {
  const da = sql.indexOf(inizio)
  const a = sql.indexOf(fine, da + inizio.length)
  assert.ok(da >= 0 && a > da, 'Definizione SQL mancante per ' + inizio)
  return sql.slice(da, a + fine.length)
}
const tabella = nome => estrai(base, 'CREATE TABLE "public"."' + nome + '"(', ');')
const funzione = nome => estrai(base, 'CREATE OR REPLACE FUNCTION ' + nome + '(', '$function$\n;')

// Stessi controlli dell'applicazione, nessun accesso al database remoto.
const schema = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE ROLE authenticator NOINHERIT; GRANT anon, authenticated, service_role TO authenticator;
  CREATE SCHEMA auth; CREATE SCHEMA artecna_notifiche; CREATE SCHEMA artecna_guardie;
  CREATE SCHEMA artecna_contabilita; CREATE SCHEMA artecna_distruzione; CREATE SCHEMA artecna_rapportini;
  CREATE FUNCTION auth.uid() RETURNS uuid STABLE LANGUAGE sql AS $$
    SELECT (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid
  $$;
  GRANT USAGE ON SCHEMA auth TO authenticated;
  ${['utenti_impresa','sopralluoghi','foto_sopralluogo','note_sopralluogo'].map(tabella).join('\n')}
  ALTER TABLE public.sopralluoghi ADD PRIMARY KEY(id);
  ALTER TABLE public.foto_sopralluogo ADD PRIMARY KEY(id);
  ${estrai(base, 'ALTER TABLE public.foto_sopralluogo ADD CONSTRAINT "foto_sopralluogo_sopralluogo_id_fkey"', ';')}
  GRANT ALL ON public.sopralluoghi, public.foto_sopralluogo TO anon, authenticated, service_role;
  GRANT SELECT, INSERT, UPDATE ON public.note_sopralluogo TO authenticated;
  ${estrai(imprese, 'CREATE TABLE artecna_contabilita.imprese_contabili(', ');')}
  ${estrai(imprese, 'CREATE TABLE artecna_contabilita.operatori_contabili(', ');')}
  ${funzione('artecna_guardie.utente_jwt_corrente')}
  ${funzione('artecna_guardie.utente_puo_operare_impresa')}
  ${estrai(imprese, 'CREATE FUNCTION artecna_contabilita.ha_impresa(', 'RETURN artecna_guardie.utente_jwt_corrente(); END $$;')}
  ${estrai(spese, 'CREATE FUNCTION artecna_guardie.impresa_spese_personali()', 'END $$;')}
  ${funzione('public.quaderno_target_accessibile')}
  ${funzione('public.salva_nota_quaderno')}
  ${estrai(notifiche, 'CREATE FUNCTION artecna_notifiche.puo_ricevere_sopralluoghi(', '$$;')}
  REVOKE ALL ON FUNCTION public.quaderno_target_accessibile(text), public.salva_nota_quaderno(text,jsonb,timestamptz),
    artecna_notifiche.puo_ricevere_sopralluoghi(uuid) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.quaderno_target_accessibile(text), public.salva_nota_quaderno(text,jsonb,timestamptz) TO authenticated;
  CREATE TABLE artecna_distruzione.hard_delete_runtime_queries(kind text,seq int);
  CREATE TABLE artecna_distruzione.hard_delete_catalog_expected(signature text);
  ${estrai(catalogo, 'CREATE OR REPLACE FUNCTION artecna_distruzione.hard_delete_catalog()', '$v3$;')}
`

const uno = async (client, sql, parametri) => (await client.query(sql, parametri)).rows[0]
const negato = richiesta => assert.rejects(richiesta, {code:'42501'})
const tabelle = ['public.sopralluoghi','public.foto_sopralluogo']

test('PostgreSQL 17 · archivio sopralluoghi e foto originali', async t => {
  const connetti = await postgresLocale(t)
  const db = await connetti()
  const titolare = randomUUID(), altro = randomUUID(), impresa = randomUUID()
  const scheda = randomUUID(), foto = randomUUID()
  await db.query(schema)
  await db.query(migrazione('20261231000600_anteprime_sopralluoghi'))
  await db.query(`INSERT INTO public.utenti_impresa(user_id,ruolo,attivo)
    VALUES ($1,'titolare',true),($2,'collaboratore',false)`,[titolare,altro])
  await db.query(`INSERT INTO artecna_contabilita.imprese_contabili(id,progetto,denominazione,origine)
    VALUES ($1,'locale','Prova','test')`,[impresa])
  await db.query(`INSERT INTO artecna_contabilita.operatori_contabili(impresa_id,user_id)
    VALUES ($1,$2),($1,$3)`,[impresa,titolare,altro])
  await db.query("INSERT INTO public.sopralluoghi(id,cliente) VALUES ($1,'Prova')",[scheda])
  await db.query("INSERT INTO public.foto_sopralluogo(id,sopralluogo_id,immagine_base64) VALUES ($1,$2,'originale')",[foto,scheda])

  const dati = () => uno(db, `SELECT (SELECT jsonb_agg(s) FROM public.sopralluoghi s) schede,
    (SELECT jsonb_agg(f) FROM public.foto_sopralluogo f) foto`)
  const firme = () => uno(db, `SELECT signature, artecna_distruzione.hard_delete_catalog() attuale
    FROM artecna_distruzione.hard_delete_catalog_expected`)
  const prima = await dati()
  await db.query('INSERT INTO artecna_distruzione.hard_delete_catalog_expected SELECT artecna_distruzione.hard_delete_catalog()')
  const sql = migrazione('20261231000800_protezione_sopralluoghi')

  await t.test('Se il catalogo è allineato, interrompe senza modificare firme, permessi o dati', async () => {
    const iniziali = await firme()
    assert.equal(iniziali.signature, iniziali.attuale)
    await assert.rejects(db.query(sql), {code:'P0001', message:/catalogo/i})
    await db.query('ROLLBACK')
    assert.deepEqual(await firme(), iniziali)
    assert.deepEqual(await dati(), prima)
  })

  await db.query("UPDATE artecna_distruzione.hard_delete_catalog_expected SET signature=md5('divergenza preesistente')")
  await t.test('Un permesso mancante al controllo finale annulla anche le modifiche già eseguite', async () => {
    await db.query('REVOKE INSERT ON public.foto_sopralluogo FROM authenticated')
    const firmePrima = await firme()
    await assert.rejects(db.query(sql), {code:'P0001', message:/Verifica dei permessi/})
    await db.query('ROLLBACK')
    assert.deepEqual(await firme(), firmePrima)
    assert.equal((await uno(db, "SELECT count(*)::int n FROM pg_policy WHERE polrelid IN ('public.sopralluoghi'::regclass,'public.foto_sopralluogo'::regclass)")).n, 0)
    assert.deepEqual(await dati(), prima)
    await db.query('GRANT INSERT ON public.foto_sopralluogo TO authenticated')
  })
  const precedente = await firme()
  await db.query(sql)

  await t.test('Protegge entrambe le tabelle senza certificare la divergenza né riscrivere gli originali', async () => {
    const dopo = await firme()
    assert.equal(dopo.signature, precedente.signature)
    assert.notEqual(dopo.attuale, precedente.attuale)
    assert.notEqual(dopo.attuale, dopo.signature)
    assert.deepEqual(await dati(), prima)
    for (const nome of tabelle) {
      assert.deepEqual(await uno(db, `SELECT relrowsecurity,
        has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') anon,
        has_any_column_privilege('anon',oid,'SELECT,INSERT,UPDATE,REFERENCES') colonne,
        has_table_privilege('authenticated',oid,'TRUNCATE,TRIGGER,REFERENCES,MAINTAIN') extra,
        has_table_privilege('service_role',oid,'SELECT') servizio FROM pg_class WHERE oid=$1::regclass`,[nome]),
      {relrowsecurity:true,anon:false,colonne:false,extra:false,servizio:true})
    }
  })

  const sessione = async (ruolo, id, anonimo=false) => {
    const client = await connetti()
    await client.query('SET SESSION AUTHORIZATION authenticator')
    await client.query('SET ROLE ' + ruolo)
    await client.query("SELECT set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:ruolo,sub:id,is_anonymous:anonimo})])
    return client
  }
  const tit = await sessione('authenticated',titolare)
  // Riproduce le altre liste vuote dell'avvio e usa la RPC reale per le schede.
  const avvio = migrazione('20261231000700_sincronizza_avvio')
  const liste = [...avvio.matchAll(/\('(\w+)', '(\w+)', '(?:asc|desc)'\)/g)]
  assert.equal(liste.length,16)
  for (const [,nome,data] of liste) {
    if (nome !== 'sopralluoghi') await db.query(`CREATE TABLE public.${nome} (id uuid PRIMARY KEY, ${data} timestamptz);
      GRANT SELECT ON public.${nome} TO authenticated`)
  }
  await db.query(avvio)
  const sincronizza = client => uno(client,"SELECT public.sincronizza_avvio_artecna('{}')->'elenchi'->'sopralluoghi' dati")
  await t.test('La sincronizzazione include la scheda visibile al titolare', async () => {
    const {dati} = await sincronizza(tit)
    assert.deepEqual(dati.map(r => JSON.parse(r).id), [scheda])
  })
  const avvisi = async id => (await uno(db,'SELECT artecna_notifiche.puo_ricevere_sopralluoghi($1) ok',[id])).ok
  const quaderno = (client,id=scheda) => uno(client,'SELECT public.quaderno_target_accessibile($1) ok',[id])
  const nota = client => uno(client,`SELECT public.salva_nota_quaderno($1,'{"testo":"Prova","disegni":[],"checklist":[]}',null) nota`,[scheda])
  const leggi = client => uno(client,'SELECT public.leggi_anteprima_sopralluogo($1,$2) esito',[foto,scheda])

  await t.test('Nessuna operazione anonima, neanche con un identificativo valido', async () => {
    const anon = await sessione('anon',titolare)
    for (const nome of tabelle) {
      for (const operazione of [`SELECT * FROM ${nome}`, `INSERT INTO ${nome} DEFAULT VALUES`,
        `UPDATE ${nome} SET id=id`, `DELETE FROM ${nome}`]) await negato(anon.query(operazione))
    }
    await negato(quaderno(anon))
    await negato(sincronizza(anon))
    await negato(leggi(anon))
  })

  await t.test('Il titolare può creare, aggiornare, firmare e rimuovere una scheda con foto', async () => {
    const s = await uno(tit,"INSERT INTO public.sopralluoghi(cliente) VALUES ('Nuovo') RETURNING id")
    const f = await uno(tit,"INSERT INTO public.foto_sopralluogo(sopralluogo_id,immagine_base64) VALUES ($1,'foto') RETURNING id",[s.id])
    assert.equal((await tit.query("UPDATE public.sopralluoghi SET firma_cliente='firma' WHERE id=$1",[s.id])).rowCount,1)
    assert.equal((await tit.query("UPDATE public.foto_sopralluogo SET tag='tag' WHERE id=$1",[f.id])).rowCount,1)
    assert.equal((await tit.query('DELETE FROM public.foto_sopralluogo WHERE id=$1',[f.id])).rowCount,1)
    assert.equal((await tit.query('DELETE FROM public.sopralluoghi WHERE id=$1',[s.id])).rowCount,1)
    await negato(tit.query('TRUNCATE public.foto_sopralluogo'))
    assert.deepEqual(await dati(),prima)
  })

  await t.test('Il titolare salva una nota e ritrova la miniatura privata. Gli avvisi verificano il destinatario', async () => {
    assert.equal((await quaderno(tit)).ok,true)
    assert.equal((await quaderno(tit,randomUUID())).ok,false)
    assert.equal((await nota(tit)).nota.testo,'Prova')
    assert.equal(await avvisi(titolare),true)
    assert.equal(await avvisi(altro),false)
    const {esito} = await leggi(tit)
    assert.equal(esito.originale,'originale')
    const webp = Buffer.from('RIFF0000WEBP00000000').toString('base64')
    assert.equal((await uno(tit,'SELECT public.salva_anteprima_sopralluogo($1,$2,$3,$4) ok',[foto,scheda,esito.versione,webp])).ok,true)
    assert.deepEqual((await leggi(tit)).esito,{webp})
  })

  // Simula un chiamante privilegiato del Quaderno, come il preflight del sopralluogo.
  await db.query(`CREATE FUNCTION public.prova_richiamo(text) RETURNS boolean LANGUAGE sql STABLE
    SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$ SELECT public.quaderno_target_accessibile($1) $$`)
  await t.test('La sessione anonima autenticata non accede nemmeno tramite il Quaderno privilegiato', async () => {
    const anonimo = await sessione('authenticated',titolare,true)
    for (const nome of tabelle) {
      assert.equal((await anonimo.query(`SELECT * FROM ${nome}`)).rowCount,0)
      assert.equal((await anonimo.query(`UPDATE ${nome} SET id=id`)).rowCount,0)
      assert.equal((await anonimo.query(`DELETE FROM ${nome}`)).rowCount,0)
      await negato(anonimo.query(`INSERT INTO ${nome} DEFAULT VALUES`))
    }
    assert.equal((await leggi(anonimo)).esito,null)
    assert.equal((await quaderno(anonimo)).ok,false)
    await negato(nota(anonimo))
    const richiamo = client => uno(client,'SELECT public.prova_richiamo($1) ok',[scheda])
    assert.equal((await richiamo(tit)).ok,true)
    assert.equal((await richiamo(anonimo)).ok,false)
  })

  const inaccessibile = async client => {
    await negato(sincronizza(client))
    for (const nome of tabelle) {
      await negato(client.query(`SELECT * FROM ${nome}`))
      await negato(client.query(`INSERT INTO ${nome} DEFAULT VALUES`))
      await negato(client.query(`UPDATE ${nome} SET id=id`))
      await negato(client.query(`DELETE FROM ${nome}`))
    }
    await negato(leggi(client))
    await negato(nota(client))
    await negato(uno(client,'SELECT public.prova_richiamo($1)',[scheda]))
  }
  await t.test('Nega utenti estranei e collaboratori anche con accesso contabile', async () => {
    await inaccessibile(await sessione('authenticated',randomUUID()))
    await db.query('UPDATE public.utenti_impresa SET attivo=true WHERE user_id=$1',[altro])
    await inaccessibile(await sessione('authenticated',altro))
    assert.equal(await avvisi(altro),false)
    assert.equal(await avvisi(titolare),true)
  })
  await t.test('La revoca è immediata anche a sessione aperta e con anteprima già salvata', async () => {
    for (const tabella of ['public.utenti_impresa','artecna_contabilita.operatori_contabili']) {
      await db.query(`UPDATE ${tabella} SET attivo=false WHERE user_id=$1`,[titolare])
      await inaccessibile(tit)
      assert.equal(await avvisi(titolare),false)
      await db.query(`UPDATE ${tabella} SET attivo=true WHERE user_id=$1`,[titolare])
      assert.equal(await avvisi(titolare),true)
    }
  })
  await t.test('Con due imprese si fermano archivio, anteprime, Quaderno e avvisi', async () => {
    await db.query("INSERT INTO artecna_contabilita.imprese_contabili(progetto,denominazione,origine) VALUES ('seconda','Altra','test')")
    await inaccessibile(tit)
    assert.equal(await avvisi(titolare),false)
    assert.deepEqual(await dati(),prima)
  })
})
