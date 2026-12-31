-- Preferenza oraria per le nuove schede. Nessuna riscrittura degli interventi.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
DO $pre$
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres'
    OR NOT EXISTS (
      SELECT FROM pg_proc WHERE oid=to_regprocedure('artecna_guardie.impresa_spese_personali()')
      AND pg_get_userbyid(proowner)='postgres' AND prosecdef
    ) OR NOT EXISTS (
      SELECT FROM pg_trigger WHERE tgrelid=to_regclass('artecna_contabilita.interventi_chiamata')
      AND tgfoid=to_regprocedure('artecna_guardie.storico_chiamata()')
      AND tgname='storico_immutabile' AND tgenabled IN ('O','A')
    ) THEN
   RAISE EXCEPTION 'Verificare il registro interventi e le protezioni del titolare.';
 END IF;
END $pre$;

-- Una revisione con tariffa nulla rimuove la preferenza senza riusare i numeri
-- di revisione. Zero è una tariffa esplicita, distinta dalla preferenza assente.
CREATE TABLE artecna_contabilita.tariffe_interventi (
 impresa_id uuid NOT NULL, revisione integer NOT NULL CHECK(revisione>0),
 tariffa numeric CHECK(tariffa BETWEEN 0 AND 999999999.99 AND tariffa=round(tariffa,2)),
 autore uuid NOT NULL, registrato timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(impresa_id,revisione)
);
ALTER TABLE artecna_contabilita.tariffe_interventi ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON artecna_contabilita.tariffe_interventi FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER storico_immutabile BEFORE UPDATE OR DELETE OR TRUNCATE ON artecna_contabilita.tariffe_interventi
 FOR EACH STATEMENT EXECUTE FUNCTION artecna_guardie.storico_chiamata();

CREATE FUNCTION public.leggi_tariffa_interventi() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid:=artecna_guardie.impresa_spese_personali();
 v artecna_contabilita.tariffe_interventi;
BEGIN
 SELECT * INTO v FROM artecna_contabilita.tariffe_interventi
 WHERE impresa_id=i ORDER BY revisione DESC LIMIT 1;
 RETURN jsonb_build_object('tariffa',v.tariffa,'revisione',coalesce(v.revisione,0));
END $$;

CREATE FUNCTION public.salva_tariffa_interventi(p_tariffa numeric,p_revisione integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid:=artecna_guardie.impresa_spese_personali();
 attuale integer;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed'
    OR NOT pg_try_advisory_xact_lock(hashtextextended('tariffa_interventi:'||i,0)) THEN
   RAISE EXCEPTION 'Aggiorna la tariffa base prima di salvare.' USING ERRCODE='40001';
 END IF;
 SELECT coalesce(max(revisione),0) INTO attuale
 FROM artecna_contabilita.tariffe_interventi WHERE impresa_id=i;
 IF attuale IS DISTINCT FROM p_revisione THEN
   RAISE EXCEPTION 'Tariffa base cambiata. Rileggila prima di salvare.' USING ERRCODE='40001';
 END IF;
 INSERT INTO artecna_contabilita.tariffe_interventi (impresa_id,revisione,tariffa,autore)
 VALUES (i,attuale+1,p_tariffa,artecna_guardie.utente_jwt_corrente());
 RETURN jsonb_build_object('tariffa',p_tariffa,'revisione',attuale+1);
END $$;

REVOKE ALL ON FUNCTION public.leggi_tariffa_interventi(),public.salva_tariffa_interventi(numeric,integer)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.leggi_tariffa_interventi(),public.salva_tariffa_interventi(numeric,integer)
 TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
