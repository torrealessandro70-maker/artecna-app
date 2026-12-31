-- Interventi su chiamata. Solo nuove revisioni private, senza riscrivere gli XML
-- o le assegnazioni di origine. Nessun movimento di cassa o documento fiscale.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='120s';
DO $pre$
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres'
    OR to_regprocedure('artecna_guardie.impresa_spese_personali()') IS NULL
    OR to_regprocedure('artecna_contabilita.registra_spesa_personale(uuid,uuid,uuid,uuid,integer,text,text,numeric,numeric,numeric,numeric,text,numeric,numeric,text)') IS NULL
    OR to_regclass('public.spese_impresa') IS NULL
    OR (SELECT count(*) FROM pg_trigger WHERE tgfoid='artecna_guardie.proteggi_spese_personali()'::regprocedure
        AND tgenabled IN ('O','A') AND NOT tgisinternal)<>7 THEN
   RAISE EXCEPTION 'Verificare il registro delle spese personali e le sue protezioni';
 END IF;
END $pre$;

CREATE TABLE artecna_contabilita.interventi_chiamata (
 impresa_id uuid NOT NULL, id uuid NOT NULL, revisione integer NOT NULL CHECK(revisione>0),
 numero text NOT NULL, autore uuid NOT NULL, registrato timestamptz NOT NULL,
 giorno date NOT NULL CHECK(giorno BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 cliente text NOT NULL CHECK(cliente ~ '[^[:space:]]' AND length(cliente)<=160),
 indirizzo text NOT NULL CHECK(length(indirizzo)<=250),
 telefono text NOT NULL CHECK(length(telefono)<=60),
 descrizione text NOT NULL CHECK(descrizione ~ '[^[:space:]]' AND length(descrizione)<=1000),
 ore numeric NOT NULL CHECK(ore BETWEEN 0 AND 9999.99 AND ore=round(ore,2)),
 costo_ora numeric NOT NULL CHECK(costo_ora BETWEEN 0 AND 999999999.99 AND costo_ora=round(costo_ora,2)),
 tariffa numeric NOT NULL CHECK(tariffa BETWEEN 0 AND 999999999.99 AND tariffa=round(tariffa,2)),
 diritto numeric NOT NULL CHECK(diritto BETWEEN 0 AND 999999999.99 AND diritto=round(diritto,2)),
 prezzo numeric CHECK(prezzo BETWEEN 0 AND 999999999.99 AND prezzo=round(prezzo,2)),
 stato text NOT NULL CHECK(stato IN ('da_eseguire','da_fatturare','fatturato','incassato')),
 fattura text NOT NULL CHECK(length(fattura)<=100),
 note text NOT NULL CHECK(length(note)<=2000),
 PRIMARY KEY(impresa_id,id,revisione)
);
CREATE UNIQUE INDEX interventi_numero ON artecna_contabilita.interventi_chiamata(impresa_id,numero) WHERE revisione=1;

-- Annullare aggiunge un evento, mantenendo identificativo, autore, importi e origine.
CREATE TABLE artecna_contabilita.materiali_chiamata (
 impresa_id uuid NOT NULL, id uuid NOT NULL, annullato boolean NOT NULL, autore uuid NOT NULL,
 intervento_id uuid NOT NULL, fattura_id uuid NOT NULL, riga_id uuid NOT NULL,
 descrizione text NOT NULL, unita text NOT NULL, data timestamptz NOT NULL,
 originale numeric NOT NULL CHECK(originale>0 AND originale<=9000000000 AND originale=round(originale,6)),
 quantita numeric NOT NULL CHECK(quantita>0 AND quantita<=originale AND quantita=round(quantita,6)),
 costo numeric NOT NULL CHECK(costo BETWEEN 0 AND 9000000000000 AND costo=round(costo,2)),
 ricarico numeric NOT NULL CHECK(ricarico BETWEEN 0 AND 1000 AND ricarico=round(ricarico,2)),
 origine text NOT NULL CHECK(origine IN ('personale','libera')),
 PRIMARY KEY(impresa_id,id,annullato)
);
CREATE INDEX materiali_chiamata_riga ON artecna_contabilita.materiali_chiamata(impresa_id,riga_id,id);
ALTER TABLE artecna_contabilita.interventi_chiamata ENABLE ROW LEVEL SECURITY;
ALTER TABLE artecna_contabilita.materiali_chiamata ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON artecna_contabilita.interventi_chiamata,artecna_contabilita.materiali_chiamata
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION artecna_guardie.storico_chiamata() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 RAISE EXCEPTION 'Lo storico degli interventi è immutabile' USING ERRCODE='23514';
END $$;
CREATE TRIGGER storico_immutabile BEFORE UPDATE OR DELETE OR TRUNCATE ON artecna_contabilita.interventi_chiamata
 FOR EACH STATEMENT EXECUTE FUNCTION artecna_guardie.storico_chiamata();
CREATE TRIGGER storico_immutabile BEFORE UPDATE OR DELETE OR TRUNCATE ON artecna_contabilita.materiali_chiamata
 FOR EACH STATEMENT EXECUTE FUNCTION artecna_guardie.storico_chiamata();

-- Il solo punto d'accesso esterno è il gruppo di RPC più sotto.
CREATE FUNCTION artecna_contabilita.quote_chiamata(i uuid,r uuid)
RETURNS SETOF artecna_contabilita.materiali_chiamata LANGUAGE sql STABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT DISTINCT ON (id) * FROM artecna_contabilita.materiali_chiamata
 WHERE impresa_id=i AND (r IS NULL OR riga_id=r) ORDER BY id,annullato DESC
$$;

-- Il writer delle spese acquisisce già lo stesso lock sulla riga della fattura.
-- Impedisce anche ai client precedenti di ripristinare una riga impegnata.
CREATE FUNCTION artecna_guardie.blocca_ripristino_chiamata() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF EXISTS (SELECT FROM artecna_contabilita.quote_chiamata(NEW.impresa_id,NEW.riga_id) WHERE NOT annullato) THEN
   RAISE EXCEPTION 'Annulla prima i trasferimenti agli interventi su chiamata.' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER blocca_ripristino_chiamata BEFORE INSERT ON artecna_contabilita.spese_personali_righe
 FOR EACH ROW EXECUTE FUNCTION artecna_guardie.blocca_ripristino_chiamata();

CREATE FUNCTION public.leggi_interventi_chiamata() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid:=artecna_guardie.impresa_spese_personali();
BEGIN
 RETURN jsonb_build_object(
   'interventi',(SELECT coalesce(jsonb_agg(to_jsonb(t)-'impresa_id'-'autore'-'registrato' ORDER BY giorno DESC,numero DESC),'[]'::jsonb)
     FROM (SELECT DISTINCT ON (id) * FROM artecna_contabilita.interventi_chiamata
           WHERE impresa_id=i ORDER BY id,revisione DESC) t),
   'materiali',(SELECT coalesce(jsonb_agg(to_jsonb(m)-'impresa_id'-'autore' ORDER BY data DESC,id),'[]'::jsonb)
     FROM artecna_contabilita.quote_chiamata(i,NULL) m)
 );
END $$;

-- Breve serializzazione solo tra writer del registro, senza lock su altre imprese.
CREATE FUNCTION artecna_contabilita.prossima_chiamata(i uuid,k uuid,attesa integer,materiale boolean)
RETURNS artecna_contabilita.interventi_chiamata LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE v artecna_contabilita.interventi_chiamata;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' OR k IS NULL
    OR NOT pg_try_advisory_xact_lock(hashtextextended('interventi:'||i,0)) THEN
   RAISE EXCEPTION 'Apri nuovamente gli interventi prima di salvare.' USING ERRCODE='40001';
 END IF;
 SELECT * INTO v FROM artecna_contabilita.interventi_chiamata
 WHERE impresa_id=i AND id=k ORDER BY revisione DESC LIMIT 1;
 IF coalesce(v.revisione,0) IS DISTINCT FROM attesa OR (materiale AND v.id IS NULL) THEN
   RAISE EXCEPTION 'Intervento cambiato. Aggiorna i dati prima di salvare.' USING ERRCODE='40001';
 END IF;
 IF materiale AND v.stato IN ('fatturato','incassato') THEN
   RAISE EXCEPTION 'Materiali bloccati per interventi fatturati o incassati.' USING ERRCODE='23514';
 END IF;
 v.impresa_id:=i; v.id:=k; v.revisione:=attesa+1;
 v.autore:=artecna_guardie.utente_jwt_corrente(); v.registrato:=clock_timestamp();
 RETURN v;
END $$;

CREATE FUNCTION public.salva_intervento_chiamata(p_dati jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid:=artecna_guardie.impresa_spese_personali();
 v artecna_contabilita.interventi_chiamata; n text;
BEGIN
 v:=artecna_contabilita.prossima_chiamata(i,(p_dati->>'id')::uuid,(p_dati->>'revisione')::integer,false);
 IF (p_dati->>'giorno') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
   RAISE EXCEPTION 'Data non valida' USING ERRCODE='22023';
 END IF;
 v.giorno:=(p_dati->>'giorno')::date;
 IF v.revisione=1 THEN
   SELECT (count(*)+1)::text INTO n FROM artecna_contabilita.interventi_chiamata
   WHERE impresa_id=i AND revisione=1 AND extract(year FROM giorno)=extract(year FROM v.giorno);
   v.numero:='INT-'||to_char(v.giorno,'YYYY')||'-'||lpad(n,greatest(3,length(n)),'0');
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

CREATE FUNCTION public.assegna_materiale_chiamata(p_dati jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid:=artecna_guardie.impresa_spese_personali();
 v artecna_contabilita.interventi_chiamata; m artecna_contabilita.materiali_chiamata;
 s artecna_contabilita.spese_personali_righe; r public.fatture_fornitori_righe;
 f public.fatture_fornitori; usata numeric; speso numeric; residuo numeric; origine_attiva text;
BEGIN
 v:=artecna_contabilita.prossima_chiamata(i,(p_dati->>'intervento_id')::uuid,(p_dati->>'revisione')::integer,true);
 m.id:=(p_dati->>'id')::uuid; m.impresa_id:=i; m.intervento_id:=v.id; m.autore:=v.autore;
 m.fattura_id:=(p_dati->>'fattura_id')::uuid; m.riga_id:=(p_dati->>'riga_id')::uuid;
 m.quantita:=(p_dati->>'quantita')::numeric; m.ricarico:=(p_dati->>'ricarico')::numeric;
 m.annullato:=false; m.data:=v.registrato;
 SELECT * INTO f FROM public.fatture_fornitori WHERE id=m.fattura_id FOR SHARE NOWAIT;
 SELECT * INTO r FROM public.fatture_fornitori_righe WHERE id=m.riga_id AND fattura_id=m.fattura_id FOR UPDATE NOWAIT;
 IF f.id IS NULL OR r.id IS NULL THEN
   RAISE EXCEPTION 'Verifica il riferimento alla riga della fattura.' USING ERRCODE='22023';
 END IF;
 SELECT * INTO s FROM artecna_contabilita.spese_personali_righe
 WHERE impresa_id=i AND riga_id=r.id ORDER BY revisione DESC LIMIT 1;
 SELECT coalesce(sum(quantita),0),coalesce(sum(costo),0),min(origine) INTO usata,speso,origine_attiva
 FROM artecna_contabilita.quote_chiamata(i,r.id) WHERE NOT annullato;
 IF (p_dati->>'personale')::integer IS DISTINCT FROM coalesce(s.revisione,0)
    OR (s.revisione IS NOT NULL AND s.fattura_id<>f.id)
    OR (p_dati->>'usata')::numeric IS DISTINCT FROM usata
    OR (p_dati->>'originale')::numeric IS DISTINCT FROM r.quantita
    OR (abs((p_dati->>'totale')::numeric-r.totale_riga)<=0.000001) IS NOT TRUE THEN
   RAISE EXCEPTION 'Riga modificata. Riapri la fattura per controllare i dati.' USING ERRCODE='40001';
 END IF;
 IF upper(btrim(f.tipo_documento))='TD04' OR upper(btrim(artecna_guardie.nc_tipo(f.id)))='TD04'
    OR r.categoria_economica='storno_escluso' OR r.prezzo_unitario<0
    OR (r.totale_riga>0 AND r.totale_riga<=9000000000000
        AND r.quantita<=9000000000 AND r.quantita=round(r.quantita,6)
        AND m.quantita>0 AND m.quantita<=r.quantita-usata AND m.quantita=round(m.quantita,6)) IS NOT TRUE THEN
   RAISE EXCEPTION 'Verifica quantità residua e importo. Esclusi storni e note di credito.' USING ERRCODE='23514';
 END IF;
 IF EXISTS (SELECT FROM public.fornitori_rettifiche WHERE origine_riga_id=r.id OR nota_riga_id=r.id)
    OR EXISTS (SELECT FROM artecna_addebiti.richieste WHERE fattura_riga_id=r.id)
    OR EXISTS (SELECT FROM artecna_addebiti.righe_gruppo WHERE fattura_riga_id=r.id)
    OR EXISTS (SELECT FROM public.economia_righe WHERE fattura_riga_id=r.id)
    OR EXISTS (SELECT FROM artecna_contabilita.archivio_quote WHERE fattura_riga_id=r.id)
    OR EXISTS (SELECT FROM public.spese_impresa WHERE riga_fattura_id=r.id OR (fattura_id=f.id AND riga_fattura_id IS NULL)) THEN
   RAISE EXCEPTION 'Riga collegata a un altro costo, rettifica o addebito.' USING ERRCODE='23514';
 END IF;
 IF s.tipo='personale' THEN
   m.origine:='personale';
 ELSIF ((s.tipo IS NULL OR s.tipo='ripristina') AND usata=0
        OR (s.tipo='da_verificare' AND origine_attiva='libera'))
    AND coalesce(r.categoria_economica,'') IN ('','materiale_cantiere','attrezzo_ditta','magazzino')
    AND artecna_guardie.materiali_fattura_totale(r.id)=0 THEN
   m.origine:='libera';
   IF usata=0 THEN
     -- Riserva la riga anche nei client precedenti tramite le sette protezioni esistenti.
     PERFORM artecna_contabilita.registra_spesa_personale(i,v.autore,f.id,r.id,coalesce(s.revisione,0),
       'da_verificare','Interventi su chiamata',0,NULL,NULL,NULL,'Riga riservata ai materiali degli interventi.',
       0,r.totale_riga,r.categoria_economica);
   END IF;
 ELSE
   RAISE EXCEPTION 'Trasferisci solo righe libere o classificate come personali.' USING ERRCODE='23514';
 END IF;
 m.originale:=r.quantita; m.descrizione:=coalesce(r.descrizione,''); m.unita:=coalesce(r.unita_misura,'');
 -- Il prezzo di costo è proporzionale alla quota ancora disponibile, mai al ricarico cliente.
 -- Stessa normalizzazione dei decimali XML usata nell'anteprima. La divisione intera
 -- sui centesimi evita un doppio arrotondamento per le quantità frazionarie.
 residuo:=round(round(r.totale_riga*100,6))/100-speso;
 m.costo:=div(200*residuo*m.quantita+(r.quantita-usata),2*(r.quantita-usata))/100;
 IF m.costo IS DISTINCT FROM (p_dati->>'costo')::numeric THEN
   RAISE EXCEPTION 'Costo della quota cambiato. Controlla la nuova anteprima.' USING ERRCODE='40001';
 END IF;
 IF s.uscita>residuo-m.costo THEN
   RAISE EXCEPTION 'Verifica la quota privata pagata dal conto aziendale prima di trasferire il materiale.' USING ERRCODE='23514';
 END IF;
 INSERT INTO artecna_contabilita.materiali_chiamata SELECT m.*;
 INSERT INTO artecna_contabilita.interventi_chiamata SELECT v.*;
 RETURN to_jsonb(m)-'impresa_id'-'autore';
END $$;

CREATE FUNCTION public.annulla_materiale_chiamata(p_id uuid,p_revisione integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE i uuid:=artecna_guardie.impresa_spese_personali();
 v artecna_contabilita.interventi_chiamata; m artecna_contabilita.materiali_chiamata;
 s artecna_contabilita.spese_personali_righe; r public.fatture_fornitori_righe;
BEGIN
 SELECT * INTO m FROM artecna_contabilita.materiali_chiamata
 WHERE impresa_id=i AND id=p_id AND NOT annullato;
 IF m.id IS NULL THEN RAISE EXCEPTION 'Trasferimento non disponibile' USING ERRCODE='22023'; END IF;
 v:=artecna_contabilita.prossima_chiamata(i,m.intervento_id,p_revisione,true);
 IF EXISTS (SELECT FROM artecna_contabilita.materiali_chiamata WHERE impresa_id=i AND id=p_id AND annullato) THEN
   RAISE EXCEPTION 'Trasferimento già annullato' USING ERRCODE='40001';
 END IF;
 PERFORM 1 FROM public.fatture_fornitori WHERE id=m.fattura_id FOR SHARE NOWAIT;
 SELECT * INTO r FROM public.fatture_fornitori_righe WHERE id=m.riga_id AND fattura_id=m.fattura_id FOR UPDATE NOWAIT;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Riga non disponibile' USING ERRCODE='40001'; END IF;
 m.annullato:=true; m.data:=v.registrato; m.autore:=v.autore;
 INSERT INTO artecna_contabilita.materiali_chiamata SELECT m.*;
 IF m.origine='libera' AND NOT EXISTS (
   SELECT FROM artecna_contabilita.quote_chiamata(i,r.id) WHERE NOT annullato
 ) THEN
   SELECT * INTO s FROM artecna_contabilita.spese_personali_righe
   WHERE impresa_id=i AND riga_id=r.id ORDER BY revisione DESC LIMIT 1;
   IF s.tipo IS DISTINCT FROM 'da_verificare' THEN
     RAISE EXCEPTION 'Verifica la classificazione della riga' USING ERRCODE='40001';
   END IF;
   PERFORM artecna_contabilita.registra_spesa_personale(i,v.autore,m.fattura_id,r.id,s.revisione,
     'ripristina','Interventi su chiamata',NULL,NULL,NULL,NULL,'Annullato l’ultimo trasferimento. Riga libera.',
     0,r.totale_riga,r.categoria_economica);
 END IF;
 INSERT INTO artecna_contabilita.interventi_chiamata SELECT v.*;
 RETURN to_jsonb(m)-'impresa_id'-'autore';
END $$;

REVOKE ALL ON FUNCTION
 artecna_guardie.storico_chiamata(),
 artecna_guardie.blocca_ripristino_chiamata(),
 artecna_contabilita.quote_chiamata(uuid,uuid),
 artecna_contabilita.prossima_chiamata(uuid,uuid,integer,boolean),
 public.leggi_interventi_chiamata(),
 public.salva_intervento_chiamata(jsonb),
 public.assegna_materiale_chiamata(jsonb),
 public.annulla_materiale_chiamata(uuid,integer)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION
 public.leggi_interventi_chiamata(),
 public.salva_intervento_chiamata(jsonb),
 public.assegna_materiale_chiamata(jsonb),
 public.annulla_materiale_chiamata(uuid,integer)
 TO authenticated;
COMMIT;
