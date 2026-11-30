import fs from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { start, ids } = require('../../../app/engines/contabilita-ditta/native-fixture.cjs')
export const migration = 'supabase/migrations/20261130000200_maturato_personale_lettura.sql'
export const company = '10000000-0000-4000-8000-000000000001', otherCompany = '10000000-0000-4000-8000-000000000002'
export const id = n => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`
export async function openFixture() {
  const db = await start()
  try {
    await db.admin.query(`CREATE ROLE artecna_rapportini_rpc NOLOGIN;
      CREATE TABLE artecna_contabilita.imprese_contabili(id uuid PRIMARY KEY,attiva boolean);
      CREATE TABLE artecna_contabilita.operatori_contabili(impresa_id uuid,user_id uuid,attivo boolean);
      ALTER TABLE public.cantieri ADD COLUMN contabilita_impresa_id uuid;
      CREATE TABLE public.rapportini(id uuid PRIMARY KEY,cantiere_id uuid REFERENCES public.cantieri,data date,versione_prestazioni integer,stato_operativo text);
      CREATE TABLE public.rapportino_prestazioni(id uuid PRIMARY KEY,rapportino_id uuid REFERENCES public.rapportini,ore numeric,costo_orario_interno_storico numeric,rimossa_at timestamptz,revisione bigint DEFAULT 0);
      CREATE TABLE public.operai(id uuid PRIMARY KEY,costo_orario numeric);
      ALTER TABLE public.rapportino_prestazioni ENABLE ROW LEVEL SECURITY;
      GRANT SELECT,INSERT,UPDATE ON public.rapportino_prestazioni TO artecna_rapportini_rpc;
      CREATE POLICY rapportino_prestazioni_dominio ON public.rapportino_prestazioni TO artecna_rapportini_rpc USING(true) WITH CHECK(true);
      INSERT INTO artecna_contabilita.imprese_contabili VALUES('${company}',true),('${otherCompany}',true);
      INSERT INTO artecna_contabilita.operatori_contabili VALUES('${company}','${ids.user}',true),('${otherCompany}','${ids.other}',true);
      INSERT INTO public.utenti_impresa VALUES('${ids.other}',true,'titolare');
      UPDATE public.cantieri SET contabilita_impresa_id=CASE WHEN id='${ids.c}' THEN '${company}'::uuid ELSE '${otherCompany}'::uuid END;
      INSERT INTO public.operai VALUES('${id(1000)}',99);
    `)
    // Reuse versioned guard definitions verbatim; table ACL/RLS above reproduce supplied Production restrictions.
    const source = fs.readFileSync('supabase/migrations/20261128000300_incassi_indipendenti_impresa.sql', 'utf8')
    for (const name of ['ha_impresa', 'impresa_corrente', 'autorizza_impresa']) {
      const start = source.indexOf(`CREATE FUNCTION artecna_contabilita.${name}(`), as = source.indexOf('AS $$', start), end = source.indexOf('$$;', as + 5)
      if (start < 0 || as < 0 || end < 0) throw Error('Guardia non trovata')
      await db.admin.query(source.slice(start, end + 3))
    }
    for (let r = 0; r < 36; r++) {
      const date = new Date(Date.UTC(2026, 0, 1 + r)).toISOString().slice(0, 10)
      await db.admin.query('INSERT INTO public.rapportini VALUES($1,$2,$3,1,$4)', [id(100 + r), ids.c, date, r % 2 ? 'chiuso' : 'bozza'])
      for (let n = 0; n < 3; n++) { const k = r * 3 + n; await db.admin.query('INSERT INTO public.rapportino_prestazioni(id,rapportino_id,ore,costo_orario_interno_storico,rimossa_at) VALUES($1,$2,1.0/60,10,$3)', [id(k + 1), id(100 + r), k % 18 === 0 ? '2026-02-01T00:00:00Z' : null]) }
    }
    await db.admin.query('INSERT INTO public.rapportini VALUES($1,$2,$3,1,$4)', [id(999), ids.c2, '2026-01-01', 'chiuso'])
    await db.admin.query('INSERT INTO public.rapportino_prestazioni(id,rapportino_id,ore,costo_orario_interno_storico) VALUES($1,$2,8,500)', [id(998), id(999)])
    return { ...db, ids, company, otherCompany }
  } catch (e) { await db.close(); throw e }
}
export const sqlRpc = (client, args = {}) => client.query('SELECT public.leggi_maturato_personale_impresa($1,$2,$3,$4) value', [args.p_impresa ?? null, args.p_cursore ?? null, args.p_impronta ?? null, args.p_limite ?? 250]).then(r => r.rows[0].value)
