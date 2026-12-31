-- Accesso del portale alle sole schede non strutturate. Nessun grant sulle tabelle.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';

DO $pre$
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres'
    OR NOT has_function_privilege('artecna_rapportini_backend','public.verifica_sessione_rapportino(text,uuid)','EXECUTE')
    OR pg_has_role('anon','artecna_rapportini_backend','MEMBER')
    OR pg_has_role('authenticated','artecna_rapportini_backend','MEMBER') THEN
   RAISE EXCEPTION 'Verificare il ruolo dedicato del portale';
 END IF;
 PERFORM c.contabilita_impresa_id,i.attiva FROM public.cantieri c
    JOIN artecna_contabilita.imprese_contabili i ON i.id=c.contabilita_impresa_id WHERE false;
 PERFORM r.versione_prestazioni,r.versione_materiali,t.prestazione_rapportino_id,f.allegato_v1_id
    FROM public.rapportini r,public.timbrature t,public.foto_cantiere f WHERE false;
END $pre$;

CREATE SCHEMA artecna_portale_v0;
REVOKE ALL ON SCHEMA artecna_portale_v0 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION artecna_portale_v0.rapportino(p_sessione text,p_azione text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE
 c uuid;
 giorno date;
 rid uuid;
 nome_cantiere text;
 autore jsonb;
 scheda public.rapportini%ROWTYPE;
 squadra jsonb:='[]';
 op jsonb;
 lavoratore record;
 inizio text;
 fine text;
 pausa integer;
 ore_op double precision;
 totale_ore double precision:=0;
 costo double precision:=0;
 riepilogo text;
 foto jsonb;
 percorso text;
 indirizzo text;
BEGIN
 IF session_user<>'artecna_rapportini_backend' OR p_sessione IS NULL THEN
   RAISE EXCEPTION 'Sessione portale richiesta' USING ERRCODE='42501';
 END IF;
 IF p_azione IS NULL OR p_azione NOT IN ('leggi','prepara_foto','salva')
    OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
    OR (p_payload->>'data' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') IS NOT TRUE THEN
   RAISE EXCEPTION 'Richiesta non valida' USING ERRCODE='22023';
 END IF;
 c:=(p_payload->>'cantiere_id')::uuid;
 giorno:=(p_payload->>'data')::date;
 rid:=(p_payload->>'rapportino_id')::uuid;
 -- La sessione viene rivalidata anche dopo l'eventuale trasferimento su Storage.
 autore:=public.verifica_sessione_rapportino(p_sessione,c);
 SELECT k.nome INTO nome_cantiere FROM public.cantieri k
   JOIN artecna_contabilita.imprese_contabili i ON i.id=k.contabilita_impresa_id
   WHERE k.id=c AND k.lavori_conclusi IS DISTINCT FROM true AND i.attiva
     AND (SELECT count(*) FROM artecna_contabilita.imprese_contabili)=1 FOR SHARE OF k,i;
 IF NOT FOUND OR autore->>'id' IS NULL OR nullif(btrim(nome_cantiere),'') IS NULL THEN
   RAISE EXCEPTION 'Cantiere non autorizzato' USING ERRCODE='42501';
 END IF;

 IF p_azione='leggi' THEN
   SELECT * INTO scheda FROM public.rapportini WHERE id=rid AND cantiere_id=c AND data=giorno
     AND versione_prestazioni=0 AND versione_materiali=0 FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Scheda cambiata' USING ERRCODE='PR409'; END IF;
   RETURN jsonb_build_object('rapportino',jsonb_build_object(
     'id',scheda.id,'data',scheda.data,'cantiere_id',c,'versione_prestazioni',scheda.versione_prestazioni,
     'created_at',scheda.created_at,'note',scheda.note,'operai',scheda.operai,'ore',scheda.ore,
     'materiali',scheda.materiali,'quantita_materiali',scheda.quantita_materiali),
     'timbrature',(SELECT coalesce(jsonb_agg(jsonb_build_object('operaio_id',t.operaio_id,
        'operaio_nome',t.operaio_nome,'ora_entrata',t.ora_entrata,'ora_uscita',t.ora_uscita) ORDER BY t.id),'[]')
        FROM public.timbrature t WHERE t.rapportino_id=rid AND t.stato='da rapportino'
          AND t.prestazione_rapportino_id IS NULL AND (t.cantiere_id=c OR t.cantiere_id IS NULL) AND t.data=giorno::text));
 END IF;

 -- Stessa serializzazione per giornata della creazione strutturata.
 PERFORM pg_advisory_xact_lock(hashtextextended('rapportino-giorno:'||c::text||giorno::text,0));
 IF rid IS NOT NULL THEN
   SELECT * INTO scheda FROM public.rapportini WHERE id=rid AND cantiere_id=c FOR UPDATE;
   IF NOT FOUND OR scheda.versione_prestazioni<>0 OR scheda.versione_materiali<>0 THEN
     RAISE EXCEPTION 'Scheda non modificabile' USING ERRCODE='PR409';
   END IF;
   IF scheda.data IS DISTINCT FROM giorno THEN
     RAISE EXCEPTION 'Data non corrispondente' USING ERRCODE='PR412';
   END IF;
   IF EXISTS (SELECT FROM public.timbrature t WHERE t.rapportino_id=rid AND t.stato='da rapportino'
       AND (t.prestazione_rapportino_id IS NOT NULL OR (t.cantiere_id IS NOT NULL AND t.cantiere_id<>c)
            OR t.data IS DISTINCT FROM giorno::text)) THEN
     RAISE EXCEPTION 'Timbrature incoerenti' USING ERRCODE='PR409';
   END IF;
 ELSE
   IF EXISTS (SELECT FROM public.rapportini WHERE cantiere_id=c AND data=giorno) THEN
     RAISE EXCEPTION 'Scheda già presente' USING ERRCODE='PR409';
   END IF;
   rid:=coalesce((p_payload->>'nuovo_id')::uuid,gen_random_uuid());
 END IF;
 IF p_azione='prepara_foto' THEN
   RETURN jsonb_build_object('id',rid,'cantiere',nome_cantiere);
 END IF;

 -- Il browser indica gli addetti e gli orari. Nomi, ore e costi sono ricavati qui.
 IF jsonb_typeof(p_payload->'operai') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'operai')=0 THEN
   RAISE EXCEPTION 'Squadra mancante' USING ERRCODE='22023';
 END IF;
 FOR op IN SELECT value FROM jsonb_array_elements(p_payload->'operai') LOOP
   SELECT id,nome,costo_orario INTO lavoratore FROM public.operai
     WHERE id=(op->>'id')::uuid AND stato IS DISTINCT FROM 'sospeso' FOR SHARE;
   IF NOT FOUND OR squadra @> jsonb_build_array(jsonb_build_object('id',lavoratore.id)) THEN
     RAISE EXCEPTION 'Operaio non disponibile o ripetuto' USING ERRCODE='22023';
   END IF;
   inizio:=op->>'ora_inizio';
   fine:=op->>'ora_fine';
   pausa:=coalesce((op->>'pausa_minuti')::integer,0);
   IF (inizio ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') IS NOT TRUE
      OR (fine ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') IS NOT TRUE OR pausa NOT BETWEEN 0 AND 1439 THEN
     RAISE EXCEPTION 'Orari non validi' USING ERRCODE='22023';
   END IF;
   ore_op:=(extract(epoch FROM fine::time-inizio::time)/60-pausa)::double precision/60;
   IF ore_op<=0 THEN RAISE EXCEPTION 'Durata non valida' USING ERRCODE='22023'; END IF;
   totale_ore:=totale_ore+ore_op;
   costo:=costo+ore_op*coalesce(lavoratore.costo_orario,0);
   riepilogo:=concat_ws(', ',riepilogo,format('%s (%s / %s - %sh)',lavoratore.nome,inizio,fine,ore_op));
   squadra:=squadra||jsonb_build_object('id',lavoratore.id,'nome',lavoratore.nome,
                                      'inizio',inizio,'fine',fine,'pausa',pausa);
 END LOOP;

 IF scheda.id IS NULL THEN
   INSERT INTO public.rapportini(id,cantiere_id,cantiere,data,ore,note,operai,materiali,
      quantita_materiali,costo_manodopera,compilato_da_operaio_id,compilato_da_nome)
   VALUES(rid,c,nome_cantiere,giorno,totale_ore::text,p_payload->>'note',riepilogo,p_payload->>'materiali',
      p_payload->>'quantita_materiali',costo,(autore->>'id')::uuid,autore->>'nome');
 ELSE
   UPDATE public.rapportini SET cantiere=nome_cantiere,ore=totale_ore::text,note=p_payload->>'note',
     operai=riepilogo,materiali=p_payload->>'materiali',quantita_materiali=p_payload->>'quantita_materiali',
     costo_manodopera=costo
   WHERE id=rid AND cantiere_id=c AND data=giorno AND versione_prestazioni=0 AND versione_materiali=0;
   IF NOT FOUND THEN RAISE EXCEPTION 'Scheda cambiata' USING ERRCODE='PR409'; END IF;
   DELETE FROM public.timbrature t WHERE t.rapportino_id=rid AND t.stato='da rapportino'
      AND t.prestazione_rapportino_id IS NULL AND (t.cantiere_id=c OR t.cantiere_id IS NULL) AND t.data=giorno::text;
 END IF;
 INSERT INTO public.timbrature(rapportino_id,operaio_id,operaio_nome,cantiere_id,cantiere,data,
     ora_entrata,ora_uscita,pausa_minuti,stato)
 SELECT rid,o.id,o.nome,c,nome_cantiere,giorno::text,o.inizio,o.fine,o.pausa,'da rapportino'
 FROM jsonb_to_recordset(squadra) o(id uuid,nome text,inizio text,fine text,pausa integer);

 FOR foto IN SELECT value FROM jsonb_array_elements(p_payload->'foto') LOOP
   percorso:=foto->>'file_path';
   indirizzo:=foto->>'file_url';
   IF percorso IS NULL OR indirizzo IS NULL
      OR percorso !~ ('^rapportini/'||rid::text||'/photo-[0-9]+-[a-z0-9]+[.](jpg|png|webp|gif|heic|heif|bmp|tiff)$')
      OR indirizzo !~ '^https://[a-z0-9.-]+/storage/v1/object/public/preventivi/'
      OR split_part(indirizzo,'/storage/v1/object/public/preventivi/',2)<>percorso THEN
     RAISE EXCEPTION 'Percorso foto non valido' USING ERRCODE='22023';
   END IF;
   INSERT INTO public.foto_cantiere(cantiere_id,cantiere,nota,categoria,data_foto,rapportino_id,
       file_url,file_path,immagine_base64,storage_provider,sync_status)
   VALUES(c,nome_cantiere,'','rapportino',giorno::text,rid::text,indirizzo,percorso,indirizzo,'cloud','not_required');
 END LOOP;
 RETURN jsonb_build_object('id',rid,'cantiere',nome_cantiere,'data',giorno);
END $$;

REVOKE ALL ON FUNCTION artecna_portale_v0.rapportino(text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA artecna_portale_v0 TO artecna_rapportini_backend;
GRANT EXECUTE ON FUNCTION artecna_portale_v0.rapportino(text,text,jsonb) TO artecna_rapportini_backend;
DO $post$
BEGIN
 IF EXISTS (SELECT FROM unnest(ARRAY['anon','authenticated','service_role']) r
   WHERE has_schema_privilege(r,'artecna_portale_v0','USAGE')
      OR has_function_privilege(r,'artecna_portale_v0.rapportino(text,text,jsonb)','EXECUTE')) THEN
   RAISE EXCEPTION 'Accesso diretto al portale non consentito';
 END IF;
END $post$;
COMMIT;
