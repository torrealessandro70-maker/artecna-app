-- Solo schema: nessuna riclassificazione o modifica delle fatture storiche.
-- Dichiarazioni e pagamenti documentati restano distinti. Nessuna nuova tabella.
BEGIN;
CREATE TEMP TABLE incassi_dichiarazioni_guard ON COMMIT DROP AS
 SELECT proowner,proacl,prosecdef,proconfig FROM pg_proc WHERE oid='public.conferma_incassi_impresa(uuid,uuid,jsonb,text,boolean)'::regprocedure;
DO $precheck$ BEGIN
 IF (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid='public.conferma_incassi_impresa(uuid,uuid,jsonb,text,boolean)'::regprocedure) <> '88ccd1ac59ad92beca63c40dc83d4cf782aa9823e3fb55efb1610be4a723a97f' THEN RAISE EXCEPTION 'STOP_DICHIARAZIONI_DIPENDENZA_DIVERGENTE'; END IF;
END $precheck$;
CREATE OR REPLACE FUNCTION public.conferma_incassi_impresa(p_richiesta uuid,p_impresa uuid,p_operazioni jsonb,p_impronta text,p_attestazione boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
<<batch>>
DECLARE u uuid;input_sha text;precedente artecna_contabilita.richieste_incassi_impresa;op jsonb;nuovo jsonb;cliente jsonb;
 f public.fatture_emesse;i artecna_contabilita.incassi_lordi_clienti;totale numeric;usato numeric;quota numeric;stato text;direzione text;client_key text;raw_xml text;identita_xml jsonb;
 esito jsonb:='[]';fid uuid;pid uuid;seen uuid[]:='{}';source text;giorno date;metodo text;rif text;importo numeric;
BEGIN
 u:=artecna_contabilita.autorizza_impresa(p_impresa);
 IF p_richiesta IS NULL OR p_attestazione IS DISTINCT FROM true OR jsonb_typeof(p_operazioni) IS DISTINCT FROM 'array' OR jsonb_array_length(p_operazioni) NOT BETWEEN 1 AND 100
 THEN RAISE EXCEPTION 'Conferma e operazioni necessarie' USING ERRCODE='22023'; END IF;
 input_sha:=encode(sha256(convert_to(jsonb_build_array(p_operazioni,p_attestazione)::text,'UTF8')),'hex');
 PERFORM pg_advisory_xact_lock(714028,1);
 PERFORM pg_advisory_xact_lock(hashtextextended('incassi-impresa:'||p_impresa::text,0));
 SELECT * INTO precedente FROM artecna_contabilita.richieste_incassi_impresa WHERE impresa_id=p_impresa AND id=p_richiesta;
 IF FOUND THEN
  IF precedente.autore<>u OR precedente.input_sha<>input_sha THEN RAISE EXCEPTION 'Richiesta già utilizzata con dati diversi' USING ERRCODE='23505'; END IF;
  RETURN precedente.esito;
 END IF;
 IF p_impronta IS DISTINCT FROM artecna_contabilita.fotografia_incassi_impresa(p_impresa) THEN RAISE EXCEPTION 'Dati cambiati: rivalidare le proposte e le attestazioni' USING ERRCODE='40001'; END IF;
 -- Ordine di lock comune, quindi verifiche e insert nella stessa transazione RPC.
 PERFORM FROM public.fatture_emesse WHERE id IN(SELECT (x->>'fattura')::uuid FROM jsonb_array_elements(p_operazioni) x) ORDER BY id FOR UPDATE;
 PERFORM FROM artecna_contabilita.incassi_lordi_clienti WHERE id IN(SELECT nullif(x->>'pagamento','')::uuid FROM jsonb_array_elements(p_operazioni) x) ORDER BY id FOR UPDATE;
 FOR op IN SELECT value FROM jsonb_array_elements(p_operazioni) LOOP
  fid:=(op->>'fattura')::uuid;
  IF fid=ANY(seen) THEN RAISE EXCEPTION 'Fattura ripetuta nel lotto' USING ERRCODE='23505'; END IF;seen:=array_append(seen,fid);
  SELECT * INTO f FROM public.fatture_emesse WHERE id=fid;
  IF NOT FOUND OR f.contabilita_impresa_id IS DISTINCT FROM p_impresa THEN RAISE EXCEPTION 'Documento di altra impresa o non disponibile' USING ERRCODE='42501'; END IF;
  totale:=artecna_contabilita.totale_documentale(f);stato:=op->>'stato';
  IF totale IS NULL OR totale=0 OR stato IS NULL OR stato NOT IN('interamente_incassata','parzialmente_incassata','non_incassata','da_verificare') THEN RAISE EXCEPTION 'Documento o stato da verificare' USING ERRCODE='22023'; END IF;
  IF op->'documentata'='true'::jsonb AND stato IN('interamente_incassata','parzialmente_incassata') AND (f.data_fattura IS NULL OR NOT isfinite(f.data_fattura) OR coalesce(btrim(f.numero_fattura),'')='') THEN RAISE EXCEPTION 'Verificare numero e data della fattura originale prima di attribuire un pagamento' USING ERRCODE='22023'; END IF;
  IF stato IN('interamente_incassata','parzialmente_incassata') THEN
   SELECT coalesce(sum(q.importo),0) INTO usato FROM artecna_contabilita.quote_lorde_clienti q WHERE q.fattura_id=f.id AND q.revocato_at IS NULL;
   quota:=(op->>'quota')::numeric;
   IF quota IS NULL OR quota<=0 OR quota<>round(quota,2) OR usato+quota>abs(totale) OR stato='interamente_incassata' AND usato+quota<>abs(totale) THEN RAISE EXCEPTION 'Quota superiore al residuo o stato non coerente' USING ERRCODE='23514'; END IF;
  END IF;
  -- Una dichiarazione non è mai convertita implicitamente in movimento verificato.
  IF stato IN('non_incassata','da_verificare') OR op->'documentata' IS DISTINCT FROM 'true'::jsonb THEN
   SELECT coalesce(sum(q.importo),0) INTO usato FROM artecna_contabilita.quote_lorde_clienti q WHERE q.fattura_id=f.id AND q.revocato_at IS NULL;
   IF stato='non_incassata' AND usato>0 THEN RAISE EXCEPTION 'Quote già registrate: verificare i collegamenti prima di dichiarare non incassata' USING ERRCODE='23514'; END IF;
   IF nullif(op->>'data_effettiva','') IS NOT NULL AND ((op->>'data_effettiva') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR NOT isfinite((op->>'data_effettiva')::date)) THEN RAISE EXCEPTION 'Data effettiva non valida' USING ERRCODE='22023'; END IF;
   UPDATE public.fatture_emesse SET contabilita_dichiarazione=jsonb_build_object('stato',batch.stato,'documentata',false,'importo_dichiarato',CASE WHEN batch.stato IN('interamente_incassata','parzialmente_incassata') THEN quota ELSE 0 END,
    'importo_cumulativo',CASE WHEN batch.stato IN('interamente_incassata','parzialmente_incassata') THEN usato+quota WHEN batch.stato='non_incassata' THEN 0 ELSE NULL END,
    'quote_alla_dichiarazione',usato,'data_effettiva',nullif(op->>'data_effettiva',''),
    'fonte',coalesce(nullif(op->>'fonte_dichiarazione',''),'Dichiarazione esplicita del titolare'),'autore',u,'data',clock_timestamp()) WHERE id=f.id;
   esito:=esito||jsonb_build_array(jsonb_build_object('fattura',f.id,'dichiarazione',true,'pagamento_creato',false));CONTINUE;
  END IF;
  SELECT coalesce(sum(q.importo),0) INTO usato FROM artecna_contabilita.quote_lorde_clienti q WHERE q.fattura_id=f.id AND q.revocato_at IS NULL;
  quota:=(op->>'quota')::numeric;
  IF quota IS NULL OR quota<=0 OR quota<>round(quota,2) OR usato+quota>abs(totale)
   OR stato='interamente_incassata' AND usato+quota<>abs(totale) THEN RAISE EXCEPTION 'Quota superiore al residuo o stato non coerente' USING ERRCODE='23514'; END IF;
  direzione:=CASE WHEN totale<0 THEN 'rimborso' ELSE 'incasso' END;
  cliente:=coalesce(op->'cliente',f.contabilita_cliente);
  IF cliente->'verificato' IS DISTINCT FROM 'true'::jsonb OR coalesce(length(btrim(cliente->>'identificativo')),0) NOT BETWEEN 3 AND 200 OR coalesce(length(btrim(cliente->>'fonte')),0) NOT BETWEEN 8 AND 500
  THEN RAISE EXCEPTION 'Verificare identità e fonte del cliente: il solo nome non identifica univocamente' USING ERRCODE='22023'; END IF;
  client_key:=artecna_contabilita.identita_cliente_canonica(cliente->>'identificativo');
  IF client_key !~ '^[A-Z0-9][A-Z0-9:._/-]{2,199}$' THEN RAISE EXCEPTION 'Identificativo documentale cliente non valido' USING ERRCODE='22023'; END IF;
  IF f.contabilita_cliente->'verificato'='true'::jsonb AND f.contabilita_cliente->>'identificativo' IS DISTINCT FROM client_key
  THEN RAISE EXCEPTION 'Identità cliente discordante' USING ERRCODE='23514'; END IF;
  raw_xml:=coalesce(nullif(to_jsonb(f)->>'xml_testo',''),artecna_contabilita.xml_originale_bluenext(f.id));
  IF raw_xml IS NOT NULL THEN
   identita_xml:=artecna_contabilita.leggi_identita_xml_bluenext(raw_xml);
   IF identita_xml IS NULL OR NOT(client_key IS NOT DISTINCT FROM artecna_contabilita.identita_cliente_canonica(identita_xml->>'partita_iva') OR client_key IS NOT DISTINCT FROM artecna_contabilita.identita_cliente_canonica(identita_xml->>'codice_fiscale')) THEN RAISE EXCEPTION 'Identità cliente discordante dalla fonte XML' USING ERRCODE='23514'; END IF;
  END IF;
  pid:=nullif(op->>'pagamento','')::uuid;
  IF pid IS NOT NULL THEN
   SELECT * INTO i FROM artecna_contabilita.incassi_lordi_clienti WHERE id=pid AND impresa_id=p_impresa;
   IF NOT FOUND OR i.direzione<>direzione THEN RAISE EXCEPTION 'Pagamento non riutilizzabile' USING ERRCODE='42501'; END IF;
   IF i.cliente_verificato IS NOT TRUE AND op->'verifica_identita_storica'='true'::jsonb THEN
    UPDATE artecna_contabilita.incassi_lordi_clienti SET cliente_identita=client_key,cliente_fonte=batch.cliente->>'fonte',cliente_verificato=true WHERE id=i.id RETURNING * INTO i;
   END IF;
   IF i.cliente_verificato IS NOT TRUE OR i.cliente_identita<>client_key THEN RAISE EXCEPTION 'Verificare esplicitamente identità e fonte del pagamento storico' USING ERRCODE='23514'; END IF;
  ELSE
   nuovo:=op->'nuovo';importo:=(nuovo->>'importo')::numeric;giorno:=(nuovo->>'data')::date;metodo:=nuovo->>'metodo';rif:=lower(btrim(nuovo->>'riferimento'));source:=btrim(nuovo->>'fonte');
   IF nuovo->'verificato' IS DISTINCT FROM 'true'::jsonb OR importo IS NULL OR importo<=0 OR importo>=1e12 OR importo<>round(importo,2)
    OR giorno IS NULL OR NOT isfinite(giorno) OR giorno>(clock_timestamp() AT TIME ZONE 'Europe/Rome')::date
    OR metodo IS NULL OR metodo NOT IN('bonifico','contanti','altro') OR coalesce(length(rif),0) NOT BETWEEN 1 AND 200 OR coalesce(length(source),0) NOT BETWEEN 8 AND 200
   THEN RAISE EXCEPTION 'Mancano dati o evidenza del pagamento effettivo' USING ERRCODE='22023'; END IF;
   IF (SELECT count(*) FROM artecna_contabilita.incassi_lordi_clienti c WHERE c.impresa_id=p_impresa AND c.direzione=batch.direzione AND c.metodo=batch.metodo AND lower(btrim(c.riferimento))=rif)>1 THEN RAISE EXCEPTION 'Riferimento storico ambiguo: selezionare il movimento esatto e verificarne la fonte' USING ERRCODE='23514'; END IF;
   SELECT c.* INTO i FROM artecna_contabilita.incassi_lordi_clienti c WHERE c.impresa_id=p_impresa AND c.direzione=batch.direzione AND c.metodo=batch.metodo AND lower(btrim(c.riferimento))=rif FOR UPDATE;
   IF FOUND THEN
    IF i.importo<>importo OR i.ricevuto_il<>giorno OR i.cliente_verificato IS NOT TRUE OR i.cliente_identita<>client_key THEN RAISE EXCEPTION 'Riferimento già esistente: verificare il pagamento, nessuna duplicazione consentita' USING ERRCODE='23505'; END IF;
   ELSE
    INSERT INTO artecna_contabilita.incassi_lordi_clienti(id,impresa_id,cliente_identita,cliente_fonte,cliente_verificato,direzione,acconto_id,cantiere_id,importo,ricevuto_il,metodo,riferimento,fonte,autore)
    VALUES((nuovo->>'id')::uuid,p_impresa,client_key,cliente->>'fonte',true,direzione,NULL,NULL,importo,giorno,metodo,rif,source,u) RETURNING * INTO i;
   END IF;
  END IF;
  IF i.importo-(SELECT coalesce(sum(q.importo),0) FROM artecna_contabilita.quote_lorde_clienti q WHERE q.incasso_id=i.id AND q.revocato_at IS NULL)<quota THEN RAISE EXCEPTION 'Quota superiore alla disponibilità del pagamento' USING ERRCODE='23514'; END IF;
  INSERT INTO artecna_contabilita.quote_lorde_clienti(id,incasso_id,fattura_id,importo,autore) VALUES((op->>'quota_id')::uuid,i.id,f.id,quota,u);
  UPDATE public.fatture_emesse SET contabilita_cliente=batch.cliente||jsonb_build_object('identificativo',client_key),contabilita_dichiarazione=jsonb_build_object('stato',batch.stato,'documentata',true,'autore',u,'data',clock_timestamp()) WHERE id=f.id;
  esito:=esito||jsonb_build_array(jsonb_build_object('fattura',f.id,'pagamento',i.id,'quota',quota,'direzione',direzione,'residuo',abs(totale)-usato-quota));
 END LOOP;
 esito:=jsonb_build_object('confermato',true,'richiesta',p_richiesta,'operazioni',esito);
 INSERT INTO artecna_contabilita.richieste_incassi_impresa(impresa_id,id,autore,input_sha,esito) VALUES(p_impresa,p_richiesta,u,input_sha,esito);
 RETURN esito;
END $$;DO $postcheck$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_proc p,incassi_dichiarazioni_guard g WHERE p.oid='public.conferma_incassi_impresa(uuid,uuid,jsonb,text,boolean)'::regprocedure AND (p.proowner,p.proacl,p.prosecdef,p.proconfig) IS NOT DISTINCT FROM (g.proowner,g.proacl,g.prosecdef,g.proconfig)) THEN RAISE EXCEPTION 'STOP_DICHIARAZIONI_AUTORIZZAZIONI'; END IF;
END $postcheck$;
COMMIT;
