BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='25s';
DO $$ BEGIN IF current_database()<>'postgres' OR current_user<>'postgres' OR session_user<>'postgres' OR current_setting('server_version_num')::integer NOT BETWEEN 170000 AND 179999 THEN RAISE EXCEPTION 'STOP_IDENTITA'; END IF; IF (SELECT array_agg(signature) FROM artecna_distruzione.hard_delete_catalog_expected) IS DISTINCT FROM ARRAY[artecna_distruzione.hard_delete_catalog()] THEN RAISE EXCEPTION 'STOP_CATALOGO'; END IF; IF (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.anteprima_bluenext_integrata(jsonb)')) IS DISTINCT FROM 'f20419a2f52b4d52006d8edebcea68371bd17d769255f8acfbade9d6062695f5' THEN RAISE EXCEPTION 'STOP_DIPENDENZA_DIVERGENTE: public.anteprima_bluenext_integrata(jsonb)'; END IF;
IF (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('artecna_notifiche.riconcilia_acconto_fiscale(uuid,timestamp with time zone)')) IS DISTINCT FROM '56d37715433a2c568fc9f1e3c4f63210d934768eae79c2c3c36236ba59542fc4' THEN RAISE EXCEPTION 'STOP_DIPENDENZA_DIVERGENTE: artecna_notifiche.riconcilia_acconto_fiscale(uuid,timestamp with time zone)'; END IF; END $$;
SELECT jsonb_build_object('marker','ARTECNA_QUADRATURA_PRECHECK_READONLY','readonly',current_setting('transaction_read_only'),'backend_ssl',(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),'fingerprints',(SELECT jsonb_agg(x) FROM (SELECT 'public.cantieri' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.cantieri t
UNION ALL
SELECT 'public.fatture_emesse' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.fatture_emesse t
UNION ALL
SELECT 'public.acconti_cantiere' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.acconti_cantiere t
UNION ALL
SELECT 'public.fatture_fornitori' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.fatture_fornitori t
UNION ALL
SELECT 'public.fatture_fornitori_righe' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.fatture_fornitori_righe t
UNION ALL
SELECT 'public.preventivi_cantiere' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.preventivi_cantiere t
UNION ALL
SELECT 'public.sal_lavorazioni' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.sal_lavorazioni t
UNION ALL
SELECT 'public.utenti_impresa' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.utenti_impresa t
UNION ALL
SELECT 'public.utenti_cantiere' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.utenti_cantiere t
UNION ALL
SELECT 'artecna_contabilita.fatture_sdi' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_contabilita.fatture_sdi t
UNION ALL
SELECT 'artecna_contabilita.storni_acconti' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_contabilita.storni_acconti t
UNION ALL
SELECT 'artecna_contabilita.acconti_fiscali' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_contabilita.acconti_fiscali t
UNION ALL
SELECT 'artecna_contabilita.imputazioni_acconti' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_contabilita.imputazioni_acconti t
UNION ALL
SELECT 'artecna_contabilita.quote_lorde_clienti' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_contabilita.quote_lorde_clienti t
UNION ALL
SELECT 'artecna_contabilita.attribuzioni_clienti' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_contabilita.attribuzioni_clienti t
UNION ALL
SELECT 'artecna_contabilita.incassi_lordi_clienti' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_contabilita.incassi_lordi_clienti t
UNION ALL
SELECT 'artecna_notifiche.evento_notificabile' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_notifiche.evento_notificabile t
UNION ALL
SELECT 'artecna_notifiche.notifica' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_notifiche.notifica t) x));
ROLLBACK;
