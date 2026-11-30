import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { openFixture, sqlRpc, migration, company, otherCompany, id } from './fixture.mjs'

test('M1 reader: native PostgreSQL, Production table restrictions, additive preservation and owner isolation', async t => {
  const db = await openFixture(), user = await db.connect('authenticated'), other = await db.connect('authenticated', db.ids.other), anon = await db.connect('anon')
  const snapshot = () => db.admin.query(`SELECT 'prestazioni' name,encode(sha256(convert_to(string_agg(to_jsonb(p)::text,E'\n' ORDER BY id),'UTF8')),'hex') hash FROM public.rapportino_prestazioni p
    UNION ALL SELECT 'fatture',encode(sha256(convert_to(string_agg(to_jsonb(f)::text,E'\n' ORDER BY id),'UTF8')),'hex') FROM public.fatture_emesse f
    UNION ALL SELECT 'rapportini',encode(sha256(convert_to(string_agg(to_jsonb(r)::text,E'\n' ORDER BY id),'UTF8')),'hex') FROM public.rapportini r
    UNION ALL SELECT 'acl',md5(string_agg(oid::text||coalesce(relacl::text,'NULL')||relrowsecurity::text,E'\n' ORDER BY oid)) FROM pg_class WHERE oid IN('public.rapportini'::regclass,'public.rapportino_prestazioni'::regclass) ORDER BY name`).then(r => r.rows)
  try {
    const before = await snapshot(), version = (await db.admin.query('SHOW server_version')).rows[0].server_version
    assert.match(version, /^(17|18)\./)
    t.diagnostic(`Local native PostgreSQL ${version}; exact Production version requires the later authorized precheck.`)
    await t.test('installation rollback before COMMIT leaves no function or row changes', async () => {
      const source = fs.readFileSync(migration, 'utf8').replace(/COMMIT;\s*$/, () => "DO $$ BEGIN RAISE EXCEPTION 'synthetic rollback'; END $$; COMMIT;")
      await assert.rejects(db.admin.query(source), /synthetic rollback/); await db.admin.query('ROLLBACK')
      assert.equal((await db.admin.query("SELECT to_regprocedure('public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)') f")).rows[0].f, null)
      assert.deepEqual(await snapshot(), before)
    })
    await db.admin.query(fs.readFileSync(migration, 'utf8'))
    await t.test('additive install preserves rows and table ACL/RLS', async () => assert.deepEqual(await snapshot(), before))
    await t.test('no direct SELECT or anon EXECUTE', async () => {
      await assert.rejects(user.query('SELECT * FROM public.rapportino_prestazioni'), e => e.code === '42501')
      await assert.rejects(sqlRpc(anon), e => e.code === '42501')
    })
    let first
    await t.test('owner READ ONLY: all 108 authorized prestations, removed separate, no personal data', async () => {
      await user.query('BEGIN READ ONLY'); first = await sqlRpc(user); await user.query('ROLLBACK')
      assert.equal(first.totale, 108); assert.equal(first.righe.length, 108); assert.equal(first.attive, 102); assert.equal(first.rimosse, 6); assert.equal(first.incomplete, 0)
      assert.equal(first.successivo, null); assert(!JSON.stringify(first).match(/operaio_nome|pin|foto|nota/))
    })
    await t.test('owner identity, active membership and company UUID enforced', async () => {
      await assert.rejects(sqlRpc(user, { p_impresa: otherCompany }), e => e.code === '42501')
      assert.equal((await sqlRpc(other, { p_impresa: otherCompany })).totale, 1)
      await db.admin.query("UPDATE public.utenti_impresa SET ruolo='operaio' WHERE user_id=$1", [db.ids.user])
      await assert.rejects(sqlRpc(user), e => e.code === '42501')
      await db.admin.query("UPDATE public.utenti_impresa SET ruolo='titolare',attivo=false WHERE user_id=$1", [db.ids.user])
      await assert.rejects(sqlRpc(user), e => e.code === '42501')
      await db.admin.query('UPDATE public.utenti_impresa SET attivo=true WHERE user_id=$1', [db.ids.user])
    })
    await t.test('deterministic complete pagination and foreign cursor refused', async () => {
      let page = await sqlRpc(user, { p_limite: 7 }), all = [...page.righe]
      while (page.successivo) { page = await sqlRpc(user, { p_impresa: company, p_cursore: page.successivo, p_impronta: page.impronta, p_limite: 7 }); all.push(...page.righe) }
      assert.equal(all.length, 108); assert.equal(new Set(all.map(r => r.id)).size, 108)
      await assert.rejects(sqlRpc(user, { p_cursore: id(998), p_impronta: first.impronta }), e => e.code === '40001')
      await assert.rejects(sqlRpc(user, { p_limite: 251 }), e => e.code === '22023')
    })
    await t.test('current hourly cost never changes historical read', async () => {
      await db.admin.query('UPDATE public.operai SET costo_orario=10000')
      assert.equal((await sqlRpc(user)).impronta, first.impronta)
    })
    await t.test('round once per report, excluding removed rows', async () => {
      const three = first.righe.filter(r => r.rapportino_id === id(101))
      assert.equal(three.length, 3); assert(three.every(r => r.importo_rapporto === '0.50'))
      const removed = first.righe.filter(r => r.rapportino_id === id(100))
      assert.equal(removed[0].eleggibile, false); assert(removed.every(r => r.importo_rapporto === '0.33'))
    })
    await t.test('concurrent modification with same count invalidates continuation, no retry', async () => {
      const a = await sqlRpc(user, { p_limite: 3 })
      await db.admin.query('UPDATE public.rapportino_prestazioni SET costo_orario_interno_storico=11,revisione=1 WHERE id=$1', [id(9)])
      await assert.rejects(sqlRpc(user, { p_cursore: a.successivo, p_impronta: a.impronta }), e => e.code === '40001')
      await db.admin.query('UPDATE public.rapportino_prestazioni SET costo_orario_interno_storico=10,revisione=0 WHERE id=$1', [id(9)])
    })
    await t.test('missing historic cost is incomplete, not zero or current wage', async () => {
      await db.admin.query('UPDATE public.rapportino_prestazioni SET costo_orario_interno_storico=NULL WHERE id=$1', [id(2)])
      const a = await sqlRpc(user); assert.equal(a.incomplete, 1); assert.equal(a.righe.find(r => r.id === id(2)).importo_rapporto, null)
      await db.admin.query('UPDATE public.rapportino_prestazioni SET costo_orario_interno_storico=10 WHERE id=$1', [id(2)])
    })
    await t.test('no writes by any RPC call and no additional table grants', async () => assert.deepEqual(await snapshot(), before))
  } finally { await db.close() }
})
