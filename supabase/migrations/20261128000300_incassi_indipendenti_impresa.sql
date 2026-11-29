-- CANDIDATA SOLO LOCALE. Installazione remota soggetta a gate e autorizzazione separati.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='45s';
LOCK TABLE artecna_distruzione.hard_delete_catalog_expected IN EXCLUSIVE MODE;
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
LOCK TABLE public.fatture_emesse,public.cantieri,artecna_contabilita.incassi_lordi_clienti,artecna_contabilita.quote_lorde_clienti IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE indipendenza_prima ON COMMIT DROP AS
 SELECT 'fatture' relazione,id,to_jsonb(f) dati FROM public.fatture_emesse f
 UNION ALL SELECT 'cantieri',id,to_jsonb(c) FROM public.cantieri c
 UNION ALL SELECT 'incassi',id,to_jsonb(i) FROM artecna_contabilita.incassi_lordi_clienti i
 UNION ALL SELECT 'quote',id,to_jsonb(q) FROM artecna_contabilita.quote_lorde_clienti q;

-- BEGIN PRESERVAZIONE 18
LOCK TABLE public.cantieri,public.fatture_emesse,public.acconti_cantiere,public.fatture_fornitori,public.fatture_fornitori_righe,public.preventivi_cantiere,public.sal_lavorazioni,public.utenti_impresa,public.utenti_cantiere,artecna_contabilita.fatture_sdi,artecna_contabilita.storni_acconti,artecna_contabilita.acconti_fiscali,artecna_contabilita.imputazioni_acconti,artecna_contabilita.quote_lorde_clienti,artecna_contabilita.attribuzioni_clienti,artecna_contabilita.incassi_lordi_clienti,artecna_notifiche.evento_notificabile,artecna_notifiche.notifica IN SHARE MODE;
CREATE TEMP TABLE indipendenza_18_prima ON COMMIT DROP AS SELECT 'public.cantieri' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.cantieri t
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
-- END PRESERVAZIONE 18

-- Anagrafiche di proprietà/accesso, non registri finanziari aggiuntivi.
CREATE TABLE artecna_contabilita.imprese_contabili(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),progetto text UNIQUE NOT NULL,
 denominazione text NOT NULL,origine text NOT NULL,attiva boolean NOT NULL DEFAULT true);
INSERT INTO artecna_contabilita.imprese_contabili(progetto,denominazione,origine)
 VALUES('supabase:axuiaiglbahygsmeoypy','ARTECNA','Impresa del progetto dichiarata dall’utente; identità fiscale non inferita');
CREATE TABLE artecna_contabilita.operatori_contabili(
 impresa_id uuid NOT NULL REFERENCES artecna_contabilita.imprese_contabili(id),user_id uuid NOT NULL,
 attivo boolean NOT NULL DEFAULT true,PRIMARY KEY(impresa_id,user_id));
INSERT INTO artecna_contabilita.operatori_contabili(impresa_id,user_id)
 SELECT i.id,u.user_id FROM artecna_contabilita.imprese_contabili i CROSS JOIN public.utenti_impresa u
 WHERE i.progetto='supabase:axuiaiglbahygsmeoypy' AND u.attivo AND u.ruolo='titolare';

ALTER TABLE public.cantieri ADD COLUMN contabilita_impresa_id uuid REFERENCES artecna_contabilita.imprese_contabili(id);
ALTER TABLE public.fatture_emesse ADD COLUMN contabilita_impresa_id uuid REFERENCES artecna_contabilita.imprese_contabili(id),
 ADD COLUMN contabilita_cliente jsonb,ADD COLUMN contabilita_dichiarazione jsonb,ADD COLUMN contabilita_origine_fiscale jsonb;
ALTER TABLE artecna_contabilita.incassi_lordi_clienti ADD COLUMN impresa_id uuid REFERENCES artecna_contabilita.imprese_contabili(id),
 ADD COLUMN cliente_identita text,ADD COLUMN cliente_fonte text,ADD COLUMN cliente_verificato boolean NOT NULL DEFAULT false,
 ADD COLUMN direzione text NOT NULL DEFAULT 'incasso' CHECK(direzione IN('incasso','rimborso'));
UPDATE public.cantieri SET contabilita_impresa_id=(SELECT id FROM artecna_contabilita.imprese_contabili WHERE progetto='supabase:axuiaiglbahygsmeoypy');
UPDATE public.fatture_emesse SET contabilita_impresa_id=(SELECT id FROM artecna_contabilita.imprese_contabili WHERE progetto='supabase:axuiaiglbahygsmeoypy'),
 contabilita_origine_fiscale=jsonb_build_object('cantiere',cantiere_id);
-- Gli identificativi storici sono riferimenti alle registrazioni, mai attestazioni fiscali create dalla migrazione.
UPDATE artecna_contabilita.incassi_lordi_clienti i SET impresa_id=c.contabilita_impresa_id,
 cliente_identita='storico:'||i.id::text,cliente_fonte='Registrazione storica: identità cliente da verificare prima di nuovi abbinamenti'
 FROM public.cantieri c WHERE c.id=i.cantiere_id;
ALTER TABLE public.cantieri ALTER COLUMN contabilita_impresa_id SET NOT NULL;
ALTER TABLE public.fatture_emesse ALTER COLUMN contabilita_impresa_id SET NOT NULL;
DROP INDEX public.fatture_emesse_bluenext_identita;
CREATE UNIQUE INDEX fatture_emesse_bluenext_identita ON public.fatture_emesse(contabilita_impresa_id,bluenext_identita) WHERE bluenext_identita IS NOT NULL;
ALTER TABLE artecna_contabilita.incassi_lordi_clienti ALTER COLUMN impresa_id SET NOT NULL,
 ALTER COLUMN cliente_identita SET NOT NULL,ALTER COLUMN cliente_fonte SET NOT NULL,
 ALTER COLUMN cantiere_id DROP NOT NULL,ALTER COLUMN acconto_id DROP NOT NULL,
 ADD CONSTRAINT incasso_acconto_richiede_cantiere CHECK(acconto_id IS NULL OR cantiere_id IS NOT NULL),
 ADD CONSTRAINT incasso_cliente_documentato CHECK(length(btrim(cliente_identita)) BETWEEN 3 AND 200 AND length(btrim(cliente_fonte)) BETWEEN 8 AND 500);
CREATE UNIQUE INDEX incassi_riferimento_impresa ON artecna_contabilita.incassi_lordi_clienti(impresa_id,direzione,metodo,lower(btrim(riferimento))) WHERE cliente_verificato;

-- Journal tecnico di idempotenza e bozze: non contengono movimenti monetari autonomi.
CREATE TABLE artecna_contabilita.richieste_incassi_impresa(
 impresa_id uuid NOT NULL REFERENCES artecna_contabilita.imprese_contabili(id),id uuid NOT NULL,autore uuid NOT NULL,
 input_sha text NOT NULL,esito jsonb NOT NULL,creata_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(impresa_id,id));
CREATE TABLE artecna_contabilita.bozze_contabili(
 id uuid PRIMARY KEY,impresa_id uuid NOT NULL REFERENCES artecna_contabilita.imprese_contabili(id),autore uuid NOT NULL,
 revisione bigint NOT NULL CHECK(revisione>0),tipo text NOT NULL CHECK(tipo IN('bluenext','incassi')),
 dati jsonb NOT NULL,aggiornata_at timestamptz NOT NULL DEFAULT now(),archiviata_at timestamptz,
 CHECK(octet_length(dati::text)<=45000000));

CREATE FUNCTION artecna_contabilita.ha_impresa(p_impresa uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT FROM artecna_contabilita.operatori_contabili o JOIN artecna_contabilita.imprese_contabili i ON i.id=o.impresa_id
 WHERE o.user_id=artecna_guardie.utente_jwt_corrente() AND o.impresa_id=p_impresa AND o.attivo AND i.attiva
 AND artecna_guardie.utente_puo_operare_impresa(o.user_id))
$$;
CREATE FUNCTION artecna_contabilita.impresa_corrente() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE ids uuid[];scelta uuid; BEGIN
 scelta:=nullif(current_setting('artecna.impresa_selezionata',true),'')::uuid;
 IF scelta IS NOT NULL THEN
  IF artecna_contabilita.ha_impresa(scelta) IS NOT TRUE THEN RAISE EXCEPTION 'Impresa non autorizzata' USING ERRCODE='42501'; END IF;
  RETURN scelta;
 END IF;
 SELECT array_agg(o.impresa_id) INTO ids FROM artecna_contabilita.operatori_contabili o JOIN artecna_contabilita.imprese_contabili i ON i.id=o.impresa_id
 WHERE o.user_id=artecna_guardie.utente_jwt_corrente() AND o.attivo AND i.attiva AND artecna_contabilita.ha_impresa(i.id);
 IF cardinality(ids) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Selezionare un’impresa autorizzata' USING ERRCODE='42501'; END IF;
 RETURN ids[1]; END $$;
CREATE FUNCTION artecna_contabilita.autorizza_impresa(p_impresa uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN IF artecna_contabilita.ha_impresa(p_impresa) IS NOT TRUE THEN RAISE EXCEPTION 'Impresa non autorizzata' USING ERRCODE='42501'; END IF;
 RETURN artecna_guardie.utente_jwt_corrente(); END $$;
CREATE FUNCTION artecna_contabilita.ha_cantiere_contabile(p_cantiere uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT FROM public.cantieri c WHERE c.id=p_cantiere AND artecna_contabilita.ha_impresa(c.contabilita_impresa_id))
$$;
CREATE FUNCTION artecna_contabilita.identita_cliente_canonica(p text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT regexp_replace(regexp_replace(upper(btrim(p)),'^(CF|PIVA|P\.IVA):','','i'),'^IT(?=[0-9]{11}$)','','i')
$$;
CREATE FUNCTION artecna_contabilita.impresa_cantiere_autorizzato(p_cantiere uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid;
BEGIN
 SELECT contabilita_impresa_id INTO i FROM public.cantieri WHERE id=p_cantiere;
 PERFORM artecna_contabilita.autorizza_impresa(i);
 RETURN i;
END $$;
CREATE OR REPLACE FUNCTION artecna_contabilita.autorizza_acconto_fiscale(p_id uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid:=artecna_guardie.utente_jwt_corrente();c uuid;
BEGIN
 SELECT cantiere_id INTO c FROM public.acconti_cantiere WHERE id=p_id;
 IF c IS NULL OR artecna_guardie.utente_puo_operare_impresa(u) IS NOT TRUE
 OR artecna_guardie.utente_puo_modificare_cantiere(u,c) IS NOT TRUE
 OR artecna_contabilita.ha_cantiere_contabile(c) IS NOT TRUE THEN RAISE EXCEPTION 'Acconto non accessibile' USING ERRCODE='42501'; END IF;
 RETURN u;
END $$;
-- Helper senza scritture: non accetta un'identità dal chiamante, ma usa le
-- stesse guardie JWT/impresa canoniche. Nessun privilegio sulle guardie interne
-- viene concesso ai client. Il trigger rimane INVOKER per conservare current_user.
CREATE FUNCTION public.contesto_metadati_contabili(p_impresa uuid,p_cantiere uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid; i uuid; sito_impresa uuid;
BEGIN
 BEGIN u:=artecna_guardie.utente_jwt_corrente();
 EXCEPTION WHEN invalid_text_representation THEN
  RAISE EXCEPTION 'Identità utente non valida' USING ERRCODE='42501';
 END;
 IF u IS NULL OR artecna_guardie.utente_puo_operare_impresa(u) IS NOT TRUE THEN
  RAISE EXCEPTION 'Utente non autorizzato' USING ERRCODE='42501';
 END IF;
 IF p_cantiere IS NOT NULL THEN
  SELECT c.contabilita_impresa_id INTO sito_impresa FROM public.cantieri c WHERE c.id=p_cantiere;
  IF NOT FOUND OR sito_impresa IS NULL OR (p_impresa IS NOT NULL AND p_impresa IS DISTINCT FROM sito_impresa) THEN
   RAISE EXCEPTION 'Cantiere e impresa non compatibili' USING ERRCODE='42501';
  END IF;
 END IF;
 i:=coalesce(p_impresa,sito_impresa,artecna_contabilita.impresa_corrente());
 PERFORM artecna_contabilita.autorizza_impresa(i);
 RETURN i;
END $$;

CREATE FUNCTION artecna_contabilita.metadati_contabili_riservati() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid; sito uuid; manutenzione boolean:=false;
BEGIN
 IF TG_TABLE_SCHEMA<>'public' OR TG_TABLE_NAME NOT IN('cantieri','fatture_emesse')
 OR TG_WHEN<>'BEFORE' OR TG_LEVEL<>'ROW' OR TG_OP NOT IN('INSERT','UPDATE') THEN
  RAISE EXCEPTION 'Contesto trigger non autorizzato' USING ERRCODE='42501';
 END IF;
 IF TG_OP='UPDATE' AND NEW.contabilita_impresa_id IS DISTINCT FROM OLD.contabilita_impresa_id THEN
  RAISE EXCEPTION 'Proprietà impresa immutabile' USING ERRCODE='42501';
 END IF;
 IF TG_TABLE_NAME='fatture_emesse' AND current_user IN('authenticated','anon','service_role') THEN
  IF TG_OP='UPDATE' AND (NEW.contabilita_cliente,NEW.contabilita_dichiarazione,NEW.contabilita_origine_fiscale) IS DISTINCT FROM
   (OLD.contabilita_cliente,OLD.contabilita_dichiarazione,OLD.contabilita_origine_fiscale)
  OR TG_OP='INSERT' AND (NEW.contabilita_cliente IS NOT NULL OR NEW.contabilita_dichiarazione IS NOT NULL)
  THEN RAISE EXCEPTION 'Metadati riservati al percorso contabile' USING ERRCODE='42501'; END IF;
 END IF;
 IF TG_TABLE_NAME='fatture_emesse' THEN sito:=NEW.cantiere_id;
 ELSIF TG_OP='UPDATE' THEN sito:=OLD.id;
 END IF;
 -- Una connessione SQL amministrativa reale senza JWT conserva il percorso
 -- precedente con impresa esplicita. Non basta essere dentro una RPC DEFINER:
 -- anche session_user deve essere postgres, quindi authenticator e client non
 -- possono raggiungere questo ramo attraverso il solo current_user della RPC.
 IF current_user='postgres' AND session_user='postgres' THEN
  manutenzione:=artecna_guardie.utente_jwt_corrente() IS NULL;
 END IF;
 IF manutenzione THEN
  i:=NEW.contabilita_impresa_id;
  IF i IS NULL OR NOT EXISTS(SELECT FROM artecna_contabilita.imprese_contabili x WHERE x.id=i)
  OR (sito IS NOT NULL AND NOT EXISTS(SELECT FROM public.cantieri c WHERE c.id=sito AND c.contabilita_impresa_id=i)) THEN
   RAISE EXCEPTION 'Impresa esplicita valida obbligatoria per amministrazione' USING ERRCODE='42501';
  END IF;
 ELSE
  i:=public.contesto_metadati_contabili(NEW.contabilita_impresa_id,sito);
 END IF;
 NEW.contabilita_impresa_id:=i;
 IF TG_OP='INSERT' AND TG_TABLE_NAME='fatture_emesse' THEN
  NEW.contabilita_origine_fiscale:=jsonb_build_object('cantiere',NEW.cantiere_id);
 END IF;
 RETURN NEW; END $$;
CREATE TRIGGER contabilita_fattura_metadati BEFORE INSERT OR UPDATE ON public.fatture_emesse FOR EACH ROW EXECUTE FUNCTION artecna_contabilita.metadati_contabili_riservati();
CREATE TRIGGER contabilita_cantiere_metadati BEFORE INSERT OR UPDATE ON public.cantieri FOR EACH ROW EXECUTE FUNCTION artecna_contabilita.metadati_contabili_riservati();

CREATE FUNCTION artecna_contabilita.incasso_proprieta() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE c public.cantieri; a public.acconti_cantiere; i uuid;
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.impresa_id IS NULL THEN
   IF NEW.cantiere_id IS NOT NULL THEN
    SELECT contabilita_impresa_id INTO i FROM public.cantieri WHERE id=NEW.cantiere_id;
   ELSE
    SELECT o.impresa_id INTO i FROM artecna_contabilita.operatori_contabili o WHERE o.user_id=NEW.autore AND o.attivo;
    IF (SELECT count(*) FROM artecna_contabilita.operatori_contabili o WHERE o.user_id=NEW.autore AND o.attivo)<>1 THEN RAISE EXCEPTION 'Proprietà non univoca' USING ERRCODE='42501'; END IF;
   END IF;
   NEW.impresa_id:=i;
  END IF;
  IF NEW.cliente_identita IS NULL THEN NEW.cliente_identita:='storico:'||NEW.id::text;NEW.cliente_fonte:='Percorso precedente: verificare identità cliente prima di nuovi abbinamenti';NEW.cliente_verificato:=false; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array('riferimento-incasso',NEW.impresa_id,NEW.direzione,NEW.metodo,lower(btrim(NEW.riferimento)))::text,0));
  IF EXISTS(SELECT FROM artecna_contabilita.incassi_lordi_clienti precedente WHERE precedente.id<>NEW.id AND precedente.impresa_id=NEW.impresa_id AND precedente.direzione=NEW.direzione AND precedente.metodo=NEW.metodo AND lower(btrim(precedente.riferimento))=lower(btrim(NEW.riferimento))) THEN RAISE EXCEPTION 'Pagamento già presente: verificare e riutilizzare il movimento esistente' USING ERRCODE='23505'; END IF;
 ELSIF NEW.impresa_id IS DISTINCT FROM OLD.impresa_id OR (NEW.importo,NEW.ricevuto_il,NEW.metodo,NEW.riferimento,NEW.direzione) IS DISTINCT FROM (OLD.importo,OLD.ricevuto_il,OLD.metodo,OLD.riferimento,OLD.direzione) THEN
  RAISE EXCEPTION 'Pagamento documentato immutabile: usare revoca documentata' USING ERRCODE='23514';
 END IF;
 IF NEW.cantiere_id IS NOT NULL THEN
  SELECT * INTO STRICT c FROM public.cantieri WHERE id=NEW.cantiere_id;
  IF c.contabilita_impresa_id IS DISTINCT FROM NEW.impresa_id THEN RAISE EXCEPTION 'Cantiere di altra impresa' USING ERRCODE='42501'; END IF;
 END IF;
 IF NEW.acconto_id IS NOT NULL THEN
  SELECT * INTO STRICT a FROM public.acconti_cantiere WHERE id=NEW.acconto_id;
  IF a.cantiere_id IS DISTINCT FROM NEW.cantiere_id THEN RAISE EXCEPTION 'Acconto e cantiere discordanti' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW; END $$;
CREATE TRIGGER incasso_proprieta BEFORE INSERT OR UPDATE ON artecna_contabilita.incassi_lordi_clienti FOR EACH ROW EXECUTE FUNCTION artecna_contabilita.incasso_proprieta();

CREATE OR REPLACE FUNCTION artecna_contabilita.autorizza(p_fattura uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE f public.fatture_emesse;u uuid; BEGIN
 SELECT * INTO f FROM public.fatture_emesse WHERE id=p_fattura;
 u:=artecna_contabilita.autorizza_impresa(f.contabilita_impresa_id);
 IF f.cantiere_id IS NOT NULL AND artecna_guardie.utente_puo_modificare_cantiere(u,f.cantiere_id) IS NOT TRUE THEN RAISE EXCEPTION 'Cantiere non autorizzato' USING ERRCODE='42501'; END IF;
 RETURN u; END $$;

CREATE OR REPLACE FUNCTION artecna_contabilita.fonte_fattura(f public.fatture_emesse) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT jsonb_build_array(CASE WHEN f.contabilita_origine_fiscale IS NULL THEN f.cantiere_id ELSE (f.contabilita_origine_fiscale->>'cantiere')::uuid END,
 f.numero_fattura,f.data_fattura,f.cliente,f.totale,f.xml_url,f.pdf_url)
$$;

CREATE FUNCTION artecna_contabilita.totale_documentale(f public.fatture_emesse) RETURNS numeric
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT CASE WHEN f.totale IS NULL OR abs(f.totale)>=1e12 OR f.totale<>round(f.totale,2) THEN NULL
 WHEN coalesce(f.bluenext_tipo,to_jsonb(f)->>'tipo_documento','') IN('TD04','TD08') THEN -abs(f.totale) ELSE f.totale END
$$;

CREATE FUNCTION artecna_contabilita.fotografia_incassi_impresa(p_impresa uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT encode(sha256(convert_to(jsonb_build_array(
 (SELECT jsonb_agg(to_jsonb(f) ORDER BY f.id) FROM public.fatture_emesse f WHERE f.contabilita_impresa_id=p_impresa),
 (SELECT jsonb_agg(to_jsonb(i) ORDER BY i.id) FROM artecna_contabilita.incassi_lordi_clienti i WHERE i.impresa_id=p_impresa),
 (SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id) FROM artecna_contabilita.quote_lorde_clienti q JOIN artecna_contabilita.incassi_lordi_clienti i ON i.id=q.incasso_id WHERE i.impresa_id=p_impresa)
 )::text,'UTF8')),'hex')
$$;

CREATE FUNCTION artecna_contabilita.iva_documentale_impresa(f public.fatture_emesse) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE raw text;doc xml;gruppo xml;aliquota numeric;base numeric;imposta numeric;tot numeric:=0;netto numeric:=0;tax numeric:=0;tipo text;segno integer;gruppi jsonb:='[]';canon jsonb;natura text;emittente text;limitato boolean:=false;esig text;segni integer[]:='{}';
BEGIN
 raw:=coalesce(nullif(to_jsonb(f)->>'xml_testo',''),artecna_contabilita.xml_originale_bluenext(f.id));
 IF raw IS NULL OR btrim(raw)='' THEN
  canon:=artecna_contabilita.risolvi_iva_persistita(to_jsonb(f),NULL);
  IF canon->'valida'='true'::jsonb THEN RETURN canon||jsonb_build_object('id',f.id,'numero',f.numero_fattura,'data',f.data_fattura,'totale_originale',f.totale); END IF;
  RETURN jsonb_build_object('id',f.id,'valida',false,'motivo',canon->>'motivo');
 END IF;
 IF f.totale IS NULL OR f.imponibile IS NULL OR f.iva IS NULL THEN RAISE EXCEPTION 'Importi persistiti incompleti'; END IF;
 IF raw ~* '<!DOCTYPE|<!ENTITY' THEN RAISE EXCEPTION 'XML non consentito'; END IF;
 doc:=xmlparse(document raw);
 IF cardinality(xpath('//*[local-name()="FatturaElettronicaHeader"]/*[local-name()="CedentePrestatore"]',doc))<>1 THEN RAISE EXCEPTION 'Emittente XML ambiguo'; END IF;
 IF cardinality(xpath('//*[local-name()="FatturaElettronicaHeader"]/*[local-name()="CedentePrestatore"]/*[local-name()="DatiAnagrafici"]/*[local-name()="IdFiscaleIVA"]',doc))=1 THEN
  IF cardinality(xpath('//*[local-name()="CedentePrestatore"]/*[local-name()="DatiAnagrafici"]/*[local-name()="IdFiscaleIVA"]/*[local-name()="IdPaese"]',doc))<>1 OR cardinality(xpath('//*[local-name()="CedentePrestatore"]/*[local-name()="DatiAnagrafici"]/*[local-name()="IdFiscaleIVA"]/*[local-name()="IdCodice"]',doc))<>1 THEN RAISE EXCEPTION 'Emittente ambiguo'; END IF;
  emittente:=(xpath('string(//*[local-name()="CedentePrestatore"]/*[local-name()="DatiAnagrafici"]/*[local-name()="IdFiscaleIVA"]/*[local-name()="IdPaese"])',doc))[1]::text||':'||(xpath('string(//*[local-name()="CedentePrestatore"]/*[local-name()="DatiAnagrafici"]/*[local-name()="IdFiscaleIVA"]/*[local-name()="IdCodice"])',doc))[1]::text;
  IF emittente IS NULL OR emittente ~ '^:|:$' THEN RAISE EXCEPTION 'Emittente mancante'; END IF;
 ELSE
  IF cardinality(xpath('//*[local-name()="CedentePrestatore"]/*[local-name()="DatiAnagrafici"]/*[local-name()="CodiceFiscale"]',doc))<>1 THEN RAISE EXCEPTION 'Emittente mancante'; END IF;
  emittente:=(xpath('string(//*[local-name()="CedentePrestatore"]/*[local-name()="DatiAnagrafici"]/*[local-name()="CodiceFiscale"])',doc))[1]::text;
 END IF;
 IF cardinality(xpath('//*[local-name()="DatiGeneraliDocumento"]',doc))<>1 THEN RAISE EXCEPTION 'Testata ambigua'; END IF;
 tipo:=(xpath('string(//*[local-name()="DatiGeneraliDocumento"]/*[local-name()="TipoDocumento"])',doc))[1]::text;
 IF tipo NOT IN('TD01','TD02','TD03','TD04','TD05','TD06','TD24','TD25')
 OR (xpath('string(//*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Numero"])',doc))[1]::text IS DISTINCT FROM f.numero_fattura
 OR (xpath('string(//*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Data"])',doc))[1]::text IS DISTINCT FROM f.data_fattura::text
 OR (xpath('string(//*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Divisa"])',doc))[1]::text<>'EUR' THEN RAISE EXCEPTION 'Identità XML discordante'; END IF;
 segno:=CASE WHEN tipo='TD04' THEN -1 ELSE 1 END;
 FOREACH gruppo IN ARRAY xpath('//*[local-name()="DatiRiepilogo"]',doc) LOOP
  IF cardinality(xpath('/*/*[local-name()="ImponibileImporto"]',gruppo))<>1 OR cardinality(xpath('/*/*[local-name()="Imposta"]',gruppo))<>1 OR cardinality(xpath('/*/*[local-name()="AliquotaIVA"]',gruppo))<>1 THEN RAISE EXCEPTION 'Riepilogo ambiguo'; END IF;
  base:=(xpath('string(/*/*[local-name()="ImponibileImporto"])',gruppo))[1]::text::numeric;
  imposta:=(xpath('string(/*/*[local-name()="Imposta"])',gruppo))[1]::text::numeric;
  aliquota:=(xpath('string(/*/*[local-name()="AliquotaIVA"])',gruppo))[1]::text::numeric;
  natura:=nullif((xpath('string(/*/*[local-name()="Natura"])',gruppo))[1]::text,'');
  IF cardinality(xpath('/*/*[local-name()="Natura"]',gruppo))>1 THEN RAISE EXCEPTION 'Natura ambigua'; END IF;
  IF cardinality(xpath('/*/*[local-name()="EsigibilitaIVA"]',gruppo))>1 THEN RAISE EXCEPTION 'Esigibilità ambigua'; END IF;
  esig:=nullif((xpath('string(/*/*[local-name()="EsigibilitaIVA"])',gruppo))[1]::text,'');
  IF esig IS NOT NULL AND esig<>'I' THEN limitato:=true; END IF;
  IF base<>0 THEN segni:=array_append(segni,sign(base)::integer); END IF;
  IF imposta<>0 THEN segni:=array_append(segni,sign(imposta)::integer); END IF;
  IF base IS NULL OR imposta IS NULL OR aliquota IS NULL OR abs(base)>=1e12 OR abs(imposta)>=1e12 OR aliquota NOT BETWEEN 0 AND 100
   OR base<>round(base,2) OR imposta<>round(imposta,2) OR round(abs(base)*aliquota/100,2)<>abs(imposta)
   OR aliquota=0 AND coalesce(natura,'') !~ '^N[1-7](\.[0-9]+)?$' OR aliquota>0 AND natura IS NOT NULL
   OR tipo<>'TD04' AND (base<0 OR imposta<0) THEN RAISE EXCEPTION 'Importi XML da verificare'; END IF;
  netto:=netto+segno*abs(base);tax:=tax+segno*abs(imposta);
  gruppi:=gruppi||jsonb_build_array(jsonb_build_object('indice',jsonb_array_length(gruppi),'imponibile',segno*abs(base),'iva',segno*abs(imposta),'aliquota',aliquota,'natura',natura));
 END LOOP;
 tot:=netto+tax;
 IF (SELECT count(DISTINCT v) FROM unnest(segni) v)>1 OR tipo<>'TD04' AND (f.totale<0 OR f.imponibile<0) THEN RAISE EXCEPTION 'Segni documentali discordanti'; END IF;
 IF jsonb_array_length(gruppi)=0 OR abs(tot)<>abs(f.totale) OR abs(netto)<>abs(f.imponibile)
 OR NOT(abs(f.iva)=abs(tax) OR jsonb_array_length(gruppi)=1 AND f.iva=(gruppi->0->>'aliquota')::numeric) THEN RAISE EXCEPTION 'XML e dati persistiti non coerenti'; END IF;
 RETURN jsonb_build_object('id',f.id,'valida',true,'tipo',tipo,'numero',f.numero_fattura,'data',f.data_fattura,'totale_originale',f.totale,
 'imponibile',netto,'iva_importo',tax,'totale',tot,'gruppi',gruppi,'emittente',emittente,'limitato',limitato,'fonte','XML originale protetto','livello','DOCUMENTALE_XML','xml_sha',encode(sha256(convert_to(raw,'UTF8')),'hex'),
 'motivo','Imposta esposta sul documento; esigibilità, detraibilità e SdI restano separati');
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('id',f.id,'valida',false,'motivo','Fonte fiscale non disponibile, discordante o da verificare');
END $$;
CREATE FUNCTION public.leggi_fonti_fiscali_impresa(p_impresa uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid:=coalesce(p_impresa,artecna_contabilita.impresa_corrente());u uuid;
BEGIN u:=artecna_contabilita.autorizza_impresa(i);
 RETURN jsonb_build_object('completa',true,'impresa',i,'righe',coalesce((SELECT jsonb_agg(artecna_contabilita.iva_documentale_impresa(f) ORDER BY id) FROM public.fatture_emesse f WHERE f.contabilita_impresa_id=i),'[]'::jsonb));
END $$;

CREATE FUNCTION artecna_contabilita.cliente_documentale_impresa(f public.fatture_emesse) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE raw text;x jsonb;key text;
BEGIN
 IF f.contabilita_cliente IS NOT NULL THEN RETURN f.contabilita_cliente; END IF;
 raw:=coalesce(nullif(to_jsonb(f)->>'xml_testo',''),artecna_contabilita.xml_originale_bluenext(f.id));
 IF raw IS NULL OR artecna_contabilita.iva_documentale_impresa(f)->'valida' IS DISTINCT FROM 'true'::jsonb THEN RETURN NULL; END IF;
 x:=artecna_contabilita.leggi_identita_xml_bluenext(raw);
 key:=artecna_contabilita.identita_cliente_canonica(coalesce(x->>'codice_fiscale',x->>'partita_iva'));
 IF key IS NULL THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('identificativo',key,'fonte','XML originale protetto della fattura '||f.numero_fattura,'documentato',true,'verificato',false);
END $$;

-- RLS dei nuovi metadati e del registro canonico. Nessuna modifica ai privilegi PUBLIC globali.
ALTER TABLE artecna_contabilita.imprese_contabili ENABLE ROW LEVEL SECURITY;
ALTER TABLE artecna_contabilita.operatori_contabili ENABLE ROW LEVEL SECURITY;
ALTER TABLE artecna_contabilita.richieste_incassi_impresa ENABLE ROW LEVEL SECURITY;
ALTER TABLE artecna_contabilita.bozze_contabili ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON artecna_contabilita.imprese_contabili,artecna_contabilita.operatori_contabili,artecna_contabilita.richieste_incassi_impresa,artecna_contabilita.bozze_contabili FROM PUBLIC,anon,authenticated,service_role;
CREATE POLICY impresa_incasso_lettura ON artecna_contabilita.incassi_lordi_clienti FOR SELECT TO authenticated USING(artecna_contabilita.ha_impresa(impresa_id));
CREATE POLICY impresa_quote_lettura ON artecna_contabilita.quote_lorde_clienti FOR SELECT TO authenticated USING(EXISTS(SELECT FROM artecna_contabilita.incassi_lordi_clienti i WHERE i.id=incasso_id AND artecna_contabilita.ha_impresa(i.impresa_id)));
CREATE POLICY bozze_autore_lettura ON artecna_contabilita.bozze_contabili FOR SELECT TO authenticated USING(autore=artecna_guardie.utente_jwt_corrente() AND artecna_contabilita.ha_impresa(impresa_id));
GRANT USAGE ON SCHEMA artecna_contabilita TO authenticated;
GRANT SELECT(id,impresa_id,acconto_id) ON artecna_contabilita.incassi_lordi_clienti TO authenticated;
GRANT SELECT(incasso_id,fattura_id) ON artecna_contabilita.quote_lorde_clienti TO authenticated;
GRANT SELECT ON artecna_contabilita.bozze_contabili TO authenticated;
ALTER TABLE public.fatture_emesse ENABLE ROW LEVEL SECURITY;
CREATE POLICY contabilita_impresa_scope ON public.fatture_emesse AS RESTRICTIVE FOR ALL TO authenticated,anon
 USING(artecna_contabilita.ha_impresa(contabilita_impresa_id)) WITH CHECK(artecna_contabilita.ha_impresa(contabilita_impresa_id));
CREATE POLICY contabilita_impresa_lettura ON public.fatture_emesse FOR SELECT TO authenticated
 USING(artecna_contabilita.ha_impresa(contabilita_impresa_id));
-- Le policy operative dei cantieri restano invariate: operai e collaboratori
-- non acquisiscono né perdono accessi tramite l'anagrafica contabile.
ALTER TABLE public.acconti_cantiere ENABLE ROW LEVEL SECURITY;
CREATE POLICY contabilita_acconti_scope ON public.acconti_cantiere AS RESTRICTIVE FOR ALL TO authenticated,anon
 USING(artecna_contabilita.ha_cantiere_contabile(cantiere_id))
 WITH CHECK(artecna_contabilita.ha_cantiere_contabile(cantiere_id));
CREATE POLICY contabilita_acconti_lettura ON public.acconti_cantiere FOR SELECT TO authenticated
 USING(artecna_contabilita.ha_cantiere_contabile(cantiere_id) AND artecna_clienti_sicurezza.puo_scrivere_sorgente(cantiere_id));

CREATE FUNCTION public.leggi_imprese_contabili() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'denominazione',i.denominazione) ORDER BY i.id),'[]'::jsonb)
 FROM artecna_contabilita.imprese_contabili i JOIN artecna_contabilita.operatori_contabili o ON o.impresa_id=i.id
 WHERE o.user_id=artecna_guardie.utente_jwt_corrente() AND o.attivo AND i.attiva AND artecna_contabilita.ha_impresa(i.id)
$$;

CREATE FUNCTION public.leggi_incassi_impresa(p_impresa uuid,p_da date,p_a date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid;risultato jsonb;
BEGIN
 u:=artecna_contabilita.autorizza_impresa(p_impresa);
 IF p_da IS NULL OR p_a IS NULL OR NOT isfinite(p_da) OR NOT isfinite(p_a) OR p_da>p_a THEN RAISE EXCEPTION 'Periodo non valido' USING ERRCODE='22023'; END IF;
 IF (SELECT count(*) FROM public.fatture_emesse WHERE contabilita_impresa_id=p_impresa)>10000 THEN RAISE EXCEPTION 'Ambito troppo ampio: restringere la lettura' USING ERRCODE='54000'; END IF;
 SELECT jsonb_build_object('versione',1,'autore',u,'impresa',p_impresa,'da',p_da,'a',p_a,'fotografia',statement_timestamp(),
 'impronta',artecna_contabilita.fotografia_incassi_impresa(p_impresa),
 'fatture',coalesce((SELECT jsonb_agg(jsonb_build_object('id',f.id,'numero',f.numero_fattura,'data',f.data_fattura,'cliente',f.cliente,
 'cliente_documentato',artecna_contabilita.cliente_documentale_impresa(f),'cantiere_id',f.cantiere_id,'totale',artecna_contabilita.totale_documentale(f),
 'iva_documentale',artecna_contabilita.iva_documentale_impresa(f),
 'dichiarazione',f.contabilita_dichiarazione,'storico_dichiarato',f.importo_incassato,
 'quote',coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'incasso_id',q.incasso_id,'importo',q.importo,'revocata',q.revocato_at IS NOT NULL,'direzione',i.direzione))
 FROM artecna_contabilita.quote_lorde_clienti q JOIN artecna_contabilita.incassi_lordi_clienti i ON i.id=q.incasso_id WHERE q.fattura_id=f.id AND i.impresa_id=p_impresa),'[]'::jsonb),
 'sdi',coalesce(public.leggi_fattura_sdi(f.id),'{}'::jsonb)) ORDER BY f.data_fattura,f.id)
 FROM public.fatture_emesse f WHERE f.contabilita_impresa_id=p_impresa AND (f.data_fattura BETWEEN p_da AND p_a OR f.data_fattura IS NULL)),'[]'::jsonb),
 'pagamenti',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'importo',i.importo,'data',i.ricevuto_il,'metodo',i.metodo,'riferimento',i.riferimento,
 'fonte',i.fonte,'cliente_identita',i.cliente_identita,'cliente_verificato',i.cliente_verificato,'cliente_fonte',i.cliente_fonte,'direzione',i.direzione,
 'cantiere_id',i.cantiere_id,'acconto_id',i.acconto_id,
 'disponibile',i.importo-(SELECT coalesce(sum(q.importo),0) FROM artecna_contabilita.quote_lorde_clienti q WHERE q.incasso_id=i.id AND q.revocato_at IS NULL)) ORDER BY i.ricevuto_il,i.id)
 FROM artecna_contabilita.incassi_lordi_clienti i WHERE i.impresa_id=p_impresa),'[]'::jsonb)) INTO risultato;
 RETURN risultato;
END $$;

CREATE FUNCTION public.conferma_incassi_impresa(p_richiesta uuid,p_impresa uuid,p_operazioni jsonb,p_impronta text,p_attestazione boolean) RETURNS jsonb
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
   UPDATE public.fatture_emesse SET contabilita_dichiarazione=jsonb_build_object('stato',batch.stato,'documentata',false,'importo_dichiarato',op->'quota','fonte',op->'fonte_dichiarazione','autore',u,'data',clock_timestamp()) WHERE id=f.id;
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
END $$;

CREATE FUNCTION public.leggi_esito_incassi_impresa(p_impresa uuid,p_richiesta uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid;risultato jsonb;
BEGIN
 u:=artecna_contabilita.autorizza_impresa(p_impresa);
 SELECT esito INTO risultato FROM artecna_contabilita.richieste_incassi_impresa WHERE impresa_id=p_impresa AND id=p_richiesta AND autore=u;
 RETURN risultato;
END $$;

CREATE FUNCTION public.leggi_gestioni_incassi_impresa(p_impresa uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid;
BEGIN
 u:=artecna_contabilita.autorizza_impresa(p_impresa);
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'nome',c.nome,'acconti',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'descrizione',a.descrizione,'importo',a.importo) ORDER BY a.id) FROM public.acconti_cantiere a WHERE a.cantiere_id=c.id),'[]'::jsonb)) ORDER BY c.id)
 FROM public.cantieri c WHERE c.contabilita_impresa_id=p_impresa AND artecna_guardie.utente_puo_modificare_cantiere(u,c.id)),'[]'::jsonb);
END $$;

CREATE FUNCTION artecna_contabilita.bozza_senza_attestazioni(p jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE r jsonb:='{}';k text;v jsonb;
BEGIN
 IF jsonb_typeof(p)='array' THEN RETURN coalesce((SELECT jsonb_agg(artecna_contabilita.bozza_senza_attestazioni(value) ORDER BY ord) FROM jsonb_array_elements(p) WITH ORDINALITY a(value,ord)),'[]'::jsonb); END IF;
 IF jsonb_typeof(p)<>'object' THEN RETURN p; END IF;
 FOR k,v IN SELECT * FROM jsonb_each(p) LOOP
  IF lower(k) IN('password','token','authorization','service_role','apikey') THEN RAISE EXCEPTION 'Una bozza non può contenere credenziali' USING ERRCODE='22023'; END IF;
  IF lower(k) NOT IN('verifica_identita_storica','verificato','documentata','attestazione','p_attestazione','p_conferma_fiscale','baseverificata','fiscale','confermato') THEN
   r:=r||jsonb_build_object(k,artecna_contabilita.bozza_senza_attestazioni(v));
  END IF;
 END LOOP;RETURN r;
END $$;

CREATE FUNCTION public.salva_bozza_contabile(p_id uuid,p_impresa uuid,p_revisione bigint,p_tipo text,p_dati jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid;b artecna_contabilita.bozze_contabili;pulita jsonb;
BEGIN
 u:=artecna_contabilita.autorizza_impresa(p_impresa);
 IF p_id IS NULL OR p_tipo IS NULL OR p_tipo NOT IN('bluenext','incassi') OR jsonb_typeof(p_dati) IS DISTINCT FROM 'object' OR octet_length(p_dati::text)>45000000 THEN RAISE EXCEPTION 'Bozza non valida o troppo grande' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('bozza:'||p_id::text,0));
 SELECT * INTO b FROM artecna_contabilita.bozze_contabili WHERE id=p_id FOR UPDATE;
 IF FOUND AND (b.autore<>u OR b.impresa_id<>p_impresa) THEN RAISE EXCEPTION 'Bozza non autorizzata' USING ERRCODE='42501'; END IF;
 IF coalesce(b.revisione,0) IS DISTINCT FROM p_revisione OR b.archiviata_at IS NOT NULL THEN RAISE EXCEPTION 'Bozza modificata o archiviata: rileggere' USING ERRCODE='40001'; END IF;
 pulita:=artecna_contabilita.bozza_senza_attestazioni(p_dati);
 INSERT INTO artecna_contabilita.bozze_contabili(id,impresa_id,autore,revisione,tipo,dati) VALUES(p_id,p_impresa,u,p_revisione+1,p_tipo,pulita)
 ON CONFLICT(id) DO UPDATE SET revisione=excluded.revisione,dati=excluded.dati,tipo=excluded.tipo,aggiornata_at=clock_timestamp() RETURNING * INTO b;
 RETURN jsonb_build_object('id',b.id,'revisione',b.revisione,'attestazioni_rimosse',true,'aggiornata_at',b.aggiornata_at);
END $$;
CREATE FUNCTION public.leggi_bozze_contabili(p_impresa uuid,p_id uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid; BEGIN
 u:=artecna_contabilita.autorizza_impresa(p_impresa);
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'tipo',b.tipo,'revisione',b.revisione,'aggiornata_at',b.aggiornata_at,
 'dati',CASE WHEN p_id IS NOT NULL THEN artecna_contabilita.bozza_senza_attestazioni(b.dati) END) ORDER BY b.aggiornata_at DESC)
 FROM artecna_contabilita.bozze_contabili b WHERE b.impresa_id=p_impresa AND b.autore=u AND b.archiviata_at IS NULL AND (p_id IS NULL OR b.id=p_id)),'[]'::jsonb);
END $$;
CREATE FUNCTION public.elimina_bozza_contabile(p_id uuid,p_impresa uuid,p_revisione bigint,p_conferma boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid; n integer;
BEGIN
 u:=artecna_contabilita.autorizza_impresa(p_impresa);
 IF p_conferma IS DISTINCT FROM true THEN RAISE EXCEPTION 'Conferma necessaria per eliminare la bozza' USING ERRCODE='22023'; END IF;
 DELETE FROM artecna_contabilita.bozze_contabili WHERE id=p_id AND impresa_id=p_impresa AND autore=u AND revisione=p_revisione;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'Bozza assente o modificata: nessuna eliminazione' USING ERRCODE='40001'; END IF;
 RETURN jsonb_build_object('eliminata',true,'id',p_id);
END $$;

-- L'invoker distingue un aggiornamento diretto del client da un'attribuzione autorizzata dalla RPC.
GRANT SELECT(acconto_id) ON artecna_contabilita.imputazioni_acconti TO authenticated;
CREATE POLICY imputazioni_impresa_lettura ON artecna_contabilita.imputazioni_acconti FOR SELECT TO authenticated
 USING(EXISTS(SELECT FROM public.acconti_cantiere a WHERE a.id=acconto_id AND artecna_contabilita.ha_cantiere_contabile(a.cantiere_id) AND artecna_clienti_sicurezza.puo_scrivere_sorgente(a.cantiere_id)));
CREATE OR REPLACE FUNCTION artecna_contabilita.proteggi_incassi_lordi() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF TG_TABLE_NAME='fatture_emesse' THEN
  IF current_user='postgres' AND current_setting('artecna.attribuzione_successiva',true)='on'
  AND OLD.cantiere_id IS NULL AND (OLD.numero_fattura,OLD.cliente,OLD.totale) IS NOT DISTINCT FROM (NEW.numero_fattura,NEW.cliente,NEW.totale)
  THEN RETURN NEW; END IF;
 END IF;
 IF TG_TABLE_NAME='acconti_cantiere' THEN
  IF OLD.cantiere_id IS DISTINCT FROM NEW.cantiere_id AND EXISTS(SELECT FROM artecna_contabilita.incassi_lordi_clienti WHERE acconto_id=OLD.id UNION ALL SELECT FROM artecna_contabilita.imputazioni_acconti WHERE acconto_id=OLD.id)
  THEN RAISE EXCEPTION 'Acconto con incasso lordo documentato' USING ERRCODE='23514'; END IF;
 ELSIF (OLD.cantiere_id,OLD.numero_fattura,OLD.cliente,OLD.totale) IS DISTINCT FROM (NEW.cantiere_id,NEW.numero_fattura,NEW.cliente,NEW.totale)
 AND EXISTS(SELECT FROM artecna_contabilita.quote_lorde_clienti WHERE fattura_id=OLD.id)
 THEN RAISE EXCEPTION 'Fattura con attribuzione finanziaria documentata' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION public.attribuisci_gestione_incasso(p_richiesta uuid,p_impresa uuid,p_incasso uuid,p_cantiere uuid,p_acconto uuid,p_fattura uuid,p_impronta text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid;i artecna_contabilita.incassi_lordi_clienti;a public.acconti_cantiere;f public.fatture_emesse;c public.cantieri;oldflag text;risultato jsonb;precedente artecna_contabilita.richieste_incassi_impresa;input_sha text;
BEGIN
 u:=artecna_contabilita.autorizza_impresa(p_impresa);
 IF p_richiesta IS NULL THEN RAISE EXCEPTION 'Identità richiesta mancante' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(714028,1);
 PERFORM pg_advisory_xact_lock(hashtextextended('incassi-impresa:'||p_impresa::text,0));
 input_sha:=encode(sha256(convert_to(jsonb_build_array('gestione',p_incasso,p_cantiere,p_acconto,p_fattura)::text,'UTF8')),'hex');
 SELECT * INTO precedente FROM artecna_contabilita.richieste_incassi_impresa WHERE impresa_id=p_impresa AND id=p_richiesta;
 IF FOUND THEN IF precedente.autore<>u OR precedente.input_sha<>input_sha THEN RAISE EXCEPTION 'Richiesta discordante' USING ERRCODE='23505'; END IF; RETURN precedente.esito; END IF;
 IF p_impronta IS DISTINCT FROM artecna_contabilita.fotografia_incassi_impresa(p_impresa) THEN RAISE EXCEPTION 'Dati cambiati' USING ERRCODE='40001'; END IF;
 SELECT * INTO c FROM public.cantieri WHERE id=p_cantiere AND contabilita_impresa_id=p_impresa;
 IF NOT FOUND OR artecna_guardie.utente_puo_modificare_cantiere(u,c.id) IS NOT TRUE THEN RAISE EXCEPTION 'Cantiere non autorizzato' USING ERRCODE='42501'; END IF;
 PERFORM FROM public.fatture_emesse WHERE id IN(SELECT fattura_id FROM artecna_contabilita.quote_lorde_clienti WHERE incasso_id=p_incasso AND revocato_at IS NULL) ORDER BY id FOR UPDATE;
 IF p_acconto IS NOT NULL THEN SELECT * INTO a FROM public.acconti_cantiere WHERE id=p_acconto AND cantiere_id=c.id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Acconto non coerente con il cantiere' USING ERRCODE='23514'; END IF; END IF;
 SELECT * INTO i FROM artecna_contabilita.incassi_lordi_clienti WHERE id=p_incasso AND impresa_id=p_impresa FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pagamento non autorizzato' USING ERRCODE='42501'; END IF;
 IF i.cantiere_id IS NOT NULL AND i.cantiere_id<>c.id OR i.acconto_id IS NOT NULL AND i.acconto_id IS DISTINCT FROM p_acconto THEN RAISE EXCEPTION 'Attribuzione già esistente: nessuna riclassificazione automatica' USING ERRCODE='23514'; END IF;
 oldflag:=current_setting('artecna.attribuzione_successiva',true);PERFORM set_config('artecna.attribuzione_successiva','on',true);
 IF p_fattura IS NOT NULL THEN
  SELECT * INTO f FROM public.fatture_emesse WHERE id=p_fattura AND contabilita_impresa_id=p_impresa;
  IF NOT FOUND OR NOT EXISTS(SELECT FROM artecna_contabilita.quote_lorde_clienti WHERE incasso_id=i.id AND fattura_id=f.id AND revocato_at IS NULL) OR f.cantiere_id IS NOT NULL AND f.cantiere_id<>c.id THEN RAISE EXCEPTION 'Documento non coerente con il pagamento' USING ERRCODE='23514'; END IF;
  UPDATE public.fatture_emesse SET cantiere_id=c.id WHERE id=f.id AND cantiere_id IS NULL;
 END IF;
 IF EXISTS(SELECT FROM artecna_contabilita.quote_lorde_clienti q JOIN public.fatture_emesse documento ON documento.id=q.fattura_id WHERE q.incasso_id=i.id AND q.revocato_at IS NULL AND documento.cantiere_id IS DISTINCT FROM c.id) THEN
  IF p_acconto IS NOT NULL THEN RAISE EXCEPTION 'Pagamento ripartito fra documenti con gestioni diverse: attribuire le singole fatture' USING ERRCODE='23514'; END IF;
 ELSE UPDATE artecna_contabilita.incassi_lordi_clienti SET cantiere_id=c.id,acconto_id=p_acconto WHERE id=i.id;
 END IF;
 PERFORM set_config('artecna.attribuzione_successiva',coalesce(oldflag,''),true);
 risultato:=jsonb_build_object('confermato',true,'richiesta',p_richiesta,'incasso',i.id,'pagamento_creato',false,'contratto_modificato',false,'attribuzione_contrattuale_da_verificare',p_acconto IS NOT NULL);
 INSERT INTO artecna_contabilita.richieste_incassi_impresa VALUES(p_impresa,p_richiesta,u,input_sha,risultato,now());
 RETURN risultato;
END $$;

CREATE FUNCTION public.revoca_quota_impresa(p_richiesta uuid,p_impresa uuid,p_quota uuid,p_impronta text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid;q artecna_contabilita.quote_lorde_clienti;i artecna_contabilita.incassi_lordi_clienti;
BEGIN
 u:=artecna_contabilita.autorizza_impresa(p_impresa);
 PERFORM pg_advisory_xact_lock(714028,1);
 PERFORM pg_advisory_xact_lock(hashtextextended('incassi-impresa:'||p_impresa::text,0));
 SELECT z.* INTO q FROM artecna_contabilita.quote_lorde_clienti z JOIN artecna_contabilita.incassi_lordi_clienti t ON t.id=z.incasso_id WHERE z.id=p_quota AND t.impresa_id=p_impresa;
 IF NOT FOUND OR p_richiesta IS NULL THEN RAISE EXCEPTION 'Quota non autorizzata' USING ERRCODE='42501'; END IF;
 IF q.revoca_id=p_richiesta AND q.revocato_da=u THEN RETURN jsonb_build_object('revocata',true,'pagamento_preservato',true); END IF;
 IF p_impronta IS DISTINCT FROM artecna_contabilita.fotografia_incassi_impresa(p_impresa) THEN RAISE EXCEPTION 'Dati cambiati' USING ERRCODE='40001'; END IF;
 IF q.attribuzione_id IS NOT NULL THEN RETURN public.revoca_riconciliazione_unificata(p_richiesta,p_quota); END IF;
 PERFORM FROM public.fatture_emesse WHERE id=q.fattura_id FOR UPDATE;
 SELECT * INTO STRICT i FROM artecna_contabilita.incassi_lordi_clienti WHERE id=q.incasso_id FOR UPDATE;
 SELECT * INTO STRICT q FROM artecna_contabilita.quote_lorde_clienti WHERE id=p_quota FOR UPDATE;
 IF q.revocato_at IS NOT NULL THEN RAISE EXCEPTION 'Quota già revocata' USING ERRCODE='23514'; END IF;
 UPDATE artecna_contabilita.quote_lorde_clienti SET revoca_id=p_richiesta,revocato_at=clock_timestamp(),revocato_da=u WHERE id=q.id;
 RETURN jsonb_build_object('revocata',true,'pagamento_preservato',true);
END $$;



CREATE FUNCTION public.anteprima_bluenext_impresa(p_impresa uuid,p_documenti jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE flag text;r jsonb;BEGIN
 PERFORM artecna_contabilita.autorizza_impresa(p_impresa);
 flag:=current_setting('artecna.impresa_selezionata',true);PERFORM set_config('artecna.impresa_selezionata',p_impresa::text,true);
 r:=public.anteprima_bluenext_integrata(p_documenti);
 PERFORM set_config('artecna.impresa_selezionata',coalesce(flag,''),true);RETURN r;
END $$;
CREATE FUNCTION public.conferma_bluenext_impresa(p_impresa uuid,p_richiesta uuid,p_documenti jsonb,p_fonti jsonb,p_versione text,p_riconcilia boolean,p_attestazione boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE flag text;r jsonb;BEGIN
 PERFORM artecna_contabilita.autorizza_impresa(p_impresa);
 flag:=current_setting('artecna.impresa_selezionata',true);PERFORM set_config('artecna.impresa_selezionata',p_impresa::text,true);
 r:=public.conferma_bluenext_integrato(p_richiesta,p_documenti,p_fonti,p_versione,p_riconcilia,p_attestazione);
 PERFORM set_config('artecna.impresa_selezionata',coalesce(flag,''),true);RETURN r;
END $$;







-- BEGIN COMPATIBILITA GENERATA
CREATE OR REPLACE FUNCTION public.importa_fatture_bluenext(p_documenti text[],p_cantiere uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE
 contenuto text; doc xml; d record; r public.fatture_emesse%ROWTYPE; esiti jsonb:='[]';
 imponibile numeric; imposta numeric; identita text; impronta text; stato text;
 clienti text[]; cliente text; corrispondenze integer; id_salvato uuid;
 passaggio integer; impronte jsonb:='{}'; conflitti text[]:=ARRAY[]::text[];
BEGIN
 IF artecna_clienti_sicurezza.puo_scrivere_sorgente(p_cantiere) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Importazione non autorizzata' USING ERRCODE='42501';
 END IF;
 IF current_setting('transaction_isolation')<>'read committed' OR coalesce(cardinality(p_documenti),0) NOT BETWEEN 1 AND 50 THEN
  RAISE EXCEPTION 'Batch non valido: da 1 a 50 documenti' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(714028,1);
 IF artecna_clienti_sicurezza.puo_scrivere_sorgente(p_cantiere) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Importazione non autorizzata' USING ERRCODE='42501';
 END IF;
 FOR passaggio IN 1..2 LOOP
 FOREACH contenuto IN ARRAY p_documenti LOOP
  stato:='Errore'; id_salvato:=NULL;
  BEGIN
   IF contenuto IS NULL OR octet_length(contenuto)>2000000 OR contenuto ~* '<!DOCTYPE|<!ENTITY' THEN
    RAISE EXCEPTION 'XML non ammesso' USING ERRCODE='22023';
   END IF;
   doc:=xmlparse(document contenuto);
   IF cardinality(xpath('/*/*[local-name()="FatturaElettronicaBody"]',doc))<>1 THEN
    RAISE EXCEPTION 'Un solo documento per XML' USING ERRCODE='22023';
   END IF;
   SELECT * INTO STRICT d FROM XMLTABLE('/*' PASSING doc COLUMNS
    numero text PATH '*[local-name()="FatturaElettronicaBody"]/*[local-name()="DatiGenerali"]/*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Numero"]',
    giorno date PATH '*[local-name()="FatturaElettronicaBody"]/*[local-name()="DatiGenerali"]/*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Data"]',
    tipo text PATH '*[local-name()="FatturaElettronicaBody"]/*[local-name()="DatiGenerali"]/*[local-name()="DatiGeneraliDocumento"]/*[local-name()="TipoDocumento"]',
    totale numeric PATH '*[local-name()="FatturaElettronicaBody"]/*[local-name()="DatiGenerali"]/*[local-name()="DatiGeneraliDocumento"]/*[local-name()="ImportoTotaleDocumento"]',
    paese text PATH '*[local-name()="FatturaElettronicaHeader"]/*[local-name()="CedentePrestatore"]/*[local-name()="DatiAnagrafici"]/*[local-name()="IdFiscaleIVA"]/*[local-name()="IdPaese"]',
    cedente text PATH '*[local-name()="FatturaElettronicaHeader"]/*[local-name()="CedentePrestatore"]/*[local-name()="DatiAnagrafici"]/*[local-name()="IdFiscaleIVA"]/*[local-name()="IdCodice"]',
    cliente xml PATH '*[local-name()="FatturaElettronicaHeader"]/*[local-name()="CessionarioCommittente"]/*[local-name()="DatiAnagrafici"]'
   );
   SELECT ARRAY[idiva,cf,coalesce(nullif(btrim(denominazione),''),nullif(btrim(concat_ws(' ',nome,cognome)),''))]
    INTO STRICT clienti FROM XMLTABLE('/*' PASSING d.cliente COLUMNS
    idiva text PATH 'concat(*[local-name()="IdFiscaleIVA"]/*[local-name()="IdPaese"],*[local-name()="IdFiscaleIVA"]/*[local-name()="IdCodice"])',
    cf text PATH '*[local-name()="CodiceFiscale"]',
    denominazione text PATH '*[local-name()="Anagrafica"]/*[local-name()="Denominazione"]',
    nome text PATH '*[local-name()="Anagrafica"]/*[local-name()="Nome"]',
    cognome text PATH '*[local-name()="Anagrafica"]/*[local-name()="Cognome"]');
   cliente:=clienti[3];
   SELECT sum(x.netto),sum(x.iva) INTO imponibile,imposta
   FROM XMLTABLE('/*/*[local-name()="FatturaElettronicaBody"]/*[local-name()="DatiBeniServizi"]/*[local-name()="DatiRiepilogo"]' PASSING doc COLUMNS
    netto numeric PATH '*[local-name()="ImponibileImporto"]' NOT NULL,
    iva numeric PATH '*[local-name()="Imposta"]' NOT NULL) x;
   IF coalesce(d.paese,'') !~ '^[A-Z]{2}$' OR coalesce(d.cedente,'') !~ '^[A-Za-z0-9]{2,28}$'
      OR nullif(btrim(d.numero),'') IS NULL OR d.giorno IS NULL OR NOT isfinite(d.giorno)
      OR d.tipo IS NULL OR d.tipo NOT IN ('TD01','TD02','TD04')
      OR coalesce(nullif(btrim(clienti[1]),''),nullif(btrim(clienti[2]),'')) IS NULL OR cliente IS NULL THEN
    stato:='Ambigua';
   ELSIF imponibile IS NULL OR imposta IS NULL OR d.totale IS NULL
       OR d.totale<>round(d.totale,2) OR imponibile<>round(imponibile,2) OR imposta<>round(imposta,2)
       OR greatest(abs(d.totale),abs(imponibile),abs(imposta))>999999999999.99 THEN
    stato:='Errore';
   ELSE
    identita:=encode(sha256(convert_to(jsonb_build_array(upper(d.paese||d.cedente),extract(year FROM d.giorno),upper(btrim(d.numero)))::text,'UTF8')),'hex');
    impronta:=encode(sha256(convert_to(contenuto,'UTF8')),'hex');
    IF passaggio=1 THEN
     IF impronte ? identita AND impronte->>identita<>impronta THEN
      conflitti:=array_append(conflitti,identita);
     END IF;
     impronte:=impronte||jsonb_build_object(identita,impronta);
     CONTINUE;
    END IF;
    IF identita=ANY(conflitti) THEN
     esiti:=esiti||jsonb_build_array(jsonb_build_object('stato','Ambigua','id',NULL));
     CONTINUE;
    END IF;
    SELECT * INTO r FROM public.fatture_emesse WHERE contabilita_impresa_id=artecna_contabilita.impresa_corrente() AND  bluenext_identita=identita;
    IF FOUND THEN
     stato:=CASE WHEN r.bluenext_impronta=impronta AND r.bluenext_tipo=d.tipo AND r.data_fattura=d.giorno
           AND r.totale=d.totale AND r.imponibile=imponibile AND r.iva=imposta
           AND r.cliente=cliente AND upper(btrim(r.numero_fattura))=upper(btrim(d.numero))
           AND (p_cantiere IS NULL OR r.cantiere_id=p_cantiere)
           AND artecna_clienti_sicurezza.puo_scrivere_sorgente(r.cantiere_id)
        THEN 'Già presente' ELSE 'Ambigua' END;
    ELSE
     SELECT count(*) INTO corrispondenze FROM public.fatture_emesse WHERE contabilita_impresa_id=artecna_contabilita.impresa_corrente() AND  ((upper(btrim(numero_fattura))=upper(btrim(d.numero)) AND (extract(year FROM data_fattura)=extract(year FROM d.giorno) OR data_fattura IS NULL)) OR (coalesce(btrim(numero_fattura),'')='' AND data_fattura=d.giorno AND totale=d.totale AND upper(regexp_replace(btrim(public.fatture_emesse.cliente),'[[:space:]]+',' ','g'))=upper(regexp_replace(btrim(clienti[3]),'[[:space:]]+',' ','g'))));
     IF corrispondenze>0 THEN
      stato:='Ambigua';
     ELSE
      INSERT INTO public.fatture_emesse(numero_fattura,data_fattura,cliente,imponibile,iva,totale,cantiere_id,
          importo_incassato,stato,bluenext_identita,bluenext_impronta,bluenext_tipo)
      VALUES (btrim(d.numero),d.giorno,cliente,imponibile,imposta,d.totale,p_cantiere,
          0,'emessa',identita,impronta,d.tipo) RETURNING id INTO id_salvato;
      stato:='Nuova';
     END IF;
    END IF;
   END IF;
  EXCEPTION WHEN no_data_found OR too_many_rows THEN
   stato:='Ambigua';
  WHEN data_exception THEN
   stato:='Errore';
  END;
  IF passaggio=2 THEN esiti:=esiti||jsonb_build_array(jsonb_build_object('stato',stato,'id',id_salvato)); END IF;
 END LOOP;
 END LOOP;
 RETURN esiti;
END $$;

CREATE OR REPLACE FUNCTION public.confronta_fattura_bluenext(p_fattura uuid,p_xml text,p_impronte text[])
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE
 f public.fatture_emesse; x jsonb; storico jsonb; versione text; esito text;
 tipo_sdi text; appartenenze integer; storico_raw jsonb;
BEGIN
 SELECT * INTO f FROM public.fatture_emesse WHERE contabilita_impresa_id=artecna_contabilita.impresa_corrente() AND  id=p_fattura;
 IF NOT FOUND OR artecna_clienti_sicurezza.puo_scrivere_sorgente(f.cantiere_id) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Fattura non accessibile' USING ERRCODE='42501';
 END IF;
 x:=artecna_contabilita.leggi_identita_xml_bluenext(p_xml);
 IF x IS NULL THEN RETURN jsonb_build_object('esito','Metadati insufficienti'); END IF;
 SELECT s.tipo INTO tipo_sdi FROM artecna_contabilita.sdi_corrente s
 WHERE s.fattura_id=f.id AND s.fonte=artecna_contabilita.fonte_fattura(f);
 storico_raw:=to_jsonb(f);
 storico:=jsonb_build_object('numero',f.numero_fattura,'data',f.data_fattura,'cliente',f.cliente,
  'imponibile',f.imponibile,'iva',f.iva,'totale',f.totale,'tipo',coalesce(tipo_sdi,
    CASE WHEN storico_raw->>'tipo_documento' IN ('TD01','TD02','TD04') THEN storico_raw->>'tipo_documento' END),
  'cedente',NULL,'partita_iva',nullif(upper(btrim(storico_raw->>'partita_iva')),''),
  'codice_fiscale',nullif(upper(btrim(storico_raw->>'codice_fiscale')),''));
 versione:=encode(sha256(convert_to(jsonb_build_array(f.id,f.cantiere_id,storico,x->>'impronta')::text,'UTF8')),'hex');
 SELECT count(*) INTO appartenenze FROM public.fatture_emesse WHERE contabilita_impresa_id=artecna_contabilita.impresa_corrente() AND  upper(btrim(numero_fattura))=upper(x->>'numero')
   AND extract(year FROM data_fattura)=extract(year FROM (x->>'data')::date);
 esito:=CASE
  WHEN coalesce(cardinality(p_impronte),0)<>1 OR p_impronte[1] IS DISTINCT FROM x->>'impronta' THEN 'XML discordanti'
  WHEN EXISTS(SELECT FROM public.fatture_emesse WHERE contabilita_impresa_id=artecna_contabilita.impresa_corrente() AND  bluenext_identita=x->>'identita' AND id<>p_fattura)
    OR (f.bluenext_identita IS NOT NULL AND (f.bluenext_identita,f.bluenext_impronta) IS DISTINCT FROM (x->>'identita',x->>'impronta')) THEN 'XML discordanti'
  WHEN appartenenze>1 THEN 'Candidata storica non univoca'
  WHEN nullif(btrim(f.numero_fattura),'') IS NULL OR f.data_fattura IS NULL
    OR nullif(btrim(f.cliente),'') IS NULL OR num_nonnulls(f.imponibile,f.iva,f.totale)<>3 THEN 'Metadati insufficienti'
  WHEN upper(btrim(f.numero_fattura))<>upper(x->>'numero') OR f.data_fattura<>(x->>'data')::date
    OR upper(regexp_replace(btrim(f.cliente),'[[:space:]]+',' ','g'))<>upper(regexp_replace(x->>'cliente','[[:space:]]+',' ','g'))
    OR (f.imponibile,f.iva,f.totale) IS DISTINCT FROM ((x->>'imponibile')::numeric,(x->>'iva')::numeric,(x->>'totale')::numeric)
    OR (storico->>'tipo' IS NOT NULL AND storico->>'tipo'<>x->>'tipo')
    OR (f.bluenext_tipo IS NOT NULL AND f.bluenext_tipo<>x->>'tipo')
    OR (tipo_sdi IS NOT NULL AND tipo_sdi<>x->>'tipo')
    OR (storico_raw->>'tipo_documento' IN ('TD01','TD02','TD04') AND storico_raw->>'tipo_documento'<>x->>'tipo')
    OR (storico->>'partita_iva' IS NOT NULL AND storico->>'partita_iva' IS DISTINCT FROM x->>'partita_iva')
    OR (storico->>'codice_fiscale' IS NOT NULL AND storico->>'codice_fiscale' IS DISTINCT FROM x->>'codice_fiscale')
    THEN 'Differenze effettive'
  WHEN f.bluenext_impronta IS NOT NULL THEN 'Gia associata'
  WHEN storico->>'tipo' IS NULL THEN 'Conferma assistita'
  ELSE 'Verificabile'
 END;
 RETURN jsonb_build_object('esito',esito,'storico',storico,'xml',x,'versione',versione);
END $$;

CREATE OR REPLACE FUNCTION public.associa_fattura_bluenext(p_fattura uuid,p_xml text,p_impronte text[],p_versione text,
 p_conferma_tipo_xml boolean DEFAULT false)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE confronto jsonb; x jsonb; esito text;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' THEN
  RAISE EXCEPTION 'Usare READ COMMITTED' USING ERRCODE='22023';
 END IF;
 -- Stesso lock dell'import canonico. NOWAIT evita l'inversione con gli UPDATE legacy.
 PERFORM pg_advisory_xact_lock(714028,1);
 LOCK TABLE public.fatture_emesse IN SHARE ROW EXCLUSIVE MODE NOWAIT;
 confronto:=public.confronta_fattura_bluenext(p_fattura,p_xml,p_impronte);
 esito:=confronto->>'esito';
 IF esito='Gia associata' THEN RETURN esito; END IF;
 IF esito NOT IN ('Verificabile','Conferma assistita') THEN RETURN esito; END IF;
 IF p_versione IS DISTINCT FROM confronto->>'versione' THEN RETURN 'Candidata modificata'; END IF;
 IF esito='Conferma assistita' AND p_conferma_tipo_xml IS DISTINCT FROM true THEN
  RETURN 'Conferma esplicita del tipo XML necessaria';
 END IF;
 x:=confronto->'xml';
 UPDATE public.fatture_emesse SET
  bluenext_identita=x->>'identita', bluenext_impronta=x->>'impronta', bluenext_tipo=x->>'tipo',
  bluenext_associazione=jsonb_build_object('origine','bluenext_storico','autore',auth.uid(),
   'associata_at',clock_timestamp(),'versione_confronto',p_versione,
   'tipo_storico',confronto->'storico'->'tipo','tipo_xml',x->>'tipo','fonte_tipo','xml_bluenext',
   'conferma_tipo_legacy',esito='Conferma assistita')
 WHERE id=p_fattura;
 RETURN 'Associata';
END $$;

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
  SELECT count(*) INTO cnt FROM public.fatture_emesse WHERE contabilita_impresa_id=artecna_contabilita.impresa_corrente() AND  upper(btrim(numero_fattura))=upper(x->>'numero') AND extract(year FROM data_fattura)=extract(year FROM (x->>'data')::date);
  IF EXISTS(SELECT FROM public.fatture_emesse incompleta WHERE incompleta.contabilita_impresa_id=artecna_contabilita.impresa_corrente() AND ((incompleta.data_fattura IS NULL AND upper(btrim(incompleta.numero_fattura))=upper(x->>'numero')) OR (coalesce(btrim(incompleta.numero_fattura),'')='' AND incompleta.data_fattura=(x->>'data')::date AND incompleta.totale=(x->>'totale')::numeric AND upper(regexp_replace(btrim(incompleta.cliente),'[[:space:]]+',' ','g'))=upper(regexp_replace(x->>'cliente','[[:space:]]+',' ','g'))))) THEN errori:=errori||'"Possibile fattura storica incompleta: verificare numero e data nel Registro prima di importare"'::jsonb; END IF;
  IF cnt=1 THEN
   SELECT * INTO f FROM public.fatture_emesse WHERE contabilita_impresa_id=artecna_contabilita.impresa_corrente() AND  upper(btrim(numero_fattura))=upper(x->>'numero') AND extract(year FROM data_fattura)=extract(year FROM (x->>'data')::date);
   PERFORM artecna_contabilita.autorizza(f.id);c:=f.cantiere_id;
   IF (public.confronta_fattura_bluenext(f.id,e->>'xml',ARRAY[e->>'xml_sha'])->>'esito') NOT IN('Gia associata','Verificabile','Conferma assistita')
   THEN errori:=errori||'"Fattura storica discordante: nessun importo riscritto"'::jsonb; END IF;
   IF coalesce(artecna_contabilita.xml_originale_bluenext(f.id),to_jsonb(f)->>'xml_testo','')<>'' AND coalesce(artecna_contabilita.xml_originale_bluenext(f.id),to_jsonb(f)->>'xml_testo') IS DISTINCT FROM e->>'xml' THEN errori:=errori||'"XML persistito differente"'::jsonb; END IF;
  ELSIF cnt>1 THEN errori:=errori||'"Fattura non univoca"'::jsonb;
  ELSE c:=nullif(e->>'cantiere','')::uuid;
  END IF;
  IF c IS NOT NULL AND (artecna_clienti_sicurezza.puo_scrivere_sorgente(c) IS DISTINCT FROM true OR NOT EXISTS(SELECT FROM public.cantieri sito WHERE sito.id=c AND sito.contabilita_impresa_id=artecna_contabilita.impresa_corrente())) THEN RAISE EXCEPTION 'Cantiere non autorizzato' USING ERRCODE='42501'; END IF;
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

CREATE OR REPLACE FUNCTION public.conferma_bluenext_integrato(p_richiesta uuid,p_documenti jsonb,p_fonti jsonb,p_versione text,p_riconcilia boolean,p_attestazione boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid; preview jsonb; r jsonb; e jsonb; src jsonb; raw bytea; src_sha text; invoice_id uuid; x jsonb; confronto jsonb; esito jsonb:='[]';
 lotto artecna_contabilita.bluenext_lotti; input_sha text; source_keys text[]:='{}'; originale text; doc jsonb; alloc jsonb; action uuid; cnt integer; receipt xml; sid text; trasmessa timestamptz; esito_at timestamptz; sdi text; ref text; revisione bigint; nome text; op jsonb; risultato_manual jsonb:='[]';
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' OR p_richiesta IS NULL OR p_attestazione IS DISTINCT FROM true
 OR jsonb_typeof(p_fonti) IS DISTINCT FROM 'array' OR jsonb_array_length(p_fonti) NOT BETWEEN 1 AND 60 OR octet_length(p_fonti::text)>60000000
 THEN RAISE EXCEPTION 'Conferma o lotto non valido' USING ERRCODE='22023'; END IF;
 PERFORM set_config('lock_timeout','5s',true);
 PERFORM pg_advisory_xact_lock(714028,1);
 PERFORM pg_advisory_xact_lock(hashtextextended('incassi-impresa:'||artecna_contabilita.impresa_corrente()::text,0));
 u:=artecna_guardie.utente_jwt_corrente();IF u IS NULL THEN RAISE EXCEPTION 'Non autorizzato' USING ERRCODE='42501'; END IF;
 input_sha:=encode(sha256(convert_to(jsonb_build_array(p_documenti,p_fonti,p_riconcilia,p_attestazione)::text,'UTF8')),'hex');
 SELECT * INTO lotto FROM artecna_contabilita.bluenext_lotti WHERE richiesta=p_richiesta;
 IF FOUND THEN
  IF lotto.autore IS DISTINCT FROM u OR lotto.input_sha IS DISTINCT FROM input_sha THEN RAISE EXCEPTION 'Richiesta discordante' USING ERRCODE='23505'; END IF;
  RETURN public.leggi_esito_bluenext_integrato(p_richiesta);
 END IF;
 -- Prevent source changes between the blocking preview and all dependent writers.
 LOCK TABLE public.fatture_emesse,public.acconti_cantiere,artecna_contabilita.incassi_lordi_clienti,artecna_contabilita.quote_lorde_clienti,artecna_contabilita.attribuzioni_clienti,artecna_contabilita.imputazioni_acconti,artecna_contabilita.fatture_sdi IN SHARE ROW EXCLUSIVE MODE NOWAIT;
 preview:=public.anteprima_bluenext_integrata(p_documenti);
 IF preview->>'versione' IS DISTINCT FROM p_versione OR EXISTS(SELECT FROM jsonb_array_elements(preview->'righe') t WHERE t->'certa' IS DISTINCT FROM 'true'::jsonb)
 THEN RAISE EXCEPTION 'Anteprima cambiata o anomalie non risolte' USING ERRCODE='40001'; END IF;
 FOR src IN SELECT value FROM jsonb_array_elements(p_fonti) LOOP
  raw:=decode(src->>'base64','base64');src_sha:=encode(sha256(raw),'hex');
  IF src_sha IS DISTINCT FROM src->>'sha256' OR src_sha=ANY(source_keys) THEN RAISE EXCEPTION 'Fonte originale discordante o ripetuta' USING ERRCODE='22023'; END IF;
  source_keys:=array_append(source_keys,src_sha);
  INSERT INTO artecna_contabilita.bluenext_fonti(autore,sha256,nome,tipo,contenuto) VALUES(u,src_sha,src->>'nome',src->>'tipo',raw) ON CONFLICT DO NOTHING;
 END LOOP;
 FOR e IN SELECT value FROM jsonb_array_elements(p_documenti) LOOP
  x:=artecna_contabilita.leggi_identita_xml_bluenext(e->>'xml');
  SELECT value INTO STRICT r FROM jsonb_array_elements(preview->'righe') t WHERE t->>'key'=x->>'identita';
  -- Exact XML bytes must be among the private originals, including extracted ZIP entries.
  IF NOT EXISTS(SELECT FROM artecna_contabilita.bluenext_fonti s WHERE s.autore=u AND s.sha256=e->>'xml_sha' AND s.tipo='xml' AND convert_from(s.contenuto,'UTF8')=e->>'xml')
  OR NOT(e->>'xml_sha'=ANY(source_keys)) THEN RAISE EXCEPTION 'Originale XML assente' USING ERRCODE='22023'; END IF;
  IF e->'report' IS NOT NULL AND e->'report'<>'null'::jsonb AND (NOT(e->'report'->>'fonte'=ANY(source_keys)) OR NOT EXISTS(SELECT FROM artecna_contabilita.bluenext_fonti s WHERE s.autore=u AND s.sha256=e->'report'->>'fonte' AND s.tipo IN('xls','xlsx')))
  THEN RAISE EXCEPTION 'Originale report assente' USING ERRCODE='22023'; END IF;
  invoice_id:=(r->>'fattura')::uuid;
  IF invoice_id IS NULL THEN
   doc:=public.importa_fatture_bluenext(ARRAY[e->>'xml'],(r->>'cantiere')::uuid);
   IF doc->0->>'stato'<>'Nuova' THEN RAISE EXCEPTION 'Importazione non confermata' USING ERRCODE='40001'; END IF;invoice_id:=(doc->0->>'id')::uuid;
  ELSE
   confronto:=public.confronta_fattura_bluenext(invoice_id,e->>'xml',ARRAY[e->>'xml_sha']);
   originale:=public.associa_fattura_bluenext(invoice_id,e->>'xml',ARRAY[e->>'xml_sha'],confronto->>'versione',true);
   IF originale NOT IN('Associata','Gia associata') THEN RAISE EXCEPTION 'Associazione non confermata' USING ERRCODE='40001'; END IF;
  END IF;
  FOR src_sha IN SELECT unnest(source_keys) LOOP
   -- A report may cover several invoices; its full original remains private to its uploader.
   IF src_sha IN(e->>'xml_sha',e->>'archivio',e->'report'->>'fonte',e->'ricevuta'->>'fonte',e->'ricevuta'->>'archivio') OR EXISTS(SELECT FROM jsonb_array_elements(coalesce(e->'reports','[]')) v WHERE v->>'fonte'=src_sha) THEN
    INSERT INTO artecna_contabilita.bluenext_evidenze VALUES(invoice_id,u,src_sha,jsonb_build_object('origine','importazione_utente','xml_sha',e->>'xml_sha','report_intermediario',CASE WHEN e->'reports' IS NOT NULL THEN (SELECT jsonb_agg(v) FROM jsonb_array_elements(e->'reports') v WHERE v->>'fonte'=src_sha) ELSE e->'report' END,'ricevuta_originale',false)) ON CONFLICT DO NOTHING;
   END IF;
  END LOOP;
  doc:=NULL;
  IF x->>'tipo' IN('TD01','TD02') THEN
   BEGIN doc:=artecna_contabilita.documento_riconciliazione(invoice_id,NULL);
   EXCEPTION WHEN raise_exception OR data_exception THEN doc:=jsonb_build_object('valida',false,'motivo','Documento da gestire con il percorso fiscale dedicato');END;
  END IF;
  IF doc->'valida'='true'::jsonb THEN
   UPDATE public.fatture_emesse f SET fonte_iva_verificata=jsonb_build_object('semantica','importo','documento_verificato',true,'riferimento','Originale XML SHA256 '||(e->>'xml_sha'),'gruppi',doc->'gruppi','fotografia',artecna_contabilita.fotografia_fonte_iva(to_jsonb(f)),'autore',u,'verificata_at',now()) WHERE f.id=invoice_id;
  END IF;
  -- Excel never manufactures an original SdI evidence or transmission timestamp.
  IF e->'ricevuta' IS NOT NULL AND e->'ricevuta'<>'null'::jsonb THEN
   ref:=e->'ricevuta'->>'xml';
   IF ref ~* '<!DOCTYPE|<!ENTITY' OR octet_length(ref)>2000000 OR NOT EXISTS(SELECT FROM artecna_contabilita.bluenext_fonti s WHERE s.autore=u AND s.sha256=e->'ricevuta'->>'fonte' AND s.contenuto=convert_to(ref,'UTF8')) THEN RAISE EXCEPTION 'Ricevuta originale non verificabile'; END IF;
   doc:=artecna_contabilita.esamina_ricevuta_bluenext(e);sdi:=doc->>'esito';sid:=doc->>'protocollo';trasmessa:=(doc->>'trasmessa_at')::timestamptz;esito_at:=(doc->>'esito_at')::timestamptz;
   doc:=public.leggi_fattura_sdi(invoice_id);revisione:=coalesce((doc->>'revisione')::bigint,0);
   IF doc->>'esito' IN('consegnata','mancata_consegna','scartata') AND (doc->>'esito',doc->>'protocollo') IS DISTINCT FROM (sdi,sid)
   THEN RAISE EXCEPTION 'Esito SdI discordante: verifica manuale della cronologia' USING ERRCODE='23514'; END IF;
   IF revisione=0 OR (doc->>'tipo',doc->>'esito',doc->>'protocollo',(doc->>'trasmessa_at')::timestamptz,(doc->>'esito_at')::timestamptz) IS DISTINCT FROM (x->>'tipo',sdi,sid,trasmessa,esito_at) THEN
    PERFORM public.registra_evidenza_sdi(invoice_id,revisione,x->>'tipo',sdi,trasmessa,esito_at,sid,'Fonte originale SHA256 '||(e->'ricevuta'->>'fonte'),NULL,'[]'::jsonb);
   END IF;
   UPDATE artecna_contabilita.bluenext_evidenze SET proiezione=proiezione||jsonb_build_object('ricevuta_originale',true,'controlli','struttura_nome_id_date','origine_attestata_utente',true,'firma_digitale_verificata',false) WHERE fattura_id=invoice_id AND autore=u AND fonte_sha=e->'ricevuta'->>'fonte';
  END IF;
  doc:=NULL;
  IF p_riconcilia AND coalesce(e->'pagamento_impresa','null'::jsonb)='null'::jsonb AND r->'proposta' IS NOT NULL AND r->'proposta'<>'null'::jsonb THEN
   doc:=artecna_contabilita.documento_riconciliazione(invoice_id,NULL);
   IF doc->'valida' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Fonte fiscale da verificare' USING ERRCODE='23514'; END IF;
   SELECT jsonb_agg(jsonb_build_object('indice',g->'indice','imponibile',g->'imponibile') ORDER BY (g->>'indice')::integer) INTO alloc FROM jsonb_array_elements(doc->'gruppi') g;
   action:=gen_random_uuid();
   doc:=public.riconcilia_acconto_fattura(action,invoice_id,(r->'proposta'->>'acconto')::uuid,(r->'proposta'->>'incasso')::uuid,NULL,alloc,doc->>'impronta','Originale XML verificato; lotto '||p_richiesta::text,true,NULL);
  END IF;
  risultato_manual:='[]';
  IF p_riconcilia THEN
   FOR op IN SELECT value->'args' FROM jsonb_array_elements(coalesce(e->'operazioni','[]')) LOOP
    doc:=artecna_contabilita.documento_riconciliazione(invoice_id,NULL);
    risultato_manual:=risultato_manual||jsonb_build_array(public.riconcilia_acconto_fattura((op->>'p_richiesta')::uuid,invoice_id,(op->>'p_acconto')::uuid,nullif(op->>'p_incasso','')::uuid,
     nullif(op->'p_nuovo','null'::jsonb),op->'p_allocazioni',doc->>'impronta',op->>'p_fonte_base',coalesce((op->>'p_conferma_fiscale')::boolean,false),NULL));
   END LOOP;
  END IF;
  FOR action IN SELECT DISTINCT acconto_id FROM artecna_contabilita.attribuzioni_clienti WHERE fattura_id=invoice_id AND scollegato_at IS NULL LOOP
   PERFORM artecna_notifiche.riconcilia_acconto_fiscale(action,now());
  END LOOP;
  IF e->'pagamento_impresa' IS NOT NULL AND e->'pagamento_impresa'<>'null'::jsonb THEN
   op:=e->'pagamento_impresa'||jsonb_build_object('fattura',invoice_id);
   IF coalesce(jsonb_array_length(e->'operazioni'),0)>0 THEN RAISE EXCEPTION 'Scegliere un solo percorso per il pagamento' USING ERRCODE='23514'; END IF;
   risultato_manual:=risultato_manual||jsonb_build_array(public.conferma_incassi_impresa((op->>'richiesta')::uuid,artecna_contabilita.impresa_corrente(),jsonb_build_array(op),artecna_contabilita.fotografia_incassi_impresa(artecna_contabilita.impresa_corrente()),true));
  END IF;
  esito:=esito||jsonb_build_array(jsonb_build_object('fattura',invoice_id,'key',r->>'key','riconciliazione',doc,'proposte_manuali',risultato_manual,'report_intermediario',e->'report','sdi',public.leggi_fattura_sdi(invoice_id)));
 END LOOP;
 -- No unreferenced private originals retained after a partially selected batch.
 DELETE FROM artecna_contabilita.bluenext_fonti s WHERE s.autore=u AND s.sha256=ANY(source_keys) AND NOT EXISTS(SELECT FROM artecna_contabilita.bluenext_evidenze z WHERE (z.autore,z.fonte_sha)=(s.autore,s.sha256));
 doc:=jsonb_build_object('confermato',true,'richiesta',p_richiesta,'righe',esito);
 INSERT INTO artecna_contabilita.bluenext_lotti VALUES(p_richiesta,u,input_sha,doc,now());RETURN doc;
END $$;

CREATE OR REPLACE FUNCTION artecna_contabilita.documento_riconciliazione(p_fattura uuid,p_verifica jsonb DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE f public.fatture_emesse; raw text; documento_xml xml; g xml; gruppi jsonb:='[]'; n numeric; v numeric; rate numeric;
 numero text; giorno text; tipo text; natura text; idx integer:=0; totale numeric:=0; canon jsonb;
BEGIN
 SELECT * INTO STRICT f FROM public.fatture_emesse WHERE id=p_fattura;
 IF artecna_contabilita.totale_fattura_finanziario(f) IS NULL OR coalesce(f.stato,'') NOT IN('emessa','parziale','incassata')
 OR EXISTS(SELECT FROM artecna_contabilita.sdi_corrente WHERE rettifica_id=f.id) THEN RAISE EXCEPTION 'STOP_DOCUMENTO_RETTIFICATO'; END IF;
 IF coalesce(btrim(f.numero_fattura),'')='' OR f.data_fattura IS NULL OR NOT isfinite(f.data_fattura) OR coalesce(btrim(f.cliente),'')='' THEN RAISE EXCEPTION 'STOP_IDENTITA_DOCUMENTO'; END IF;
 IF EXISTS(SELECT FROM public.fatture_emesse z WHERE z.id<>f.id AND z.cantiere_id=f.cantiere_id AND z.numero_fattura=f.numero_fattura AND z.data_fattura=f.data_fattura AND z.cliente=f.cliente)
 THEN RAISE EXCEPTION 'STOP_IDENTITA_DUPLICATA'; END IF;
 raw:=coalesce(nullif(to_jsonb(f)->>'xml_testo',''),artecna_contabilita.xml_originale_bluenext(f.id));
 IF coalesce(btrim(raw),'')<>'' THEN
  IF raw ~* '<!DOCTYPE|<!ENTITY' THEN RAISE EXCEPTION 'STOP_XML'; END IF;
  documento_xml:=xmlparse(document raw);
  IF cardinality(xpath('//*[local-name()="FatturaElettronicaBody"]',documento_xml))<>1
  OR cardinality(xpath('//*[local-name()="DatiGeneraliDocumento"]',documento_xml))<>1 THEN RAISE EXCEPTION 'STOP_XML'; END IF;
  numero:=(xpath('string(//*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Numero"])',documento_xml))[1]::text;
  giorno:=(xpath('string(//*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Data"])',documento_xml))[1]::text;
  tipo:=(xpath('string(//*[local-name()="DatiGeneraliDocumento"]/*[local-name()="TipoDocumento"])',documento_xml))[1]::text;
  IF numero IS DISTINCT FROM f.numero_fattura OR giorno IS DISTINCT FROM f.data_fattura::text
  OR tipo NOT IN('TD01','TD02') THEN RAISE EXCEPTION 'STOP_IDENTITA_XML'; END IF;
  IF cardinality(xpath('//*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Divisa"]',documento_xml))>1
  OR cardinality(xpath('//*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Divisa"]',documento_xml))=1
   AND (xpath('string(//*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Divisa"])',documento_xml))[1]::text<>'EUR'
  THEN RAISE EXCEPTION 'STOP_VALUTA_DOCUMENTO'; END IF;
  FOREACH g IN ARRAY xpath('//*[local-name()="DatiBeniServizi"]/*[local-name()="DatiRiepilogo"]',documento_xml) LOOP
   IF cardinality(xpath('/*/*[local-name()="ImponibileImporto"]',g))<>1
   OR cardinality(xpath('/*/*[local-name()="Imposta"]',g))<>1
   OR cardinality(xpath('/*/*[local-name()="AliquotaIVA"]',g))<>1 THEN RAISE EXCEPTION 'STOP_RIEPILOGO'; END IF;
   n:=(xpath('string(/*/*[local-name()="ImponibileImporto"])',g))[1]::text::numeric;
   v:=(xpath('string(/*/*[local-name()="Imposta"])',g))[1]::text::numeric;
   rate:=(xpath('string(/*/*[local-name()="AliquotaIVA"])',g))[1]::text::numeric;
   natura:=(xpath('string(/*/*[local-name()="Natura"])',g))[1]::text;
   IF cardinality(xpath('/*/*[local-name()="EsigibilitaIVA"]',g))>1
   OR cardinality(xpath('/*/*[local-name()="EsigibilitaIVA"]',g))=1 AND (xpath('string(/*/*[local-name()="EsigibilitaIVA"])',g))[1]::text<>'I'
   OR natura ~ '^N6' THEN RAISE EXCEPTION 'STOP_REGIME_SPECIALE_DA_VERIFICARE'; END IF;
   IF NOT(n>0 AND n<1e12 AND v>=0 AND v<1e12 AND rate>=0 AND rate<=100)
   OR n<>round(n,2) OR v<>round(v,2) OR v<>round(n*rate/100,2)
   OR (rate=0 AND coalesce(natura,'') !~ '^N[1-7](\.[0-9]+)?$')
   OR (rate>0 AND coalesce(natura,'')<>'') THEN RAISE EXCEPTION 'STOP_IMPORTI_XML'; END IF;
   gruppi:=gruppi||jsonb_build_array(jsonb_build_object('indice',idx,'imponibile',n,'iva',v,'aliquota',rate,'natura',natura));
   idx:=idx+1;totale:=totale+n+v;
  END LOOP;
 ELSE
  canon:=artecna_contabilita.risolvi_iva_persistita(to_jsonb(f),p_verifica);
  IF (canon->>'valida')::boolean IS NOT TRUE THEN RETURN canon; END IF;
  gruppi:=canon->'gruppi';totale:=(canon->>'totale')::numeric;idx:=jsonb_array_length(gruppi);
 END IF;
 IF raw IS NOT NULL AND btrim(raw)<>'' AND (f.imponibile IS DISTINCT FROM (SELECT sum((x->>'imponibile')::numeric) FROM jsonb_array_elements(gruppi) x)
 OR NOT(f.iva=(SELECT sum((x->>'iva')::numeric) FROM jsonb_array_elements(gruppi) x) OR jsonb_array_length(gruppi)=1 AND f.iva=(gruppi->0->>'aliquota')::numeric)) THEN RAISE EXCEPTION 'STOP_XML_PERSISTITI_DISCORDANTI'; END IF;
 IF idx=0 OR totale IS DISTINCT FROM f.totale THEN RAISE EXCEPTION 'STOP_QUADRATURA_DOCUMENTO'; END IF;
 RETURN jsonb_build_object('valida',true,'gruppi',gruppi,'totale',totale,'fonte',CASE WHEN raw IS NOT NULL AND btrim(raw)<>'' THEN 'XML persistito' ELSE canon->>'fonte' END,'canonico',canon,
 'impronta',encode(sha256(convert_to(jsonb_build_array(to_jsonb(f)-'created_at'-'fonte_iva_verificata'-ARRAY['contabilita_impresa_id','contabilita_cliente','contabilita_dichiarazione','contabilita_origine_fiscale'],gruppi)::text,'UTF8')),'hex'));
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('valida',false,'motivo','Fonte fiscale incompleta, discordante o non supportata: nessuna IVA presunta');
END $$;

CREATE OR REPLACE FUNCTION public.leggi_incassi_fatturazione_impresa(p_da date,p_a date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid:=artecna_guardie.utente_jwt_corrente(); risultato jsonb;
BEGIN
 PERFORM artecna_contabilita.autorizza_impresa(artecna_contabilita.impresa_corrente());
 IF p_da IS NULL OR p_a IS NULL OR NOT isfinite(p_da) OR NOT isfinite(p_a) OR p_da>p_a
 THEN RAISE EXCEPTION 'Periodo non valido' USING ERRCODE='22023'; END IF;
 IF (SELECT count(*) FROM artecna_contabilita.incassi_lordi_clienti WHERE impresa_id=artecna_contabilita.impresa_corrente() AND direzione='incasso' AND ricevuto_il BETWEEN p_da AND p_a)>10000
 THEN RAISE EXCEPTION 'Periodo troppo ampio: nessun totale parziale' USING ERRCODE='54000'; END IF;
 -- STABLE: una sola snapshot anche per i lettori fiscali annidati. Nessun LOCK/writer.
 WITH movimenti AS (
  SELECT i.*,a.nota,a.descrizione,a.importo AS netto,a.data_incasso,c.nome AS cantiere,
   (i.acconto_id IS NULL OR a.cantiere_id IS NOT DISTINCT FROM i.cantiere_id) AS identita_valida,
   CASE WHEN a.id IS NULL THEN jsonb_build_object('stato','Attribuzione gestionale facoltativa') ELSE public.leggi_acconto_fiscale(a.id) END AS fiscale,
   (SELECT CASE WHEN (x.importo_origine,x.data_origine) IS NOT DISTINCT FROM (a.importo,a.data_incasso)
    THEN x.destinazione ELSE 'da_verificare' END FROM artecna_contabilita.imputazioni_acconti x
    WHERE x.acconto_id=a.id ORDER BY x.revisione DESC LIMIT 1) AS imputazione,
   i.cantiere_id IS NOT NULL AND NOT EXISTS(SELECT FROM public.fatture_emesse f WHERE f.cantiere_id=i.cantiere_id AND f.contabilita_impresa_id=i.impresa_id)
   AND NOT EXISTS(SELECT FROM artecna_contabilita.quote_lorde_clienti q WHERE q.incasso_id=i.id)
   AND NOT EXISTS(SELECT FROM artecna_contabilita.attribuzioni_clienti x WHERE x.acconto_id=a.id)
   AS assenza_collegamenti_verificata
  FROM artecna_contabilita.incassi_lordi_clienti i
  LEFT JOIN public.acconti_cantiere a ON a.id=i.acconto_id LEFT JOIN public.cantieri c ON c.id=i.cantiere_id
  WHERE i.impresa_id=artecna_contabilita.impresa_corrente() AND i.direzione='incasso' AND i.ricevuto_il BETWEEN p_da AND p_a
 ), quote AS (
  SELECT q.*,f.numero_fattura,f.cliente,
   q.cantiere_valido AND q.documento_valido AND q.sdi_valido AND NOT q.rettificata AS valida
  FROM (
   SELECT q.*,f.contabilita_impresa_id=i.impresa_id AS cantiere_valido,
    artecna_contabilita.totale_fattura_finanziario(f) IS NOT NULL
     AND (SELECT coalesce(sum(x.importo),0) FROM artecna_contabilita.quote_lorde_clienti x
       WHERE x.fattura_id=f.id AND x.revocato_at IS NULL)<=artecna_contabilita.totale_fattura_finanziario(f) AS documento_valido,
    s.esito IN('consegnata','mancata_consegna') AND s.tipo IN('TD01','TD02')
     AND s.fonte=artecna_contabilita.fonte_fattura(f) AS sdi_valido,
    EXISTS(SELECT FROM artecna_contabilita.sdi_corrente n WHERE n.rettifica_id=f.id) AS rettificata
   FROM artecna_contabilita.quote_lorde_clienti q JOIN movimenti i ON i.id=q.incasso_id
   JOIN public.fatture_emesse f ON f.id=q.fattura_id LEFT JOIN artecna_contabilita.sdi_corrente s ON s.fattura_id=f.id
  ) q JOIN public.fatture_emesse f ON f.id=q.fattura_id
 )
 SELECT jsonb_build_object('versione',1,'completa',true,'autore',u,'da',p_da,'a',p_a,
  'fotografia',statement_timestamp(),'ambito','Incassi lordi verificati registrati: copertura documentale corrente',
  'storici_da_riconciliare',(SELECT count(*) FROM public.incassi_non_fatturati n JOIN public.cantieri s ON s.id=n.cantiere_id WHERE s.contabilita_impresa_id=artecna_contabilita.impresa_corrente()),
  'movimenti',coalesce((SELECT jsonb_agg(jsonb_build_object(
   'id',i.id,'acconto_id',i.acconto_id,'cantiere_id',i.cantiere_id,'cantiere',i.cantiere,
   'importo',i.importo::text,'data',i.ricevuto_il,'metodo',i.metodo,'fonte',i.fonte,
   'descrizione',i.descrizione,'nota',i.nota,'netto_acconto',i.netto::text,'imputazione',coalesce(i.imputazione,'da_verificare'),
   'identita_valida',i.identita_valida,'fiscale',i.fiscale,
   'assenza_collegamenti_verificata',i.assenza_collegamenti_verificata,
   'quote',coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'fattura_id',q.fattura_id,
    'numero',q.numero_fattura,'cliente',q.cliente,'importo',q.importo::text,'valida',coalesce(q.valida,false),
    'revocata',q.revocato_at IS NOT NULL) ORDER BY q.id) FROM quote q WHERE q.incasso_id=i.id),'[]'::jsonb)
  ) ORDER BY i.ricevuto_il DESC,i.id) FROM movimenti i),'[]'::jsonb)) INTO risultato;
 -- JOIN mancanti non possono trasformare movimenti in zero o ometterli silenziosamente.
 IF jsonb_array_length(risultato->'movimenti')<>(SELECT count(*) FROM artecna_contabilita.incassi_lordi_clienti WHERE impresa_id=artecna_contabilita.impresa_corrente() AND direzione='incasso' AND ricevuto_il BETWEEN p_da AND p_a)
 THEN RAISE EXCEPTION 'Identita incassi incomplete' USING ERRCODE='23514'; END IF;
 RETURN risultato;
END $$;
-- END COMPATIBILITA GENERATA

-- Le funzioni vengono rese eseguibili esclusivamente nel perimetro previsto.
 REVOKE ALL ON FUNCTION artecna_contabilita.ha_impresa(uuid),artecna_contabilita.ha_cantiere_contabile(uuid),artecna_contabilita.identita_cliente_canonica(text),artecna_contabilita.impresa_cantiere_autorizzato(uuid),artecna_contabilita.impresa_corrente(),artecna_contabilita.autorizza_impresa(uuid),public.leggi_esito_incassi_impresa(uuid,uuid),public.leggi_gestioni_incassi_impresa(uuid),
 public.contesto_metadati_contabili(uuid,uuid),artecna_contabilita.metadati_contabili_riservati(),artecna_contabilita.incasso_proprieta(),artecna_contabilita.totale_documentale(public.fatture_emesse),
 artecna_contabilita.fotografia_incassi_impresa(uuid),artecna_contabilita.bozza_senza_attestazioni(jsonb),artecna_contabilita.iva_documentale_impresa(public.fatture_emesse),artecna_contabilita.cliente_documentale_impresa(public.fatture_emesse),public.leggi_fonti_fiscali_impresa(uuid),
 public.anteprima_bluenext_impresa(uuid,jsonb),public.conferma_bluenext_impresa(uuid,uuid,jsonb,jsonb,text,boolean,boolean),
 public.leggi_imprese_contabili(),public.leggi_incassi_impresa(uuid,date,date),public.conferma_incassi_impresa(uuid,uuid,jsonb,text,boolean),
 public.salva_bozza_contabile(uuid,uuid,bigint,text,jsonb),public.leggi_bozze_contabili(uuid,uuid),public.elimina_bozza_contabile(uuid,uuid,bigint,boolean),
 public.attribuisci_gestione_incasso(uuid,uuid,uuid,uuid,uuid,uuid,text),public.revoca_quota_impresa(uuid,uuid,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.contesto_metadati_contabili(uuid,uuid),artecna_contabilita.ha_impresa(uuid),artecna_contabilita.ha_cantiere_contabile(uuid),artecna_contabilita.impresa_cantiere_autorizzato(uuid),artecna_contabilita.impresa_corrente(),artecna_contabilita.autorizza_impresa(uuid),public.leggi_esito_incassi_impresa(uuid,uuid),public.leggi_gestioni_incassi_impresa(uuid),
 public.leggi_imprese_contabili(),public.leggi_incassi_impresa(uuid,date,date),public.conferma_incassi_impresa(uuid,uuid,jsonb,text,boolean),
 public.salva_bozza_contabile(uuid,uuid,bigint,text,jsonb),public.leggi_bozze_contabili(uuid,uuid),public.elimina_bozza_contabile(uuid,uuid,bigint,boolean),
 public.attribuisci_gestione_incasso(uuid,uuid,uuid,uuid,uuid,uuid,text),public.revoca_quota_impresa(uuid,uuid,uuid,text),public.leggi_fonti_fiscali_impresa(uuid),
 public.anteprima_bluenext_impresa(uuid,jsonb),public.conferma_bluenext_impresa(uuid,uuid,jsonb,jsonb,text,boolean,boolean) TO authenticated;
-- Solo i writer legacy già censiti; nessun ruolo viene creato o modificato.
-- Il nuovo EXECUTE permette soltanto la verifica dell'impresa del JWT effettivo.
DO $$ DECLARE writer text; BEGIN
 FOREACH writer IN ARRAY ARRAY['artecna_cantieri_rpc','artecna_preventivi_rpc','artecna_varianti_rpc','artecna_sal_rpc','artecna_economia_rpc','artecna_ponte_economia_rpc','artecna_cantieri_delete_rpc'] LOOP
  IF EXISTS(SELECT FROM pg_roles WHERE rolname=writer) THEN
   EXECUTE format('GRANT EXECUTE ON FUNCTION public.contesto_metadati_contabili(uuid,uuid) TO %I',writer);
  END IF;
 END LOOP;
END $$;

-- Confronto delle sole colonne preesistenti: le aggiunte di metadati non possono nascondere mutazioni contabili.
DO $$ BEGIN
 IF EXISTS(
  SELECT FROM indipendenza_prima p FULL JOIN (
   SELECT 'fatture' relazione,id,to_jsonb(f)-ARRAY['contabilita_impresa_id','contabilita_cliente','contabilita_dichiarazione','contabilita_origine_fiscale'] dati FROM public.fatture_emesse f
   UNION ALL SELECT 'cantieri',id,to_jsonb(c)-'contabilita_impresa_id' FROM public.cantieri c
   UNION ALL SELECT 'incassi',id,to_jsonb(i)-ARRAY['impresa_id','cliente_identita','cliente_fonte','cliente_verificato','direzione'] FROM artecna_contabilita.incassi_lordi_clienti i
   UNION ALL SELECT 'quote',id,to_jsonb(q) FROM artecna_contabilita.quote_lorde_clienti q
  ) d USING(relazione,id) WHERE p.dati IS DISTINCT FROM d.dati
 ) THEN RAISE EXCEPTION 'STOP_PRESERVAZIONE_INDIPENDENZA'; END IF;
END $$;

-- BEGIN POSTCHECK PRESERVAZIONE 18
CREATE TEMP TABLE indipendenza_18_dopo ON COMMIT DROP AS SELECT 'public.cantieri' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg((to_jsonb(t)-ARRAY['contabilita_impresa_id'])::text,E'\n' ORDER BY (to_jsonb(t)-ARRAY['contabilita_impresa_id'])::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.cantieri t
UNION ALL
SELECT 'public.fatture_emesse' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg((to_jsonb(t)-ARRAY['contabilita_impresa_id','contabilita_cliente','contabilita_dichiarazione','contabilita_origine_fiscale'])::text,E'\n' ORDER BY (to_jsonb(t)-ARRAY['contabilita_impresa_id','contabilita_cliente','contabilita_dichiarazione','contabilita_origine_fiscale'])::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM public.fatture_emesse t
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
SELECT 'artecna_contabilita.incassi_lordi_clienti' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg((to_jsonb(t)-ARRAY['impresa_id','cliente_identita','cliente_fonte','cliente_verificato','direzione'])::text,E'\n' ORDER BY (to_jsonb(t)-ARRAY['impresa_id','cliente_identita','cliente_fonte','cliente_verificato','direzione'])::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_contabilita.incassi_lordi_clienti t
UNION ALL
SELECT 'artecna_notifiche.evento_notificabile' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_notifiche.evento_notificabile t
UNION ALL
SELECT 'artecna_notifiche.notifica' AS relazione,count(*)::bigint AS righe,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text COLLATE "C"),''),'UTF8')),'hex') AS sha256 FROM artecna_notifiche.notifica t;

DO $$ BEGIN
 IF EXISTS(SELECT FROM indipendenza_18_prima p FULL JOIN indipendenza_18_dopo d USING(relazione) WHERE p.righe IS DISTINCT FROM d.righe OR p.sha256 IS DISTINCT FROM d.sha256) THEN RAISE EXCEPTION 'STOP_PRESERVAZIONE_18_INDIPENDENZA'; END IF;
END $$;
-- END POSTCHECK PRESERVAZIONE 18
UPDATE artecna_distruzione.hard_delete_catalog_expected SET signature=artecna_distruzione.hard_delete_catalog();
COMMIT;
