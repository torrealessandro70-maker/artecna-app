import fs from 'node:fs'
import {openFixture as base,id,company,otherCompany,rpc,spesa,dati} from '../m2-spese/fixture.mjs'
export {id,company,otherCompany,rpc,spesa,dati}
export const migration='supabase/migrations/20261201000200_spese_documentali.sql'
export async function openFixture(install=true){const db=await base();try{
await db.admin.query(fs.readFileSync('supabase/migrations/20261201000100_spese_aziendali_autonome.sql','utf8'))
await db.admin.query(`CREATE ROLE artecna_rapportini_backend LOGIN;CREATE SCHEMA auth;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;GRANT USAGE ON SCHEMA auth TO authenticated,anon;
CREATE SCHEMA storage;CREATE TABLE storage.objects(bucket_id text,name text,metadata jsonb);
ALTER TABLE artecna_contabilita.documenti_fiscali ADD COLUMN tipo_documento text DEFAULT 'Altro',ADD COLUMN nome_file text DEFAULT 'fixture.pdf',ADD COLUMN data_documento date,ADD COLUMN byte_size integer DEFAULT 100,ADD COLUMN revisione integer DEFAULT 0,ADD COLUMN storage_path text GENERATED ALWAYS AS ('documenti/'||id::text||'.pdf') STORED,ADD COLUMN mime_type text DEFAULT 'application/pdf',ADD COLUMN created_at timestamptz DEFAULT now(),ADD COLUMN updated_at timestamptz DEFAULT now(),ADD COLUMN updated_by uuid,ADD COLUMN archiviata_by uuid;
ALTER TABLE artecna_contabilita.documenti_fiscali ENABLE ROW LEVEL SECURITY;ALTER TABLE artecna_contabilita.documenti_fiscali FORCE ROW LEVEL SECURITY;REVOKE ALL ON artecna_contabilita.documenti_fiscali FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE artecna_contabilita.scadenze_fiscali ADD COLUMN documento_id uuid,ADD COLUMN revisione bigint DEFAULT 0,ADD COLUMN updated_at timestamptz DEFAULT now(),ADD COLUMN updated_by uuid,ADD COLUMN importo_previsto numeric,ADD COLUMN tipo text;
CREATE FUNCTION artecna_contabilita.scadenza_json(artecna_contabilita.scadenze_fiscali) RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT to_jsonb($1)$$;
INSERT INTO public.utenti_impresa VALUES('${id(1200)}',true,'titolare');INSERT INTO artecna_contabilita.operatori_contabili VALUES('${company}','${id(1200)}',true),('${otherCompany}','${id(1200)}',false);INSERT INTO artecna_contabilita.documenti_fiscali(id,created_by,caricato_at) VALUES('${id(1201)}','${id(1200)}',now());`)
if(install)await db.admin.query(fs.readFileSync(migration,'utf8'));return db
}catch(e){await db.close();throw e}}
