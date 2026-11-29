import fs from 'node:fs'
import assert from 'node:assert/strict'
import {openFixture as original} from './fixture.mjs'
export {uuid,syntheticXml,syntheticReceipt,hash} from './fixture.mjs'
const observed=JSON.parse(fs.readFileSync(new URL('./fixtures/guardie-autorizzazione-reali.json',import.meta.url)))
export async function openFixture(){
 const db=await original()
 try{
  // An actual anonymous API request has no authenticated user's subject.
  await db.anon.query("SELECT set_config('request.jwt.claim.sub','',false)")
  for(const f of observed.functions){
   const roles=f.acl.slice(1,-1).split(',').map(s=>s.split('=')[0])
   for(const role of roles){assert(/^[a-z_]+$/.test(role));if(!(await db.admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[role])).rowCount)await db.admin.query('CREATE ROLE '+role)}
   const name=f.signature.slice(0,f.signature.indexOf('('))
   await db.admin.query(`CREATE OR REPLACE FUNCTION ${name}(${f.arguments}) RETURNS ${f.returns} LANGUAGE sql STABLE SECURITY ${f.security_definer?'DEFINER':'INVOKER'} SET search_path TO 'pg_catalog','pg_temp' AS $actual_body$${f.body}$actual_body$`)
   await db.admin.query(`REVOKE ALL ON FUNCTION ${f.signature} FROM PUBLIC,anon,authenticated,service_role`)
   for(const role of roles)if(role!=='postgres'){
    await db.admin.query(`GRANT EXECUTE ON FUNCTION ${f.signature} TO ${role}`)
    if(role.startsWith('artecna_'))await db.admin.query(`GRANT USAGE ON SCHEMA ${name.split('.')[0]} TO ${role}`)
   }
   const r=(await db.admin.query("SELECT proacl::text acl,prosecdef,proconfig,encode(sha256(convert_to(replace(prosrc,E'\\r\\n',E'\\n'),'UTF8')),'hex') sha FROM pg_proc WHERE oid=to_regprocedure($1)",[f.signature])).rows[0]
   assert.equal(r.acl,f.acl);assert.equal(r.sha,f.body_sha256);assert.equal(r.prosecdef,f.security_definer);assert.deepEqual(r.proconfig,f.configuration)
  }
  await db.admin.query('REVOKE ALL ON FUNCTION artecna_notifiche.riconcilia_acconto_fiscale(uuid,timestamptz) FROM PUBLIC,anon,authenticated,service_role')
  await db.admin.query(`ALTER TABLE public.cantieri ALTER COLUMN id SET DEFAULT gen_random_uuid();
   ALTER TABLE public.cantieri ADD COLUMN IF NOT EXISTS preventivo double precision DEFAULT 0,ADD COLUMN IF NOT EXISTS created_at timestamp DEFAULT localtimestamp,ADD COLUMN IF NOT EXISTS lavori_conclusi boolean DEFAULT false,ADD COLUMN IF NOT EXISTS data_inizio_lavori date,ADD COLUMN IF NOT EXISTS data_fine_lavori date,ADD COLUMN IF NOT EXISTS origine_preventivo_id uuid;
   GRANT SELECT,INSERT,UPDATE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public.cantieri TO anon,authenticated,service_role;
   GRANT ALL ON public.preventivi_cantiere TO anon,authenticated,service_role;
   GRANT SELECT(id,nome,preventivo,created_at,lavori_conclusi),INSERT(id,nome,preventivo) ON public.cantieri TO artecna_cantieri_rpc;
   GRANT SELECT,INSERT ON public.utenti_cantiere TO artecna_cantieri_rpc;
   ALTER TABLE public.cantieri DISABLE ROW LEVEL SECURITY;ALTER TABLE public.preventivi_cantiere DISABLE ROW LEVEL SECURITY;`)
  await db.admin.query(fs.readFileSync(new URL('./fixtures/crea-cantiere-con-owner.sql',import.meta.url),'utf8'))
  await db.admin.query(fs.readFileSync(new URL('./fixtures/legacy-table-policies.sql',import.meta.url),'utf8'))
  await db.admin.query('ALTER FUNCTION public.crea_cantiere_con_owner(text,double precision) OWNER TO artecna_cantieri_rpc;REVOKE ALL ON FUNCTION public.crea_cantiere_con_owner(text,double precision) FROM PUBLIC,anon,service_role;GRANT EXECUTE ON FUNCTION public.crea_cantiere_con_owner(text,double precision) TO authenticated')
  await db.admin.query('UPDATE artecna_distruzione.hard_delete_catalog_expected SET signature=artecna_distruzione.hard_delete_catalog()')
  return db
 }catch(e){await db.close();throw e}
}
