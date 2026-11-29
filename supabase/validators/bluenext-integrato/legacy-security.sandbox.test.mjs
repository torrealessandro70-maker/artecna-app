import fs from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {openFixture,uuid} from './fixture-autorizzazioni-reali.mjs'
// Experiments only: no SQL from this file is a Production migration or runner.
const install=async db=>{for(const name of ['20261128000200_quadratura_storici_notifiche.sql','20261128000300_incassi_indipendenti_impresa.sql'])await db.admin.query(fs.readFileSync('supabase/migrations/'+name,'utf8'))}
const seed=async db=>db.admin.query('INSERT INTO public.preventivi_cantiere(id,cantiere_id,totale) VALUES($1,$2,100)',[uuid(700),uuid(3)])
test('legacy prototype: enabling RLS alone retains anonymous exposure and breaks authenticated reads',async()=>{
 const db=await openFixture();try{await seed(db);assert((await db.user.query('SELECT id FROM public.cantieri')).rowCount>0)
  await db.admin.query('ALTER TABLE public.cantieri ENABLE ROW LEVEL SECURITY;ALTER TABLE public.preventivi_cantiere ENABLE ROW LEVEL SECURITY')
  assert((await db.anon.query('SELECT id FROM public.cantieri')).rowCount>0)
  assert((await db.anon.query('SELECT id FROM public.preventivi_cantiere')).rowCount>0)
  assert.equal((await db.user.query('SELECT id FROM public.cantieri')).rowCount,0)
 }finally{await db.close()}
})
test('legacy prototype: revoking anonymous SELECT blocks the existing portal read contract',async()=>{
 const db=await openFixture();try{await seed(db);await db.admin.query('REVOKE SELECT ON public.cantieri,public.preventivi_cantiere FROM anon')
  await assert.rejects(db.anon.query('SELECT id,nome FROM public.cantieri LIMIT 1'),e=>e.code==='42501')
  assert((await db.user.query('SELECT id,nome FROM public.cantieri')).rowCount>0)
 }finally{await db.close()}
})
test('legacy prototype: explicit restrictive company scope isolates rows but unresolved documents need a separate plan',async()=>{
 const db=await openFixture();try{
  await seed(db);await install(db);const foreign=uuid(710),site=uuid(711)
  await db.admin.query("INSERT INTO artecna_contabilita.imprese_contabili(id,progetto,denominazione,origine) VALUES($1,'sandbox:legacy','SYN B','Fixture')",[foreign])
  await db.admin.query("INSERT INTO public.utenti_impresa(user_id,attivo,ruolo) VALUES($1,true,'titolare')",[uuid(2)])
  await db.admin.query('INSERT INTO artecna_contabilita.operatori_contabili(impresa_id,user_id) VALUES($1,$2)',[foreign,uuid(2)])
  await db.admin.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[uuid(2)])
  try{await db.admin.query("INSERT INTO public.cantieri(id,nome,contabilita_impresa_id) VALUES($1,'SYN B',$2)",[site,foreign])}finally{await db.admin.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[uuid(1)])}
  await db.admin.query('INSERT INTO public.preventivi_cantiere(id,cantiere_id,totale) VALUES($1,$2,200)',[uuid(712),site])
  await db.admin.query(`CREATE FUNCTION public.fixture_scope_impresa(i uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$ SELECT artecna_contabilita.ha_impresa(i) $$;
   CREATE FUNCTION public.fixture_scope_cantiere(c uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$ SELECT artecna_contabilita.ha_cantiere_contabile(c) $$;
   REVOKE ALL ON FUNCTION public.fixture_scope_impresa(uuid),public.fixture_scope_cantiere(uuid) FROM PUBLIC;
   GRANT EXECUTE ON FUNCTION public.fixture_scope_impresa(uuid),public.fixture_scope_cantiere(uuid) TO anon,authenticated,artecna_cantieri_rpc;
   ALTER TABLE public.cantieri ENABLE ROW LEVEL SECURITY;ALTER TABLE public.preventivi_cantiere ENABLE ROW LEVEL SECURITY;
   CREATE POLICY fixture_company_restrictive ON public.cantieri AS RESTRICTIVE FOR ALL TO PUBLIC USING(public.fixture_scope_impresa(contabilita_impresa_id)) WITH CHECK(public.fixture_scope_impresa(contabilita_impresa_id));
   CREATE POLICY fixture_company_writers ON public.cantieri FOR ALL TO authenticated,artecna_cantieri_rpc USING(true) WITH CHECK(true);
   CREATE POLICY fixture_quote_restrictive ON public.preventivi_cantiere AS RESTRICTIVE FOR ALL TO PUBLIC USING(public.fixture_scope_cantiere(cantiere_id)) WITH CHECK(public.fixture_scope_cantiere(cantiere_id));`)
  assert.equal((await db.anon.query('SELECT id FROM public.cantieri')).rowCount,0);assert.equal((await db.anon.query('SELECT id FROM public.preventivi_cantiere')).rowCount,0)
  assert(!(await db.user.query('SELECT id FROM public.cantieri')).rows.some(r=>r.id===site));assert((await db.other.query('SELECT id FROM public.cantieri')).rows.every(r=>r.id===site))
  assert((await db.user.query('SELECT id FROM public.preventivi_cantiere')).rows.every(r=>r.id!==uuid(712)))
  assert.equal((await db.user.query("INSERT INTO public.cantieri(nome) VALUES('SYN RLS DIRECT') RETURNING id")).rowCount,1)
  assert.equal((await db.user.query("SELECT * FROM public.crea_cantiere_con_owner('SYN RLS RPC',0)")).rowCount,1)
  await assert.rejects(db.user.query('INSERT INTO public.preventivi_cantiere(id,totale) VALUES($1,100)',[uuid(713)]),e=>e.code==='42501')
 }finally{await db.close()}
})
