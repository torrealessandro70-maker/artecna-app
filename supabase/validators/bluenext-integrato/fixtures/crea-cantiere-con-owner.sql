CREATE OR REPLACE FUNCTION public.crea_cantiere_con_owner(p_nome text, p_preventivo double precision DEFAULT 0)
 RETURNS TABLE(id uuid, nome text, preventivo double precision, created_at timestamp without time zone, lavori_conclusi boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
DECLARE
  v_user uuid;
  v_id uuid;
  v_nome text;
  v_count bigint;
  v_owner_count bigint;
  v_owner_exact boolean;
BEGIN
  BEGIN
    v_user := artecna_guardie.utente_jwt_corrente();
  EXCEPTION
    WHEN invalid_text_representation THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P2061',
        MESSAGE = 'Identità JWT non valida';
  END;

  IF v_user IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P2061',
      MESSAGE = 'Identità JWT obbligatoria';
  END IF;

  v_nome := pg_catalog.btrim(p_nome);

  IF v_nome IS NULL OR v_nome = '' THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P2062',
      MESSAGE = 'Nome cantiere obbligatorio';
  END IF;

  -- NaN in PostgreSQL è maggiore dei valori numerici ordinari.
  -- Il confronto esclude NaN e entrambe le infinità.
  IF p_preventivo IS NULL
     OR p_preventivo < 0
     OR NOT (p_preventivo < 'Infinity'::double precision) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P2062',
      MESSAGE = 'Preventivo non valido: richiesto valore finito >= 0';
  END IF;

  v_id := pg_catalog.gen_random_uuid();

  INSERT INTO public.cantieri AS c (
    id, nome, preventivo
  )
  VALUES (
    v_id, v_nome, p_preventivo
  );

  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_count <> 1 THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P2063',
      MESSAGE = 'Inserimento cantiere non confermato';
  END IF;

  INSERT INTO public.utenti_cantiere AS uc (
    cantiere_id, user_id, ruolo
  )
  VALUES (
    v_id, v_user, 'owner'
  );

  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_count <> 1 THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P2064',
      MESSAGE = 'Inserimento owner non confermato';
  END IF;

  -- Verifica che per il nuovo UUID esista una sola membership,
  -- esattamente quella richiesta.
  SELECT
    count(*),
    bool_and(uc.user_id = v_user AND uc.ruolo = 'owner')
  INTO v_owner_count, v_owner_exact
  FROM public.utenti_cantiere AS uc
  WHERE uc.cantiere_id = v_id;

  IF v_owner_count <> 1 OR v_owner_exact IS DISTINCT FROM true THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P2064',
      MESSAGE = 'Membership owner risultante non conforme';
  END IF;

  -- Rilettura dopo entrambe le scritture e dopo i trigger immediati.
  SELECT
    c.id, c.nome, c.preventivo, c.created_at, c.lavori_conclusi
  INTO
    id, nome, preventivo, created_at, lavori_conclusi
  FROM public.cantieri AS c
  WHERE c.id = v_id;

  IF NOT FOUND
     OR id IS DISTINCT FROM v_id
     OR nome IS DISTINCT FROM v_nome
     OR preventivo IS DISTINCT FROM p_preventivo
     OR created_at IS NULL
     OR lavori_conclusi IS DISTINCT FROM false THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P2065',
      MESSAGE = 'Cantiere risultante non conforme';
  END IF;

  RETURN NEXT;
  RETURN;

  -- Nessun handler esterno che trasformi un errore in successo.
  -- FK, UNIQUE, CHECK e altri errori inattesi vengono propagati.
END;
$function$
