BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='25s';
DO $$ BEGIN IF current_database()<>'postgres' OR current_user<>'postgres' OR session_user<>'postgres' OR current_setting('server_version_num')::integer NOT BETWEEN 170000 AND 179999 THEN RAISE EXCEPTION 'STOP_IDENTITA'; END IF; IF (SELECT array_agg(signature) FROM artecna_distruzione.hard_delete_catalog_expected) IS DISTINCT FROM ARRAY[artecna_distruzione.hard_delete_catalog()] THEN RAISE EXCEPTION 'STOP_CATALOGO'; END IF; IF (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.anteprima_bluenext_integrata(jsonb)')) IS DISTINCT FROM '6935c30e4478a364ed34b19636c1493d04ac1cbc3759a5e8dcbc90288e3c7be2' THEN RAISE EXCEPTION 'STOP_RECUPERO_DIVERGENTE'; END IF;
IF (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('artecna_notifiche.riconcilia_acconto_fiscale(uuid,timestamp with time zone)')) IS DISTINCT FROM '7d24ef50120ddf3a693b1850642663f8cdb1c35a50fbb96dec9b46b504f55650' THEN RAISE EXCEPTION 'STOP_RECUPERO_DIVERGENTE'; END IF; END $$;
SELECT jsonb_build_object('marker','ARTECNA_QUADRATURA_POSTCHECK_READONLY','readonly',current_setting('transaction_read_only'),'backend_ssl',(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),'oggetti',(SELECT jsonb_agg(x) FROM (SELECT 'public.anteprima_bluenext_integrata(jsonb)' AS funzione, encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex')='6935c30e4478a364ed34b19636c1493d04ac1cbc3759a5e8dcbc90288e3c7be2' AS conforme FROM pg_proc WHERE oid=to_regprocedure('public.anteprima_bluenext_integrata(jsonb)') UNION ALL SELECT 'artecna_notifiche.riconcilia_acconto_fiscale(uuid,timestamp with time zone)' AS funzione, encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex')='7d24ef50120ddf3a693b1850642663f8cdb1c35a50fbb96dec9b46b504f55650' AS conforme FROM pg_proc WHERE oid=to_regprocedure('artecna_notifiche.riconcilia_acconto_fiscale(uuid,timestamp with time zone)')) x),'fingerprints',(SELECT jsonb_agg(x) FROM (SELECT 'public.cantieri' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.cantieri t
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
