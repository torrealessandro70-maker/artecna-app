// Local synthetic PostgreSQL only. Generates catalog gates, never a remote runner.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { openFixture } from './fixture-autorizzazioni-reali.mjs'
const file='supabase/migrations/20261128000300_incassi_indipendenti_impresa.sql',sql=fs.readFileSync(file,'utf8')
const names=[...new Set([...sql.matchAll(/CREATE (?:OR REPLACE )?FUNCTION ([a-z_]+\.[a-z_]+)\(/g)].map(m=>m[1]))]
const deps=['artecna_guardie.utente_jwt_corrente','artecna_guardie.utente_puo_operare_impresa','artecna_guardie.utente_puo_modificare_cantiere','artecna_clienti_sicurezza.puo_scrivere_sorgente','public.leggi_fattura_sdi','public.leggi_riconciliazione_unificata','public.riconcilia_acconto_fattura','public.revoca_riconciliazione_unificata','artecna_contabilita.risolvi_iva_persistita','artecna_contabilita.xml_originale_bluenext','artecna_contabilita.leggi_identita_xml_bluenext','artecna_notifiche.riconcilia_acconto_fiscale']
const db=await openFixture()
fs.mkdirSync('.run/quadratura',{recursive:true})
try {
 await db.admin.query(fs.readFileSync('supabase/migrations/20261128000200_quadratura_storici_notifiche.sql','utf8'))
 const catalog=async()=>{await db.admin.query('SET search_path=pg_catalog,pg_temp');return(await db.admin.query(`SELECT n.nspname||'.'||p.proname nome,n.nspname||'.'||p.proname||'('||oidvectortypes(p.proargtypes)||')' signature,
 encode(sha256(convert_to(replace(p.prosrc,E'\\r\\n',E'\\n'),'UTF8')),'hex') corpo,
 encode(sha256(convert_to(jsonb_build_array(p.prosecdef,p.provolatile,p.proconfig,p.proacl::text,pg_get_userbyid(p.proowner),p.proargnames,pg_get_function_arguments(p.oid),p.proretset,format_type(p.prorettype,NULL),p.proparallel,p.proisstrict,p.proleakproof)::text,'UTF8')),'hex') attributi
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname||'.'||p.proname=ANY($1) ORDER BY 2`,[[...names,...deps]])).rows}
 const before=await catalog()
 await db.admin.query(sql)
 const after=await catalog(),fresh=after.filter(a=>!before.some(b=>b.signature===a.signature))
 const policyNames=[...sql.matchAll(/CREATE POLICY ([a-z_]+)/g)].map(m=>m[1])
 const policies=(await db.admin.query(`SELECT n.nspname||'.'||c.relname relazione,p.polname nome,encode(sha256(convert_to(jsonb_build_array(p.polcmd,p.polpermissive,ARRAY(SELECT CASE WHEN r=0 THEN 'PUBLIC' ELSE pg_get_userbyid(r) END FROM unnest(p.polroles) r ORDER BY 1),pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid))::text,'UTF8')),'hex') sha FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE p.polname=ANY($1) ORDER BY 1,2`,[policyNames])).rows
 const quote=s=>"'"+s.replaceAll("'","''")+"'"
 const values=rows=>rows.map(r=>`(${quote(r.signature)},${quote(r.corpo)},${quote(r.attributi)})`).join(',\n')
 const condition=`(SELECT encode(sha256(convert_to(replace(p.prosrc,E'\\r\\n',E'\\n'),'UTF8')),'hex')=e.corpo AND encode(sha256(convert_to(jsonb_build_array(p.prosecdef,p.provolatile,p.proconfig,p.proacl::text,pg_get_userbyid(p.proowner),p.proargnames,pg_get_function_arguments(p.oid),p.proretset,format_type(p.prorettype,NULL),p.proparallel,p.proisstrict,p.proleakproof)::text,'UTF8')),'hex')=e.attributi FROM pg_proc p WHERE p.oid=to_regprocedure(e.signature)) IS DISTINCT FROM true`
 const objectGate=rows=>`IF current_database()<>'postgres' OR current_user<>'postgres' OR session_user<>'postgres' OR current_setting('server_version_num')::integer NOT BETWEEN 170000 AND 179999 THEN RAISE EXCEPTION 'STOP_IDENTITA'; END IF;\nIF EXISTS(SELECT FROM (VALUES\n${values(rows)}\n) e(signature,corpo,attributi) WHERE ${condition}) THEN RAISE EXCEPTION 'STOP_DEFINIZIONI_O_ACL_INDIPENDENZA'; END IF;`
 const policyGate=`IF EXISTS(SELECT FROM (VALUES ${policies.map(p=>`(${quote(p.relazione)},${quote(p.nome)},${quote(p.sha)})`).join(',')}) e(relazione,nome,sha) WHERE (SELECT encode(sha256(convert_to(jsonb_build_array(p.polcmd,p.polpermissive,ARRAY(SELECT CASE WHEN r=0 THEN 'PUBLIC' ELSE pg_get_userbyid(r) END FROM unnest(p.polroles) r ORDER BY 1),pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid))::text,'UTF8')),'hex') FROM pg_policy p WHERE p.polrelid=to_regclass(e.relazione) AND p.polname=e.nome) IS DISTINCT FROM e.sha) THEN RAISE EXCEPTION 'STOP_POLICY_INDIPENDENZA'; END IF;\nIF EXISTS(SELECT FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE p.oid=ANY(ARRAY[${fresh.map(f=>`to_regprocedure(${quote(f.signature)})`).join(',')}]) AND a.grantee IN(0,'anon'::regrole::oid,'service_role'::regrole::oid)) THEN RAISE EXCEPTION 'STOP_EXECUTE_PUBBLICO'; END IF;\nIF has_table_privilege('authenticated','artecna_contabilita.incassi_lordi_clienti','INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','artecna_contabilita.quote_lorde_clienti','INSERT,UPDATE,DELETE') OR has_column_privilege('authenticated','artecna_contabilita.incassi_lordi_clienti','importo','SELECT') THEN RAISE EXCEPTION 'STOP_PRIVILEGI_DIRETTI'; END IF;\n`
 const begin=`BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;\nSET LOCAL search_path=pg_catalog,pg_temp;\nSET LOCAL statement_timeout='25s';\nSET LOCAL lock_timeout='3s';\n`
 const base=fs.readFileSync('supabase/migrations/20261128000200_quadratura_storici_notifiche.sql','utf8')
 const footprints=base.slice(base.indexOf("SELECT 'public.cantieri' AS relazione"),base.indexOf('CREATE OR REPLACE FUNCTION public.anteprima_bluenext_integrata')).trim().replace(/;$/,'')
 const marker=(name,extra='')=>`SELECT jsonb_build_object('marker',${quote(name)},'readonly',current_setting('transaction_read_only'),'isolation',current_setting('transaction_isolation'),'backend_ssl',(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),'fingerprints',(SELECT jsonb_agg(to_jsonb(f) ORDER BY relazione) FROM (${footprints}) f),'rollback_proven_by_row',false${extra}) evidence;\nROLLBACK;\n`
 const pre=begin+`DO $$ BEGIN\n${objectGate(before)}\nIF to_regclass('artecna_contabilita.imprese_contabili') IS NOT NULL OR EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname||'.'||p.proname=ANY(ARRAY[${[...new Set(fresh.map(f=>f.nome))].map(quote).join(',')}])) THEN RAISE EXCEPTION 'STOP_COLLISIONE_INDIPENDENZA'; END IF;\nIF NOT EXISTS(SELECT FROM public.utenti_impresa WHERE attivo AND ruolo='titolare') THEN RAISE EXCEPTION 'STOP_OPERATORI_IMPRESA'; END IF;\nIF (SELECT array_agg(signature) FROM artecna_distruzione.hard_delete_catalog_expected) IS DISTINCT FROM ARRAY[artecna_distruzione.hard_delete_catalog()] THEN RAISE EXCEPTION 'STOP_CATALOGO'; END IF;\nEND $$;\n`+marker('ARTECNA_INDIPENDENZA_PRECHECK_READONLY')
 const post=begin+`DO $$ BEGIN\n${objectGate(after)}\nIF EXISTS(SELECT FROM artecna_contabilita.incassi_lordi_clienti i JOIN artecna_contabilita.quote_lorde_clienti q ON q.incasso_id=i.id JOIN public.fatture_emesse f ON f.id=q.fattura_id WHERE i.impresa_id IS DISTINCT FROM f.contabilita_impresa_id) THEN RAISE EXCEPTION 'STOP_QUOTE_IMPRESA'; END IF;\nIF EXISTS(SELECT FROM artecna_contabilita.incassi_lordi_clienti i WHERE (SELECT coalesce(sum(importo),0) FROM artecna_contabilita.quote_lorde_clienti q WHERE q.incasso_id=i.id AND revocato_at IS NULL)>i.importo) THEN RAISE EXCEPTION 'STOP_DISPONIBILITA'; END IF;\nIF EXISTS(SELECT FROM public.fatture_emesse f WHERE (SELECT coalesce(sum(importo),0) FROM artecna_contabilita.quote_lorde_clienti q WHERE q.fattura_id=f.id AND revocato_at IS NULL)>abs(f.totale)) THEN RAISE EXCEPTION 'STOP_RESIDUI'; END IF;\nIF EXISTS(SELECT FROM pg_class WHERE oid=ANY(ARRAY['artecna_contabilita.bozze_contabili'::regclass,'artecna_contabilita.incassi_lordi_clienti'::regclass,'artecna_contabilita.quote_lorde_clienti'::regclass,'artecna_contabilita.richieste_incassi_impresa'::regclass]) AND NOT relrowsecurity) THEN RAISE EXCEPTION 'STOP_RLS'; END IF;\nIF (SELECT array_agg(signature) FROM artecna_distruzione.hard_delete_catalog_expected) IS DISTINCT FROM ARRAY[artecna_distruzione.hard_delete_catalog()] THEN RAISE EXCEPTION 'STOP_CATALOGO'; END IF;\nEND $$;\n`+marker('ARTECNA_INDIPENDENZA_POSTCHECK_READONLY',",'preservation_requires_pre_apply_snapshot',true,'objects_match',true")
 fs.mkdirSync('supabase/diagnostics/incassi-indipendenti',{recursive:true})
 const initialGate=sql.slice(sql.indexOf('DO $$ BEGIN'),sql.indexOf('END $$;')+7)
 const checkedPre=pre.replace('DO $$ BEGIN',()=>initialGate+'\nDO $$ BEGIN')
 const checkedPost=post.replace('DO $$ BEGIN',()=>'DO $$ BEGIN\n'+policyGate)
 fs.writeFileSync('supabase/diagnostics/incassi-indipendenti/precheck.sql',checkedPre)
 fs.writeFileSync('supabase/diagnostics/incassi-indipendenti/postcheck.sql',checkedPost)
 fs.writeFileSync('.run/quadratura/catalogo-indipendenza.json',JSON.stringify({before,after},null,2))
 await db.admin.query(checkedPost)
 const independent=await openFixture()
 try{
  await independent.admin.query(fs.readFileSync('supabase/migrations/20261128000200_quadratura_storici_notifiche.sql','utf8'))
  const protocol=await independent.admin.query(checkedPre)
  assert.equal(protocol.filter(r=>r.command==='COMMIT').length,0);assert.equal(protocol.filter(r=>r.command==='ROLLBACK').length,1)
  await assert.rejects(independent.admin.query(checkedPre.replace(before[0].corpo,'0'.repeat(64))),e=>e.message==='STOP_DEFINIZIONI_O_ACL_INDIPENDENZA')
  await independent.admin.query('ROLLBACK')
 }finally{await independent.close()}
 console.log(JSON.stringify({localOnly:true,definitionsBefore:before.length,definitionsAfter:after.length,postcheck:true,independentPrecheck:true,tamperedHashRejected:true,productionConnections:0}))
} finally {await db.close()}
