BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL statement_timeout='45s';SET LOCAL lock_timeout='3s';SET LOCAL search_path=pg_catalog,pg_temp;
DO $identity$ BEGIN IF current_database()<>'postgres' OR current_user<>'postgres' OR session_user<>'postgres' OR (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) IS DISTINCT FROM true THEN RAISE EXCEPTION 'STOP_M1_IDENTITY_TLS'; END IF;IF to_regprocedure('public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)') IS NOT NULL THEN RAISE EXCEPTION 'STOP_M1_READER_ALREADY_EXISTS'; END IF;END $identity$;
LOCK TABLE artecna_addebiti.gruppi,artecna_addebiti.richieste,artecna_addebiti.righe_gruppo,artecna_contabilita.attribuzioni_clienti,artecna_contabilita.incassi_lordi_clienti,artecna_contabilita.quote_lorde_clienti,artecna_contabilita.rettifiche_riferimenti_incassi,public.cantieri,public.economia_righe,public.fatture_emesse,public.fatture_fornitori,public.fatture_fornitori_righe,public.fornitori_rettifiche,public.materiali_cantiere,public.materiali_impresa,public.pagamenti_fornitori,public.spese_impresa,public.pagamenti_operai,public.rapportini,public.rapportino_prestazioni,public.timbrature,artecna_contabilita.scadenze_fiscali,artecna_contabilita.documenti_fiscali IN SHARE MODE;
CREATE TEMP TABLE m1_personale_before ON COMMIT PRESERVE ROWS AS WITH baseline AS(SELECT 'artecna_addebiti.gruppi' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_addebiti.gruppi t
UNION ALL
SELECT 'artecna_addebiti.richieste' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_addebiti.richieste t
UNION ALL
SELECT 'artecna_addebiti.righe_gruppo' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_addebiti.righe_gruppo t
UNION ALL
SELECT 'artecna_contabilita.attribuzioni_clienti' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_contabilita.attribuzioni_clienti t
UNION ALL
SELECT 'artecna_contabilita.incassi_lordi_clienti' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_contabilita.incassi_lordi_clienti t
UNION ALL
SELECT 'artecna_contabilita.quote_lorde_clienti' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_contabilita.quote_lorde_clienti t
UNION ALL
SELECT 'artecna_contabilita.rettifiche_riferimenti_incassi' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_contabilita.rettifiche_riferimenti_incassi t
UNION ALL
SELECT 'public.cantieri' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.cantieri t
UNION ALL
SELECT 'public.economia_righe' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.economia_righe t
UNION ALL
SELECT 'public.fatture_emesse' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.fatture_emesse t
UNION ALL
SELECT 'public.fatture_fornitori' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.fatture_fornitori t
UNION ALL
SELECT 'public.fatture_fornitori_righe' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.fatture_fornitori_righe t
UNION ALL
SELECT 'public.fornitori_rettifiche' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.fornitori_rettifiche t
UNION ALL
SELECT 'public.materiali_cantiere' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.materiali_cantiere t
UNION ALL
SELECT 'public.materiali_impresa' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.materiali_impresa t
UNION ALL
SELECT 'public.pagamenti_fornitori' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.pagamenti_fornitori t
UNION ALL
SELECT 'public.spese_impresa' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.spese_impresa t
UNION ALL
SELECT 'public.pagamenti_operai' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.pagamenti_operai t
UNION ALL
SELECT 'public.rapportini' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.rapportini t
UNION ALL
SELECT 'public.rapportino_prestazioni' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.rapportino_prestazioni t
UNION ALL
SELECT 'public.timbrature' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.timbrature t
UNION ALL
SELECT 'artecna_contabilita.scadenze_fiscali' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_contabilita.scadenze_fiscali t
UNION ALL
SELECT 'artecna_contabilita.documenti_fiscali' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_contabilita.documenti_fiscali t), security AS(
SELECT c.oid::regclass::text relazione,c.relowner::regrole::text proprietario,c.relacl::text acl,c.relrowsecurity rls,c.relforcerowsecurity force_rls,
(SELECT jsonb_agg(jsonb_build_object('column',a.attname,'acl',a.attacl::text) ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped) columns,
(SELECT jsonb_agg(to_jsonb(p) ORDER BY policyname COLLATE "C") FROM pg_policies p WHERE p.schemaname=n.nspname AND p.tablename=c.relname) policies
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.oid IN(SELECT to_regclass(relazione) FROM baseline)), guards AS(
SELECT p.oid::regprocedure::text firma,p.proowner::regrole::text proprietario,p.proacl::text acl,p.prosecdef definer,p.provolatile volatilita,p.proconfig config,
encode(sha256(convert_to(replace(replace(p.prosrc,E'\r\n',E'\n'),E'\r',E'\n'),'UTF8')),'hex') body_sha256
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN('artecna_contabilita','artecna_guardie') AND p.proname IN('impresa_corrente','ha_impresa','autorizza_impresa','utente_jwt_corrente','utente_puo_operare_impresa'))
SELECT jsonb_build_object('baseline',(SELECT jsonb_agg(to_jsonb(b) ORDER BY relazione COLLATE "C") FROM baseline b),'security',(SELECT jsonb_agg(to_jsonb(s) ORDER BY relazione COLLATE "C") FROM security s),'guards',(SELECT jsonb_agg(to_jsonb(g) ORDER BY firma COLLATE "C") FROM guards g)) stato;
-- Additive owner-only reader. No application rows, table grants or policies change.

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

CREATE TEMP TABLE m1_personale_after ON COMMIT PRESERVE ROWS AS WITH baseline AS(SELECT 'artecna_addebiti.gruppi' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_addebiti.gruppi t
UNION ALL
SELECT 'artecna_addebiti.richieste' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_addebiti.richieste t
UNION ALL
SELECT 'artecna_addebiti.righe_gruppo' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_addebiti.righe_gruppo t
UNION ALL
SELECT 'artecna_contabilita.attribuzioni_clienti' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_contabilita.attribuzioni_clienti t
UNION ALL
SELECT 'artecna_contabilita.incassi_lordi_clienti' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_contabilita.incassi_lordi_clienti t
UNION ALL
SELECT 'artecna_contabilita.quote_lorde_clienti' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_contabilita.quote_lorde_clienti t
UNION ALL
SELECT 'artecna_contabilita.rettifiche_riferimenti_incassi' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_contabilita.rettifiche_riferimenti_incassi t
UNION ALL
SELECT 'public.cantieri' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.cantieri t
UNION ALL
SELECT 'public.economia_righe' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.economia_righe t
UNION ALL
SELECT 'public.fatture_emesse' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.fatture_emesse t
UNION ALL
SELECT 'public.fatture_fornitori' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.fatture_fornitori t
UNION ALL
SELECT 'public.fatture_fornitori_righe' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.fatture_fornitori_righe t
UNION ALL
SELECT 'public.fornitori_rettifiche' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.fornitori_rettifiche t
UNION ALL
SELECT 'public.materiali_cantiere' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.materiali_cantiere t
UNION ALL
SELECT 'public.materiali_impresa' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.materiali_impresa t
UNION ALL
SELECT 'public.pagamenti_fornitori' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.pagamenti_fornitori t
UNION ALL
SELECT 'public.spese_impresa' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.spese_impresa t
UNION ALL
SELECT 'public.pagamenti_operai' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.pagamenti_operai t
UNION ALL
SELECT 'public.rapportini' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.rapportini t
UNION ALL
SELECT 'public.rapportino_prestazioni' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.rapportino_prestazioni t
UNION ALL
SELECT 'public.timbrature' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM public.timbrature t
UNION ALL
SELECT 'artecna_contabilita.scadenze_fiscali' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_contabilita.scadenze_fiscali t
UNION ALL
SELECT 'artecna_contabilita.documenti_fiscali' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_contabilita.documenti_fiscali t), security AS(
SELECT c.oid::regclass::text relazione,c.relowner::regrole::text proprietario,c.relacl::text acl,c.relrowsecurity rls,c.relforcerowsecurity force_rls,
(SELECT jsonb_agg(jsonb_build_object('column',a.attname,'acl',a.attacl::text) ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped) columns,
(SELECT jsonb_agg(to_jsonb(p) ORDER BY policyname COLLATE "C") FROM pg_policies p WHERE p.schemaname=n.nspname AND p.tablename=c.relname) policies
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.oid IN(SELECT to_regclass(relazione) FROM baseline)), guards AS(
SELECT p.oid::regprocedure::text firma,p.proowner::regrole::text proprietario,p.proacl::text acl,p.prosecdef definer,p.provolatile volatilita,p.proconfig config,
encode(sha256(convert_to(replace(replace(p.prosrc,E'\r\n',E'\n'),E'\r',E'\n'),'UTF8')),'hex') body_sha256
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN('artecna_contabilita','artecna_guardie') AND p.proname IN('impresa_corrente','ha_impresa','autorizza_impresa','utente_jwt_corrente','utente_puo_operare_impresa'))
SELECT jsonb_build_object('baseline',(SELECT jsonb_agg(to_jsonb(b) ORDER BY relazione COLLATE "C") FROM baseline b),'security',(SELECT jsonb_agg(to_jsonb(s) ORDER BY relazione COLLATE "C") FROM security s),'guards',(SELECT jsonb_agg(to_jsonb(g) ORDER BY firma COLLATE "C") FROM guards g)) stato;
DO $preservation$ BEGIN IF (SELECT stato FROM m1_personale_before) IS DISTINCT FROM (SELECT stato FROM m1_personale_after) THEN RAISE EXCEPTION 'STOP_M1_PRESERVATION'; END IF;END $preservation$;
COMMIT;
SELECT jsonb_build_object('marker','ARTECNA_M1_PERSONALE_COMMIT_RETURNED','at',clock_timestamp(),'precommit_checks',true,'sql_explicit_commit_count',1,'migration_sha256','ae8cb3dfa41ae03ab66e30927e24302838971e2c3e88588ae909f001a4b9c3ec','before',(SELECT stato FROM m1_personale_before),'after',(SELECT stato FROM m1_personale_after),'reader',(SELECT jsonb_build_object('signature',p.pronamespace::regnamespace::text||'.'||p.proname||'('||replace(oidvectortypes(p.proargtypes),', ', ',')||')','owner',p.proowner::regrole::text,'definer',p.prosecdef,'volatility',p.provolatile,'config',p.proconfig,'acl',p.proacl::text,'canonical_sha256',encode(sha256(convert_to(replace(replace(p.prosrc,E'\r\n',E'\n'),E'\r',E'\n'),'UTF8')),'hex'),'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE'),'service_role_execute',has_function_privilege('service_role',p.oid,'EXECUTE')) FROM pg_proc p WHERE p.oid=to_regprocedure('public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)'))) evidence;
