-- Un importo fisso per le nuove chiamate, indipendente dalla tariffa oraria.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
DO $pre$
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres'
    OR (SELECT count(*) FROM pg_proc WHERE oid IN (
      to_regprocedure('artecna_guardie.impresa_spese_personali()'),
      to_regprocedure('public.leggi_tariffa_interventi()')
    ) AND pg_get_userbyid(proowner)='postgres' AND prosecdef)<>2
    OR NOT EXISTS (
      SELECT FROM pg_trigger WHERE tgrelid=to_regclass('artecna_contabilita.tariffe_interventi')
      AND tgfoid=to_regprocedure('artecna_guardie.storico_chiamata()')
      AND tgname='storico_immutabile' AND tgenabled IN ('O','A')
    ) THEN
   RAISE EXCEPTION 'Verificare il registro delle tariffe e le protezioni del titolare.';
 END IF;
END $pre$;

-- Null rimuove la quota base per il futuro. Zero è una scelta esplicita.
CREATE TABLE artecna_contabilita.diritti_interventi (
 impresa_id uuid NOT NULL, revisione integer NOT NULL CHECK(revisione>0),
 diritto numeric CHECK(diritto BETWEEN 0 AND 999999999.99 AND diritto=round(diritto,2)),
 autore uuid NOT NULL, registrato timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(impresa_id,revisione)
);
ALTER TABLE artecna_contabilita.diritti_interventi ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON artecna_contabilita.diritti_interventi FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER storico_immutabile BEFORE UPDATE OR DELETE OR TRUNCATE ON artecna_contabilita.diritti_interventi
 FOR EACH STATEMENT EXECUTE FUNCTION artecna_guardie.storico_chiamata();

-- Una risposta per le due preferenze. I client precedenti continuano a usare le RPC orarie.
CREATE FUNCTION public.leggi_basi_interventi() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid:=artecna_guardie.impresa_spese_personali();
 v artecna_contabilita.diritti_interventi;
BEGIN
 SELECT * INTO v FROM artecna_contabilita.diritti_interventi
 WHERE impresa_id=i ORDER BY revisione DESC LIMIT 1;
 RETURN public.leggi_tariffa_interventi() ||
   jsonb_build_object('diritto',v.diritto,'revisione_diritto',coalesce(v.revisione,0));
END $$;

CREATE FUNCTION public.salva_diritto_interventi(p_diritto numeric,p_revisione integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid:=artecna_guardie.impresa_spese_personali();
 attuale integer;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed'
    OR NOT pg_try_advisory_xact_lock(hashtextextended('diritto_interventi:'||i,0)) THEN
   RAISE EXCEPTION 'Ricarica il diritto di chiamata prima di salvare.' USING ERRCODE='40001';
 END IF;
 SELECT coalesce(max(revisione),0) INTO attuale
 FROM artecna_contabilita.diritti_interventi WHERE impresa_id=i;
 IF attuale IS DISTINCT FROM p_revisione THEN
   RAISE EXCEPTION 'Il diritto di chiamata è cambiato. Rileggilo prima di salvare.' USING ERRCODE='40001';
 END IF;
 INSERT INTO artecna_contabilita.diritti_interventi (impresa_id,revisione,diritto,autore)
 VALUES (i,attuale+1,p_diritto,artecna_guardie.utente_jwt_corrente());
 RETURN jsonb_build_object('diritto',p_diritto,'revisione_diritto',attuale+1);
END $$;

REVOKE ALL ON FUNCTION public.leggi_basi_interventi(),public.salva_diritto_interventi(numeric,integer)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.leggi_basi_interventi(),public.salva_diritto_interventi(numeric,integer)
 TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
