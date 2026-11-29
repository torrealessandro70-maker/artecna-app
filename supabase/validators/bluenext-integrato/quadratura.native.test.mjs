import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { openFixture, syntheticXml, hash, uuid } from './fixture-autorizzazioni-reali.mjs'
const { ids } = createRequire(import.meta.url)('../riconciliazione-unificata/fixture.cjs')
const migration = fs.readFileSync('supabase/migrations/20261128000200_quadratura_storici_notifiche.sql', 'utf8')
const evidence = r => r.flatMap(x => x.rows).find(x => x.jsonb_build_object)?.jsonb_build_object

test('Quadratura e recupero storici: PostgreSQL isolato, stessi writer e autorizzazioni', async t => {
  const db = await openFixture(), { admin, user, anon, other } = db
  const xml = syntheticXml(), source = { sha256: hash(xml), nome: 'fattura.xml', tipo: 'xml', bytes: Buffer.byteLength(xml), base64: Buffer.from(xml).toString('base64') }
  const docs = [{ xml, nome: 'fattura.xml', xml_sha: hash(xml), problemi: [] }]
  const preview = async (d = docs, c = user) => (await c.query('SELECT public.anteprima_bluenext_integrata($1) x', [JSON.stringify(d)])).rows[0].x
  const confirm = async (d, p, id = uuid(200), sources = [source]) => (await user.query('SELECT public.conferma_bluenext_integrato($1,$2,$3,$4,true,true) x', [id, JSON.stringify(d), JSON.stringify(sources), p.versione])).rows[0].x
  const op = (a = ids.a, f = ids.f, request = uuid(201), reference = 'PROVA-STORICO-UNO', amount = '5000', imprint = hash(xml)) => ({ rpc: 'riconcilia_acconto_fattura', args: { p_richiesta: request, p_fattura: f, p_acconto: a, p_incasso: null, p_nuovo: { importo: amount, data: '2026-11-20', metodo: 'bonifico', riferimento: reference, fonte: 'Documento pagamento sintetico verificato', verificato: true, distinto: false }, p_allocazioni: [{ indice: 0, imponibile: '4545.45' }], p_impronta: imprint, p_fonte_base: 'Contratto sintetico verificato', p_conferma_fiscale: false } })
  const count = async table => Number((await admin.query('SELECT count(*) n FROM ' + table)).rows[0].n)
  const noCash = async () => { await db.resetIntegrated(); await admin.query('DELETE FROM artecna_contabilita.incassi_lordi_clienti') }
  try {
    await t.test('precheck READ ONLY, installazione atomica e 18 impronte immutate', async () => {
      const pre = evidence(await admin.query(fs.readFileSync('supabase/diagnostics/quadratura-storici/precheck.sql', 'utf8')))
      const acl = await admin.query("SELECT oid,proacl::text,proconfig,prosecdef,provolatile,proowner FROM pg_proc WHERE oid IN('public.anteprima_bluenext_integrata(jsonb)'::regprocedure,'artecna_notifiche.riconcilia_acconto_fiscale(uuid,timestamptz)'::regprocedure) ORDER BY oid")
      await admin.query(migration)
      const post = evidence(await admin.query(fs.readFileSync('supabase/diagnostics/quadratura-storici/postcheck.sql', 'utf8')))
      assert.equal(pre.readonly, 'on'); assert.equal(pre.fingerprints.length, 18); assert.deepEqual(post.fingerprints, pre.fingerprints); assert(post.oggetti.every(x => x.conforme))
      const after = await admin.query("SELECT oid,proacl::text,proconfig,prosecdef,provolatile,proowner FROM pg_proc WHERE oid IN('public.anteprima_bluenext_integrata(jsonb)'::regprocedure,'artecna_notifiche.riconcilia_acconto_fiscale(uuid,timestamptz)'::regprocedure) ORDER BY oid")
      assert.deepEqual(after.rows, acl.rows)
    })
    await t.test('ruoli non autorizzati e altri cantieri restano isolati', async () => {
      await assert.rejects(preview(docs, anon), e => e.code === '42501')
      await assert.rejects(preview(docs, other), e => e.code === '42501')
      await assert.rejects(user.query('SELECT * FROM artecna_contabilita.incassi_lordi_clienti'), e => e.code === '42501')
    })
    await t.test('con pagamento verificato esistente propone riuso, nessun recupero storico concorrente', async () => {
      await db.resetIntegrated(); const p = await preview(); assert(p.righe[0].proposta); assert.equal(p.righe[0].storici.length, 0)
    })
    await t.test('senza pagamento propone lo storico senza attestare il lordo o creare cassa', async () => {
      await noCash(); const p = await preview(); assert.equal(p.righe[0].proposta, null); assert.equal(p.righe[0].storici[0].id, ids.a); assert.equal(await count('artecna_contabilita.incassi_lordi_clienti'), 0)
    })
    await t.test('unica conferma storica documentata, residuo zero, SdI e 2000 Economia ancora separati', async () => {
      await user.query("SELECT public.registra_acconto_fiscale($1,0,'incassato','ordinario','2026-11-20','Contratto e incasso sintetici verificati')", [ids.a])
      const dd = [{ ...docs[0], operazioni: [op()] }], p = await preview(dd), before = (await admin.query(`SELECT importo FROM public.acconti_cantiere WHERE id='${uuid(80)}'`)).rows
      const r = await confirm(dd, p); assert(r.confermato); assert.equal(await count('artecna_contabilita.incassi_lordi_clienti'), 1); assert.equal(await count('artecna_contabilita.quote_lorde_clienti'), 1)
      assert.equal(await count('artecna_contabilita.fatture_sdi'), 0)
      assert.deepEqual((await admin.query(`SELECT importo FROM public.acconti_cantiere WHERE id='${uuid(80)}'`)).rows, before)
      const n = (await admin.query(`SELECT titolo,messaggio FROM artecna_notifiche.notifica n JOIN artecna_notifiche.evento_notificabile e ON e.id=n.evento_id WHERE e.record_id='${ids.a}'`)).rows
      // No fiscal attestation is invented: notifications can exist only for explicitly confirmed obligations.
      assert.equal(n.length, 1); assert(n.every(x => x.titolo.startsWith('Fattura presente')))
      const f = (await admin.query(`SELECT totale,importo_incassato FROM public.fatture_emesse WHERE id='${ids.f}'`)).rows[0]; assert.equal(Number(f.totale), 5000); assert.equal(Number(f.importo_incassato), 0)
      const twice = await confirm(dd, p); assert.deepEqual(twice, r); assert.equal(await count('artecna_contabilita.incassi_lordi_clienti'), 1)
    })
    await t.test('reimportazione non duplica quote già attive né pagamento', async () => {
      const p = await preview(); assert.equal(p.righe[0].proposta, null); assert.equal(p.righe[0].storici.length, 0)
      await confirm(docs, p, uuid(202)); assert.equal(await count('artecna_contabilita.incassi_lordi_clienti'), 1); assert.equal(await count('artecna_contabilita.quote_lorde_clienti'), 1)
    })
    await t.test('fallimento nell’operazione storica esegue rollback anche delle fonti fiscali', async () => {
      await noCash(); const bad = op(); bad.args.p_nuovo.verificato = false
      const dd = [{ ...docs[0], operazioni: [bad] }], p = await preview(dd)
      await assert.rejects(confirm(dd, p, uuid(203)))
      assert.equal(await count('artecna_contabilita.incassi_lordi_clienti'), 0); assert.equal(await count('artecna_contabilita.bluenext_fonti'), 0); assert.equal(await count('artecna_contabilita.attribuzioni_clienti'), 0)
    })
    await t.test('dati concorrenti invalidano anteprima, senza escalation o nuovo pagamento', async () => {
      const dd = [{ ...docs[0], operazioni: [op()] }], p = await preview(dd)
      await admin.query(`UPDATE public.acconti_cantiere SET descrizione='Descrizione concorrente' WHERE id='${ids.a}'`)
      await assert.rejects(confirm(dd, p, uuid(204)), e => e.code === '40001')
      assert.equal(await count('artecna_contabilita.incassi_lordi_clienti'), 0)
    })
    await t.test('ambiguità, quote preesistenti ed Economia escluse dal recupero automatico', async () => {
      await noCash(); await admin.query(`UPDATE public.acconti_cantiere SET importo=4545.45 WHERE id='${ids.a2}'`)
      assert.equal((await preview()).righe[0].storici.length, 2)
      await admin.query(`UPDATE public.acconti_cantiere SET data_incasso=NULL WHERE id='${ids.a}'`)
      assert.equal((await preview()).righe[0].storici.length, 1)
    })
    await t.test('due storici documentati in un lotto, conferma unica e nessuna duplicazione', async () => {
      await noCash(); await admin.query(`UPDATE public.acconti_cantiere SET importo=4545.45,data_incasso='2026-11-20' WHERE id='${ids.a2}'`)
      const xml2 = syntheticXml('18'), source2 = { ...source, nome: 'fattura18.xml', sha256: hash(xml2), bytes: Buffer.byteLength(xml2), base64: Buffer.from(xml2).toString('base64') }
      const dd = [{ ...docs[0], operazioni: [op()] }, { xml: xml2, nome: 'fattura18.xml', xml_sha: hash(xml2), problemi: [], operazioni: [op(ids.a2, ids.f2, uuid(211), 'PROVA-STORICO-DUE', '5000', hash(xml2))] }]
      const p = await preview(dd), r = await confirm(dd, p, uuid(210), [source,source2]); assert(r.confermato)
      assert.equal(await count('artecna_contabilita.incassi_lordi_clienti'), 2); assert.equal(await count('artecna_contabilita.attribuzioni_clienti'), 2)
      await confirm(dd, p, uuid(210), [source,source2]); assert.equal(await count('artecna_contabilita.incassi_lordi_clienti'), 2)
    })
    await t.test('errore nel secondo elemento: rollback anche del primo pagamento del lotto', async () => {
      await noCash(); await admin.query(`UPDATE public.acconti_cantiere SET importo=4545.45,data_incasso='2026-11-20' WHERE id='${ids.a2}'`)
      const xml2 = syntheticXml('18'), source2 = { ...source, nome: 'fattura18.xml', sha256: hash(xml2), bytes: Buffer.byteLength(xml2), base64: Buffer.from(xml2).toString('base64') }
      const dd = [{ ...docs[0], operazioni: [op()] }, { xml: xml2, nome: 'fattura18.xml', xml_sha: hash(xml2), problemi: [], operazioni: [op(ids.a2, ids.f2, uuid(221), 'PROVA-STORICO-DUE', '4999', hash(xml2))] }]
      await assert.rejects(confirm(dd, await preview(dd), uuid(220), [source,source2])); assert.equal(await count('artecna_contabilita.incassi_lordi_clienti'), 0); assert.equal(await count('artecna_contabilita.bluenext_fonti'), 0)
    })
    await t.test('seconda applicazione migrazione rifiutata senza modificare gli oggetti', async () => {
      await assert.rejects(admin.query(migration), e => e.message.includes('STOP_DIPENDENZA_DIVERGENTE'))
      await admin.query('ROLLBACK')
      const post = evidence(await admin.query(fs.readFileSync('supabase/diagnostics/quadratura-storici/postcheck.sql','utf8'))); assert(post.oggetti.every(x => x.conforme))
    })
    await t.test('proposta di recupero ripristina soltanto le definizioni e conserva gli storici', async () => {
      const before = evidence(await admin.query(fs.readFileSync('supabase/diagnostics/quadratura-storici/postcheck.sql','utf8')))
      await admin.query(fs.readFileSync('supabase/diagnostics/quadratura-storici/recovery-PROPOSAL.sql','utf8'))
      const after = evidence(await admin.query(fs.readFileSync('supabase/diagnostics/quadratura-storici/precheck.sql','utf8')))
      assert.deepEqual(after.fingerprints, before.fingerprints)
    })
    await t.test('scrittura concorrente impedisce acquisizione baseline: STOP e rollback senza modifiche', async () => {
      const concurrent = await db.connect()
      await concurrent.query('BEGIN');await concurrent.query(`UPDATE public.acconti_cantiere SET descrizione=descrizione WHERE id='${ids.a}'`)
      try { await assert.rejects(admin.query(migration), e => e.code === '55P03') }
      finally { await admin.query('ROLLBACK'); await concurrent.query('ROLLBACK') }
      const after = evidence(await admin.query(fs.readFileSync('supabase/diagnostics/quadratura-storici/precheck.sql','utf8'))); assert.equal(after.fingerprints.length,18)
    })
  } finally { await db.close() }
})
