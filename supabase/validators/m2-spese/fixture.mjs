import fs from 'node:fs'
import { openFixture as personale, id, company, otherCompany } from '../m1-personale/fixture.mjs'
export { id, company, otherCompany }
export const migration='supabase/migrations/20261201000100_spese_aziendali_autonome.sql'
export async function openFixture(singleCompany=false) {
 const db=await personale()
 try {
  await db.admin.query(fs.readFileSync('supabase/validators/m2-spese/guardie-fixture.sql','utf8'))
  await db.admin.query(`CREATE TABLE public.fatture_fornitori(id uuid PRIMARY KEY,importo_totale numeric);
   CREATE TABLE public.pagamenti_operai(id uuid PRIMARY KEY,importo numeric,data_pagamento date);
   CREATE TABLE artecna_contabilita.scadenze_fiscali(id uuid PRIMARY KEY,created_by uuid,archiviata_at timestamptz);
   CREATE TABLE artecna_contabilita.documenti_fiscali(id uuid PRIMARY KEY,created_by uuid,caricato_at timestamptz,archiviata_at timestamptz);
   INSERT INTO public.fatture_fornitori VALUES('${id(700)}',100);
   INSERT INTO public.pagamenti_operai VALUES('${id(701)}',100,'2026-02-01');
   INSERT INTO artecna_contabilita.scadenze_fiscali VALUES('${id(702)}','${db.ids.user}',NULL);
   INSERT INTO artecna_contabilita.documenti_fiscali VALUES('${id(703)}','${db.ids.user}',now(),NULL),('${id(704)}','${db.ids.other}',now(),NULL);`)
  if(singleCompany){
   await db.admin.query('UPDATE public.cantieri SET contabilita_impresa_id=$1 WHERE contabilita_impresa_id=$2',[company,otherCompany]);await db.admin.query('DELETE FROM artecna_contabilita.operatori_contabili WHERE impresa_id=$1',[otherCompany]);await db.admin.query('DELETE FROM artecna_contabilita.imprese_contabili WHERE id=$1',[otherCompany])
  }
  return db
 }catch(e){await db.close();throw e}
}
export const rpc=(client,op='elenco',identita=null,version=null,data=null)=>client.query('SELECT public.gestisci_spese_aziendali($1,$2,$3,$4) value',[op,identita,version,data]).then(r=>r.rows[0].value)
export const spesa=(n=800,overrides={})=>({id:id(n),categoria:'INAIL',descrizione:'Spesa sintetica',beneficiario:'',importo:10000,dal:'2026-02-01',al:'2026-02-01',stato:'Da verificare',pagato:null,scadenza:null,dataPagamento:null,cantiere:null,trattamento:'tributo',metodo:'',riferimento:'',note:'',fonte:'autonoma',fonteId:null,revisione:0,archiviata:false,documenti:[],...overrides})
export const dati=s=>Object.fromEntries(Object.entries(s).filter(([k])=>!['id','revisione','archiviata'].includes(k)))
