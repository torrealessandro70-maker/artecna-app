-- Additive owner-only reader. No application rows, table grants or policies change.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
DO $precheck$
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres' THEN RAISE EXCEPTION 'STOP_M1_INSTALLER_IDENTITY'; END IF;
 IF to_regprocedure('public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)') IS NOT NULL THEN RAISE EXCEPTION 'STOP_M1_READER_ALREADY_EXISTS'; END IF;
 IF to_regprocedure('artecna_contabilita.impresa_corrente()') IS NULL
 OR to_regprocedure('artecna_contabilita.autorizza_impresa(uuid)') IS NULL
 OR to_regprocedure('artecna_guardie.utente_jwt_corrente()') IS NULL
 OR to_regclass('public.rapportino_prestazioni') IS NULL THEN RAISE EXCEPTION 'STOP_M1_READER_DEPENDENCIES'; END IF;
END;
$precheck$;

CREATE FUNCTION public.leggi_maturato_personale_impresa(
 p_impresa uuid DEFAULT NULL,p_cursore uuid DEFAULT NULL,p_impronta text DEFAULT NULL,p_limite integer DEFAULT 250)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,pg_temp
AS $reader$
DECLARE i uuid;u uuid;risultato jsonb;
BEGIN
 IF p_limite IS NULL OR p_limite<1 OR p_limite>250
 OR (p_cursore IS NULL) IS DISTINCT FROM (p_impronta IS NULL)
 OR (p_impronta IS NOT NULL AND p_impronta !~ '^[0-9a-f]{64}$') THEN
  RAISE EXCEPTION 'Parametri lettura personale non validi' USING ERRCODE='22023';
 END IF;
 u:=artecna_guardie.utente_jwt_corrente();
 IF u IS NULL OR NOT EXISTS(SELECT FROM public.utenti_impresa x WHERE x.user_id=u AND x.attivo AND x.ruolo='titolare') THEN
  RAISE EXCEPTION 'Consultazione personale riservata al titolare attivo' USING ERRCODE='42501';
 END IF;
 i:=coalesce(p_impresa,artecna_contabilita.impresa_corrente());
 IF i IS NULL OR artecna_contabilita.autorizza_impresa(i) IS DISTINCT FROM u
 OR NOT EXISTS(SELECT FROM artecna_contabilita.operatori_contabili o JOIN artecna_contabilita.imprese_contabili a ON a.id=o.impresa_id
  WHERE o.user_id=u AND o.impresa_id=i AND o.attivo AND a.attiva) THEN
  RAISE EXCEPTION 'Impresa non autorizzata' USING ERRCODE='42501';
 END IF;
 WITH righe AS MATERIALIZED (
  SELECT p.id,p.rapportino_id,r.cantiere_id,r.data,r.versione_prestazioni,r.stato_operativo,
   p.ore,p.costo_orario_interno_storico,p.rimossa_at,p.revisione,
   p.rimossa_at IS NULL AND r.versione_prestazioni=1 AND r.data IS NOT NULL AND isfinite(r.data)
    AND r.data BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'
    AND p.ore IS NOT NULL AND p.ore>0 AND p.ore::text NOT IN('NaN','Infinity','-Infinity')
    AND p.costo_orario_interno_storico IS NOT NULL AND p.costo_orario_interno_storico>=0
    AND p.costo_orario_interno_storico::text NOT IN('NaN','Infinity','-Infinity') eleggibile
  FROM public.rapportino_prestazioni p JOIN public.rapportini r ON r.id=p.rapportino_id
  JOIN public.cantieri c ON c.id=r.cantiere_id WHERE c.contabilita_impresa_id=i
 ), rapporti AS (
  SELECT rapportino_id,CASE WHEN bool_and(eleggibile) FILTER(WHERE rimossa_at IS NULL)
   THEN round(sum(ore*costo_orario_interno_storico) FILTER(WHERE rimossa_at IS NULL),2) END costo
  FROM righe GROUP BY rapportino_id
 ), documento AS MATERIALIZED (
  SELECT r.id,jsonb_build_object('id',r.id,'rapportino_id',r.rapportino_id,'cantiere_id',r.cantiere_id,
   'data',to_char(r.data,'YYYY-MM-DD'),'versione_prestazioni',r.versione_prestazioni,'stato_operativo',r.stato_operativo,
   'ore',r.ore::text,'costo_orario_interno_storico',r.costo_orario_interno_storico::text,
   'rimossa_at',r.rimossa_at,'revisione',r.revisione::text,'eleggibile',coalesce(r.eleggibile,false),
   'importo_rapporto',a.costo::text) corpo,r.rimossa_at,r.eleggibile
  FROM righe r JOIN rapporti a ON a.rapportino_id=r.rapportino_id
 ), fotografia AS (
  SELECT count(*) totale,count(*) FILTER(WHERE rimossa_at IS NULL) attive,count(*) FILTER(WHERE rimossa_at IS NOT NULL) rimosse,
   count(*) FILTER(WHERE rimossa_at IS NULL AND eleggibile IS NOT TRUE) incomplete,
   encode(sha256(convert_to(jsonb_build_object('autore',u,'impresa',i,'righe',coalesce(jsonb_agg(corpo ORDER BY id),'[]'::jsonb))::text,'UTF8')),'hex') impronta
  FROM documento
 ), pagina AS MATERIALIZED (SELECT * FROM documento WHERE p_cursore IS NULL OR id>p_cursore ORDER BY id LIMIT p_limite)
 SELECT jsonb_build_object('versione',1,'autore',u,'impresa',i,'totale',f.totale,'attive',f.attive,'rimosse',f.rimosse,'incomplete',f.incomplete,
  'impronta',f.impronta,'continuazione_valida',p_impronta IS NULL OR p_impronta=f.impronta,
  'cursore_valido',p_cursore IS NULL OR EXISTS(SELECT FROM documento WHERE id=p_cursore),
  'righe',coalesce((SELECT jsonb_agg(corpo ORDER BY id) FROM pagina),'[]'::jsonb),
  'successivo',CASE WHEN EXISTS(SELECT FROM documento WHERE id>(SELECT id FROM pagina ORDER BY id DESC LIMIT 1))
   THEN (SELECT id FROM pagina ORDER BY id DESC LIMIT 1) END) INTO risultato FROM fotografia f;
 IF risultato->>'continuazione_valida'<>'true' OR risultato->>'cursore_valido'<>'true' THEN
  RAISE EXCEPTION 'Fotografia personale cambiata o cursore non valido; aggiornamento esplicito richiesto' USING ERRCODE='40001';
 END IF;
 RETURN risultato-'continuazione_valida'-'cursore_valido';
END;
$reader$;
REVOKE ALL ON FUNCTION public.leggi_maturato_personale_impresa(uuid,uuid,text,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.leggi_maturato_personale_impresa(uuid,uuid,text,integer) TO authenticated;
COMMENT ON FUNCTION public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)
 IS 'M1: owner-only historical personnel read; no direct table grants, no portal costs, no application writes.';
DO $postcheck$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid='public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)'::regprocedure
  AND prosecdef AND provolatile='s' AND proowner='postgres'::regrole AND proconfig=ARRAY['search_path=pg_catalog, pg_temp'])
 OR has_function_privilege('anon','public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)','EXECUTE')
 OR has_function_privilege('service_role','public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)','EXECUTE') THEN
  RAISE EXCEPTION 'STOP_M1_READER_POSTCHECK';
 END IF;
 IF EXISTS(SELECT FROM pg_proc p,LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
  WHERE p.oid='public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)'::regprocedure
   AND a.grantee NOT IN('postgres'::regrole,'authenticated'::regrole)) THEN RAISE EXCEPTION 'STOP_M1_READER_UNEXPECTED_DEFAULT_ACL'; END IF;
END;
$postcheck$;
COMMIT;
