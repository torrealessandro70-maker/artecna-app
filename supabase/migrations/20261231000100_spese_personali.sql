-- Classificazioni separate dalle fatture originali e dai movimenti contabili.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='120s';
LOCK TABLE artecna_distruzione.hard_delete_catalog_expected IN SHARE MODE;
DO $pre$
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres'
    OR to_regprocedure('artecna_contabilita.autorizza_impresa(uuid)') IS NULL
    OR to_regprocedure('artecna_contabilita.impresa_corrente()') IS NULL
    OR to_regprocedure('artecna_guardie.materiali_fattura_totale(uuid)') IS NULL
    OR to_regprocedure('artecna_guardie.nc_tipo(uuid)') IS NULL
    OR to_regprocedure('artecna_guardie.nc_accesso(uuid)') IS NULL
    OR to_regclass('artecna_contabilita.archivio_quote') IS NULL THEN
   RAISE EXCEPTION 'Prerequisiti delle spese personali mancanti';
 END IF;
 IF (SELECT array_agg(signature) FROM artecna_distruzione.hard_delete_catalog_expected)
       IS DISTINCT FROM ARRAY[artecna_distruzione.hard_delete_catalog()] THEN
   RAISE WARNING 'Divergenza preesistente del catalogo di eliminazione cantieri. Firma attesa lasciata invariata.';
 END IF;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='artecna_distruzione.hard_delete_catalog()'::regprocedure)
       IS DISTINCT FROM 'e653969ab1719f575d07038a3cbdd143' THEN
   RAISE EXCEPTION 'Catalogo di eliminazione cantieri divergente';
 END IF;
END $pre$;

-- Nessuna FK verso le sorgenti. L'audit conserva la fotografia anche dopo una rimozione.
CREATE TABLE artecna_contabilita.spese_personali_righe (
 impresa_id uuid NOT NULL, fattura_id uuid NOT NULL, riga_id uuid NOT NULL,
 revisione integer NOT NULL CHECK (revisione>0),
 autore uuid NOT NULL, canale text NOT NULL CHECK(canale IN ('app','amministrazione')),
 data timestamptz NOT NULL DEFAULT clock_timestamp(),
 totale numeric NOT NULL CHECK(totale>0 AND totale<'Infinity'::numeric),
 descrizione text NOT NULL,
 tipo text NOT NULL,
 riferimento text NOT NULL CHECK(char_length(riferimento) BETWEEN 1 AND 100 AND riferimento ~ '[^[:space:]]'),
 motivo text NOT NULL CHECK(char_length(motivo) BETWEEN 1 AND 250 AND motivo ~ '[^[:space:]]'),
 quota numeric CHECK(quota=round(quota,2)),
 iva numeric CHECK(iva=round(iva,2)),
 costo numeric CHECK(costo=round(costo,2)),
 uscita numeric CHECK(uscita BETWEEN 0 AND 999999999.99 AND uscita=round(uscita,2)),
 PRIMARY KEY (impresa_id,riga_id,revisione),
 CONSTRAINT spesa_personale_valida CHECK ((
   (tipo='personale' AND quota=0 AND iva=0 AND costo=0)
   OR (tipo='da_verificare' AND quota=0 AND iva IS NULL AND costo IS NULL)
   OR (tipo='promiscuo' AND quota>0 AND quota<100 AND iva BETWEEN 0 AND 100 AND costo BETWEEN 0 AND 100)
   OR (tipo='ripristina' AND quota IS NULL AND iva IS NULL AND costo IS NULL AND uscita IS NULL)
 ) IS TRUE)
);
CREATE INDEX spese_personali_fattura ON artecna_contabilita.spese_personali_righe(impresa_id,fattura_id,riga_id,revisione DESC);
CREATE INDEX spese_personali_riga ON artecna_contabilita.spese_personali_righe(riga_id,revisione DESC);
ALTER TABLE artecna_contabilita.spese_personali_righe ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON artecna_contabilita.spese_personali_righe FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION artecna_guardie.spese_personali_immutabili() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 RAISE EXCEPTION 'Lo storico delle spese personali è immutabile' USING ERRCODE='23514';
END $$;
CREATE TRIGGER storico_immutabile BEFORE UPDATE OR DELETE OR TRUNCATE ON artecna_contabilita.spese_personali_righe
 FOR EACH STATEMENT EXECUTE FUNCTION artecna_guardie.spese_personali_immutabili();

-- Le fatture legacy non hanno impresa_id. Senza un'impresa univoca nessuna lettura o scrittura.
CREATE FUNCTION artecna_guardie.impresa_spese_personali() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u uuid:=artecna_guardie.utente_jwt_corrente(); i uuid;
BEGIN
 IF u IS NULL OR artecna_guardie.utente_puo_operare_impresa(u) IS NOT TRUE
    OR NOT EXISTS (SELECT FROM public.utenti_impresa WHERE user_id=u AND ruolo='titolare' AND attivo)
    OR (SELECT count(*) FROM artecna_contabilita.imprese_contabili)<>1 THEN
   RAISE EXCEPTION 'Operazione riservata al titolare di una sola impresa autorizzata' USING ERRCODE='42501';
 END IF;
 i:=artecna_contabilita.impresa_corrente();
 IF i IS NULL OR artecna_contabilita.autorizza_impresa(i) IS DISTINCT FROM u THEN
   RAISE EXCEPTION 'Impresa non autorizzata' USING ERRCODE='42501';
 END IF;
 RETURN i;
END $$;

CREATE FUNCTION public.leggi_spese_personali(p_fattura uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid:=artecna_guardie.impresa_spese_personali();
BEGIN
 RETURN (
   WITH ultime AS (
     SELECT DISTINCT ON (s.riga_id) s.*
     FROM artecna_contabilita.spese_personali_righe s
     WHERE s.impresa_id=i AND (p_fattura IS NULL OR s.fattura_id=p_fattura)
     ORDER BY s.riga_id,s.revisione DESC
   )
   SELECT coalesce(jsonb_agg(
     (to_jsonb(u)-'impresa_id'-'autore'-'canale') ||
     CASE WHEN p_fattura IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('storico',(
       SELECT jsonb_agg(to_jsonb(h)-'impresa_id'-'autore'-'canale' ORDER BY h.revisione DESC)
       FROM artecna_contabilita.spese_personali_righe h
       WHERE h.impresa_id=i AND h.fattura_id=p_fattura AND h.riga_id=u.riga_id
     )) END ORDER BY u.data DESC,u.riga_id),'[]'::jsonb) FROM ultime u
 );
END $$;

CREATE FUNCTION public.quote_spese_personali() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid;
BEGIN
 -- Stessa autorizzazione di leggi_costi_fornitori_rettificati per i soli coefficienti.
 PERFORM artecna_guardie.nc_accesso(NULL);
 IF (SELECT count(*) FROM artecna_contabilita.imprese_contabili)<>1 THEN
   RAISE EXCEPTION 'Impresa non univoca' USING ERRCODE='42501';
 END IF;
 SELECT id INTO i FROM artecna_contabilita.imprese_contabili WHERE attiva;
 IF i IS NULL THEN RAISE EXCEPTION 'Impresa non attiva' USING ERRCODE='42501'; END IF;
 RETURN (
   SELECT coalesce(jsonb_agg(jsonb_build_object('riga_id',riga_id,'quota',quota,'tipo',tipo)
                            ORDER BY riga_id),'[]'::jsonb)
   FROM (
     SELECT DISTINCT ON (s.riga_id) s.riga_id,s.quota,s.tipo
     FROM artecna_contabilita.spese_personali_righe s
     WHERE s.impresa_id=i ORDER BY s.riga_id,s.revisione DESC
   ) ultime WHERE tipo<>'ripristina'
 );
END $$;

-- Unico writer privato, senza privilegi aggiuntivi. L'amministratore può registrare per
-- conto del titolare autorizzato senza impostare una sessione JWT fittizia.
CREATE FUNCTION artecna_contabilita.registra_spesa_personale(
 p_impresa uuid,p_attore uuid,
 p_fattura uuid,p_riga uuid,p_revisione integer,p_tipo text,p_riferimento text,
 p_quota numeric,p_iva numeric,p_costo numeric,p_uscita numeric,p_motivo text,
 p_assegnata numeric,p_totale numeric,p_categoria text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$
DECLARE
 i uuid:=p_impresa;
 u uuid:=artecna_guardie.utente_jwt_corrente();
 f public.fatture_fornitori%ROWTYPE; r public.fatture_fornitori_righe%ROWTYPE;
 precedente artecna_contabilita.spese_personali_righe%ROWTYPE;
 salvata artecna_contabilita.spese_personali_righe%ROWTYPE;
BEGIN
 IF current_user<>'postgres' OR (u IS NULL AND session_user<>'postgres')
    OR (u IS NOT NULL AND u IS DISTINCT FROM p_attore)
    OR (SELECT count(*) FROM artecna_contabilita.imprese_contabili)<>1
    OR artecna_guardie.utente_puo_operare_impresa(p_attore) IS NOT TRUE
    OR NOT EXISTS (
      SELECT FROM artecna_contabilita.operatori_contabili o
      JOIN artecna_contabilita.imprese_contabili a ON a.id=o.impresa_id
      JOIN public.utenti_impresa t ON t.user_id=o.user_id
      WHERE o.impresa_id=i AND o.user_id=p_attore AND t.ruolo='titolare' AND t.attivo AND o.attivo AND a.attiva
    ) THEN
   RAISE EXCEPTION 'Impresa o titolare non autorizzato' USING ERRCODE='42501';
 END IF;
 IF current_setting('transaction_isolation')<>'read committed' THEN
   RAISE EXCEPTION 'Rileggere la fattura in una nuova transazione' USING ERRCODE='40001';
 END IF;
 -- Stesso ordine dei writer di fattura. La testata resta leggibile da salvataggi su altre righe.
 SELECT * INTO f FROM public.fatture_fornitori WHERE id=p_fattura FOR SHARE NOWAIT;
 SELECT * INTO r FROM public.fatture_fornitori_righe WHERE id=p_riga AND fattura_id=p_fattura FOR UPDATE NOWAIT;
 IF f.id IS NULL OR r.id IS NULL THEN
   RAISE EXCEPTION 'Riga e fattura non corrispondenti' USING ERRCODE='22023';
 END IF;
 SELECT * INTO precedente FROM artecna_contabilita.spese_personali_righe
 WHERE impresa_id=i AND riga_id=p_riga ORDER BY revisione DESC LIMIT 1;
 IF p_revisione IS DISTINCT FROM coalesce(precedente.revisione,0)
    OR (precedente.revisione IS NOT NULL AND precedente.fattura_id<>p_fattura)
    OR (abs(p_totale-r.totale_riga)<=0.000001) IS NOT TRUE
    OR p_categoria IS DISTINCT FROM r.categoria_economica
    OR p_assegnata IS DISTINCT FROM artecna_guardie.materiali_fattura_totale(p_riga) THEN
   RAISE EXCEPTION 'Riga o classificazione cambiata. Riapri la fattura e verifica i dati.' USING ERRCODE='40001';
 END IF;
 IF p_tipo='ripristina' AND (precedente.tipo IS NULL OR precedente.tipo='ripristina') THEN
   RAISE EXCEPTION 'Nessuna classificazione da ripristinare' USING ERRCODE='22023';
 END IF;
 IF upper(btrim(f.tipo_documento))='TD04' OR upper(btrim(artecna_guardie.nc_tipo(p_fattura)))='TD04'
    OR r.categoria_economica='storno_escluso'
    OR (r.totale_riga>0 AND r.totale_riga<'Infinity'::numeric) IS NOT TRUE
    OR r.quantita<0 OR r.prezzo_unitario<0 THEN
   RAISE EXCEPTION 'Sono ammesse solo righe positive diverse da storni e note di credito' USING ERRCODE='23514';
 END IF;
 IF EXISTS (SELECT FROM public.fornitori_rettifiche WHERE origine_riga_id=p_riga OR nota_riga_id=p_riga)
    OR EXISTS (SELECT FROM artecna_addebiti.richieste WHERE fattura_riga_id=p_riga)
    OR EXISTS (SELECT FROM artecna_addebiti.righe_gruppo WHERE fattura_riga_id=p_riga)
    OR EXISTS (SELECT FROM public.economia_righe WHERE fattura_riga_id=p_riga)
    OR EXISTS (SELECT FROM artecna_contabilita.archivio_quote WHERE fattura_riga_id=p_riga) THEN
   RAISE EXCEPTION 'Riga collegata a rettifiche, addebiti, lavori in economia o quote archiviate' USING ERRCODE='23514';
 END IF;
 INSERT INTO artecna_contabilita.spese_personali_righe(
   impresa_id,fattura_id,riga_id,revisione,autore,canale,totale,descrizione,
   tipo,riferimento,quota,iva,costo,uscita,motivo)
 VALUES (i,p_fattura,p_riga,p_revisione+1,p_attore,
   CASE WHEN u IS NULL THEN 'amministrazione' ELSE 'app' END,
   r.totale_riga,coalesce(r.descrizione,''),p_tipo,btrim(p_riferimento),
   p_quota,p_iva,p_costo,p_uscita,btrim(p_motivo))
 RETURNING * INTO salvata;
 RETURN to_jsonb(salvata)-'impresa_id'-'autore'-'canale';
END $$;

CREATE FUNCTION public.salva_spesa_personale(
 p_fattura uuid,p_riga uuid,p_revisione integer,p_tipo text,p_riferimento text,
 p_quota numeric,p_iva numeric,p_costo numeric,p_uscita numeric,p_motivo text,
 p_assegnata numeric,p_totale numeric,p_categoria text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 RETURN artecna_contabilita.registra_spesa_personale(
   artecna_guardie.impresa_spese_personali(),artecna_guardie.utente_jwt_corrente(),
   p_fattura,p_riga,p_revisione,p_tipo,p_riferimento,p_quota,p_iva,p_costo,p_uscita,
   p_motivo,p_assegnata,p_totale,p_categoria);
END $$;

-- Protegge anche dai client precedenti. Si sincronizza con il writer sulla sola riga
-- interessata prima di leggere la revisione corrente, anche alla prima classificazione.
CREATE FUNCTION artecna_guardie.proteggi_spese_personali() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE ids uuid[]; rid uuid;
BEGIN
 IF TG_TABLE_NAME='fatture_fornitori_righe' THEN
   IF TG_OP='UPDATE' AND
     (OLD.id,OLD.fattura_id,OLD.numero_riga,OLD.descrizione,OLD.quantita,OLD.prezzo_unitario,OLD.totale_riga,
      OLD.cantiere,OLD.cantiere_id,OLD.categoria_economica,OLD.aliquota_iva,OLD.unita_misura)
     IS NOT DISTINCT FROM
     (NEW.id,NEW.fattura_id,NEW.numero_riga,NEW.descrizione,NEW.quantita,NEW.prezzo_unitario,NEW.totale_riga,
      NEW.cantiere,NEW.cantiere_id,NEW.categoria_economica,NEW.aliquota_iva,NEW.unita_misura) THEN
     RETURN NEW;
   END IF;
   ids:=ARRAY[OLD.id];
 ELSIF TG_TABLE_NAME='fornitori_rettifiche' THEN
   ids:=ARRAY[NEW.origine_riga_id,NEW.nota_riga_id];
 ELSE
   IF TG_OP='UPDATE' AND NEW.fattura_riga_id IS NOT DISTINCT FROM OLD.fattura_riga_id THEN
     RETURN NEW;
   END IF;
   ids:=ARRAY[NEW.fattura_riga_id];
 END IF;
 IF current_setting('transaction_isolation')<>'read committed' THEN
   RAISE EXCEPTION 'Rileggere la fattura in una nuova transazione' USING ERRCODE='40001';
 END IF;
 FOREACH rid IN ARRAY ids LOOP
   IF rid IS NULL THEN CONTINUE; END IF;
   IF TG_TABLE_NAME<>'fatture_fornitori_righe' THEN
     PERFORM 1 FROM public.fatture_fornitori_righe WHERE id=rid FOR KEY SHARE NOWAIT;
   END IF;
   IF (SELECT tipo FROM artecna_contabilita.spese_personali_righe s
       WHERE s.riga_id=rid ORDER BY s.revisione DESC LIMIT 1)<>'ripristina' THEN
     RAISE EXCEPTION 'Riga con spesa personale, promiscua o da verificare. Ripristina la riga prima di procedere.' USING ERRCODE='23514';
   END IF;
 END LOOP;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;

CREATE TRIGGER spese_personali_sorgente BEFORE DELETE OR UPDATE ON public.fatture_fornitori_righe
 FOR EACH ROW EXECUTE FUNCTION artecna_guardie.proteggi_spese_personali();
CREATE TRIGGER spese_personali_rettifiche BEFORE INSERT OR UPDATE OF origine_riga_id,nota_riga_id ON public.fornitori_rettifiche
 FOR EACH ROW EXECUTE FUNCTION artecna_guardie.proteggi_spese_personali();
CREATE TRIGGER spese_personali_materiali_cantiere BEFORE INSERT OR UPDATE OF fattura_riga_id ON public.materiali_cantiere
 FOR EACH ROW WHEN (NEW.fattura_riga_id IS NOT NULL) EXECUTE FUNCTION artecna_guardie.proteggi_spese_personali();
CREATE TRIGGER spese_personali_materiali_impresa BEFORE INSERT OR UPDATE OF fattura_riga_id ON public.materiali_impresa
 FOR EACH ROW WHEN (NEW.fattura_riga_id IS NOT NULL) EXECUTE FUNCTION artecna_guardie.proteggi_spese_personali();
CREATE TRIGGER spese_personali_economia BEFORE INSERT OR UPDATE OF fattura_riga_id ON public.economia_righe
 FOR EACH ROW WHEN (NEW.fattura_riga_id IS NOT NULL) EXECUTE FUNCTION artecna_guardie.proteggi_spese_personali();
CREATE TRIGGER spese_personali_addebito BEFORE INSERT OR UPDATE OF fattura_riga_id ON artecna_addebiti.richieste
 FOR EACH ROW EXECUTE FUNCTION artecna_guardie.proteggi_spese_personali();
CREATE TRIGGER spese_personali_gruppo BEFORE INSERT OR UPDATE OF fattura_riga_id ON artecna_addebiti.righe_gruppo
 FOR EACH ROW EXECUTE FUNCTION artecna_guardie.proteggi_spese_personali();

REVOKE ALL ON FUNCTION
 artecna_guardie.spese_personali_immutabili(),
 artecna_guardie.impresa_spese_personali(),
 artecna_guardie.proteggi_spese_personali(),
 artecna_contabilita.registra_spesa_personale(uuid,uuid,uuid,uuid,integer,text,text,numeric,numeric,numeric,numeric,text,numeric,numeric,text),
 public.leggi_spese_personali(uuid),
 public.quote_spese_personali(),
 public.salva_spesa_personale(uuid,uuid,integer,text,text,numeric,numeric,numeric,numeric,text,numeric,numeric,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION
 public.leggi_spese_personali(uuid),
 public.quote_spese_personali(),
 public.salva_spesa_personale(uuid,uuid,integer,text,text,numeric,numeric,numeric,numeric,text,numeric,numeric,text)
 TO authenticated;

-- I trigger sono inclusi nella firma dei cantieri. Una divergenza non è mai sanata automaticamente.
DO $post$
BEGIN
 IF (SELECT array_agg(signature) FROM artecna_distruzione.hard_delete_catalog_expected)
       IS DISTINCT FROM ARRAY[artecna_distruzione.hard_delete_catalog()] THEN
   RAISE WARNING 'Eliminazione definitiva dei cantieri protetta. Verificare il catalogo separatamente.';
 END IF;
END $post$;
COMMIT;
