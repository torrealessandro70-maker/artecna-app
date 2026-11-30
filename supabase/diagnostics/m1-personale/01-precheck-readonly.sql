BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='25s';SET LOCAL lock_timeout='3s';SET LOCAL search_path=pg_catalog,pg_temp;
WITH fotografia AS(WITH baseline AS(SELECT 'artecna_addebiti.gruppi' relazione,count(*) righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') sha256 FROM artecna_addebiti.gruppi t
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
SELECT jsonb_build_object('baseline',(SELECT jsonb_agg(to_jsonb(b) ORDER BY relazione COLLATE "C") FROM baseline b),'security',(SELECT jsonb_agg(to_jsonb(s) ORDER BY relazione COLLATE "C") FROM security s),'guards',(SELECT jsonb_agg(to_jsonb(g) ORDER BY firma COLLATE "C") FROM guards g)) stato) SELECT jsonb_build_object('marker','ARTECNA_M1_PERSONALE_PREFLIGHT_READONLY','identity',jsonb_build_object('database',current_database(),'role',current_user,'session_role',session_user,'readonly',current_setting('transaction_read_only'),'backend_ssl',(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),'rollback_proven_by_row',false),'state',stato,'reader',(SELECT jsonb_build_object('signature',p.pronamespace::regnamespace::text||'.'||p.proname||'('||replace(oidvectortypes(p.proargtypes),', ', ',')||')','owner',p.proowner::regrole::text,'definer',p.prosecdef,'volatility',p.provolatile,'config',p.proconfig,'acl',p.proacl::text,'canonical_sha256',encode(sha256(convert_to(replace(replace(p.prosrc,E'\r\n',E'\n'),E'\r',E'\n'),'UTF8')),'hex'),'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE'),'service_role_execute',has_function_privilege('service_role',p.oid,'EXECUTE')) FROM pg_proc p WHERE p.oid=to_regprocedure('public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)')),'direct_authenticated_select',has_column_privilege('authenticated','public.rapportino_prestazioni','costo_orario_interno_storico','SELECT')) evidence FROM fotografia;
ROLLBACK;
