BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.pagamenti_fornitori,public.fatture_fornitori,artecna_distruzione.hard_delete_catalog_expected IN SHARE ROW EXCLUSIVE MODE;
DO $precheck$
BEGIN
 IF (SELECT count(*) FROM artecna_distruzione.hard_delete_catalog_expected)<>1 OR
 (SELECT signature FROM artecna_distruzione.hard_delete_catalog_expected) IS DISTINCT FROM artecna_distruzione.hard_delete_catalog() THEN RAISE EXCEPTION 'STOP_CATALOGO_FORNITORI'; END IF;
 IF to_regprocedure('public.dichiara_pagamenti_fornitori(uuid,jsonb)') IS NOT NULL OR EXISTS(SELECT FROM pg_attribute WHERE attrelid='public.pagamenti_fornitori'::regclass AND attname='dichiarazione_titolare' AND NOT attisdropped) THEN RAISE EXCEPTION 'STOP_INSTALLAZIONE_ESISTENTE'; END IF;
 IF to_regprocedure('public.registra_debito_fornitore(uuid,text)') IS NULL OR to_regprocedure('public.verifica_debito_fornitore(uuid,bigint,date,numeric,numeric,boolean)') IS NULL THEN RAISE EXCEPTION 'STOP_DIPENDENZE_FORNITORI'; END IF;
END;
$precheck$;
CREATE TEMP TABLE fornitori_preserva ON COMMIT DROP AS
 SELECT 'pagamenti' fonte,id::text id,to_jsonb(d) riga FROM public.pagamenti_fornitori d
 UNION ALL SELECT 'fatture',id::text,to_jsonb(f) FROM public.fatture_fornitori f;
CREATE TEMP TABLE fornitori_catalogo_prima(voce text) ON COMMIT DROP;
DO $catalogo$
DECLARE corpo text; finale constant text:='SELECT md5(coalesce(string_agg(x,'''' ORDER BY x COLLATE "C"),'''')) FROM objects';
BEGIN
 SELECT btrim(prosrc,E' \r\n\t') INTO STRICT corpo FROM pg_proc WHERE oid='artecna_distruzione.hard_delete_catalog()'::regprocedure;
 IF right(corpo,length(finale))<>finale THEN RAISE EXCEPTION 'STOP_FORMATO_CATALOGO'; END IF;
 EXECUTE 'INSERT INTO pg_temp.fornitori_catalogo_prima '||left(corpo,length(corpo)-length(finale))||'SELECT x FROM objects';
END;
$catalogo$;
-- Nessun aggiornamento dei cumulativi, delle scadenze o degli storici preesistenti.
ALTER TABLE public.pagamenti_fornitori ADD COLUMN dichiarazione_titolare jsonb;

CREATE FUNCTION public.dichiara_pagamenti_fornitori(p_richiesta uuid,p_operazioni jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $funzione$
DECLARE
 attore uuid:=artecna_guardie.utente_jwt_corrente(); op jsonb; f public.fatture_fornitori; d public.pagamenti_fornitori;
 debito_id uuid; valore numeric; stato text; impronta text; precedente jsonb; richiesta_precedente jsonb;
 tipi_xml xml[];
BEGIN
 IF attore IS NULL OR artecna_guardie.utente_puo_operare_impresa(attore) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Operazione riservata al titolare attivo' USING ERRCODE='42501'; END IF;
 IF p_richiesta IS NULL OR jsonb_typeof(p_operazioni) IS DISTINCT FROM 'array' OR jsonb_array_length(p_operazioni) NOT BETWEEN 1 AND 250 THEN RAISE EXCEPTION 'Batch non valido' USING ERRCODE='22023'; END IF;
 IF (SELECT count(DISTINCT x->>'fattura') FROM jsonb_array_elements(p_operazioni) x)<>jsonb_array_length(p_operazioni) THEN RAISE EXCEPTION 'Fatture duplicate nel batch' USING ERRCODE='22023'; END IF;
 -- Ordinamento stabile, stesso lock fattura e stessa unicità del registro esistente.
 FOR op IN SELECT x FROM jsonb_array_elements(p_operazioni) x ORDER BY x->>'fattura' LOOP
  SELECT * INTO f FROM public.fatture_fornitori WHERE id=(op->>'fattura')::uuid FOR UPDATE;
  IF NOT FOUND OR f.importo_totale IS NULL OR f.importo_totale<=0 OR f.importo_totale>='Infinity'::numeric OR f.importo_totale<>round(f.importo_totale,2)
   OR upper(coalesce(f.tipo_documento,'')) IN('TD04','NOTA_CREDITO') THEN RAISE EXCEPTION 'Documento non idoneo: note di credito e rimborsi separati' USING ERRCODE='22023'; END IF;
  IF nullif(btrim(f.xml_testo),'') IS NOT NULL THEN
   IF f.xml_testo ~* '<!DOCTYPE|<!ENTITY' THEN RAISE EXCEPTION 'XML con dichiarazioni esterne non ammesso' USING ERRCODE='22023'; END IF;
   tipi_xml:=xpath('//*[local-name()="DatiGeneraliDocumento"]/*[local-name()="TipoDocumento"]/text()',xmlparse(document f.xml_testo));
   IF cardinality(tipi_xml)<>1 OR tipi_xml[1]::text='TD04' THEN RAISE EXCEPTION 'Tipo XML non idoneo alla dichiarazione ordinaria' USING ERRCODE='22023'; END IF;
  END IF;
  IF (op->>'totale')::numeric IS DISTINCT FROM f.importo_totale THEN RAISE EXCEPTION 'Documento cambiato: rileggere' USING ERRCODE='PT409'; END IF;
  SELECT * INTO d FROM public.pagamenti_fornitori WHERE fattura_id=f.id FOR UPDATE;
  impronta:=encode(sha256(convert_to(op::text,'UTF8')),'hex');
  IF FOUND THEN
   richiesta_precedente:=d.dichiarazione_titolare->'richieste'->p_richiesta::text;
   IF richiesta_precedente IS NOT NULL THEN
    IF richiesta_precedente->>'impronta' IS DISTINCT FROM impronta THEN RAISE EXCEPTION 'Richiesta già usata con contenuto diverso' USING ERRCODE='PT409'; END IF;
    CONTINUE;
   END IF;
   IF d.revisione_debito IS DISTINCT FROM (op->>'revisione')::bigint THEN RAISE EXCEPTION 'Revisione obsoleta: rileggere' USING ERRCODE='PT409'; END IF;
  ELSE
   IF op->>'revisione' IS NOT NULL THEN RAISE EXCEPTION 'Debito non più presente' USING ERRCODE='PT409'; END IF;
   debito_id:=public.registra_debito_fornitore(f.id,NULL);
   SELECT * INTO STRICT d FROM public.pagamenti_fornitori WHERE id=debito_id FOR UPDATE;
  END IF;
  IF d.annullato_at IS NOT NULL OR d.origine_debito IS DISTINCT FROM 'fattura' OR d.importo_totale IS DISTINCT FROM f.importo_totale THEN RAISE EXCEPTION 'Debito da verificare prima della dichiarazione' USING ERRCODE='23514'; END IF;
  stato:=op->>'stato';valore:=(op->>'cumulativo')::numeric;
  IF stato IS NULL OR stato NOT IN('interamente_pagata','parzialmente_pagata','non_pagata','da_verificare') OR
   (stato='da_verificare' AND valore IS NOT NULL) OR
   (stato<>'da_verificare' AND (valore IS NULL OR valore<0 OR valore>f.importo_totale OR valore<>round(valore,2))) OR
   (stato='interamente_pagata' AND valore IS DISTINCT FROM f.importo_totale) OR
   (stato='non_pagata' AND valore IS DISTINCT FROM 0) OR
   (stato='parzialmente_pagata' AND (valore<=0 OR valore>=f.importo_totale)) OR
   (d.importo_pagato IS NOT NULL AND (d.importo_pagato<0 OR d.importo_pagato>f.importo_totale OR d.importo_pagato<>round(d.importo_pagato,2) OR valore<d.importo_pagato)) THEN
   RAISE EXCEPTION 'Stato, importo o storico incompatibile' USING ERRCODE='23514'; END IF;
  precedente:=coalesce(d.dichiarazione_titolare,'{}'::jsonb);
  IF nullif(op->>'data_effettiva','') IS NOT NULL AND NOT isfinite((op->>'data_effettiva')::date) OR length(coalesce(op->>'metodo',''))>100 OR length(coalesce(op->>'riferimento',''))>500 THEN RAISE EXCEPTION 'Dettagli facoltativi non validi' USING ERRCODE='22023'; END IF;
  UPDATE public.pagamenti_fornitori SET dichiarazione_titolare=jsonb_build_object(
   'stato',stato,'cumulativo',valore,'documentata',false,'data_effettiva',nullif(op->>'data_effettiva','')::date,'metodo',nullif(op->>'metodo',''),'riferimento',nullif(op->>'riferimento',''),'autore',attore,'dichiarata_at',statement_timestamp(),
   'richieste',coalesce(precedente->'richieste','{}'::jsonb)||jsonb_build_object(p_richiesta::text,jsonb_build_object('impronta',impronta,'stato',stato,'cumulativo',valore,'autore',attore,'registrata_at',statement_timestamp()))) ,
   revisione_debito=revisione_debito+1 WHERE id=d.id;
 END LOOP;
 RETURN jsonb_build_object('marker','ARTECNA_FORNITORI_DICHIARATI','confermate',jsonb_array_length(p_operazioni));
END;
$funzione$;
REVOKE ALL ON FUNCTION public.dichiara_pagamenti_fornitori(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dichiara_pagamenti_fornitori(uuid,jsonb) TO authenticated;
-- Le ACL/RLS e le RPC precedenti non vengono ampliate o sostituite.
DO $postcheck$
DECLARE corpo text; finale constant text:='SELECT md5(coalesce(string_agg(x,'''' ORDER BY x COLLATE "C"),'''')) FROM objects';
BEGIN
 IF EXISTS(
  (SELECT fonte,id,riga FROM pg_temp.fornitori_preserva EXCEPT ALL SELECT 'pagamenti',id::text,to_jsonb(d)-'dichiarazione_titolare' FROM public.pagamenti_fornitori d EXCEPT ALL SELECT 'fatture',id::text,to_jsonb(f) FROM public.fatture_fornitori f)
 ) THEN RAISE EXCEPTION 'STOP_PRESERVAZIONE_FORNITORI'; END IF;
 IF EXISTS(SELECT FROM public.pagamenti_fornitori WHERE dichiarazione_titolare IS NOT NULL) THEN RAISE EXCEPTION 'STOP_DICHIARAZIONI_ARTIFICIALI'; END IF;
 CREATE TEMP TABLE fornitori_catalogo_dopo(voce text) ON COMMIT DROP;
 SELECT btrim(prosrc,E' \r\n\t') INTO STRICT corpo FROM pg_proc WHERE oid='artecna_distruzione.hard_delete_catalog()'::regprocedure;
 EXECUTE 'INSERT INTO pg_temp.fornitori_catalogo_dopo '||left(corpo,length(corpo)-length(finale))||'SELECT x FROM objects';
 IF EXISTS(SELECT voce FROM pg_temp.fornitori_catalogo_prima EXCEPT ALL SELECT voce FROM pg_temp.fornitori_catalogo_dopo)
 OR EXISTS(SELECT voce FROM pg_temp.fornitori_catalogo_dopo WHERE voce<>'c:public.pagamenti_fornitori:dichiarazione_titolare:jsonb:false' AND voce NOT IN(SELECT voce FROM pg_temp.fornitori_catalogo_prima)) THEN RAISE EXCEPTION 'STOP_DELTA_CATALOGO_FORNITORI'; END IF;
 UPDATE artecna_distruzione.hard_delete_catalog_expected SET signature=artecna_distruzione.hard_delete_catalog();
END;
$postcheck$;
COMMIT;
