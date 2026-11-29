import fs from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {openFixture,uuid} from './fixture-autorizzazioni-reali.mjs'
const sql1=fs.readFileSync('supabase/migrations/20261128000200_quadratura_storici_notifiche.sql','utf8')
const sql2=fs.readFileSync('supabase/migrations/20261128000300_incassi_indipendenti_impresa.sql','utf8')
const actor=uuid(1),site=uuid(3),invoice=uuid(5)
const {Client}=createRequire(import.meta.url)('pg')
test('trigger metadata: actual guard ACL, legacy direct writers and RPC',async t=>{
 const db=await openFixture();let imp
 const guardAcl=()=>db.admin.query("SELECT p.oid::regprocedure::text signature,p.proacl::text acl,p.prosecdef,p.proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='artecna_guardie' ORDER BY 1")
 const denied=async(client,query,params=[])=>assert.rejects(client.query(query,params),e=>e.code==='42501')
 const isolated=async(name,fn,client=db.user)=>t.test(name,async()=>{await client.query('BEGIN');try{await fn(client)}finally{await client.query('ROLLBACK')}})
 try{
  const guards=(await guardAcl()).rows
  await t.test('published frontend contract: direct create, update, read and completion work before migration',async()=>{
   const r=await db.user.query("INSERT INTO public.cantieri(nome,preventivo) VALUES('SYN LEGACY',100) RETURNING id");const id=r.rows[0].id
   await db.user.query('UPDATE public.cantieri SET nome=$2,lavori_conclusi=true WHERE id=$1',[id,'SYN LEGACY UPDATED'])
   assert.equal((await db.user.query('SELECT lavori_conclusi FROM public.cantieri WHERE id=$1',[id])).rows[0].lavori_conclusi,true)
  })
  await t.test('error before COMMIT rolls back helper, trigger and metadata columns',async()=>{
   await db.admin.query(sql1)
   await assert.rejects(db.admin.query(sql2.replace(/COMMIT;\s*$/,()=>"DO $$ BEGIN RAISE EXCEPTION 'SYN_FAIL';END $$;COMMIT;")),e=>e.message==='SYN_FAIL')
   await db.admin.query('ROLLBACK');assert.equal((await db.admin.query("SELECT to_regprocedure('public.contesto_metadati_contabili(uuid,uuid)') x")).rows[0].x,null)
   assert.equal((await db.admin.query("SELECT count(*)::int n FROM pg_attribute WHERE attrelid='public.cantieri'::regclass AND attname='contabilita_impresa_id' AND NOT attisdropped")).rows[0].n,0)
  })
  await db.admin.query(sql2);imp=(await db.user.query('SELECT public.leggi_imprese_contabili() x')).rows[0].x[0].id
  await t.test('no grant to internal guards and no new SECURITY DEFINER trigger',async()=>{
   assert.deepEqual((await guardAcl()).rows,guards)
   const r=(await db.admin.query("SELECT n.nspname,p.proname,p.prosecdef,p.proconfig,pg_get_userbyid(p.proowner) owner FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.oid=ANY(ARRAY['public.contesto_metadati_contabili(uuid,uuid)'::regprocedure,'artecna_contabilita.metadati_contabili_riservati()'::regprocedure]) ORDER BY p.proname")).rows
   assert.equal(r.find(x=>x.proname==='metadati_contabili_riservati').prosecdef,false);assert.equal(r.find(x=>x.proname==='contesto_metadati_contabili').prosecdef,true);assert(r.every(x=>x.owner==='postgres'&&x.proconfig.join()==='search_path=pg_catalog, pg_temp'))
   assert.equal((await db.admin.query("SELECT has_function_privilege('authenticated','artecna_guardie.utente_jwt_corrente()','EXECUTE') x")).rows[0].x,false)
  })
  await isolated('candidate frontend contract: direct update and completion preserve company metadata',async c=>{
   await c.query('UPDATE public.cantieri SET nome=$2,lavori_conclusi=true,data_fine_lavori=$3 WHERE id=$1',[site,'SYN UPDATED','2026-11-29'])
   const r=(await c.query('SELECT nome,lavori_conclusi,contabilita_impresa_id FROM public.cantieri WHERE id=$1',[site])).rows[0];assert.equal(r.nome,'SYN UPDATED');assert(r.lavori_conclusi);assert.equal(r.contabilita_impresa_id,imp)
  })
  await isolated('candidate frontend contract: direct insertion derives authorized company',async c=>{
   const r=(await c.query("INSERT INTO public.cantieri(nome,preventivo,data_inizio_lavori) VALUES('SYN DIRECT',200,'2026-11-29') RETURNING contabilita_impresa_id")).rows[0];assert.equal(r.contabilita_impresa_id,imp)
  })
  await t.test('existing SECURITY DEFINER create-owner RPC still creates exactly one owner',async()=>{
   const r=(await db.user.query('SELECT * FROM public.crea_cantiere_con_owner($1,$2)',['SYN RPC',300])).rows[0];assert(r.id);assert.equal(r.nome,'SYN RPC')
   const owned=(await db.admin.query('SELECT user_id,ruolo FROM public.utenti_cantiere WHERE cantiere_id=$1',[r.id])).rows;assert.deepEqual(owned,[{user_id:actor,ruolo:'owner'}])
  })
  await isolated('direct invoice edits preserve caller restrictions on reserved metadata',async c=>{
   await c.query('UPDATE public.fatture_emesse SET note=$2 WHERE id=$1',[invoice,'SYN ordinary edit'])
   await denied(c,'UPDATE public.fatture_emesse SET contabilita_cliente=$2 WHERE id=$1',[invoice,{verified:true}])
  })
  await isolated('company ID cannot be changed even to another known UUID',async c=>{await denied(c,'UPDATE public.cantieri SET contabilita_impresa_id=$2 WHERE id=$1',[site,uuid(999)])})
  await isolated('unauthorized company context denied without disclosing data',async c=>{await denied(c,'SELECT public.contesto_metadati_contabili($1,NULL)',[uuid(999)])})
  await t.test('another authenticated identity cannot call privileged context',async()=>{await denied(db.other,'SELECT public.contesto_metadati_contabili($1,$2)',[imp,site]);await denied(db.other,'UPDATE public.cantieri SET nome=nome WHERE id=$1',[site])})
  const foreignImp=uuid(880),foreignSite=uuid(881)
  await db.admin.query("INSERT INTO artecna_contabilita.imprese_contabili(id,progetto,denominazione,origine) VALUES($1,'synthetic:other','SYN OTHER','Fixture only')",[foreignImp])
  await db.admin.query("INSERT INTO public.utenti_impresa(user_id,attivo,ruolo) VALUES('00000000-0000-4000-8000-000000000002',true,'titolare')")
  await db.admin.query('INSERT INTO artecna_contabilita.operatori_contabili(impresa_id,user_id) VALUES($1,$2)',[foreignImp,uuid(2)])
  await db.admin.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[uuid(2)])
  try{await db.admin.query("INSERT INTO public.cantieri(id,nome,contabilita_impresa_id) VALUES($1,'SYN OTHER COMPANY',$2)",[foreignSite,foreignImp])}finally{await db.admin.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[actor])}
  await isolated('real foreign-company row cannot be updated by the first company',async c=>{await denied(c,'UPDATE public.cantieri SET nome=nome WHERE id=$1',[foreignSite])})
  await isolated('invoice cannot be moved to a foreign-company site',async c=>{await denied(c,'UPDATE public.fatture_emesse SET cantiere_id=$2 WHERE id=$1',[invoice,foreignSite])})
  await isolated('direct insertion cannot choose a foreign company',async c=>{await denied(c,"INSERT INTO public.cantieri(nome,contabilita_impresa_id) VALUES('SYN BAD',$1)",[foreignImp])})
  await isolated('forged selected-company setting does not bypass authorization',async c=>{await c.query("SELECT set_config('artecna.impresa_selezionata',$1,true)",[foreignImp]);await denied(c,'SELECT public.contesto_metadati_contabili(NULL,NULL)')})
  await t.test('inactive company operator loses context and direct write authorization',async()=>{
   await db.admin.query('UPDATE artecna_contabilita.operatori_contabili SET attivo=false WHERE impresa_id=$1 AND user_id=$2',[imp,actor])
   try{await denied(db.user,'UPDATE public.cantieri SET nome=nome WHERE id=$1',[site])}finally{await db.admin.query('UPDATE artecna_contabilita.operatori_contabili SET attivo=true WHERE impresa_id=$1 AND user_id=$2',[imp,actor])}
  })
  await isolated('missing JWT is rejected even though legacy table UPDATE is granted',async c=>{await c.query("SELECT set_config('request.jwt.claim.sub','',true)");await denied(c,'UPDATE public.cantieri SET nome=nome WHERE id=$1',[site])})
  await isolated('malformed JWT is rejected with sanitized authorization error',async c=>{await c.query("SELECT set_config('request.jwt.claim.sub','not-a-uuid',true)");await denied(c,'UPDATE public.cantieri SET nome=nome WHERE id=$1',[site])})
  await t.test('anon is denied new helper and direct writes without widening guard ACL',async()=>{await denied(db.anon,'SELECT public.contesto_metadati_contabili(NULL,NULL)');await denied(db.anon,'UPDATE public.cantieri SET nome=nome WHERE id=$1',[site])})
  await t.test('helper ACL is owner/authenticated plus exact legacy writer allowlist',async()=>{
   const rows=(await db.admin.query("SELECT CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END role,a.privilege_type FROM pg_proc p CROSS JOIN LATERAL aclexplode(p.proacl) a WHERE p.oid='public.contesto_metadati_contabili(uuid,uuid)'::regprocedure ORDER BY 1")).rows
   assert(rows.every(x=>x.privilege_type==='EXECUTE'));assert.deepEqual(rows.map(x=>x.role),['artecna_cantieri_delete_rpc','artecna_cantieri_rpc','artecna_economia_rpc','artecna_ponte_economia_rpc','artecna_preventivi_rpc','artecna_sal_rpc','artecna_varianti_rpc','authenticated','postgres'])
  })
  await t.test('helper does not grant SET ROLE or direct table access to private accounting',async()=>{
   await db.admin.query('CREATE ROLE fixture_authenticator LOGIN NOINHERIT;GRANT authenticated TO fixture_authenticator')
   await db.admin.query("CREATE FUNCTION public.fixture_metadata_proxy(i uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$ DECLARE r uuid;BEGIN INSERT INTO public.cantieri(nome,contabilita_impresa_id) VALUES('SYN PROXY',i) RETURNING id INTO r;RETURN r;END $$;REVOKE ALL ON FUNCTION public.fixture_metadata_proxy(uuid) FROM PUBLIC,anon,service_role;GRANT EXECUTE ON FUNCTION public.fixture_metadata_proxy(uuid) TO authenticated")
   const limited=new Client({host:'127.0.0.1',port:db.port,user:'fixture_authenticator',database:'postgres'})
   try{await limited.connect();await limited.query('SET ROLE authenticated');await limited.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[actor]);await denied(limited,'SET ROLE artecna_cantieri_rpc');await denied(limited,'SELECT * FROM artecna_contabilita.operatori_contabili');await limited.query("SELECT set_config('request.jwt.claim.sub','',false)");await denied(limited,'SELECT public.fixture_metadata_proxy($1)',[imp])}finally{await limited.end()}
   const r=(await db.admin.query("SELECT has_function_privilege('service_role','public.contesto_metadati_contabili(uuid,uuid)','EXECUTE') x")).rows[0];assert.equal(r.x,false)
  })
  await t.test('real administrative SQL session needs explicit valid company when JWT is absent',async()=>{
   await db.admin.query('BEGIN');try{await db.admin.query("SELECT set_config('request.jwt.claim.sub','',true)");const r=await db.admin.query("INSERT INTO public.cantieri(nome,contabilita_impresa_id) VALUES('SYN ADMIN',$1) RETURNING id",[imp]);assert.equal(r.rowCount,1)}finally{await db.admin.query('ROLLBACK')}
   await db.admin.query('BEGIN');try{await db.admin.query("SELECT set_config('request.jwt.claim.sub','',true)");await denied(db.admin,"INSERT INTO public.cantieri(nome) VALUES('SYN ADMIN INVALID')")}finally{await db.admin.query('ROLLBACK')}
  })
  await isolated('temporary schema objects cannot redirect helper reads',async c=>{
   await c.query('CREATE TEMP TABLE cantieri(id uuid,contabilita_impresa_id uuid);CREATE TEMP TABLE operatori_contabili(impresa_id uuid,user_id uuid,attivo boolean)')
   const r=(await c.query('SELECT public.contesto_metadati_contabili($1,$2) i',[imp,site])).rows[0];assert.equal(r.i,imp)
  })
  await t.test('legacy read exposure is recorded, not falsely declared fixed',async()=>{
   assert.equal((await db.admin.query("SELECT relrowsecurity FROM pg_class WHERE oid='public.cantieri'::regclass")).rows[0].relrowsecurity,false)
   assert((await db.anon.query('SELECT id FROM public.cantieri LIMIT 1')).rowCount>0)
  })
 }finally{await db.close()}
})
