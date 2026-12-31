-- Addetto e materiali confermati in scheda. Nessun caricamento del documento
-- originale, nessuna modifica alle fatture o ai movimenti di cassa.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='120s';
DO $pre$
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres'
    OR to_regprocedure('artecna_guardie.impresa_spese_personali()') IS NULL
    OR to_regprocedure('artecna_contabilita.prossima_chiamata(uuid,uuid,integer,boolean)') IS NULL
    OR to_regprocedure('public.assegna_materiale_chiamata(jsonb)') IS NULL
    OR NOT EXISTS (
      SELECT FROM pg_proc WHERE oid=to_regprocedure('public.salva_intervento_chiamata(jsonb)')
      AND pg_get_userbyid(proowner)='postgres' AND prosecdef
      AND md5(replace(prosrc,chr(13),''))='154e7cbb3fa8e0f142f9824b789fc6bb'
      AND has_function_privilege('authenticated',oid,'execute')
      AND NOT has_function_privilege('anon',oid,'execute')
      AND NOT has_function_privilege('service_role',oid,'execute')
    ) OR NOT EXISTS (
      SELECT FROM pg_trigger WHERE tgrelid='artecna_contabilita.interventi_chiamata'::regclass
      AND tgfoid='artecna_guardie.storico_chiamata()'::regprocedure
      AND tgname='storico_immutabile' AND tgenabled IN ('O','A')
    ) THEN
   RAISE EXCEPTION 'Verificare il registro interventi, i permessi e lo storico prima di aggiornare.';
 END IF;
END $pre$;

-- I valori predefiniti valgono anche per le revisioni già archiviate.
ALTER TABLE artecna_contabilita.interventi_chiamata
 ADD COLUMN addetto text NOT NULL DEFAULT '' CHECK(length(addetto)<=160),
 ADD COLUMN ruolo text NOT NULL DEFAULT '' CHECK(ruolo IN ('','tecnico','operaio')),
 ADD COLUMN documenti jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK(jsonb_typeof(documenti)='array' AND jsonb_array_length(documenti)<=100),
 ADD CONSTRAINT interventi_addetto_ruolo CHECK((addetto='')=(ruolo=''));

CREATE OR REPLACE FUNCTION public.salva_intervento_chiamata(p_dati jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid:=artecna_guardie.impresa_spese_personali();
 v artecna_contabilita.interventi_chiamata; n text;
 elenco jsonb:='[]'; voce jsonb; rif text; descr text; um text; rid text; chiave text;
 riga numeric; q numeric; importo numeric; perc numeric;
 ids text[]:='{}'; chiavi text[]:='{}';
 spazi constant text:=E' \t\r\n\f'||chr(11)||chr(160);
BEGIN
 -- Stesso lock per impresa di assegnazioni, annullamenti e client precedenti.
 v:=artecna_contabilita.prossima_chiamata(i,(p_dati->>'id')::uuid,(p_dati->>'revisione')::integer,false);
 IF (p_dati->>'giorno') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
   RAISE EXCEPTION 'Data non valida' USING ERRCODE='22023';
 END IF;
 v.giorno:=(p_dati->>'giorno')::date;
 IF v.revisione=1 THEN
   SELECT (count(*)+1)::text INTO n FROM artecna_contabilita.interventi_chiamata
   WHERE impresa_id=i AND revisione=1 AND extract(year FROM giorno)=extract(year FROM v.giorno);
   v.numero:='INT-'||to_char(v.giorno,'YYYY')||'-'||lpad(n,greatest(3,length(n)),'0');
   v.addetto:=''; v.ruolo:=''; v.documenti:='[]';
 END IF;

 -- Un vecchio client può non conoscere i nuovi campi. Un campo omesso
 -- conserva il valore corrente, mentre il null esplicito è rifiutato.
 IF (p_dati ? 'addetto' AND jsonb_typeof(p_dati->'addetto')<>'string')
    OR (p_dati ? 'ruolo' AND jsonb_typeof(p_dati->'ruolo')<>'string') THEN
   RAISE EXCEPTION 'Verifica addetto e ruolo.' USING ERRCODE='23514';
 END IF;
 v.addetto:=btrim(coalesce(p_dati->>'addetto',v.addetto),spazi);
 v.ruolo:=btrim(coalesce(p_dati->>'ruolo',v.ruolo),spazi);
 IF (v.addetto='')<>(v.ruolo='') OR length(v.addetto)>160 OR v.ruolo NOT IN ('','tecnico','operaio') THEN
   RAISE EXCEPTION 'Indica nome e ruolo insieme o lascia entrambi vuoti.' USING ERRCODE='23514';
 END IF;

 IF p_dati ? 'documenti' AND p_dati->'documenti' IS DISTINCT FROM v.documenti THEN
   -- Riaprire e salvare la scheda prima di qualunque modifica ai materiali.
   IF v.stato IN ('fatturato','incassato') THEN
     RAISE EXCEPTION 'Prima di modificare i documenti riapri e salva l’intervento.' USING ERRCODE='23514';
   END IF;
   IF jsonb_typeof(p_dati->'documenti')<>'array' THEN
     RAISE EXCEPTION 'Elenco dei materiali non valido.' USING ERRCODE='23514';
   END IF;
   IF jsonb_array_length(p_dati->'documenti')>100 THEN
     RAISE EXCEPTION 'Massimo 100 righe da documenti per intervento.' USING ERRCODE='23514';
   END IF;
   FOR voce IN SELECT value FROM jsonb_array_elements(p_dati->'documenti') LOOP
     IF jsonb_typeof(voce)<>'object' THEN
       RAISE EXCEPTION 'Riga documento non valida.' USING ERRCODE='23514';
     END IF;
     IF (voce-ARRAY['id','tipo','riferimento','impronta','riga','descrizione','unita','quantita','costo','ricarico'])<>'{}'::jsonb
        OR (jsonb_typeof(voce->'id')='string' AND voce->>'id' ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
         AND voce->>'tipo' IN ('scontrino','fattura')
         AND jsonb_typeof(voce->'impronta')='string' AND voce->>'impronta' ~ '^[0-9a-f]{64}$'
         AND jsonb_typeof(voce->'riferimento')='string' AND jsonb_typeof(voce->'descrizione')='string'
         AND jsonb_typeof(voce->'unita')='string' AND jsonb_typeof(voce->'riga')='number'
         AND jsonb_typeof(voce->'quantita')='number' AND jsonb_typeof(voce->'costo')='number'
         AND jsonb_typeof(voce->'ricarico')='number') IS NOT TRUE THEN
       RAISE EXCEPTION 'Verifica i campi della riga documento.' USING ERRCODE='23514';
     END IF;
     rif:=btrim(voce->>'riferimento',spazi); descr:=btrim(voce->>'descrizione',spazi); um:=btrim(voce->>'unita',spazi);
     riga:=(voce->>'riga')::numeric; q:=(voce->>'quantita')::numeric;
     importo:=(voce->>'costo')::numeric; perc:=(voce->>'ricarico')::numeric;
     IF length(rif) NOT BETWEEN 1 AND 180 OR length(descr) NOT BETWEEN 1 AND 350 OR length(um) NOT BETWEEN 1 AND 16
        OR riga NOT BETWEEN 1 AND 1000000 OR riga<>trunc(riga)
        OR q<=0 OR q>1000000 OR q<>round(q,6)
        OR importo NOT BETWEEN 0 AND 999999999.99 OR importo<>round(importo,2)
        OR perc NOT BETWEEN 0 AND 1000 OR perc<>round(perc,2) THEN
       RAISE EXCEPTION 'Verifica descrizione, quantità, costo e ricarico della riga documento.' USING ERRCODE='23514';
     END IF;
     rid:=(voce->>'id')::uuid::text;
     chiave:=(voce->>'impronta')||':'||riga::integer;
     IF rid=ANY(ids) OR chiave=ANY(chiavi) THEN
       RAISE EXCEPTION 'La stessa riga documento compare più volte.' USING ERRCODE='23514';
     END IF;
     ids:=array_append(ids,rid); chiavi:=array_append(chiavi,chiave);
     elenco:=elenco||jsonb_build_array(voce||jsonb_build_object('id',rid,'riga',riga::integer,
       'riferimento',rif,'descrizione',descr,'unita',um));
   END LOOP;
   -- La selezione delle ultime revisioni precede l'espansione delle righe.
   -- Sono inclusi anche gli interventi già fatturati o incassati.
   IF cardinality(ids)>0 AND EXISTS (
     SELECT FROM (
       SELECT DISTINCT ON (id) documenti FROM artecna_contabilita.interventi_chiamata
       WHERE impresa_id=i AND id<>v.id ORDER BY id,revisione DESC
     ) attuali CROSS JOIN LATERAL jsonb_array_elements(attuali.documenti) AS d(x)
     WHERE x->>'id'=ANY(ids) OR ((x->>'impronta')||':'||(x->>'riga'))=ANY(chiavi)
   ) THEN
     RAISE EXCEPTION 'Riga documento già utilizzata in un altro intervento.' USING ERRCODE='23514';
   END IF;
   v.documenti:=elenco;
 END IF;

 v.cliente:=btrim(p_dati->>'cliente'); v.descrizione:=btrim(p_dati->>'descrizione');
 v.telefono:=btrim(coalesce(p_dati->>'telefono','')); v.indirizzo:=btrim(coalesce(p_dati->>'indirizzo',''));
 v.ore:=(p_dati->>'ore')::numeric; v.costo_ora:=(p_dati->>'costo_ora')::numeric;
 v.tariffa:=(p_dati->>'tariffa')::numeric; v.diritto:=(p_dati->>'diritto')::numeric;
 v.prezzo:=(p_dati->>'prezzo')::numeric; v.stato:=p_dati->>'stato';
 v.fattura:=btrim(coalesce(p_dati->>'fattura','')); v.note:=btrim(coalesce(p_dati->>'note',''));
 INSERT INTO artecna_contabilita.interventi_chiamata SELECT v.*;
 RETURN to_jsonb(v)-'impresa_id'-'autore'-'registrato';
END $$;

-- +1 per la sostituzione, +1 per l'assegnazione. Le due revisioni si
-- confermano insieme. Qualunque errore restituisce la scheda originale.
CREATE FUNCTION public.collega_materiale_chiamata(p_dati jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid:=artecna_guardie.impresa_spese_personali();
 v artecna_contabilita.interventi_chiamata;
 k uuid:=(p_dati->>'sostituisci')::uuid; posizione integer;
BEGIN
 v:=artecna_contabilita.prossima_chiamata(i,(p_dati->>'intervento_id')::uuid,(p_dati->>'revisione')::integer,true);
 SELECT ord-1 INTO posizione FROM jsonb_array_elements(v.documenti) WITH ORDINALITY AS d(x,ord)
 WHERE (x->>'id')::uuid=k;
 IF posizione IS NULL THEN
   RAISE EXCEPTION 'Seleziona una riga documento di questo intervento da sostituire.' USING ERRCODE='22023';
 END IF;
 v.documenti:=v.documenti-posizione;
 INSERT INTO artecna_contabilita.interventi_chiamata SELECT v.*;
 RETURN public.assegna_materiale_chiamata(
   (p_dati-'sostituisci')||jsonb_build_object('revisione',v.revisione));
END $$;

REVOKE ALL ON FUNCTION public.collega_materiale_chiamata(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.collega_materiale_chiamata(jsonb) TO authenticated;
COMMIT;
