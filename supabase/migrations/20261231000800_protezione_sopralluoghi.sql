-- Archivio storico senza impresa_id. Lo stesso controllo delle anteprime
-- richiede il titolare attivo e una sola impresa autorizzata.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
LOCK TABLE artecna_distruzione.hard_delete_catalog_expected IN SHARE MODE;
LOCK TABLE public.utenti_impresa, artecna_contabilita.imprese_contabili,
           artecna_contabilita.operatori_contabili IN SHARE MODE;
LOCK TABLE public.sopralluoghi, public.foto_sopralluogo IN ACCESS EXCLUSIVE MODE;

DO $pre$
DECLARE
  tab regclass;
  attesa text;
BEGIN
  IF current_user<>'postgres' OR session_user<>'postgres'
     OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('authenticated','anon') AND (rolbypassrls OR rolsuper))
     OR NOT has_schema_privilege('authenticated','artecna_anteprime','USAGE')
     OR NOT has_function_privilege('authenticated','artecna_anteprime.impresa_autorizzata()','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.quaderno_target_accessibile(text)','EXECUTE')
     OR has_function_privilege('anon','public.quaderno_target_accessibile(text)','EXECUTE')
     OR has_function_privilege('authenticated','artecna_notifiche.puo_ricevere_sopralluoghi(uuid)','EXECUTE')
     OR has_function_privilege('anon','artecna_notifiche.puo_ricevere_sopralluoghi(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'Verificare i permessi di app, Quaderno e notifiche';
  END IF;

  -- Fermarsi se le definizioni verificate sono cambiate nel frattempo.
  IF EXISTS (
    SELECT FROM (VALUES
      ('artecna_distruzione.hard_delete_catalog()'::regprocedure,'e653969ab1719f575d07038a3cbdd143',true),
      ('public.quaderno_target_accessibile(text)'::regprocedure,'ab7b88d73493533242f185e67a13496f',false),
      ('artecna_notifiche.puo_ricevere_sopralluoghi(uuid)'::regprocedure,'0c86d33d3e4cb45eb62acf3d1a81db8c',false),
      ('artecna_anteprime.impresa_autorizzata()'::regprocedure,'8d135a038444c672b86a6463e88d32e7',true),
      ('artecna_guardie.impresa_spese_personali()'::regprocedure,'323358edde9a881baec7a44310939641',true),
      ('artecna_guardie.utente_puo_operare_impresa(uuid)'::regprocedure,'48593d4b6731462cbae5505199e24458',true)
    ) AS previsto(funzione,impronta,definer)
    JOIN pg_proc p ON p.oid=previsto.funzione
    WHERE md5(replace(p.prosrc,chr(13)||chr(10),chr(10)))<>previsto.impronta
       OR p.prosecdef<>previsto.definer OR p.proowner<>'postgres'::regrole
  ) THEN
    RAISE EXCEPTION 'Funzioni del catalogo, delle autorizzazioni o del Quaderno cambiate';
  END IF;

  -- I permessi fanno parte della firma. Non invalidare un catalogo allineato
  -- né certificare le divergenze pregresse del blocco di eliminazione cantieri.
  SELECT signature INTO STRICT attesa FROM artecna_distruzione.hard_delete_catalog_expected;
  IF attesa IS NULL OR attesa IS NOT DISTINCT FROM artecna_distruzione.hard_delete_catalog() THEN
    RAISE EXCEPTION 'Riesaminare il catalogo di eliminazione prima di cambiare i permessi';
  END IF;
  PERFORM set_config('artecna.firma_prima_rls',attesa,true);

  IF (SELECT count(*) FROM artecna_contabilita.imprese_contabili)<>1
     OR (SELECT count(*) FROM public.utenti_impresa WHERE attivo)<>1
     OR NOT EXISTS (
        SELECT FROM public.utenti_impresa u
        JOIN artecna_contabilita.operatori_contabili o ON o.user_id=u.user_id
        JOIN artecna_contabilita.imprese_contabili i ON i.id=o.impresa_id
        WHERE u.attivo AND u.ruolo='titolare' AND i.attiva AND o.attivo
          AND artecna_guardie.utente_puo_operare_impresa(u.user_id)
     ) THEN
    RAISE EXCEPTION 'Verificare i titolari e le imprese prima di proteggere lo storico';
  END IF;

  FOREACH tab IN ARRAY ARRAY['public.sopralluoghi'::regclass,'public.foto_sopralluogo'::regclass] LOOP
    IF NOT EXISTS (SELECT FROM pg_class WHERE oid=tab AND relkind='r' AND relowner='postgres'::regrole
                   AND NOT relrowsecurity AND NOT relforcerowsecurity)
       OR EXISTS (SELECT FROM pg_policy WHERE polrelid=tab)
       OR EXISTS (SELECT FROM pg_attribute WHERE attrelid=tab AND attacl IS NOT NULL)
       OR EXISTS (SELECT FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a
                  WHERE c.oid=tab AND a.grantee NOT IN (0,'postgres'::regrole,'anon'::regrole,
                                                       'authenticated'::regrole,'service_role'::regrole)) THEN
      RAISE EXCEPTION 'Permessi da riesaminare per %',tab;
    END IF;
  END LOOP;
END $pre$;

REVOKE ALL ON TABLE public.sopralluoghi, public.foto_sopralluogo FROM PUBLIC, anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.sopralluoghi, public.foto_sopralluogo FROM authenticated;
ALTER TABLE public.sopralluoghi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.foto_sopralluogo ENABLE ROW LEVEL SECURITY;

-- FOR ALL riutilizza USING anche per WITH CHECK sulle nuove versioni delle righe.
CREATE POLICY titolare_archivio ON public.sopralluoghi FOR ALL TO authenticated
  USING ((SELECT auth.uid() IS NOT NULL
          AND coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')='false'
          AND artecna_anteprime.impresa_autorizzata() IS NOT NULL));
CREATE POLICY titolare_archivio ON public.foto_sopralluogo FOR ALL TO authenticated
  USING ((SELECT auth.uid() IS NOT NULL
          AND coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')='false'
          AND artecna_anteprime.impresa_autorizzata() IS NOT NULL));

-- I chiamanti includono anche procedure con i privilegi del proprietario.
-- Il controllo della sessione rimane esplicito, indipendente dal ruolo SQL.
CREATE OR REPLACE FUNCTION public.quaderno_target_accessibile(p_sopralluogo text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$
  SELECT (SELECT auth.uid() IS NOT NULL
          AND coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')='false'
          AND artecna_anteprime.impresa_autorizzata() IS NOT NULL)
    AND has_table_privilege('authenticated','public.sopralluoghi','SELECT')
    AND EXISTS (SELECT FROM pg_class WHERE oid='public.sopralluoghi'::regclass AND relrowsecurity)
    AND EXISTS (SELECT FROM public.sopralluoghi WHERE id::text=p_sopralluogo);
$$;

-- Gli avvisi periodici non hanno una sessione cliente. Verificare il destinatario
-- effettivo con gli stessi requisiti aziendali della consultazione.
CREATE OR REPLACE FUNCTION artecna_notifiche.puo_ricevere_sopralluoghi(p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$
  SELECT artecna_guardie.utente_puo_operare_impresa(p_user) IS TRUE
    AND (SELECT count(*) FROM artecna_contabilita.imprese_contabili)=1
    AND EXISTS (
      SELECT FROM artecna_contabilita.operatori_contabili o
      JOIN artecna_contabilita.imprese_contabili i ON i.id=o.impresa_id
      WHERE o.user_id=p_user AND i.attiva AND o.attivo
    )
    AND has_table_privilege('authenticated','public.sopralluoghi','SELECT')
    AND EXISTS (SELECT FROM pg_class WHERE oid='public.sopralluoghi'::regclass AND relrowsecurity)
    AND (SELECT array_agg(polname) FROM pg_policy WHERE polrelid='public.sopralluoghi'::regclass)
        = ARRAY['titolare_archivio'::name];
$$;

DO $post$
DECLARE
  tab regclass;
  attesa text;
BEGIN
  FOREACH tab IN ARRAY ARRAY['public.sopralluoghi'::regclass,'public.foto_sopralluogo'::regclass] LOOP
    IF has_table_privilege('anon',tab,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
       OR has_any_column_privilege('anon',tab,'SELECT,INSERT,UPDATE,REFERENCES')
       OR has_table_privilege('authenticated',tab,'TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
       OR EXISTS (SELECT FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) p
                  WHERE NOT has_table_privilege('authenticated',tab,p))
       OR NOT EXISTS (SELECT FROM pg_class c JOIN pg_policy p ON p.polrelid=c.oid
                      WHERE c.oid=tab AND c.relrowsecurity AND p.polname='titolare_archivio'
                        AND p.polroles=ARRAY['authenticated'::regrole::oid] AND p.polcmd='*') THEN
      RAISE EXCEPTION 'Verifica dei permessi non riuscita per %',tab;
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT FROM public.utenti_impresa WHERE attivo
                 AND artecna_notifiche.puo_ricevere_sopralluoghi(user_id)) THEN
    RAISE EXCEPTION 'Destinatario degli avvisi non più autorizzato';
  END IF;
  SELECT signature INTO STRICT attesa FROM artecna_distruzione.hard_delete_catalog_expected;
  IF attesa IS DISTINCT FROM current_setting('artecna.firma_prima_rls')
     OR attesa IS NOT DISTINCT FROM artecna_distruzione.hard_delete_catalog() THEN
    RAISE EXCEPTION 'Stato inatteso del catalogo di eliminazione cantieri';
  END IF;
END $post$;
NOTIFY pgrst,'reload schema';
COMMIT;
