BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL statement_timeout='25s';
SET LOCAL lock_timeout='3s';
DO $$ BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres'
 OR to_regprocedure('public.conferma_bluenext_integrato(uuid,jsonb,jsonb,text,boolean,boolean)') IS NULL
 OR to_regclass('artecna_contabilita.imprese_contabili') IS NOT NULL
 OR to_regprocedure('public.contesto_metadati_contabili(uuid,uuid)') IS NOT NULL
 OR (SELECT array_agg(signature) FROM artecna_distruzione.hard_delete_catalog_expected) IS DISTINCT FROM ARRAY[artecna_distruzione.hard_delete_catalog()]
 THEN RAISE EXCEPTION 'STOP_PREREQUISITI_INDIPENDENZA'; END IF;
 IF NOT EXISTS(SELECT FROM pg_index i WHERE i.indexrelid=to_regclass('public.fatture_emesse_bluenext_identita') AND i.indrelid='public.fatture_emesse'::regclass AND i.indisunique AND i.indisvalid AND i.indisready AND i.indnkeyatts=1 AND i.indnatts=1 AND i.indexprs IS NULL
 AND i.indkey::text=(SELECT attnum::text FROM pg_attribute WHERE attrelid='public.fatture_emesse'::regclass AND attname='bluenext_identita') AND pg_get_expr(i.indpred,i.indrelid)='(bluenext_identita IS NOT NULL)') THEN RAISE EXCEPTION 'STOP_INDICE_BLUENEXT_DIVERGENTE'; END IF;
END $$;
DO $$ BEGIN
IF current_database()<>'postgres' OR current_user<>'postgres' OR session_user<>'postgres' OR current_setting('server_version_num')::integer NOT BETWEEN 170000 AND 179999 THEN RAISE EXCEPTION 'STOP_IDENTITA'; END IF;
IF EXISTS(SELECT FROM (VALUES
('artecna_clienti_sicurezza.puo_scrivere_sorgente(uuid)','1d868d1fc699edcd3829534fbddab4d4275c481a8c49ebe62c672a1960aa814c','a33513edc516461e9d0c1a44cf38d145a388fcd76f9e14fdeb595f9588bc9759'),
('artecna_contabilita.autorizza(uuid)','5fe167a72111a73f34a6c24f8532694e54de320b5d1da0e080a9dfd0a773d33d','9ad8df1b41d6e38a072baad3dac24abd8a697980a0b004115f8676aee79a851a'),
('artecna_contabilita.autorizza_acconto_fiscale(uuid)','80ba7210ecd8d3ea2550425233aacdd5b320f2ca45bd435717f6fd863348b09b','c4dadd9fdfdc133ae811f8b7ebf21655bee04642ab0e56b4e0ada64a1d9c4686'),
('artecna_contabilita.documento_riconciliazione(uuid, jsonb)','95114bc3058f2a7a6255a324322591d43756d50579ce12ae52b9174ecb48197a','53a910c525a95049d560a0a3f434f31758f6d0591a307d628ee6925369aa7078'),
('artecna_contabilita.fonte_fattura(public.fatture_emesse)','56ef166fe77f8c5ee2327768f8bf94f313382799c610cfd355a34ba0aa40117e','4c753bfb95ab42f8b70bd6a76fe4925435e044fd0f908e93858b21ee5a59966b'),
('artecna_contabilita.leggi_identita_xml_bluenext(text)','c9b862599d2f31532c38f9e8733c5cbd160dcaca399fadd30831ac2fa62aeeaa','c328b08900e6f78129bcf7e4bb24beaf790828e9103bac48273cb5a5c52c7f6f'),
('artecna_contabilita.proteggi_incassi_lordi()','d489ce955ddcbab363b8bba5002971873e1d61655a6ddc95a77e3bf75f595cb6','99e900b73a92af220cb134aa51d122502e362c4cd784c38629120b2473998b47'),
('artecna_contabilita.risolvi_iva_persistita(jsonb, jsonb)','3c2388ccf578e9cfa684eb4e60bf8bd7269538d4edf24903c79fd39b4dfee183','1a8d9c132f4bb382fcbc7051c5b9af4de4045c118e6cbf46211c7a9edc587aa4'),
('artecna_contabilita.xml_originale_bluenext(uuid)','cb35ecfeb6155968f0a8e86f3fb16120d7cd0f127c0ad20e6fd015b5d6a55acd','39e11eae52a42466ae1c2c727240871f3f07400068a670ec0297bc1b4eb9c9f0'),
('artecna_guardie.utente_jwt_corrente()','9ab5ea099e74ec09e83b1505c51a3647791195aed7c742dcc3f257dfc7d2f300','25cc21b0cbf862450ba86fd6478369ea1d314b406a138fe5f1a2fcd9127d0c3d'),
('artecna_guardie.utente_puo_modificare_cantiere(uuid, uuid)','b14c8c5608e62555b6abb8ffbc8412a1023103805add2325ec40c89761b69d2e','129cf5f8a7f41e4855e2ec4ddf49114b59edb8f75399d2793bd36236f2c3975f'),
('artecna_guardie.utente_puo_operare_impresa(uuid)','55c155a7df9c0d3d81f69c144256ebd02b51c0bc985ccfec002a2e41e6e55569','90afb10b5855be800d645655e115f1e74b8013167ed0132e2769f1a6524d5df7'),
('artecna_notifiche.riconcilia_acconto_fiscale(uuid, timestamp with time zone)','7d24ef50120ddf3a693b1850642663f8cdb1c35a50fbb96dec9b46b504f55650','47bd3ac07d20949e4d76740438e629302571b6a5fe0eb6be60dbf2968ed4f1b1'),
('public.anteprima_bluenext_integrata(jsonb)','6935c30e4478a364ed34b19636c1493d04ac1cbc3759a5e8dcbc90288e3c7be2','30a5b9ad538cbf7014365a9b69f59f03b4b0de06af68370db3f3e0ce5a38b0c4'),
('public.associa_fattura_bluenext(uuid, text, text[], text, boolean)','f2bf6adb2841022792737683c2d2974aa279efdb10d65f2ae1416b64182a0772','03f8b37b530bbf4f7c89aded718125a95669922d3c064ad5f9f1cd1b25507c50'),
('public.conferma_bluenext_integrato(uuid, jsonb, jsonb, text, boolean, boolean)','4231d8971f347fc26169b20a12078a4bbc9052d6d821fabe8641be7a626b5b7e','159abddb0708804894792ae958fff23e23b2361a9fc65d57e10c86448df25d54'),
('public.confronta_fattura_bluenext(uuid, text, text[])','bab2f847f2794c6f386dcb4ce6749c96f38072633892b4666412fcf65b8054ce','3f763b87ebefd22c2aeebdd6b729cff76854215e0bb665ccab64b091f9992bf4'),
('public.importa_fatture_bluenext(text[], uuid)','6c7bfe16f014ca78ea05a066d02167aa5b0764abc61ed80ce42659a93941aef1','a82c6c28d95a03df6b2e5559a1330879ce451690848724bc112dcdc3d75c2e1d'),
('public.leggi_fattura_sdi(uuid)','8dd86e443d0d13b90cbd437c6944f35dbf7fc93a9f87a18574e0b3c9e112ed8a','534fafb5e20bd9ef29afdfffdea0b7279c20a3e7e10b6c1582e3fa56b349ab2a'),
('public.leggi_incassi_fatturazione_impresa(date, date)','87a51e56505e296cb830acef1c3022118caf1c767cf1520d6f3c5b6101f1b5d8','ed46e8a745d86c6a42eeface043f6238ded1bf466a668a4c2f3d69e9ca229422'),
('public.leggi_riconciliazione_unificata(uuid, uuid, jsonb)','209c0d6125216f12b22f1dae8fc0d6fb4bbe20c455a8ab978fa886c4db8aab30','c2e5e9e840d6f84746fdfac21cdca46749d96a6147fc621185a8f3b6c9766955'),
('public.revoca_riconciliazione_unificata(uuid, uuid)','bccea7d587c99ec3a64924ea9e69ffbbe1c4d77f36b2b22b63d94ff80da7a286','277d1b39ae840420bf6498287e4dbd749d5bc10468e6d602fec0fc9113bb8e1d'),
('public.riconcilia_acconto_fattura(uuid, uuid, uuid, uuid, jsonb, jsonb, text, text, boolean, jsonb)','6f73c5a739bf416a62ffb7f84feb1dad0cc6c9ed07039abcc610a9a8cf8c9b34','a827550d8f0f6379c8c5a5f547a4a6a5bf57f380ac302e0618a2b2b24bf2d08c')
) e(signature,corpo,attributi) WHERE (SELECT encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex')=e.corpo AND encode(sha256(convert_to(jsonb_build_array(p.prosecdef,p.provolatile,p.proconfig,p.proacl::text,pg_get_userbyid(p.proowner),p.proargnames,pg_get_function_arguments(p.oid),p.proretset,format_type(p.prorettype,NULL),p.proparallel,p.proisstrict,p.proleakproof)::text,'UTF8')),'hex')=e.attributi FROM pg_proc p WHERE p.oid=to_regprocedure(e.signature)) IS DISTINCT FROM true) THEN RAISE EXCEPTION 'STOP_DEFINIZIONI_O_ACL_INDIPENDENZA'; END IF;
IF to_regclass('artecna_contabilita.imprese_contabili') IS NOT NULL OR EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname||'.'||p.proname=ANY(ARRAY['artecna_contabilita.autorizza_impresa','artecna_contabilita.bozza_senza_attestazioni','artecna_contabilita.cliente_documentale_impresa','artecna_contabilita.fotografia_incassi_impresa','artecna_contabilita.ha_cantiere_contabile','artecna_contabilita.ha_impresa','artecna_contabilita.identita_cliente_canonica','artecna_contabilita.impresa_cantiere_autorizzato','artecna_contabilita.impresa_corrente','artecna_contabilita.incasso_proprieta','artecna_contabilita.iva_documentale_impresa','artecna_contabilita.metadati_contabili_riservati','artecna_contabilita.totale_documentale','public.anteprima_bluenext_impresa','public.attribuisci_gestione_incasso','public.conferma_bluenext_impresa','public.conferma_incassi_impresa','public.contesto_metadati_contabili','public.elimina_bozza_contabile','public.leggi_bozze_contabili','public.leggi_esito_incassi_impresa','public.leggi_fonti_fiscali_impresa','public.leggi_gestioni_incassi_impresa','public.leggi_imprese_contabili','public.leggi_incassi_impresa','public.revoca_quota_impresa','public.salva_bozza_contabile'])) THEN RAISE EXCEPTION 'STOP_COLLISIONE_INDIPENDENZA'; END IF;
IF NOT EXISTS(SELECT FROM public.utenti_impresa WHERE attivo AND ruolo='titolare') THEN RAISE EXCEPTION 'STOP_OPERATORI_IMPRESA'; END IF;
IF (SELECT array_agg(signature) FROM artecna_distruzione.hard_delete_catalog_expected) IS DISTINCT FROM ARRAY[artecna_distruzione.hard_delete_catalog()] THEN RAISE EXCEPTION 'STOP_CATALOGO'; END IF;
END $$;
SELECT jsonb_build_object('marker','ARTECNA_INDIPENDENZA_PRECHECK_READONLY','readonly',current_setting('transaction_read_only'),'isolation',current_setting('transaction_isolation'),'backend_ssl',(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),'fingerprints',(SELECT jsonb_agg(to_jsonb(f) ORDER BY relazione) FROM (SELECT 'public.cantieri' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.cantieri t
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
SELECT 'artecna_notifiche.notifica' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_notifiche.notifica t) f),'rollback_proven_by_row',false) evidence;
ROLLBACK;
