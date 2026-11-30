import fs from 'node:fs'
import assert from 'node:assert/strict'
import {openFixture as base} from '../bluenext-integrato/fixture-autorizzazioni-reali.mjs'
export async function openFixture() {
  const db = await base()
  try {
    await db.admin.query(`ALTER TABLE public.fatture_fornitori ADD PRIMARY KEY(id),ADD COLUMN IF NOT EXISTS fornitore text,ADD COLUMN IF NOT EXISTS numero_fattura text,ADD COLUMN IF NOT EXISTS data_fattura date,ADD COLUMN IF NOT EXISTS tipo_documento text,ADD COLUMN IF NOT EXISTS xml_testo text;
      CREATE TABLE public.pagamenti_fornitori(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),fornitore_nome text,cantiere text,descrizione text,importo_totale numeric DEFAULT 0,importo_pagato numeric DEFAULT 0,data_documento date,data_scadenza date,metodo text,nota text,created_at timestamptz DEFAULT now(),cantiere_id uuid REFERENCES public.cantieri);
      GRANT SELECT ON public.pagamenti_fornitori TO authenticated;`)
    // Exact existing registry, ACL, RLS and RPC definitions; only unrelated old installer gates omitted during fixture construction.
    const old=fs.readFileSync('supabase/migrations/20261113000300_debiti_fornitori.sql','utf8')
    const begin=old.indexOf('ALTER TABLE public.pagamenti_fornitori'),end=old.indexOf('CREATE TEMP TABLE debiti_catalogo_dopo')
    assert(begin>=0&&end>begin)
    await db.admin.query(old.slice(begin,end))
    await db.admin.query('UPDATE artecna_distruzione.hard_delete_catalog_expected SET signature=artecna_distruzione.hard_delete_catalog()')
    return db
  } catch(e) { await db.close(); throw e }
}
