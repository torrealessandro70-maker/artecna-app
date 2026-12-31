-- Un solo snapshot di lettura per gli elenchi iniziali. Nessuna tabella di
-- appoggio: le impronte del client evitano di trasferire righe già presenti.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';

CREATE FUNCTION public.sincronizza_avvio_artecna(p_firme jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path=pg_catalog,pg_temp SET row_security=on AS $$
DECLARE
  utente uuid := auth.uid();
  elenchi jsonb := '{}';
  t record;
  firme jsonb;
  elenco jsonb;
BEGIN
  IF utente IS NULL THEN
    RAISE EXCEPTION 'Sessione richiesta' USING ERRCODE='42501';
  END IF;
  PERFORM artecna_anteprime.impresa_autorizzata();
  IF jsonb_typeof(p_firme) IS DISTINCT FROM 'object' OR octet_length(p_firme::text)>1000000 THEN
    RAISE EXCEPTION 'Indice locale non valido' USING ERRCODE='22023';
  END IF;

  -- Tabella, ordinamento e numero massimo sono prestabiliti come nei loader.
  -- Nessun nome, criterio o frammento di SQL è fornito dal chiamante.
  FOR t IN SELECT * FROM (VALUES
    ('sopralluoghi', 'created_at', 'desc'),
    ('cantieri', 'created_at', 'desc'),
    ('rapportini', 'created_at', 'desc'),
    ('operai', 'created_at', 'desc'),
    ('timbrature', 'created_at', 'desc'),
    ('preventivi_cantiere', 'created_at', 'desc'),
    ('materiali_cantiere', 'created_at', 'desc'),
    ('attrezzi_cantiere', 'created_at', 'desc'),
    ('pagamenti_operai', 'data_pagamento', 'desc'),
    ('pagamenti_fornitori', 'data_scadenza', 'asc'),
    ('fatture_emesse', 'data_fattura', 'desc'),
    ('incassi_non_fatturati', 'data_incasso', 'desc'),
    ('sal_lavorazioni', 'created_at', 'desc'),
    ('preventivo_lavorazioni', 'created_at', 'desc'),
    ('spese_impresa', 'created_at', 'desc'),
    ('memoria_prezzi', 'creato_il', 'desc')
  ) AS tabelle(nome, campo, verso) LOOP
    firme := p_firme->t.nome;
    IF firme IS NOT NULL AND (jsonb_typeof(firme)<>'array' OR jsonb_array_length(firme)>1000) THEN
      RAISE EXCEPTION 'Indice locale non valido' USING ERRCODE='22023';
    END IF;
    -- Solo le righe oggi visibili al chiamante partecipano al confronto.
    -- Il testo JSON esatto è conservato dal browser per calcolare la stessa
    -- impronta anche con date, importi decimali e oggetti annidati.
    EXECUTE format($lettura$
      WITH locale AS (
        SELECT impronta, min(posizione) AS indice
        FROM jsonb_array_elements_text($1) WITH ORDINALITY AS f(impronta,posizione)
        GROUP BY impronta
      ), visibili AS MATERIALIZED (
        SELECT row_to_json(r)::text AS testo, row_number() OVER (ORDER BY r.%2$I %3$s,r.id) AS posizione
        FROM public.%1$I r ORDER BY r.%2$I %3$s,r.id LIMIT 1000
      )
      SELECT CASE
        WHEN jsonb_array_length($1)=count(*) AND count(*) FILTER(WHERE indice=posizione)=count(*)
          THEN 'null'::jsonb
        ELSE coalesce(jsonb_agg(
          CASE WHEN indice IS NULL THEN to_jsonb(testo) ELSE to_jsonb(indice-1) END
          ORDER BY posizione), '[]'::jsonb)
        END
      FROM visibili LEFT JOIN locale
        ON impronta=encode(sha256(convert_to(testo,'UTF8')),'base64')
    $lettura$,t.nome,t.campo,t.verso) INTO elenco USING firme;
    elenchi := elenchi || jsonb_build_object(t.nome,elenco);
  END LOOP;
  RETURN jsonb_build_object('utente',utente,'elenchi',elenchi);
END $$;

REVOKE ALL ON FUNCTION public.sincronizza_avvio_artecna(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.sincronizza_avvio_artecna(jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
