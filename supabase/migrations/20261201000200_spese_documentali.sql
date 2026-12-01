-- M2.1: preparazione locale. Nessuna installazione Production autorizzata.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
ALTER TABLE artecna_contabilita.documenti_fiscali ADD COLUMN impresa_id uuid REFERENCES artecna_contabilita.imprese_contabili(id), ADD COLUMN sha256 text CHECK(sha256 ~ '^[0-9a-f]{64}$'), ADD COLUMN sha256_verificato_at timestamptz;
-- Historical ambiguity remains NULL and unreadable. No amount, date or original byte is rewritten.
UPDATE artecna_contabilita.documenti_fiscali d SET impresa_id=(SELECT min(o.impresa_id::text)::uuid FROM artecna_contabilita.operatori_contabili o WHERE o.user_id=d.created_by HAVING count(DISTINCT o.impresa_id)=1);
CREATE UNIQUE INDEX documento_fiscale_byte_unici ON artecna_contabilita.documenti_fiscali(impresa_id,sha256) WHERE sha256 IS NOT NULL AND archiviata_at IS NULL;
CREATE FUNCTION artecna_contabilita.documento_impresa() RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $scope$
DECLARE i uuid;u uuid;BEGIN u:=artecna_guardie.utente_jwt_corrente();i:=artecna_contabilita.impresa_corrente();IF u IS NULL OR artecna_contabilita.autorizza_impresa(i) IS DISTINCT FROM u OR NOT EXISTS(SELECT FROM public.utenti_impresa x WHERE x.user_id=u AND x.attivo AND x.ruolo='titolare') THEN RAISE EXCEPTION 'Documento non autorizzato' USING ERRCODE='42501';END IF;RETURN i;END $scope$;
REVOKE ALL ON FUNCTION artecna_contabilita.documento_impresa() FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION artecna_contabilita.imposta_documento_scadenza(p_id uuid,p_documento_id uuid,p_revisione_attesa bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $link$
DECLARE i uuid:=artecna_contabilita.documento_impresa();s artecna_contabilita.scadenze_fiscali;BEGIN
IF NOT EXISTS(SELECT FROM artecna_contabilita.scadenze_fiscali x WHERE x.id=p_id AND EXISTS(SELECT FROM artecna_contabilita.operatori_contabili o WHERE o.user_id=x.created_by AND o.impresa_id=i AND o.attivo) AND (SELECT count(DISTINCT impresa_id) FROM artecna_contabilita.operatori_contabili WHERE user_id=x.created_by)=1) THEN RAISE EXCEPTION 'Scadenza aziendale non determinata' USING ERRCODE='42501';END IF;
IF p_documento_id IS NOT NULL THEN PERFORM id FROM artecna_contabilita.documenti_fiscali WHERE id=p_documento_id AND impresa_id=i AND caricato_at IS NOT NULL AND archiviata_at IS NULL FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'Documento non autorizzato' USING ERRCODE='42501';END IF;END IF;
UPDATE artecna_contabilita.scadenze_fiscali SET documento_id=p_documento_id,revisione=revisione+1,updated_at=clock_timestamp(),updated_by=artecna_guardie.utente_jwt_corrente() WHERE id=p_id AND revisione=p_revisione_attesa AND archiviata_at IS NULL RETURNING * INTO s;
IF s.id IS NULL THEN RAISE EXCEPTION 'Scadenza modificata' USING ERRCODE='40001';END IF;RETURN artecna_contabilita.scadenza_json(s);END $link$;
CREATE FUNCTION public.controlla_fonti_spesa_documentale(p_importo bigint,p_identita text,p_sha text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $duplicates$
DECLARE i uuid:=artecna_contabilita.documento_impresa();univoca boolean:=(SELECT count(*) FROM artecna_contabilita.imprese_contabili)=1;BEGIN
IF p_importo<0 OR p_importo>99999999999999 OR length(p_identita)>64 OR p_sha!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Ricerca non valida' USING ERRCODE='22023';END IF;
RETURN jsonb_build_object('legacyVerificabile',univoca,'spese',coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'descrizione',s.dati->>'descrizione','importo',s.dati->'importo','certa',(s.dati->'documentale'->>'sha256'=p_sha OR (p_identita<>'' AND s.dati->'documentale'->>'identita'=p_identita)))) FROM artecna_contabilita.spese_autonome s WHERE s.impresa_id=i AND NOT s.archiviata AND ((s.dati->>'importo')::numeric=p_importo OR s.dati->'documentale'->>'sha256'=p_sha OR (p_identita<>'' AND s.dati->'documentale'->>'identita'=p_identita))),'[]'),'fatture',CASE WHEN univoca THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',f.id,'importo',f.importo_totale,'numero',to_jsonb(f)->>'numero_fattura','data',to_jsonb(f)->>'data_fattura')) FROM public.fatture_fornitori f WHERE round(f.importo_totale*100)=p_importo),'[]'::jsonb) ELSE '[]'::jsonb END,'pagamentiOperai',CASE WHEN univoca THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'importo',p.importo,'data',p.data_pagamento)) FROM public.pagamenti_operai p WHERE round(p.importo*100)=p_importo),'[]'::jsonb) ELSE '[]'::jsonb END,'scadenze',coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'descrizione',to_jsonb(s)->>'tipo')) FROM artecna_contabilita.scadenze_fiscali s WHERE (to_jsonb(s)->>'importo_previsto')::numeric*100=p_importo AND EXISTS(SELECT FROM artecna_contabilita.operatori_contabili o WHERE o.user_id=s.created_by AND o.impresa_id=i AND o.attivo) AND (SELECT count(DISTINCT impresa_id) FROM artecna_contabilita.operatori_contabili WHERE user_id=s.created_by)=1),'[]'));
END $duplicates$;
REVOKE ALL ON FUNCTION public.controlla_fonti_spesa_documentale(bigint,text,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.controlla_fonti_spesa_documentale(bigint,text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.elenca_documenti_fiscali() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $list$
DECLARE i uuid:=artecna_contabilita.documento_impresa();BEGIN RETURN coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.created_at DESC,d.id) FROM artecna_contabilita.documenti_fiscali d WHERE d.impresa_id=i),'[]');END $list$;
CREATE OR REPLACE FUNCTION public.crea_documento_fiscale(p_id uuid,p_tipo text,p_nome text,p_data date,p_byte_size integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $create$
DECLARE i uuid:=artecna_contabilita.documento_impresa();u uuid:=artecna_guardie.utente_jwt_corrente();d artecna_contabilita.documenti_fiscali;BEGIN
IF p_id IS NULL THEN RAISE EXCEPTION 'Identità documento richiesta' USING ERRCODE='22023';END IF;
INSERT INTO artecna_contabilita.documenti_fiscali(id,tipo_documento,nome_file,data_documento,byte_size,created_by,updated_by,impresa_id) VALUES(p_id,p_tipo,btrim(p_nome),p_data,p_byte_size,u,u,i) ON CONFLICT(id) DO NOTHING;
SELECT * INTO d FROM artecna_contabilita.documenti_fiscali WHERE id=p_id AND impresa_id=i;
IF d.id IS NULL OR d.created_by<>u OR d.archiviata_at IS NOT NULL OR ROW(d.tipo_documento,d.nome_file,d.data_documento,d.byte_size) IS DISTINCT FROM ROW(p_tipo,btrim(p_nome),p_data,p_byte_size) THEN RAISE EXCEPTION 'Richiesta documento non coerente' USING ERRCODE='23505';END IF;RETURN to_jsonb(d);END $create$;
CREATE OR REPLACE FUNCTION public.aggiorna_documento_fiscale(p_id uuid,p_revisione_attesa integer,p_tipo text,p_nome text,p_data date) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $update$
DECLARE i uuid:=artecna_contabilita.documento_impresa();d artecna_contabilita.documenti_fiscali;BEGIN
UPDATE artecna_contabilita.documenti_fiscali SET tipo_documento=p_tipo,nome_file=btrim(p_nome),data_documento=p_data,revisione=revisione+1,updated_by=artecna_guardie.utente_jwt_corrente(),updated_at=clock_timestamp() WHERE id=p_id AND impresa_id=i AND revisione=p_revisione_attesa AND archiviata_at IS NULL RETURNING * INTO d;
IF d.id IS NULL THEN RAISE EXCEPTION 'Documento non disponibile o revisione cambiata' USING ERRCODE='40001';END IF;RETURN to_jsonb(d);END $update$;
CREATE OR REPLACE FUNCTION public.archivia_documento_fiscale(p_id uuid,p_revisione_attesa integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $archive$
DECLARE i uuid:=artecna_contabilita.documento_impresa();d artecna_contabilita.documenti_fiscali;BEGIN
UPDATE artecna_contabilita.documenti_fiscali SET archiviata_at=clock_timestamp(),archiviata_by=artecna_guardie.utente_jwt_corrente(),revisione=revisione+1,updated_by=artecna_guardie.utente_jwt_corrente(),updated_at=clock_timestamp() WHERE id=p_id AND impresa_id=i AND revisione=p_revisione_attesa AND archiviata_at IS NULL RETURNING * INTO d;
IF d.id IS NULL THEN RAISE EXCEPTION 'Documento non disponibile o revisione cambiata' USING ERRCODE='40001';END IF;RETURN to_jsonb(d);END $archive$;
CREATE OR REPLACE FUNCTION public.conferma_upload_documento_fiscale(p_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $upload$
DECLARE i uuid:=artecna_contabilita.documento_impresa();d artecna_contabilita.documenti_fiscali;u uuid:=artecna_guardie.utente_jwt_corrente();BEGIN
SELECT * INTO d FROM artecna_contabilita.documenti_fiscali WHERE id=p_id AND impresa_id=i AND created_by=u AND archiviata_at IS NULL FOR UPDATE;
IF d.id IS NULL THEN RAISE EXCEPTION 'Documento non autorizzato' USING ERRCODE='42501';END IF;
IF NOT EXISTS(SELECT FROM storage.objects o WHERE o.bucket_id='documenti-fiscali-privati' AND o.name=d.storage_path AND o.metadata->>'size'=d.byte_size::text AND o.metadata->>'mimetype'='application/pdf') THEN RAISE EXCEPTION 'Upload non confermato' USING ERRCODE='22023';END IF;
IF d.caricato_at IS NULL THEN UPDATE artecna_contabilita.documenti_fiscali SET caricato_at=clock_timestamp(),revisione=revisione+1,updated_at=clock_timestamp(),updated_by=u WHERE id=d.id RETURNING * INTO d;END IF;RETURN to_jsonb(d);END $upload$;
CREATE OR REPLACE FUNCTION public.documento_fiscale_storage_consentito(p_path text,p_upload boolean) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $storage$
DECLARE i uuid;u uuid;BEGIN u:=artecna_guardie.utente_jwt_corrente();IF current_setting('role',true)='anon' OR u IS NULL OR auth.uid() IS DISTINCT FROM u THEN RETURN false;END IF;
BEGIN i:=artecna_contabilita.documento_impresa();EXCEPTION WHEN insufficient_privilege THEN RETURN false;END;
RETURN EXISTS(SELECT FROM artecna_contabilita.documenti_fiscali d WHERE d.storage_path=p_path AND d.impresa_id=i AND CASE WHEN p_upload THEN d.created_by=u AND d.caricato_at IS NULL AND d.archiviata_at IS NULL AND d.created_at>statement_timestamp()-interval '2 hours' ELSE d.caricato_at IS NOT NULL END);END $storage$;
REVOKE ALL ON FUNCTION public.elenca_documenti_fiscali(),public.crea_documento_fiscale(uuid,text,text,date,integer),public.aggiorna_documento_fiscale(uuid,integer,text,text,date),public.archivia_documento_fiscale(uuid,integer),public.conferma_upload_documento_fiscale(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.elenca_documenti_fiscali(),public.crea_documento_fiscale(uuid,text,text,date,integer),public.aggiorna_documento_fiscale(uuid,integer,text,text,date),public.archivia_documento_fiscale(uuid,integer),public.conferma_upload_documento_fiscale(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.documento_fiscale_storage_consentito(text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.documento_fiscale_storage_consentito(text,boolean) TO anon,authenticated;
REVOKE ALL ON FUNCTION artecna_contabilita.imposta_documento_scadenza(uuid,uuid,bigint) FROM PUBLIC,anon,authenticated,service_role;
-- Only the existing trusted backend connection may attest actual Storage bytes.
-- No user-supplied user ID or digest is accepted by the HTTP route.
CREATE FUNCTION public.attesta_documento_fiscale_backend(p_user uuid,p_impresa uuid,p_id uuid,p_revisione integer,p_sha text,p_size integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $attest$
DECLARE d artecna_contabilita.documenti_fiscali;duplicate artecna_contabilita.documenti_fiscali;BEGIN
IF session_user<>'artecna_rapportini_backend' OR p_sha IS NULL OR p_sha!~'^[0-9a-f]{64}$' OR p_size NOT BETWEEN 5 AND 10485760 OR NOT EXISTS(SELECT FROM public.utenti_impresa u JOIN artecna_contabilita.operatori_contabili o ON o.user_id=u.user_id JOIN artecna_contabilita.imprese_contabili i ON i.id=o.impresa_id WHERE u.user_id=p_user AND u.attivo AND u.ruolo='titolare' AND o.attivo AND i.attiva AND i.id=p_impresa) THEN RAISE EXCEPTION 'Attestazione non autorizzata' USING ERRCODE='42501';END IF;
PERFORM pg_advisory_xact_lock(hashtextextended(p_impresa::text||p_sha,2101));
SELECT * INTO d FROM artecna_contabilita.documenti_fiscali WHERE id=p_id AND impresa_id=p_impresa AND archiviata_at IS NULL AND caricato_at IS NOT NULL FOR UPDATE;
IF d.id IS NULL OR d.revisione<>p_revisione OR d.byte_size<>p_size OR (d.sha256 IS NOT NULL AND d.sha256<>p_sha) THEN RAISE EXCEPTION 'Documento cambiato o byte incoerenti' USING ERRCODE='40001';END IF;
SELECT * INTO duplicate FROM artecna_contabilita.documenti_fiscali WHERE impresa_id=p_impresa AND sha256=p_sha AND archiviata_at IS NULL AND id<>d.id;
IF duplicate.id IS NOT NULL THEN RETURN to_jsonb(duplicate);END IF;
IF d.sha256 IS NULL THEN UPDATE artecna_contabilita.documenti_fiscali SET sha256=p_sha,sha256_verificato_at=clock_timestamp() WHERE id=d.id RETURNING * INTO d;END IF;RETURN to_jsonb(d);END $attest$;
REVOKE ALL ON FUNCTION public.attesta_documento_fiscale_backend(uuid,uuid,uuid,integer,text,integer) FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public.attesta_documento_fiscale_backend(uuid,uuid,uuid,integer,text,integer) TO artecna_rapportini_backend;
-- Transactional validation helper: fiscal metadata is not a second payment register.
CREATE FUNCTION artecna_contabilita.valida_spesa_documentale(p jsonb,i uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $validate$
DECLARE d jsonb:=p->'documentale';f jsonb;deb numeric;cre numeric;sem text;BEGIN
IF d IS NULL THEN RETURN;END IF;
IF jsonb_typeof(d) IS DISTINCT FROM 'object' OR NOT d ?& ARRAY['versione','sha256','identita','dataDocumento','codici','f24','campi'] OR (SELECT count(*) FROM jsonb_object_keys(d))<>7 OR d->>'versione' IS DISTINCT FROM '1' OR d->>'sha256'!~'^[0-9a-f]{64}$' OR jsonb_typeof(d->'campi') IS DISTINCT FROM 'object' OR jsonb_typeof(d->'identita') IS DISTINCT FROM 'string' OR (d->>'identita'<>'' AND d->>'identita'!~'^[0-9a-f]{64}$') OR jsonb_typeof(d->'codici') IS DISTINCT FROM 'array' OR length(d::text)>100000 THEN RAISE EXCEPTION 'Analisi documentale non valida' USING ERRCODE='22023';END IF;
IF NOT EXISTS(SELECT FROM artecna_contabilita.documenti_fiscali x WHERE x.impresa_id=i AND x.sha256=d->>'sha256' AND x.sha256_verificato_at IS NOT NULL AND x.caricato_at IS NOT NULL AND x.archiviata_at IS NULL AND p->'documenti' ? x.id::text) THEN RAISE EXCEPTION 'Impronta non attestata dal server' USING ERRCODE='42501';END IF;
f:=d->'f24';IF f IS NOT NULL AND f<>'null'::jsonb THEN
 IF jsonb_typeof(f) IS DISTINCT FROM 'object' OR jsonb_typeof(f->'componenti') IS DISTINCT FROM 'array' OR jsonb_array_length(f->'componenti') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Componenti F24 richieste' USING ERRCODE='22023';END IF;
 SELECT sum((x->>'debito')::numeric),sum((x->>'credito')::numeric) INTO deb,cre FROM jsonb_array_elements(f->'componenti') x;
 IF NOT f ?& ARRAY['tipo','debiti','crediti','saldo','versato','componenti'] OR EXISTS(SELECT FROM jsonb_array_elements(f->'componenti') x WHERE NOT x ?& ARRAY['sezione','codice','anno','debito','credito'] OR jsonb_typeof(x->'debito') IS DISTINCT FROM 'number' OR jsonb_typeof(x->'credito') IS DISTINCT FROM 'number' OR jsonb_typeof(x->'sezione') IS DISTINCT FROM 'string' OR jsonb_typeof(x->'codice') IS DISTINCT FROM 'string' OR (x->>'debito')::numeric<0 OR (x->>'credito')::numeric<0 OR (x->>'debito')::numeric<>trunc((x->>'debito')::numeric) OR (x->>'credito')::numeric<>trunc((x->>'credito')::numeric) OR x->>'codice'!~'^[A-Z0-9/|-]{2,40}$' OR jsonb_typeof(x->'anno') IS DISTINCT FROM 'string' OR x->>'anno'!~'^([0-9]{4})?$' OR x->>'sezione'!~'^[A-Z ]{2,40}$') OR jsonb_typeof(f->'debiti') IS DISTINCT FROM 'number' OR jsonb_typeof(f->'crediti') IS DISTINCT FROM 'number' OR jsonb_typeof(f->'saldo') IS DISTINCT FROM 'number' OR jsonb_typeof(f->'tipo') IS DISTINCT FROM 'string' OR deb IS NULL OR cre IS NULL OR deb<>trunc(deb) OR cre<>trunc(cre) OR deb<> (f->>'debiti')::numeric OR cre<>(f->>'crediti')::numeric OR deb<cre OR deb-cre<>(f->>'saldo')::numeric OR (p->>'importo')::numeric<>deb-cre OR f->>'tipo' NOT IN('delega','disposizione','prenotazione','quietanza') THEN RAISE EXCEPTION 'Quadratura F24 non valida' USING ERRCODE='22023';END IF;
 IF f->>'tipo'<>'quietanza' AND (coalesce((p->>'pagato')::numeric,0)>0 OR p->>'dataPagamento' IS NOT NULL) AND d->'campi'->'dichiarazionePagamento'->>'valore' IS DISTINCT FROM 'titolare' THEN RAISE EXCEPTION 'Esecuzione pagamento non documentata' USING ERRCODE='22023';END IF;
 IF f->'versato'<>'null'::jsonb AND ((f->>'versato')::numeric<>deb-cre OR f->>'tipo'<>'quietanza') THEN RAISE EXCEPTION 'Versamento F24 incoerente' USING ERRCODE='22023';END IF;
 IF d->>'identita'<>'' THEN
  SELECT string_agg(concat_ws(chr(30),x->>'sezione',x->>'codice',x->>'anno',x->>'debito',x->>'credito'),chr(29) ORDER BY concat_ws(chr(30),x->>'sezione',x->>'codice',x->>'anno',x->>'debito',x->>'credito') COLLATE "C") INTO sem FROM jsonb_array_elements(f->'componenti') x;
  sem:=(d->'campi'->'contribuente'->>'valore')||chr(31)||(d->'campi'->'riferimento'->>'valore')||chr(31)||sem;
  IF sem IS NULL OR encode(sha256(convert_to(sem,'UTF8')),'hex')<>d->>'identita' THEN RAISE EXCEPTION 'Identità semantica incoerente' USING ERRCODE='22023';END IF;
 END IF;
END IF;END $validate$;
REVOKE ALL ON FUNCTION artecna_contabilita.valida_spesa_documentale(jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE UNIQUE INDEX spesa_documentale_identita_unica ON artecna_contabilita.spese_autonome(impresa_id,(dati->'documentale'->>'identita')) WHERE NOT archiviata AND dati->'documentale'->>'identita'<>'';
CREATE UNIQUE INDEX spesa_documentale_byte_unici ON artecna_contabilita.spese_autonome(impresa_id,(dati->'documentale'->>'sha256')) WHERE NOT archiviata AND dati ? 'documentale';
CREATE OR REPLACE FUNCTION public.gestisci_spese_aziendali(p_operazione text,p_id uuid DEFAULT NULL,p_revisione bigint DEFAULT NULL,p_dati jsonb DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $m2$
DECLARE u uuid;i uuid;r artecna_contabilita.spese_autonome;c artecna_contabilita.categorie_spese;k text;v numeric;pag numeric;f text;fid uuid;ci uuid;ris jsonb;
BEGIN
 u:=artecna_guardie.utente_jwt_corrente();
 IF u IS NULL OR NOT EXISTS(SELECT FROM public.utenti_impresa x WHERE x.user_id=u AND x.attivo AND x.ruolo='titolare') THEN RAISE EXCEPTION 'Titolare attivo richiesto' USING ERRCODE='42501'; END IF;
 i:=artecna_contabilita.impresa_corrente();
 IF i IS NULL OR artecna_contabilita.autorizza_impresa(i) IS DISTINCT FROM u OR NOT EXISTS(SELECT FROM artecna_contabilita.operatori_contabili o JOIN artecna_contabilita.imprese_contabili a ON a.id=o.impresa_id WHERE o.user_id=u AND o.impresa_id=i AND o.attivo AND a.attiva) THEN RAISE EXCEPTION 'Impresa non autorizzata' USING ERRCODE='42501'; END IF;
 IF p_operazione='elenco' THEN
  IF (SELECT count(*) FROM artecna_contabilita.spese_storico WHERE impresa_id=i)>10000 THEN RAISE EXCEPTION 'Storico oltre limite: nessun troncamento' USING ERRCODE='54000'; END IF; IF (SELECT count(*) FROM artecna_contabilita.spese_autonome WHERE impresa_id=i)>5000 OR (SELECT count(*) FROM artecna_contabilita.categorie_spese WHERE impresa_id=i)>500 THEN RAISE EXCEPTION 'Archivio oltre limite: nessun troncamento' USING ERRCODE='54000'; END IF;
  RETURN jsonb_build_object('versione',1,'impresa',i,'spese',coalesce((SELECT jsonb_agg(dati||jsonb_build_object('id',id,'revisione',revisione,'archiviata',archiviata) ORDER BY id) FROM artecna_contabilita.spese_autonome WHERE impresa_id=i),'[]'::jsonb),'storico',coalesce((SELECT jsonb_agg(jsonb_build_object('oggetto',oggetto,'tipo',tipo,'prima',prima,'registrato_at',registrato_at) ORDER BY id) FROM artecna_contabilita.spese_storico WHERE impresa_id=i),'[]'::jsonb),'categorie',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'nome',nome,'archiviata',archiviata,'revisione',revisione,'personalizzata',true) ORDER BY nome,id) FROM artecna_contabilita.categorie_spese WHERE impresa_id=i),'[]'::jsonb));
 END IF;
 IF p_id IS NULL OR p_revisione IS NULL OR p_revisione<0 OR p_revisione>9007199254740990 THEN RAISE EXCEPTION 'Identità/revisione non valida' USING ERRCODE='22023'; END IF;
 -- Serializza le operazioni della sola impresa; nessun lock o privilegio sui registri legacy.
 PERFORM pg_advisory_xact_lock(hashtextextended('M2:'||i::text,0));
 IF p_operazione='categoria' THEN
  IF jsonb_typeof(p_dati)<>'object' OR NOT p_dati ?& ARRAY['nome','archiviata'] OR (SELECT count(*) FROM jsonb_object_keys(p_dati))<>2 OR jsonb_typeof(p_dati->'nome')<>'string' OR jsonb_typeof(p_dati->'archiviata')<>'boolean' OR length(btrim(p_dati->>'nome')) NOT BETWEEN 1 AND 100 OR p_dati->>'nome'<>btrim(p_dati->>'nome') OR p_dati->>'nome'=ANY(ARRAY['INPS titolare','INPS dipendenti','INAIL','Cassa Edile','Altri contributi del personale','Commercialista','Consulente del lavoro','IVA','IRPEF','Ritenute','F24','Imposte e tributi','Automezzi e carburante','Assicurazioni','Attrezzature','Manutenzioni','Sicurezza e formazione','Utenze','Software e abbonamenti','Commissioni bancarie','Altre spese']) THEN RAISE EXCEPTION 'Categoria non valida o riservata' USING ERRCODE='22023'; END IF;
  SELECT * INTO c FROM artecna_contabilita.categorie_spese WHERE id=p_id FOR UPDATE;
  IF FOUND THEN
   IF c.impresa_id<>i THEN RAISE EXCEPTION 'Categoria non autorizzata' USING ERRCODE='42501'; END IF;
   IF c.revisione<>p_revisione THEN RAISE EXCEPTION 'Categoria cambiata: rileggere' USING ERRCODE='40001'; END IF;
   UPDATE artecna_contabilita.categorie_spese SET nome=p_dati->>'nome',archiviata=(p_dati->>'archiviata')::boolean,revisione=revisione+1,updated_by=u,updated_at=clock_timestamp() WHERE id=p_id;
  ELSE
   IF p_revisione<>0 THEN RAISE EXCEPTION 'Categoria assente' USING ERRCODE='40001'; END IF;
   INSERT INTO artecna_contabilita.categorie_spese(id,impresa_id,nome,archiviata,updated_by) VALUES(p_id,i,p_dati->>'nome',(p_dati->>'archiviata')::boolean,u);
  END IF;
 ELSIF p_operazione IN('salva','archivia') THEN
  SELECT * INTO r FROM artecna_contabilita.spese_autonome WHERE id=p_id FOR UPDATE;
  IF FOUND AND r.impresa_id<>i THEN RAISE EXCEPTION 'Spesa non autorizzata' USING ERRCODE='42501'; END IF;
  IF p_operazione='archivia' THEN
   IF r.id IS NULL OR r.revisione<>p_revisione OR r.archiviata THEN RAISE EXCEPTION 'Spesa cambiata: rileggere' USING ERRCODE='40001'; END IF;
   IF EXISTS(SELECT FROM artecna_contabilita.spese_autonome WHERE NOT archiviata AND dati->>'fonte'='spesa' AND dati->>'fonteId'=p_id::text) THEN RAISE EXCEPTION 'Archivia prima le componenti collegate' USING ERRCODE='22023'; END IF; UPDATE artecna_contabilita.spese_autonome SET archiviata=true,revisione=revisione+1,updated_by=u,updated_at=clock_timestamp() WHERE id=p_id;
  ELSE
   IF p_dati IS NULL OR jsonb_typeof(p_dati)<>'object' OR NOT p_dati ?& ARRAY['categoria','descrizione','beneficiario','importo','dal','al','stato','pagato','scadenza','dataPagamento','cantiere','trattamento','metodo','riferimento','note','fonte','fonteId','documenti'] OR ((SELECT count(*) FROM jsonb_object_keys(p_dati)) NOT IN(18,19) OR ((SELECT count(*) FROM jsonb_object_keys(p_dati))=19 AND NOT p_dati ? 'documentale')) THEN RAISE EXCEPTION 'Payload incompleto o riservato' USING ERRCODE='22023'; END IF;
   PERFORM artecna_contabilita.valida_spesa_documentale(p_dati,i);
   IF p_dati ? 'documentale' THEN
    ris:=public.controlla_fonti_spesa_documentale((p_dati->>'importo')::bigint,p_dati->'documentale'->>'identita',p_dati->'documentale'->>'sha256');
    IF (NOT (ris->>'legacyVerificabile')::boolean OR jsonb_array_length(ris->'spese')+jsonb_array_length(ris->'fatture')+jsonb_array_length(ris->'pagamentiOperai')+jsonb_array_length(ris->'scadenze')>0) AND p_dati->'documentale'->'campi'->'controlloDuplicati'->>'valore' IS DISTINCT FROM 'confermato_titolare' THEN RAISE EXCEPTION 'Verificare possibili fonti già conteggiate' USING ERRCODE='22023'; END IF;
   END IF;
   FOREACH k IN ARRAY ARRAY['categoria','descrizione','beneficiario','dal','al','stato','trattamento','metodo','riferimento','note','fonte'] LOOP IF jsonb_typeof(p_dati->k)<>'string' THEN RAISE EXCEPTION 'Campo testuale non valido' USING ERRCODE='22023'; END IF; END LOOP;
   IF length(btrim(p_dati->>'descrizione')) NOT BETWEEN 1 AND 500 OR length(p_dati->>'beneficiario')>200 OR length(p_dati->>'note')>2000 OR length(p_dati->>'metodo')>80 OR length(p_dati->>'riferimento')>300 THEN RAISE EXCEPTION 'Descrizione/dettagli non validi' USING ERRCODE='22023'; END IF;
   IF NOT(p_dati->>'categoria'=ANY(ARRAY['INPS titolare','INPS dipendenti','INAIL','Cassa Edile','Altri contributi del personale','Commercialista','Consulente del lavoro','IVA','IRPEF','Ritenute','F24','Imposte e tributi','Automezzi e carburante','Assicurazioni','Attrezzature','Manutenzioni','Sicurezza e formazione','Utenze','Software e abbonamenti','Commissioni bancarie','Altre spese']) OR EXISTS(SELECT FROM artecna_contabilita.categorie_spese WHERE impresa_id=i AND nome=p_dati->>'categoria' AND NOT archiviata) OR coalesce(r.dati->>'categoria'=p_dati->>'categoria',false)) THEN RAISE EXCEPTION 'Categoria non disponibile' USING ERRCODE='22023'; END IF;
   IF jsonb_typeof(p_dati->'importo')<>'number' OR p_dati->>'importo'!~'^[0-9]+$' THEN RAISE EXCEPTION 'Importo in centesimi richiesto' USING ERRCODE='22023'; END IF;
   v:=(p_dati->>'importo')::numeric;pag:=(p_dati->>'pagato')::numeric;
   IF (v<=0 AND NOT(coalesce(v=0 AND (p_dati->'documentale'->'f24'->>'debiti')::numeric>0 AND p_dati->'documentale'->'f24'->>'saldo'='0' AND p_dati->'documentale'->'f24'->>'debiti'=p_dati->'documentale'->'f24'->>'crediti',false))) OR v>99999999999999 OR (p_dati->'pagato'<>'null'::jsonb AND (jsonb_typeof(p_dati->'pagato')<>'number' OR p_dati->>'pagato'!~'^[0-9]+$' OR pag<0 OR pag>v)) THEN RAISE EXCEPTION 'Importo/pagato non valido' USING ERRCODE='22023'; END IF;
   IF p_dati->>'stato' NOT IN('Da verificare','Non pagata','Parzialmente pagata','Interamente pagata') OR p_dati->>'trattamento' NOT IN('da_classificare','costo_gestionale','tributo') OR (p_dati->>'stato'='Da verificare' AND pag IS NOT NULL) OR (p_dati->>'stato'='Non pagata' AND pag IS DISTINCT FROM 0) OR (p_dati->>'stato'='Interamente pagata' AND pag IS DISTINCT FROM v) OR (p_dati->>'stato'='Parzialmente pagata' AND (pag IS NULL OR pag<=0 OR pag>=v)) THEN RAISE EXCEPTION 'Stato/pagato incoerente' USING ERRCODE='22023'; END IF;
   FOREACH k IN ARRAY ARRAY['dal','al','scadenza','dataPagamento'] LOOP
    IF p_dati->k<>'null'::jsonb THEN IF jsonb_typeof(p_dati->k)<>'string' OR p_dati->>k!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR to_char((p_dati->>k)::date,'YYYY-MM-DD')<>p_dati->>k THEN RAISE EXCEPTION 'Data non valida' USING ERRCODE='22023'; END IF; END IF;
   END LOOP;
   IF p_dati->'dal'='null'::jsonb OR p_dati->'al'='null'::jsonb OR (p_dati->>'dal')::date>(p_dati->>'al')::date OR (p_dati->'dataPagamento'<>'null'::jsonb AND coalesce(pag,0)<=0) THEN RAISE EXCEPTION 'Periodo/pagamento non valido' USING ERRCODE='22023'; END IF;
   IF jsonb_typeof(p_dati->'documenti')<>'array' OR jsonb_array_length(p_dati->'documenti')>10 OR (SELECT count(*) FROM jsonb_array_elements_text(p_dati->'documenti'))<>(SELECT count(DISTINCT value) FROM jsonb_array_elements_text(p_dati->'documenti')) THEN RAISE EXCEPTION 'Allegati non validi' USING ERRCODE='22023'; END IF;
   PERFORM d.id FROM artecna_contabilita.documenti_fiscali d WHERE d.id IN(SELECT value::uuid FROM jsonb_array_elements_text(p_dati->'documenti')) AND d.impresa_id=i ORDER BY d.id FOR SHARE; IF EXISTS(SELECT FROM jsonb_array_elements_text(p_dati->'documenti') a WHERE NOT EXISTS(SELECT FROM artecna_contabilita.documenti_fiscali d WHERE d.id=a.value::uuid AND d.impresa_id=i AND d.caricato_at IS NOT NULL AND d.archiviata_at IS NULL)) THEN RAISE EXCEPTION 'Documento non autorizzato o non caricato' USING ERRCODE='42501'; END IF;
   ci:=(p_dati->>'cantiere')::uuid; IF ci IS NOT NULL THEN PERFORM id FROM public.cantieri WHERE id=ci AND contabilita_impresa_id=i FOR SHARE; END IF;
   IF ci IS NOT NULL AND NOT EXISTS(SELECT FROM public.cantieri WHERE id=ci AND contabilita_impresa_id=i) THEN RAISE EXCEPTION 'Cantiere non autorizzato' USING ERRCODE='42501'; END IF;
   f:=p_dati->>'fonte';fid:=(p_dati->>'fonteId')::uuid;
   IF f='autonoma' THEN IF fid IS NOT NULL THEN RAISE EXCEPTION 'Fonte incoerente'; END IF;
   ELSIF f='fattura_fornitore' THEN PERFORM id FROM public.fatture_fornitori WHERE id=fid AND (SELECT count(*) FROM artecna_contabilita.imprese_contabili)=1 FOR SHARE;
    IF NOT EXISTS(SELECT FROM public.fatture_fornitori WHERE id=fid AND (SELECT count(*) FROM artecna_contabilita.imprese_contabili)=1) THEN RAISE EXCEPTION 'Fonte non autorizzata' USING ERRCODE='42501'; END IF;
   ELSIF f='pagamento_operaio' THEN PERFORM id FROM public.pagamenti_operai WHERE id=fid AND (SELECT count(*) FROM artecna_contabilita.imprese_contabili)=1 FOR SHARE;
    IF NOT EXISTS(SELECT FROM public.pagamenti_operai p WHERE p.id=fid AND (SELECT count(*) FROM artecna_contabilita.imprese_contabili)=1) THEN RAISE EXCEPTION 'Fonte non autorizzata' USING ERRCODE='42501'; END IF;
   ELSIF f='scadenza' THEN PERFORM id FROM artecna_contabilita.scadenze_fiscali WHERE id=fid AND created_by=u AND archiviata_at IS NULL FOR SHARE;
    IF NOT EXISTS(SELECT FROM artecna_contabilita.scadenze_fiscali WHERE id=fid AND created_by=u AND archiviata_at IS NULL AND (SELECT count(DISTINCT impresa_id) FROM artecna_contabilita.operatori_contabili WHERE user_id=u)=1) THEN RAISE EXCEPTION 'Scadenza non autorizzata' USING ERRCODE='42501'; END IF;
   ELSIF f='spesa' THEN
    IF fid=p_id OR NOT EXISTS(SELECT FROM artecna_contabilita.spese_autonome WHERE id=fid AND impresa_id=i AND NOT archiviata AND dati->>'fonte'='autonoma') THEN RAISE EXCEPTION 'Collegamento F24/spesa non valido' USING ERRCODE='22023'; END IF;
   ELSE RAISE EXCEPTION 'Fonte non valida' USING ERRCODE='22023'; END IF;
   IF f<>'autonoma' AND fid IS NULL THEN RAISE EXCEPTION 'Identità fonte necessaria' USING ERRCODE='22023'; END IF;
   IF r.id IS NULL THEN
    IF p_revisione<>0 THEN RAISE EXCEPTION 'Spesa assente' USING ERRCODE='40001'; END IF;
    INSERT INTO artecna_contabilita.spese_autonome(id,impresa_id,dati,created_by,updated_by) VALUES(p_id,i,p_dati,u,u);
   ELSE
    IF r.revisione<>p_revisione OR r.archiviata THEN
     IF r.dati=p_dati AND NOT r.archiviata AND r.revisione=p_revisione+1 THEN RETURN jsonb_build_object('id',r.id,'revisione',r.revisione); END IF;
     RAISE EXCEPTION 'Spesa cambiata: rileggere' USING ERRCODE='40001';
    END IF;
    IF r.dati=p_dati THEN RETURN jsonb_build_object('id',r.id,'revisione',r.revisione); END IF;
    IF EXISTS(SELECT FROM artecna_contabilita.spese_autonome WHERE impresa_id=i AND NOT archiviata AND dati->>'fonte'='spesa' AND dati->>'fonteId'=p_id::text) AND f<>'autonoma' THEN RAISE EXCEPTION 'Spesa con componenti: mantenere la fonte autonoma' USING ERRCODE='22023'; END IF;
    UPDATE artecna_contabilita.spese_autonome SET dati=p_dati,revisione=revisione+1,updated_by=u,updated_at=clock_timestamp() WHERE id=p_id;
   END IF;
  END IF;
 ELSE RAISE EXCEPTION 'Operazione non consentita' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('id',p_id);
END $m2$;
REVOKE ALL ON FUNCTION public.gestisci_spese_aziendali(text,uuid,bigint,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.gestisci_spese_aziendali(text,uuid,bigint,jsonb) TO authenticated;
-- Rifiuta ACL aggiuntive provenienti dai default: non amplia i privilegi legacy.
DO $acl$ BEGIN
 IF EXISTS(SELECT FROM pg_class c,LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid IN('artecna_contabilita.spese_autonome'::regclass,'artecna_contabilita.categorie_spese'::regclass,'artecna_contabilita.spese_storico'::regclass,'artecna_contabilita.spese_storico_id_seq'::regclass) AND a.grantee<>c.relowner) OR EXISTS(SELECT FROM pg_proc p,LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE p.oid='public.gestisci_spese_aziendali(text,uuid,bigint,jsonb)'::regprocedure AND a.grantee NOT IN(p.proowner,'authenticated'::regrole)) THEN RAISE EXCEPTION 'STOP_M2_ACL_INATTESE'; END IF;
END $acl$;
-- Protegge anche gli originali collegati, senza concedere privilegi né cambiare le guardie legacy.

COMMIT;
