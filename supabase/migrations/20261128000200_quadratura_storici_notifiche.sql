-- SOLO CANDIDATA LOCALE: nessuna applicazione remota in questo step.
-- Nessuna nuova tabella permanente, nessuna riclassificazione storica, nessun cambiamento PUBLIC.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='25s';
LOCK TABLE artecna_distruzione.hard_delete_catalog_expected IN EXCLUSIVE MODE;
DO $$ BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres' THEN RAISE EXCEPTION 'STOP_RUOLO'; END IF;
 IF (SELECT array_agg(signature) FROM artecna_distruzione.hard_delete_catalog_expected) IS DISTINCT FROM ARRAY[artecna_distruzione.hard_delete_catalog()] THEN RAISE EXCEPTION 'STOP_CATALOGO'; END IF;
 IF (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.anteprima_bluenext_integrata(jsonb)')) IS DISTINCT FROM 'f20419a2f52b4d52006d8edebcea68371bd17d769255f8acfbade9d6062695f5' THEN RAISE EXCEPTION 'STOP_DIPENDENZA_DIVERGENTE: public.anteprima_bluenext_integrata(jsonb)'; END IF;
IF (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('artecna_notifiche.riconcilia_acconto_fiscale(uuid,timestamp with time zone)')) IS DISTINCT FROM '56d37715433a2c568fc9f1e3c4f63210d934768eae79c2c3c36236ba59542fc4' THEN RAISE EXCEPTION 'STOP_DIPENDENZA_DIVERGENTE: artecna_notifiche.riconcilia_acconto_fiscale(uuid,timestamp with time zone)'; END IF;
END $$;
LOCK TABLE public.cantieri,public.fatture_emesse,public.acconti_cantiere,public.fatture_fornitori,public.fatture_fornitori_righe,public.preventivi_cantiere,public.sal_lavorazioni,public.utenti_impresa,public.utenti_cantiere,artecna_contabilita.fatture_sdi,artecna_contabilita.storni_acconti,artecna_contabilita.acconti_fiscali,artecna_contabilita.imputazioni_acconti,artecna_contabilita.quote_lorde_clienti,artecna_contabilita.attribuzioni_clienti,artecna_contabilita.incassi_lordi_clienti,artecna_notifiche.evento_notificabile,artecna_notifiche.notifica IN SHARE MODE;
CREATE TEMP TABLE quadratura_prima ON COMMIT DROP AS SELECT 'public.cantieri' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.cantieri t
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
SELECT 'artecna_notifiche.notifica' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_notifiche.notifica t;
CREATE OR REPLACE FUNCTION public.anteprima_bluenext_integrata(p_documenti jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid; e jsonb; x jsonb; f public.fatture_emesse; c uuid; cnt integer; scelta jsonb; report jsonb; out_rows jsonb:='[]';
 errori jsonb; versione jsonb; nome text; key text; keys text[]:='{}'; receipt_data jsonb; current_sdi jsonb; op jsonb;
BEGIN
 u:=artecna_guardie.utente_jwt_corrente();
 IF u IS NULL OR jsonb_typeof(p_documenti) IS DISTINCT FROM 'array' OR jsonb_array_length(p_documenti) NOT BETWEEN 1 AND 30
 OR octet_length(p_documenti::text)>10000000 THEN RAISE EXCEPTION 'Richiesta non valida' USING ERRCODE='42501'; END IF;
 FOR e IN SELECT value FROM jsonb_array_elements(p_documenti) LOOP
  errori:='[]';f:=NULL;scelta:=NULL;c:=NULL;report:=e->'report';nome:=e->>'nome';
  x:=artecna_contabilita.leggi_identita_xml_bluenext(e->>'xml');
  IF x IS NULL OR encode(sha256(convert_to(e->>'xml','UTF8')),'hex') IS DISTINCT FROM e->>'xml_sha'
  THEN RAISE EXCEPTION 'XML o impronta non verificabili' USING ERRCODE='22023'; END IF;
  key:=x->>'identita';IF key=ANY(keys) THEN RAISE EXCEPTION 'Identità ripetuta nel lotto' USING ERRCODE='23505'; END IF;keys:=array_append(keys,key);
  IF cardinality(xpath('//*[local-name()="Divisa"]',xmlparse(document e->>'xml')))<>1 OR (xpath('string(//*[local-name()="Divisa"])',xmlparse(document e->>'xml')))[1]::text<>'EUR'
  THEN errori:=errori||'"Valuta diversa da EUR o non documentata"'::jsonb; END IF;
  SELECT count(*) INTO cnt FROM public.fatture_emesse WHERE upper(btrim(numero_fattura))=upper(x->>'numero') AND extract(year FROM data_fattura)=extract(year FROM (x->>'data')::date);
  IF cnt=1 THEN
   SELECT * INTO f FROM public.fatture_emesse WHERE upper(btrim(numero_fattura))=upper(x->>'numero') AND extract(year FROM data_fattura)=extract(year FROM (x->>'data')::date);
   PERFORM artecna_contabilita.autorizza(f.id);c:=f.cantiere_id;
   IF (public.confronta_fattura_bluenext(f.id,e->>'xml',ARRAY[e->>'xml_sha'])->>'esito') NOT IN('Gia associata','Verificabile','Conferma assistita')
   THEN errori:=errori||'"Fattura storica discordante: nessun importo riscritto"'::jsonb; END IF;
   IF coalesce(artecna_contabilita.xml_originale_bluenext(f.id),to_jsonb(f)->>'xml_testo','')<>'' AND coalesce(artecna_contabilita.xml_originale_bluenext(f.id),to_jsonb(f)->>'xml_testo') IS DISTINCT FROM e->>'xml' THEN errori:=errori||'"XML persistito differente"'::jsonb; END IF;
  ELSIF cnt>1 THEN errori:=errori||'"Fattura non univoca"'::jsonb;
  ELSE c:=nullif(e->>'cantiere','')::uuid;
  END IF;
  IF c IS NULL THEN errori:=errori||'"Cantiere non verificato"'::jsonb;
  ELSIF artecna_clienti_sicurezza.puo_scrivere_sorgente(c) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Cantiere non autorizzato' USING ERRCODE='42501'; END IF;
  IF report IS NOT NULL AND report<>'null'::jsonb THEN
   IF jsonb_typeof(report)<>'object' OR upper(btrim(report->>'numero')) IS DISTINCT FROM upper(x->>'numero')
   OR report->>'data' IS DISTINCT FROM x->>'data' OR (report->>'totale')::numeric IS DISTINCT FROM (x->>'totale')::numeric
   OR upper(regexp_replace(btrim(report->>'cliente'),'[[:space:]]+',' ','g')) IS DISTINCT FROM upper(regexp_replace(x->>'cliente','[[:space:]]+',' ','g'))
   OR regexp_replace(upper(report->>'identificativo'),'^IT(?=[0-9]{11}$)','') NOT IN(coalesce(regexp_replace(x->>'partita_iva','^IT(?=[0-9]{11}$)',''),'!'),coalesce(x->>'codice_fiscale','!'))
   OR coalesce(report->>'identificativo','')='' OR coalesce(report->>'fonte','') !~ '^[a-f0-9]{64}$'
   OR coalesce(report->>'idSdi','')<>'' AND report->>'idSdi' !~ '^[0-9]{1,30}$'
   THEN errori:=errori||'"Report intermediario non coerente con XML"'::jsonb; END IF;
  END IF;
  IF f.id IS NOT NULL AND artecna_contabilita.xml_originale_bluenext(f.id) IS NULL AND coalesce(to_jsonb(f)->>'xml_testo','')=''
   AND EXISTS(SELECT FROM artecna_contabilita.attribuzioni_clienti z WHERE z.fattura_id=f.id AND z.scollegato_at IS NULL AND z.riconciliazione IS NOT NULL)
  THEN errori:=errori||'"Riconciliazione già attiva senza XML originale: verificare la fonte prima di aggiornarla"'::jsonb; END IF;
  IF e->'ricevuta' IS NOT NULL AND e->'ricevuta'<>'null'::jsonb THEN
   BEGIN
    receipt_data:=artecna_contabilita.esamina_ricevuta_bluenext(e);
    IF f.id IS NOT NULL THEN
     current_sdi:=public.leggi_fattura_sdi(f.id);
     IF current_sdi->>'esito' IN('consegnata','mancata_consegna','scartata') AND (current_sdi->>'esito',current_sdi->>'protocollo') IS DISTINCT FROM (receipt_data->>'esito',receipt_data->>'protocollo')
     THEN errori:=errori||'"Ricevuta discordante dalla cronologia SdI esistente"'::jsonb; END IF;
    END IF;
   EXCEPTION WHEN data_exception THEN errori:=errori||'"Ricevuta incompleta: verificare identificativo, file e date originali"'::jsonb;
   END;
  END IF;
  -- Independent ordinal numbers are deliberately absent from the matching key.
  -- Only an existing documented gross receipt can qualify: invoice emission is not a payment.
  IF c IS NOT NULL AND x->>'tipo' IN('TD01','TD02') AND (x->>'imponibile')::numeric+(x->>'iva')::numeric=(x->>'totale')::numeric
   AND cardinality(xpath('//*[local-name()="DatiRiepilogo"]/*[local-name()="EsigibilitaIVA"]',xmlparse(document e->>'xml')))=cardinality(xpath('//*[local-name()="DatiRiepilogo"]',xmlparse(document e->>'xml')))
   AND NOT EXISTS(SELECT FROM unnest(xpath('//*[local-name()="EsigibilitaIVA"]/text()',xmlparse(document e->>'xml'))) v WHERE v::text<>'I')
   AND NOT EXISTS(SELECT FROM unnest(xpath('//*[local-name()="Natura"]/text()',xmlparse(document e->>'xml'))) v WHERE v::text LIKE 'N6%') THEN
   SELECT count(*),(jsonb_agg(jsonb_build_object('acconto',a.id,'incasso',i.id,'netto',a.importo,'lordo',i.importo,'data',i.ricevuto_il,'stato_fiscale',public.leggi_acconto_fiscale(a.id)) ORDER BY a.id,i.id))->0 INTO cnt,scelta
   FROM public.acconti_cantiere a JOIN artecna_contabilita.incassi_lordi_clienti i ON i.acconto_id=a.id AND i.cantiere_id=a.cantiere_id
   WHERE a.cantiere_id=c AND a.importo=(x->>'imponibile')::numeric AND a.data_incasso=i.ricevuto_il AND i.ricevuto_il<=(x->>'data')::date
    AND i.importo=(x->>'totale')::numeric AND NOT EXISTS(SELECT FROM artecna_contabilita.quote_lorde_clienti q WHERE q.incasso_id=i.id AND q.revocato_at IS NULL)
    AND NOT EXISTS(SELECT FROM artecna_contabilita.attribuzioni_clienti z WHERE z.acconto_id=a.id AND z.scollegato_at IS NULL)
    AND NOT EXISTS(SELECT FROM artecna_contabilita.imputazioni_acconti z WHERE z.acconto_id=a.id AND z.destinazione='economia' AND z.revisione=(SELECT max(revisione) FROM artecna_contabilita.imputazioni_acconti WHERE acconto_id=a.id));
   IF cnt<>1 THEN scelta:=NULL; END IF;
  END IF;
  IF e->'problemi' IS NOT NULL AND e->'problemi'<>'[]'::jsonb THEN errori:=errori||e->'problemi'; END IF;
  IF e->'operazioni' IS NOT NULL AND e->'operazioni'<>'[]'::jsonb THEN
   IF jsonb_typeof(e->'operazioni')<>'array' OR jsonb_array_length(e->'operazioni')>30 THEN RAISE EXCEPTION 'Proposte manuali non valide' USING ERRCODE='22023'; END IF;
   FOR op IN SELECT value FROM jsonb_array_elements(e->'operazioni') LOOP
    IF op->>'rpc' IS DISTINCT FROM 'riconcilia_acconto_fattura' OR op->'args'->>'p_impronta' IS DISTINCT FROM e->>'xml_sha'
    OR f.id IS NOT NULL AND op->'args'->>'p_fattura' IS DISTINCT FROM f.id::text
    OR op->'args'->>'p_richiesta' IS NULL OR jsonb_typeof(op->'args'->'p_allocazioni') IS DISTINCT FROM 'array'
    THEN RAISE EXCEPTION 'Proposta non legata al documento originale' USING ERRCODE='22023'; END IF;
    PERFORM artecna_contabilita.autorizza_acconto_fiscale((op->'args'->>'p_acconto')::uuid);
    IF (SELECT cantiere_id FROM public.acconti_cantiere WHERE id=(op->'args'->>'p_acconto')::uuid) IS DISTINCT FROM c
    THEN RAISE EXCEPTION 'Proposta di altro cantiere' USING ERRCODE='42501'; END IF;
   END LOOP;
   scelta:=NULL;
  END IF;
  -- Full source photograph for optimistic concurrency. No originals or other-tenant records in the result.
  versione:=jsonb_build_array(to_jsonb(f),
   (SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM public.acconti_cantiere a WHERE cantiere_id=c),
   (SELECT jsonb_agg(to_jsonb(i) ORDER BY id) FROM artecna_contabilita.incassi_lordi_clienti i WHERE cantiere_id=c),
   (SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id) FROM artecna_contabilita.quote_lorde_clienti q JOIN artecna_contabilita.incassi_lordi_clienti i ON i.id=q.incasso_id WHERE i.cantiere_id=c),
   (SELECT jsonb_agg(to_jsonb(z) ORDER BY z.id) FROM artecna_contabilita.attribuzioni_clienti z WHERE z.cantiere_id=c),
   (SELECT jsonb_agg(to_jsonb(z) ORDER BY z.acconto_id,z.revisione) FROM artecna_contabilita.imputazioni_acconti z JOIN public.acconti_cantiere a ON a.id=z.acconto_id WHERE a.cantiere_id=c),
   CASE WHEN f.id IS NOT NULL THEN public.leggi_fattura_sdi(f.id) END);
  out_rows:=out_rows||jsonb_build_array(jsonb_build_object('key',key,'xml_sha',e->>'xml_sha','fattura',f.id,'cantiere',c,'numero',x->>'numero','data',x->>'data',
   'imponibile',x->'imponibile','iva',x->'iva','totale',x->'totale','tipo',x->>'tipo','cliente',x->>'cliente',
   'operazione',CASE WHEN f.id IS NULL THEN 'Nuova' ELSE 'Aggiorna fonti, conserva UUID e importi' END,'manuali',coalesce(jsonb_array_length(e->'operazioni'),0),
   'certa',errori='[]'::jsonb,'problemi',errori,'proposta',scelta,'report',report,'sdi',CASE WHEN f.id IS NOT NULL THEN public.leggi_fattura_sdi(f.id) END,
   'riepilogo',CASE WHEN c IS NOT NULL THEN (SELECT jsonb_build_object('numero',count(*),'totale_registrato',sum(a.importo),'posizioni',jsonb_agg(jsonb_build_object('id',a.id,'descrizione',a.descrizione,'importo',a.importo,'stato',public.leggi_acconto_fiscale(a.id)->>'stato') ORDER BY a.data_incasso,a.id)) FROM public.acconti_cantiere a WHERE a.cantiere_id=c) END,
   'incassato_storico',f.importo_incassato,'storici',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'descrizione',a.descrizione,'importo',a.importo,'data',a.data_incasso) ORDER BY a.id)
     FROM public.acconti_cantiere a WHERE f.id IS NOT NULL AND a.cantiere_id=c AND a.importo=(x->>'imponibile')::numeric AND a.data_incasso IS NOT NULL
     AND x->>'tipo' IN('TD01','TD02')
     AND NOT EXISTS(SELECT FROM artecna_contabilita.incassi_lordi_clienti i WHERE i.acconto_id=a.id)
     AND NOT EXISTS(SELECT FROM artecna_contabilita.attribuzioni_clienti z WHERE z.acconto_id=a.id AND z.scollegato_at IS NULL)
     AND NOT EXISTS(SELECT FROM artecna_contabilita.quote_lorde_clienti q WHERE q.fattura_id=f.id AND q.revocato_at IS NULL)
     AND NOT EXISTS(SELECT FROM artecna_contabilita.imputazioni_acconti z WHERE z.acconto_id=a.id AND z.destinazione='economia' AND z.revisione=(SELECT max(revisione) FROM artecna_contabilita.imputazioni_acconti WHERE acconto_id=a.id))),'[]'::jsonb),
   'versione',encode(sha256(convert_to(versione::text,'UTF8')),'hex')));
 END LOOP;
 -- Cross-document ambiguity is not resolved by the ordering of the import batch.
 SELECT jsonb_agg(CASE WHEN z->'proposta'<>'null'::jsonb AND (SELECT count(*) FROM jsonb_array_elements(out_rows) a WHERE a->'proposta'->>'incasso'=z->'proposta'->>'incasso')>1
 THEN jsonb_set(z,'{proposta}','null'::jsonb)||jsonb_build_object('avviso','Pagamento candidato a più fatture: riconciliazione manuale necessaria') ELSE z END ORDER BY ord) INTO out_rows
 FROM jsonb_array_elements(out_rows) WITH ORDINALITY AS rows(z,ord);
 RETURN jsonb_build_object('righe',out_rows,'versione',encode(sha256(convert_to(out_rows::text,'UTF8')),'hex'));
END $$;
CREATE OR REPLACE FUNCTION artecna_notifiche.riconcilia_acconto_fiscale(p_id uuid,p_ora timestamptz)
RETURNS integer LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE
 c uuid; dati jsonb; termine date; data_incasso timestamptz; giorni integer; stato text;
 evento uuid; modificate integer; attivo boolean;
BEGIN
 PERFORM pg_advisory_xact_lock(714028,1);
 SELECT cantiere_id INTO c FROM public.acconti_cantiere WHERE id=p_id;
 IF c IS NOT NULL THEN dati:=artecna_contabilita.valuta_acconto_fiscale(p_id,p_ora); END IF;
 termine:=(dati->>'termine')::date;
 giorni:=(dati->>'giorni_residui')::integer;
 stato:=dati->>'stato';
 data_incasso:=(dati->>'data_fiscale')::date::timestamp AT TIME ZONE 'Europe/Rome';
 attivo:=coalesce((dati->>'incasso_confermato')::boolean,false) AND data_incasso IS NOT NULL AND stato<>'Regolarizzato';
 UPDATE artecna_notifiche.evento_notificabile
 SET resolved_at=p_ora,updated_at=p_ora
 WHERE modulo='fatture_da_emettere' AND record_id=p_id AND resolved_at IS NULL
   AND (NOT attivo OR data_evento IS DISTINCT FROM data_incasso);
 UPDATE artecna_notifiche.notifica n SET resolved_at=p_ora,updated_at=p_ora
 FROM artecna_notifiche.evento_notificabile e
 WHERE n.evento_id=e.id AND e.modulo='fatture_da_emettere' AND e.record_id=p_id AND n.resolved_at IS NULL
 AND (e.resolved_at IS NOT NULL
 OR NOT coalesce(artecna_guardie.utente_puo_operare_impresa(n.recipient_user_id) AND artecna_guardie.utente_puo_modificare_cantiere(n.recipient_user_id,c),false)
 OR EXISTS(SELECT FROM artecna_notifiche.preferenze_notifiche p WHERE p.user_id=n.recipient_user_id AND NOT(p.generali AND p.in_app AND p.fatture_da_emettere)));
 IF NOT attivo THEN RETURN 0; END IF;
 INSERT INTO artecna_notifiche.evento_notificabile AS e(modulo,tipo_record,record_id,tipo_evento,data_evento,revisione_sorgente,ambito)
 VALUES ('fatture_da_emettere','acconto_fiscale',p_id,'obbligo_fattura',data_incasso,(dati->>'revisione')::bigint,'impresa')
 ON CONFLICT (modulo,tipo_record,record_id,tipo_evento) WHERE resolved_at IS NULL
 DO UPDATE SET revisione_sorgente=excluded.revisione_sorgente,updated_at=p_ora
 RETURNING id INTO evento;
 INSERT INTO artecna_notifiche.notifica AS n(evento_id,recipient_user_id,titolo,messaggio,priorita,tipo_avviso,scheduled_at,published_at,azione)
 SELECT evento,u.user_id,CASE WHEN EXISTS(SELECT FROM artecna_contabilita.attribuzioni_clienti z JOIN public.fatture_emesse f ON f.id=z.fattura_id WHERE z.acconto_id=p_id AND z.scollegato_at IS NULL)
     OR EXISTS(SELECT FROM artecna_contabilita.incassi_lordi_clienti i JOIN artecna_contabilita.quote_lorde_clienti q ON q.incasso_id=i.id JOIN public.fatture_emesse f ON f.id=q.fattura_id WHERE i.acconto_id=p_id AND q.revocato_at IS NULL) THEN 'Fattura presente — verifiche fiscali e collegamenti' WHEN termine IS NULL THEN 'Verificare obbligo fattura' ELSE 'Fattura da emettere' END,
 CASE WHEN EXISTS(SELECT FROM artecna_contabilita.attribuzioni_clienti z JOIN public.fatture_emesse f ON f.id=z.fattura_id WHERE z.acconto_id=p_id AND z.scollegato_at IS NULL)
     OR EXISTS(SELECT FROM artecna_contabilita.incassi_lordi_clienti i JOIN artecna_contabilita.quote_lorde_clienti q ON q.incasso_id=i.id JOIN public.fatture_emesse f ON f.id=q.fattura_id WHERE i.acconto_id=p_id AND q.revocato_at IS NULL) THEN 'Documento già collegato: verificare copertura contrattuale, fonte fiscale ed evidenza SdI. Non creare un secondo incasso.' WHEN termine IS NULL THEN 'Incasso confermato. Se è un anticipo sul prezzo dei lavori, verifica tempestivamente l’obbligo e il termine applicabile.'
 WHEN stato='Fattura da emettere' AND promemoria.anticipo IS NOT NULL
 THEN CASE WHEN promemoria.anticipo=0 THEN 'Termine oggi.' ELSE 'Promemoria: termine entro '||promemoria.anticipo||' giorni.' END
 WHEN stato='Scaduto' THEN 'Scadenza superata da verificare' ELSE stato END,
 CASE WHEN stato IN ('Scaduto','Da correggere e ritrasmettere','Trasmissione oltre il termine da verificare') THEN 'urgente'
 WHEN termine IS NULL OR (stato='Fattura da emettere' AND promemoria.anticipo=0) THEN 'alta' ELSE 'normale' END,
 'fiscale',data_incasso,p_ora,'apri_acconto_fiscale'
 FROM public.utenti_impresa u LEFT JOIN artecna_notifiche.preferenze_notifiche p ON p.user_id=u.user_id
 CROSS JOIN LATERAL (SELECT min(x) AS anticipo FROM unnest(coalesce(p.anticipi_fatture_da_emettere,ARRAY[7,3,1,0])) x WHERE x>=giorni) promemoria
 WHERE artecna_guardie.utente_puo_operare_impresa(u.user_id)
 AND artecna_guardie.utente_puo_modificare_cantiere(u.user_id,c)
 AND coalesce(p.generali AND p.in_app AND p.fatture_da_emettere,true)
 ON CONFLICT(evento_id,recipient_user_id,tipo_avviso,scheduled_at)
 DO UPDATE SET titolo=excluded.titolo,messaggio=excluded.messaggio,priorita=excluded.priorita,resolved_at=NULL,read_at=NULL,
 published_at=p_ora,updated_at=p_ora
 WHERE n.messaggio IS DISTINCT FROM excluded.messaggio OR n.priorita IS DISTINCT FROM excluded.priorita OR n.resolved_at IS NOT NULL;
 GET DIAGNOSTICS modificate=ROW_COUNT;
 RETURN modificate;
END $$;
CREATE TEMP TABLE quadratura_dopo ON COMMIT DROP AS SELECT 'public.cantieri' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.cantieri t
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
SELECT 'artecna_notifiche.notifica' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_notifiche.notifica t;
DO $$ BEGIN
 IF EXISTS((TABLE quadratura_prima EXCEPT TABLE quadratura_dopo) UNION ALL (TABLE quadratura_dopo EXCEPT TABLE quadratura_prima)) THEN RAISE EXCEPTION 'STOP_PRESERVAZIONE'; END IF;
END $$;
UPDATE artecna_distruzione.hard_delete_catalog_expected SET signature=artecna_distruzione.hard_delete_catalog();
COMMIT;
