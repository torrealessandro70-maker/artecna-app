-- Nessuna lettura diretta dalle pagine senza sessione. Il backend della
-- timbratura riceve soltanto il risultato della singola operazione richiesta.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
DO $pre$
BEGIN
  IF current_user<>'postgres' OR session_user<>'postgres'
     OR (SELECT count(*) FROM artecna_contabilita.imprese_contabili)<>1
     OR NOT EXISTS (SELECT FROM artecna_contabilita.imprese_contabili WHERE attiva)
     OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='artecna_rapportini_backend'
                    AND NOT rolsuper AND NOT rolbypassrls)
     OR NOT EXISTS (SELECT FROM pg_attribute WHERE attrelid='public.cantieri'::regclass
                    AND attname='contabilita_impresa_id' AND NOT attisdropped) THEN
    RAISE EXCEPTION 'Verificare impresa e ruolo del portale prima di attivare la timbratura';
  END IF;
END $pre$;

CREATE SCHEMA artecna_presenze;
REVOKE ALL ON SCHEMA artecna_presenze FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE artecna_presenze.tentativi (
  origine bytea NOT NULL CHECK(octet_length(origine)=32),
  istante timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE artecna_presenze.tentativi ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON artecna_presenze.tentativi FROM PUBLIC,anon,authenticated,service_role,artecna_rapportini_backend;

CREATE FUNCTION artecna_presenze.timbra(p_pin text,p_azione text,p_cantiere uuid,p_origine text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE
  impresa uuid;
  operaio record;
  sede record;
  locale timestamp;
  giorno text;
  aperte uuid[];
  senza_id boolean;
  provenienza bytea;
BEGIN
  IF session_user<>'artecna_rapportini_backend' THEN
    RAISE EXCEPTION 'Operazione riservata al portale' USING ERRCODE='42501';
  END IF;
  IF p_pin IS NULL OR length(p_pin) NOT BETWEEN 1 AND 100 OR p_pin !~ '[^[:space:]]'
     OR p_azione IS NULL OR p_azione NOT IN ('elenco','entrata','uscita')
     OR (p_azione='elenco')<>(p_cantiere IS NULL)
     OR p_origine IS NULL OR p_origine !~ '^[0-9a-f]{64}$' THEN
    RETURN '{"esito":"richiesta"}'::jsonb;
  END IF;

  -- Un solo archivio aziendale. Serializza i tentativi e le doppie pressioni
  -- anche se arrivano a istanze diverse del server. Gli errori attesi sono
  -- risposte normali per conservare il conteggio dopo il commit.
  PERFORM pg_advisory_xact_lock(hashtextextended('artecna_presenze.timbra',0));
  provenienza:=decode(p_origine,'hex');
  DELETE FROM artecna_presenze.tentativi WHERE istante<clock_timestamp()-interval '10 minutes';
  IF (SELECT count(*) FILTER(WHERE origine=provenienza)>=6 OR count(*)>=60
      FROM artecna_presenze.tentativi) THEN
    RETURN '{"esito":"limite"}'::jsonb;
  END IF;
  SELECT id INTO impresa FROM artecna_contabilita.imprese_contabili
    WHERE attiva AND (SELECT count(*) FROM artecna_contabilita.imprese_contabili)=1 FOR SHARE;
  IF NOT FOUND THEN RETURN '{"esito":"servizio"}'::jsonb; END IF;

  -- Il permesso di compilare rapportini è distinto da quello di timbrare.
  SELECT o.id,o.nome,o.stato INTO operaio FROM public.operai o WHERE o.pin=p_pin FOR SHARE;
  IF NOT FOUND OR coalesce(operaio.stato,'attivo')<>'attivo'
     OR (SELECT count(*) FROM public.operai WHERE pin=p_pin)<>1 THEN
    INSERT INTO artecna_presenze.tentativi(origine) VALUES(provenienza);
    RETURN '{"esito":"negato"}'::jsonb;
  END IF;

  locale:=clock_timestamp() AT TIME ZONE 'Europe/Rome';
  giorno:=to_char(locale,'YYYY-MM-DD');
  IF p_azione='elenco' THEN
    RETURN jsonb_build_object('esito','elenco','cantieri',(
      SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'nome',c.nome)
                      ORDER BY c.lavori_conclusi IS TRUE,lower(c.nome),c.id),'[]'::jsonb)
      FROM public.cantieri c
      WHERE c.contabilita_impresa_id=impresa AND btrim(c.nome)<>''
        AND (c.lavori_conclusi IS NOT TRUE OR EXISTS (
          SELECT FROM public.timbrature t
          WHERE t.cantiere_id=c.id AND t.data=giorno AND t.stato='aperto'
            AND (t.operaio_id=operaio.id OR (t.operaio_id IS NULL AND t.operaio_nome=operaio.nome))
            AND t.rapportino_id IS NULL AND t.prestazione_rapportino_id IS NULL
        ))
    ));
  END IF;

  SELECT c.nome,c.lavori_conclusi INTO sede FROM public.cantieri c
    WHERE c.id=p_cantiere AND c.contabilita_impresa_id=impresa AND btrim(c.nome)<>'' FOR SHARE;
  IF NOT FOUND OR (sede.lavori_conclusi AND p_azione='entrata') THEN
    RETURN '{"esito":"cantiere"}'::jsonb;
  END IF;

  -- Le vecchie entrate indicano soltanto il nome. In caso di omonimia o
  -- più entrate aperte non scegliere arbitrariamente la riga da chiudere.
  SELECT array_agg(a.id),bool_or(a.operaio_id IS NULL) INTO aperte,senza_id FROM (
    SELECT t.id,t.operaio_id FROM public.timbrature t
    WHERE t.cantiere_id=p_cantiere AND t.data=giorno AND t.stato='aperto'
      AND (t.operaio_id=operaio.id OR (t.operaio_id IS NULL AND t.operaio_nome=operaio.nome))
      AND t.rapportino_id IS NULL AND t.prestazione_rapportino_id IS NULL FOR UPDATE
  ) a;
  IF cardinality(aperte)>1 OR (senza_id AND (SELECT count(*) FROM public.operai WHERE nome=operaio.nome)<>1) THEN
    RETURN '{"esito":"verificare"}'::jsonb;
  END IF;
  IF p_azione='entrata' THEN
    IF aperte IS NOT NULL THEN RETURN '{"esito":"aperta"}'::jsonb; END IF;
    INSERT INTO public.timbrature(operaio_id,operaio_nome,cantiere_id,cantiere,data,ora_entrata,stato)
      VALUES(operaio.id,operaio.nome,p_cantiere,sede.nome,giorno,to_char(locale,'HH24:MI'),'aperto');
  ELSE
    IF aperte IS NULL THEN RETURN '{"esito":"assente"}'::jsonb; END IF;
    UPDATE public.timbrature SET stato='chiuso',ora_uscita=to_char(locale,'HH24:MI'),operaio_id=operaio.id
      WHERE id=aperte[1] AND stato='aperto';
    IF NOT FOUND THEN RETURN '{"esito":"assente"}'::jsonb; END IF;
  END IF;
  RETURN '{"esito":"registrata"}'::jsonb;
END $$;

REVOKE ALL ON FUNCTION artecna_presenze.timbra(text,text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA artecna_presenze TO artecna_rapportini_backend;
GRANT EXECUTE ON FUNCTION artecna_presenze.timbra(text,text,uuid,text) TO artecna_rapportini_backend;
DO $post$
BEGIN
  IF EXISTS (
    SELECT FROM unnest(ARRAY['anon','authenticated','service_role']) r
    WHERE has_schema_privilege(r,'artecna_presenze','USAGE')
       OR has_function_privilege(r,'artecna_presenze.timbra(text,text,uuid,text)','EXECUTE')
  ) OR has_table_privilege('artecna_rapportini_backend','artecna_presenze.tentativi','SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'Controllo permessi timbratura non riuscito';
  END IF;
END $post$;
COMMIT;
