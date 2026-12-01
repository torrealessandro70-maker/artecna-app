-- Definizioni e ACL delle cinque guardie: evidenza READ ONLY M1-A1. Nessun dato aziendale.
DO $fixture$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='artecna_cantieri_delete_rpc') THEN CREATE ROLE artecna_cantieri_delete_rpc NOLOGIN; END IF;
IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='artecna_cantieri_rpc') THEN CREATE ROLE artecna_cantieri_rpc NOLOGIN; END IF;
IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='artecna_economia_rpc') THEN CREATE ROLE artecna_economia_rpc NOLOGIN; END IF;
IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='artecna_ponte_economia_rpc') THEN CREATE ROLE artecna_ponte_economia_rpc NOLOGIN; END IF;
IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='artecna_preventivi_rpc') THEN CREATE ROLE artecna_preventivi_rpc NOLOGIN; END IF;
IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='artecna_rapportini_rpc') THEN CREATE ROLE artecna_rapportini_rpc NOLOGIN; END IF;
IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='artecna_sal_rpc') THEN CREATE ROLE artecna_sal_rpc NOLOGIN; END IF;
IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='artecna_varianti_rpc') THEN CREATE ROLE artecna_varianti_rpc NOLOGIN; END IF; END $fixture$;
CREATE OR REPLACE FUNCTION artecna_contabilita.autorizza_impresa(p_impresa uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
BEGIN IF artecna_contabilita.ha_impresa(p_impresa) IS NOT TRUE THEN RAISE EXCEPTION 'Impresa non autorizzata' USING ERRCODE='42501'; END IF;
 RETURN artecna_guardie.utente_jwt_corrente(); END $function$
;
REVOKE ALL ON FUNCTION artecna_contabilita.autorizza_impresa(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION artecna_contabilita.autorizza_impresa(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION artecna_contabilita.ha_impresa(p_impresa uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
 SELECT EXISTS(SELECT FROM artecna_contabilita.operatori_contabili o JOIN artecna_contabilita.imprese_contabili i ON i.id=o.impresa_id
 WHERE o.user_id=artecna_guardie.utente_jwt_corrente() AND o.impresa_id=p_impresa AND o.attivo AND i.attiva
 AND artecna_guardie.utente_puo_operare_impresa(o.user_id))
$function$
;
REVOKE ALL ON FUNCTION artecna_contabilita.ha_impresa(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION artecna_contabilita.ha_impresa(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION artecna_contabilita.impresa_corrente()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
DECLARE ids uuid[];scelta uuid; BEGIN
 scelta:=nullif(current_setting('artecna.impresa_selezionata',true),'')::uuid;
 IF scelta IS NOT NULL THEN
  IF artecna_contabilita.ha_impresa(scelta) IS NOT TRUE THEN RAISE EXCEPTION 'Impresa non autorizzata' USING ERRCODE='42501'; END IF;
  RETURN scelta;
 END IF;
 SELECT array_agg(o.impresa_id) INTO ids FROM artecna_contabilita.operatori_contabili o JOIN artecna_contabilita.imprese_contabili i ON i.id=o.impresa_id
 WHERE o.user_id=artecna_guardie.utente_jwt_corrente() AND o.attivo AND i.attiva AND artecna_contabilita.ha_impresa(i.id);
 IF cardinality(ids) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Selezionare un’impresa autorizzata' USING ERRCODE='42501'; END IF;
 RETURN ids[1]; END $function$
;
REVOKE ALL ON FUNCTION artecna_contabilita.impresa_corrente() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION artecna_contabilita.impresa_corrente() TO authenticated;
CREATE OR REPLACE FUNCTION artecna_guardie.utente_jwt_corrente()
 RETURNS uuid
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  select 
  coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$function$
;
REVOKE ALL ON FUNCTION artecna_guardie.utente_jwt_corrente() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION artecna_guardie.utente_jwt_corrente() TO artecna_cantieri_delete_rpc;
GRANT EXECUTE ON FUNCTION artecna_guardie.utente_jwt_corrente() TO artecna_cantieri_rpc;
GRANT EXECUTE ON FUNCTION artecna_guardie.utente_jwt_corrente() TO artecna_economia_rpc;
GRANT EXECUTE ON FUNCTION artecna_guardie.utente_jwt_corrente() TO artecna_ponte_economia_rpc;
GRANT EXECUTE ON FUNCTION artecna_guardie.utente_jwt_corrente() TO artecna_preventivi_rpc;
GRANT EXECUTE ON FUNCTION artecna_guardie.utente_jwt_corrente() TO artecna_rapportini_rpc;
GRANT EXECUTE ON FUNCTION artecna_guardie.utente_jwt_corrente() TO artecna_sal_rpc;
GRANT EXECUTE ON FUNCTION artecna_guardie.utente_jwt_corrente() TO artecna_varianti_rpc;
CREATE OR REPLACE FUNCTION artecna_guardie.utente_puo_operare_impresa(p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.utenti_impresa AS u
    WHERE p_user_id IS NOT NULL
      AND u.user_id = p_user_id
      AND u.attivo = true
      AND u.ruolo = 'titolare'
  )
$function$
;
REVOKE ALL ON FUNCTION artecna_guardie.utente_puo_operare_impresa(uuid) FROM PUBLIC,anon,authenticated,service_role;
