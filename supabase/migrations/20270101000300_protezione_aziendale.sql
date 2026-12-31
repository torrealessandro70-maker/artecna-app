-- Accesso diretto allo storico aziendale. Nessun aggiornamento dei dati.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='25s';
LOCK TABLE artecna_distruzione.hard_delete_catalog_expected IN SHARE MODE;
LOCK TABLE public.utenti_impresa,artecna_contabilita.imprese_contabili,
           artecna_contabilita.operatori_contabili IN SHARE MODE;

DO $pre$
DECLARE
  attesa text;
BEGIN
  IF current_user<>'postgres' OR session_user<>'postgres'
     OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated','artecna_rapportini_backend',
          'artecna_materiali_fattura_rpc','artecna_rapportini_rpc') AND (rolsuper OR rolbypassrls))
     OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('artecna_materiali_fattura_rpc','artecna_rapportini_rpc')
                  AND (rolcanlogin OR pg_has_role('anon',oid,'member') OR pg_has_role('authenticated',oid,'member')
                       OR pg_has_role('artecna_rapportini_backend',oid,'member')))
     OR NOT has_schema_privilege('authenticated','artecna_anteprime','USAGE')
     OR NOT has_function_privilege('authenticated','artecna_anteprime.impresa_autorizzata()','EXECUTE')
     OR NOT has_function_privilege('artecna_rapportini_backend','artecna_presenze.timbra(text,text,uuid,text)','EXECUTE')
     OR NOT has_function_privilege('artecna_rapportini_backend','artecna_portale_v0.rapportino(text,text,jsonb)','EXECUTE')
  THEN RAISE EXCEPTION 'Verificare il portale e i ruoli tecnici aziendali'; END IF;

  IF EXISTS (
    SELECT FROM (VALUES
      ('artecna_distruzione.hard_delete_catalog()'::regprocedure,'e653969ab1719f575d07038a3cbdd143'),
      ('artecna_anteprime.impresa_autorizzata()'::regprocedure,'8d135a038444c672b86a6463e88d32e7'),
      ('artecna_guardie.impresa_spese_personali()'::regprocedure,'323358edde9a881baec7a44310939641'),
      ('artecna_guardie.utente_puo_operare_impresa(uuid)'::regprocedure,'48593d4b6731462cbae5505199e24458')
    ) g(firma,impronta) JOIN pg_proc p ON p.oid=g.firma
    WHERE md5(replace(p.prosrc,chr(13)||chr(10),chr(10)))<>g.impronta OR NOT p.prosecdef OR p.proowner<>'postgres'::regrole
  ) THEN RAISE EXCEPTION 'Guardie o catalogo da riesaminare'; END IF;

  IF (SELECT count(*) FROM artecna_contabilita.imprese_contabili)<>1
     OR (SELECT count(*) FROM public.utenti_impresa WHERE attivo)<>1
     OR NOT EXISTS (
        SELECT FROM public.utenti_impresa u JOIN artecna_contabilita.operatori_contabili o ON o.user_id=u.user_id
        JOIN artecna_contabilita.imprese_contabili i ON i.id=o.impresa_id
        WHERE u.attivo AND u.ruolo='titolare' AND i.attiva AND o.attivo
     ) THEN RAISE EXCEPTION 'Verificare impresa e titolare dello storico aziendale'; END IF;

  -- Come per i sopralluoghi, i privilegi fanno parte della firma.
  -- Non invalidare un catalogo allineato e non certificare divergenze pregresse.
  SELECT signature INTO STRICT attesa FROM artecna_distruzione.hard_delete_catalog_expected;
  IF attesa IS NULL OR attesa IS NOT DISTINCT FROM artecna_distruzione.hard_delete_catalog() THEN
    RAISE EXCEPTION 'Riesaminare il catalogo di eliminazione cantieri';
  END IF;
  PERFORM set_config('artecna.firma_prima_rls',attesa,true);
END $pre$;

-- Controllo anche per il server AI prima di utilizzare il servizio a pagamento.
CREATE FUNCTION public.accesso_aziendale_artecna() RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$
  SELECT auth.uid() IS NOT NULL
    AND coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')='false'
    AND artecna_anteprime.impresa_autorizzata() IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.accesso_aziendale_artecna() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.accesso_aziendale_artecna() TO authenticated;

DO $protezione$
DECLARE
  storico constant text[]:=ARRAY[
    'attrezzi_cantiere','cantieri','foto_cantiere','impostazioni_app','materiali_cantiere',
    'operai','pagamenti_operai','preventivi_cantiere','rapportini','timbrature'];
  condivise constant text[]:=ARRAY[
    'fatture_fornitori','fatture_fornitori_righe','preventivo_lavorazioni','prezzi_lavorazioni','sal_lavorazioni','spese_impresa'];
  personali constant text[]:=ARRAY['agenda_attivita','note_allegati','note_sopralluogo','quaderno_allegati','quaderno_progetti'];
  altre constant text[]:=ARRAY[
    'incassi_non_fatturati','memoria_prezzi','prezziario_sicilia','variante_documenti',
    'variante_lavorazioni','variante_sorgenti','varianti_cantiere','pagamenti_fornitori','utilizzo_ai'];
  nome text;
  tab regclass;
  regola record;
  condizione text;
BEGIN
  FOREACH nome IN ARRAY storico||condivise||personali||altre LOOP
    tab:=format('public.%I',nome)::regclass;
    EXECUTE format('LOCK TABLE public.%I IN ACCESS EXCLUSIVE MODE',nome);
    IF NOT EXISTS (SELECT FROM pg_class WHERE oid=tab AND relkind='r' AND relowner='postgres'::regrole
          AND NOT relforcerowsecurity AND relrowsecurity=(nome<>ALL(storico))) THEN
      RAISE EXCEPTION 'Struttura o regole cambiate per %',nome;
    END IF;
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC,anon',nome);
    EXECUTE format('REVOKE TRUNCATE,TRIGGER,REFERENCES,MAINTAIN ON TABLE public.%I FROM authenticated',nome);

    IF nome=ANY(storico||condivise) OR nome='utilizzo_ai' THEN
      -- Sostituire soltanto le vecchie aperture incondizionate. Conservare il
      -- filtro di cancellazione riservato ai prezzi propri dell'impresa.
      FOR regola IN SELECT polname,polcmd,polroles,polpermissive,pg_get_expr(polqual,polrelid) lettura,
                    pg_get_expr(polwithcheck,polrelid) scrittura FROM pg_policy WHERE polrelid=tab LOOP
        IF nome='prezzi_lavorazioni' AND regola.polcmd='d' THEN CONTINUE; END IF;
        IF NOT regola.polpermissive OR NOT (regola.polroles <@ ARRAY[0::oid,'anon'::regrole::oid,'authenticated'::regrole::oid])
           OR coalesce(regola.lettura,'true')<>'true' OR coalesce(regola.scrittura,'true')<>'true' THEN
          RAISE EXCEPTION 'Regola diversa da quella verificata per %',nome;
        END IF;
        EXECUTE format('DROP POLICY %I ON public.%I',regola.polname,nome);
      END LOOP;
      IF nome=ANY(storico) THEN
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',nome);
      END IF;
      condizione:='(SELECT public.accesso_aziendale_artecna())';
      IF nome='cantieri' THEN
        condizione:=condizione||' AND contabilita_impresa_id=(SELECT artecna_anteprime.impresa_autorizzata())';
      END IF;
      -- Tutte le regole successive e future devono rispettare anche questo vincolo.
      EXECUTE format('CREATE POLICY impresa_autorizzata ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (%s) WITH CHECK (%s)',nome,condizione,condizione);
      IF nome='utilizzo_ai' THEN
        REVOKE SELECT,UPDATE,DELETE ON TABLE public.utilizzo_ai FROM authenticated;
        CREATE POLICY registra_utilizzo ON public.utilizzo_ai FOR INSERT TO authenticated WITH CHECK ((SELECT public.accesso_aziendale_artecna()));
      ELSIF nome='prezzi_lavorazioni' THEN
        IF (SELECT count(*) FROM pg_policy WHERE polrelid=tab AND polcmd='d' AND polqual IS NOT NULL)<>1 THEN
          RAISE EXCEPTION 'Criterio di cancellazione dei prezzi mancante';
        END IF;
        CREATE POLICY consulta_prezzi ON public.prezzi_lavorazioni FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
        CREATE POLICY inserisci_prezzi ON public.prezzi_lavorazioni FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) IS NOT NULL);
        CREATE POLICY modifica_prezzi ON public.prezzi_lavorazioni FOR UPDATE TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
      ELSE
        EXECUTE format('CREATE POLICY sessione_app ON public.%I FOR ALL TO authenticated USING ((SELECT auth.uid()) IS NOT NULL)',nome);
      END IF;
    ELSIF nome=ANY(personali) THEN
      -- Restano applicabili i filtri user_id e le restrizioni sulle copie.
      EXECUTE format($policy$CREATE POLICY sessione_personale ON public.%I AS RESTRICTIVE FOR ALL TO authenticated
        USING ((SELECT auth.uid()) IS NOT NULL AND
          (SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')='false'))$policy$,nome);
    END IF;
  END LOOP;
END $protezione$;

-- Le procedure preesistenti usano due ruoli senza login e senza BYPASSRLS.
-- Solo i loro privilegi di tabella e colonna già concessi restano utilizzabili.
CREATE POLICY servizio_materiali ON public.cantieri TO artecna_materiali_fattura_rpc
  USING (current_user='artecna_materiali_fattura_rpc');
CREATE POLICY servizio_materiali ON public.materiali_cantiere TO artecna_materiali_fattura_rpc
  USING (current_user='artecna_materiali_fattura_rpc');
CREATE POLICY servizio_materiali ON public.fatture_fornitori TO artecna_materiali_fattura_rpc
  USING (current_user='artecna_materiali_fattura_rpc');
CREATE POLICY servizio_materiali ON public.fatture_fornitori_righe TO artecna_materiali_fattura_rpc
  USING (current_user='artecna_materiali_fattura_rpc');
CREATE POLICY servizio_rapportini ON public.operai TO artecna_rapportini_rpc
  USING (current_user='artecna_rapportini_rpc');
CREATE POLICY servizio_rapportini ON public.rapportini TO artecna_rapportini_rpc
  USING (current_user='artecna_rapportini_rpc');

REVOKE ALL ON SEQUENCE public.impostazioni_app_id_seq,public.preventivo_lavorazioni_id_seq,
  public.sal_lavorazioni_id_seq,public.variante_lavorazioni_id_seq FROM PUBLIC,anon;
REVOKE SELECT,UPDATE ON SEQUENCE public.impostazioni_app_id_seq,public.preventivo_lavorazioni_id_seq,
  public.sal_lavorazioni_id_seq,public.variante_lavorazioni_id_seq FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.valorizza_manodopera_economia(uuid,numeric,bigint),
  public.leggi_tariffe_manodopera_economia() FROM PUBLIC,anon;

DO $post$
DECLARE
  attesa text;
  ogg record;
BEGIN
  FOR ogg IN SELECT oid,relname,relkind,relrowsecurity FROM pg_class WHERE relnamespace='public'::regnamespace
             AND relkind IN ('r','p','m','v','S') LOOP
    IF ogg.relkind='S' THEN
      IF has_sequence_privilege('anon',ogg.oid,'USAGE,SELECT,UPDATE')
         OR has_sequence_privilege('authenticated',ogg.oid,'UPDATE') THEN
        RAISE EXCEPTION 'Verificare la sequenza %',ogg.relname;
      END IF;
    ELSIF (ogg.relkind IN ('r','p') AND NOT ogg.relrowsecurity)
      OR has_table_privilege('anon',ogg.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES,MAINTAIN')
      OR has_any_column_privilege('anon',ogg.oid,'SELECT,INSERT,UPDATE,REFERENCES')
      OR has_table_privilege('authenticated',ogg.oid,'TRUNCATE,TRIGGER,REFERENCES,MAINTAIN')
      OR has_any_column_privilege('authenticated',ogg.oid,'REFERENCES') THEN
      RAISE EXCEPTION 'Privilegi residui per %',ogg.relname;
    END IF;
  END LOOP;
  IF has_function_privilege('anon','public.accesso_aziendale_artecna()','EXECUTE')
    OR has_function_privilege('anon','public.valorizza_manodopera_economia(uuid,numeric,bigint)','EXECUTE')
    OR has_function_privilege('anon','public.leggi_tariffe_manodopera_economia()','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.accesso_aziendale_artecna()','EXECUTE')
    OR EXISTS (SELECT FROM public.cantieri WHERE contabilita_impresa_id IS DISTINCT FROM
        (SELECT id FROM artecna_contabilita.imprese_contabili WHERE attiva)) THEN
    RAISE EXCEPTION 'Controllo finale delle autorizzazioni non riuscito';
  END IF;
  SELECT signature INTO STRICT attesa FROM artecna_distruzione.hard_delete_catalog_expected;
  IF attesa IS DISTINCT FROM current_setting('artecna.firma_prima_rls')
     OR attesa IS NOT DISTINCT FROM artecna_distruzione.hard_delete_catalog() THEN
    RAISE EXCEPTION 'Stato inatteso del catalogo di eliminazione cantieri';
  END IF;
END $post$;
NOTIFY pgrst,'reload schema';
COMMIT;
