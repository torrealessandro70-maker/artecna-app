-- FIX-SAL-01 — CANDIDATO NON AUTORIZZATO PER PRODUCTION.
-- Sostituisce l'INSERT del browser con una RPC vincolata al contratto base.
-- Non modifica guardie, RLS, dati, accordi, varianti, writers esistenti o catalogo atteso.
BEGIN;
SET LOCAL search_path = pg_catalog, pg_temp;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '120s';

LOCK TABLE artecna_distruzione.hard_delete_catalog_expected IN SHARE MODE;

DO $precheck$
BEGIN
  IF current_user <> 'postgres' OR session_user <> 'postgres'
     OR current_setting('server_version_num')::integer / 10000 <> 17 THEN
    RAISE EXCEPTION 'FIX-SAL-01 richiede postgres e PostgreSQL 17';
  END IF;
  IF (SELECT count(*) FROM artecna_distruzione.hard_delete_catalog_expected) <> 1
     OR (SELECT signature FROM artecna_distruzione.hard_delete_catalog_expected)
        IS DISTINCT FROM artecna_distruzione.hard_delete_catalog() THEN
    RAISE EXCEPTION 'STOP: baseline catalogo Hard Delete divergente';
  END IF;
  IF to_regprocedure('public.importa_sal_contrattuale_base(uuid,uuid,bigint[])') IS NOT NULL THEN
    RAISE EXCEPTION 'STOP: RPC gia presente';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='artecna_sal_rpc' AND NOT rolcanlogin AND rolbypassrls)
    OR (SELECT count(*) FROM pg_auth_members WHERE roleid='artecna_sal_rpc'::regrole AND member='postgres'::regrole) <> 1
    OR NOT EXISTS (SELECT 1 FROM pg_auth_members
       WHERE roleid='artecna_sal_rpc'::regrole AND member='postgres'::regrole
         AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option)
    OR pg_has_role('postgres','artecna_sal_rpc','SET')
    OR pg_has_role('authenticated','artecna_sal_rpc','MEMBER')
    OR pg_has_role('anon','artecna_sal_rpc','MEMBER')
    OR has_schema_privilege('artecna_sal_rpc','public','CREATE')
    OR NOT has_schema_privilege('artecna_sal_rpc','artecna_guardie','USAGE')
    OR has_schema_privilege('artecna_sal_rpc','artecna_guardie','CREATE')
    OR has_schema_privilege('authenticated','artecna_guardie','USAGE')
    OR has_schema_privilege('anon','artecna_guardie','USAGE')
    OR has_column_privilege('artecna_sal_rpc','public.sal_lavorazioni','source_lavorazione_id','INSERT') THEN
    RAISE EXCEPTION 'STOP: baseline dei privilegi inattesa';
  END IF;
  IF NOT EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_trigger t ON t.tgfoid=p.oid
      WHERE p.oid=to_regprocedure('artecna_guardie.proteggi_accordo_contrattuale()')
        AND NOT p.prosecdef AND p.proowner='postgres'::regrole
        AND md5(p.prosrc)='7a2ade41679e196a12516a18e7cb55f0'
        AND t.tgrelid='public.sal_lavorazioni'::regclass
        AND t.tgname='accordo_sal_guard' AND NOT t.tgisinternal AND t.tgenabled='O')
    OR NOT EXISTS (SELECT 1 FROM pg_proc
      WHERE oid=to_regprocedure('artecna_guardie.accordo_lavorazione_presente(bigint)')
        AND prosecdef AND proowner='postgres'::regrole AND md5(prosrc)='136573cdf413082c526ac59c1584f38b')
    OR NOT EXISTS (SELECT 1 FROM pg_proc
      WHERE oid=to_regprocedure('artecna_guardie.accordo_documento_presente(uuid)')
        AND prosecdef AND proowner='postgres'::regrole AND md5(prosrc)='fec9e2ab60233c57863b7eef363b052b')
    OR NOT has_function_privilege('artecna_sal_rpc','artecna_guardie.accordo_documento_presente(uuid)','EXECUTE')
    OR NOT has_function_privilege('artecna_sal_rpc','artecna_guardie.accordo_lavorazione_presente(bigint)','EXECUTE')
    OR NOT has_function_privilege('artecna_sal_rpc','artecna_guardie.utente_jwt_corrente()','EXECUTE')
    OR NOT has_function_privilege('artecna_sal_rpc','artecna_guardie.utente_puo_modificare_cantiere(uuid,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'STOP: guardie contrattuali o funzioni autorizzative divergenti';
  END IF;
  IF NOT EXISTS (
      SELECT 1 FROM pg_index i JOIN pg_class x ON x.oid=i.indexrelid
      WHERE i.indrelid='public.sal_lavorazioni'::regclass
        AND x.relname='sal_lavorazioni_source_lavorazione_id_uidx'
        AND i.indisunique AND i.indisvalid AND i.indisready
        AND i.indnkeyatts=1 AND i.indexprs IS NULL
        AND pg_get_indexdef(i.indexrelid,1,true)='source_lavorazione_id'
        AND pg_get_expr(i.indpred,i.indrelid)='(source_lavorazione_id IS NOT NULL)') THEN
    RAISE EXCEPTION 'STOP: vincolo anti-duplicato SAL non conforme';
  END IF;
END
$precheck$;

-- Unicamente la colonna sorgente per il ruolo tecnico NOLOGIN, non agli utenti.
GRANT INSERT (source_lavorazione_id) ON public.sal_lavorazioni TO artecna_sal_rpc;
GRANT artecna_sal_rpc TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA public TO artecna_sal_rpc;
SET LOCAL ROLE artecna_sal_rpc;

CREATE FUNCTION public.importa_sal_contrattuale_base(
  p_cantiere uuid, p_preventivo uuid, p_ids bigint[]
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
  v_user uuid;
  v_c record;
  v_p record;
  v_l record;
  v_s record;
  v_letti integer := 0;
  v_importati integer := 0;
BEGIN
  IF current_user <> 'artecna_sal_rpc' THEN
    RAISE EXCEPTION 'Contesto interno RPC SAL non valido' USING ERRCODE='42501';
  END IF;
  v_user := artecna_guardie.utente_jwt_corrente();
  IF v_user IS NULL OR p_cantiere IS NULL OR
     artecna_guardie.utente_puo_modificare_cantiere(v_user,p_cantiere) IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Cantiere non autorizzato' USING ERRCODE='42501';
  END IF;
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'Importazione SAL richiede READ COMMITTED' USING ERRCODE='40001';
  END IF;
  IF p_preventivo IS NULL OR p_ids IS NULL OR cardinality(p_ids)=0
     OR array_ndims(p_ids)<>1
     OR cardinality(p_ids)<>(SELECT count(DISTINCT id) FROM unnest(p_ids) AS u(id)) THEN
    RAISE EXCEPTION 'Selezione SAL non valida' USING ERRCODE='22023';
  END IF;

  -- Ordine dei lock coerente con aggiorna_avanzamento_sal.
  SELECT c.id,c.nome,c.preventivo_contrattuale_id INTO v_c FROM public.cantieri c
    WHERE c.id=p_cantiere FOR NO KEY UPDATE OF c;
  IF NOT FOUND OR artecna_guardie.utente_puo_modificare_cantiere(v_user,p_cantiere) IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Cantiere non autorizzato' USING ERRCODE='42501';
  END IF;
  IF v_c.preventivo_contrattuale_id IS DISTINCT FROM p_preventivo THEN
    RAISE EXCEPTION 'Preventivo contrattuale non corrispondente' USING ERRCODE='22023';
  END IF;
  SELECT p.id,p.cantiere_id INTO v_p FROM public.preventivi_cantiere p
    WHERE p.id=p_preventivo FOR SHARE OF p;
  IF NOT FOUND OR v_p.cantiere_id IS DISTINCT FROM p_cantiere THEN
    RAISE EXCEPTION 'Preventivo contrattuale incoerente' USING ERRCODE='22023';
  END IF;
  IF artecna_guardie.accordo_documento_presente(p_preventivo) IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'Contratto accordato: utilizzare la procedura SAL accordato' USING ERRCODE='22023';
  END IF;

  FOR v_l IN
    SELECT l.id,l.descrizione,l.quantita,l.unita_misura,l.prezzo_unitario,l.importo_previsto
    FROM public.preventivo_lavorazioni l
    WHERE l.cantiere_id=p_cantiere AND l.preventivo_id=p_preventivo AND l.id=ANY(p_ids)
    ORDER BY l.id FOR SHARE OF l
  LOOP
    v_letti := v_letti + 1;
    -- Stessi requisiti della RPC canonica di avanzamento strutturato.
    IF v_l.descrizione IS NULL OR btrim(v_l.descrizione)=''
       OR v_l.quantita IS NULL OR v_l.quantita<=0 OR v_l.quantita::text IN ('NaN','Infinity','-Infinity')
       OR v_l.importo_previsto IS NULL OR v_l.importo_previsto<0 OR v_l.importo_previsto::text IN ('NaN','Infinity','-Infinity')
       OR v_l.prezzo_unitario IS NULL OR v_l.prezzo_unitario<0 OR v_l.prezzo_unitario::text IN ('NaN','Infinity','-Infinity')
       OR v_l.unita_misura IS NULL OR v_l.unita_misura !~ '[^[:space:]]' THEN
      RAISE EXCEPTION 'Valori canonici della sorgente non validi' USING ERRCODE='22023';
    END IF;

    SELECT s.cantiere_id,s.source_variante_lavorazione_id,s.accordo_riga,s.importo_previsto
      INTO v_s FROM public.sal_lavorazioni s WHERE s.source_lavorazione_id=v_l.id;
    IF FOUND THEN
      IF v_s.cantiere_id IS DISTINCT FROM p_cantiere
        OR v_s.source_variante_lavorazione_id IS NOT NULL OR v_s.accordo_riga IS NOT NULL
        OR v_s.importo_previsto IS DISTINCT FROM v_l.importo_previsto THEN
        RAISE EXCEPTION 'Riga SAL esistente incompatibile' USING ERRCODE='55000';
      END IF;
    ELSE
      INSERT INTO public.sal_lavorazioni(
        cantiere_id,cantiere,source_lavorazione_id,descrizione,importo_previsto,
        percentuale,importo_maturato,completata,note,data_aggiornamento
      ) VALUES (
        v_c.id,v_c.nome,v_l.id,v_l.descrizione,v_l.importo_previsto,
        0,0,false,'Importata da preventivo',CURRENT_DATE
      );
      v_importati := v_importati + 1;
    END IF;
  END LOOP;
  -- Un ID estraneo o inesistente annulla anche gli INSERT precedenti.
  IF v_letti <> cardinality(p_ids) THEN
    RAISE EXCEPTION 'Selezione SAL non appartenente al contratto' USING ERRCODE='22023';
  END IF;
  RETURN v_importati;
END
$function$;

REVOKE ALL ON FUNCTION public.importa_sal_contrattuale_base(uuid,uuid,bigint[])
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.importa_sal_contrattuale_base(uuid,uuid,bigint[]) TO authenticated;

RESET ROLE;
REVOKE CREATE ON SCHEMA public FROM artecna_sal_rpc;
REVOKE artecna_sal_rpc FROM postgres GRANTED BY postgres RESTRICT;

DO $postcheck$
DECLARE
  p pg_proc%rowtype;
BEGIN
  SELECT * INTO STRICT p FROM pg_proc
    WHERE oid=to_regprocedure('public.importa_sal_contrattuale_base(uuid,uuid,bigint[])');
  IF p.proowner <> 'artecna_sal_rpc'::regrole OR NOT p.prosecdef
    OR p.proconfig IS DISTINCT FROM ARRAY['search_path=pg_catalog, pg_temp']::text[]
    OR p.provolatile <> 'v'
    OR NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
    OR has_function_privilege('anon',p.oid,'EXECUTE')
    OR has_function_privilege('service_role',p.oid,'EXECUTE')
    OR (SELECT count(*) FROM aclexplode(p.proacl)) <> 2
    OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.privilege_type<>'EXECUTE'
      OR a.is_grantable OR a.grantee NOT IN (p.proowner,'authenticated'::regrole) OR a.grantor<>p.proowner)
    OR NOT has_column_privilege('artecna_sal_rpc','public.sal_lavorazioni','source_lavorazione_id','INSERT')
    OR has_schema_privilege('artecna_sal_rpc','public','CREATE')
    OR has_schema_privilege('artecna_sal_rpc','artecna_guardie','CREATE')
    OR has_schema_privilege('authenticated','artecna_guardie','USAGE')
    OR has_schema_privilege('anon','artecna_guardie','USAGE')
    OR pg_has_role('postgres','artecna_sal_rpc','SET')
    OR (SELECT count(*) FROM pg_auth_members WHERE roleid='artecna_sal_rpc'::regrole AND member='postgres'::regrole) <> 1
    OR NOT EXISTS (SELECT 1 FROM pg_auth_members
       WHERE roleid='artecna_sal_rpc'::regrole AND member='postgres'::regrole
         AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option)
    OR (SELECT signature FROM artecna_distruzione.hard_delete_catalog_expected)
       IS DISTINCT FROM artecna_distruzione.hard_delete_catalog() THEN
    RAISE EXCEPTION 'STOP: controllo privilegi o catalogo dopo installazione fallito';
  END IF;
END
$postcheck$;

COMMIT;
