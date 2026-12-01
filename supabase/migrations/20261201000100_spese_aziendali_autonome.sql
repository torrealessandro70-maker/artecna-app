-- M2 locale: nessuna modifica alle tabelle legacy o alle relative ACL/RLS.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
DO $pre$ BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres' OR to_regprocedure('artecna_contabilita.autorizza_impresa(uuid)') IS NULL OR to_regprocedure('artecna_contabilita.impresa_corrente()') IS NULL THEN RAISE EXCEPTION 'STOP_M2_PREREQUISITI'; END IF;
 IF to_regclass('artecna_contabilita.spese_autonome') IS NOT NULL OR to_regprocedure('public.gestisci_spese_aziendali(text,uuid,bigint,jsonb)') IS NOT NULL THEN RAISE EXCEPTION 'STOP_M2_COLLISIONE'; END IF;
END $pre$;
CREATE TABLE artecna_contabilita.categorie_spese (
 id uuid PRIMARY KEY,impresa_id uuid NOT NULL REFERENCES artecna_contabilita.imprese_contabili(id),nome text NOT NULL CHECK(length(btrim(nome)) BETWEEN 1 AND 100 AND nome=btrim(nome)),archiviata boolean NOT NULL DEFAULT false,revisione bigint NOT NULL DEFAULT 0 CHECK(revisione BETWEEN 0 AND 9007199254740991),updated_by uuid NOT NULL,updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(impresa_id,nome));
CREATE TABLE artecna_contabilita.spese_autonome (
 id uuid PRIMARY KEY,impresa_id uuid NOT NULL REFERENCES artecna_contabilita.imprese_contabili(id),dati jsonb NOT NULL,revisione bigint NOT NULL DEFAULT 0 CHECK(revisione BETWEEN 0 AND 9007199254740991),archiviata boolean NOT NULL DEFAULT false,created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_by uuid NOT NULL,updated_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE artecna_contabilita.spese_storico(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,impresa_id uuid NOT NULL,oggetto uuid NOT NULL,tipo text NOT NULL,prima jsonb NOT NULL,registrato_at timestamptz NOT NULL DEFAULT clock_timestamp(),attore uuid NOT NULL);
ALTER TABLE artecna_contabilita.spese_storico ENABLE ROW LEVEL SECURITY;
ALTER TABLE artecna_contabilita.spese_storico FORCE ROW LEVEL SECURITY;
REVOKE ALL ON artecna_contabilita.spese_storico FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SEQUENCE artecna_contabilita.spese_storico_id_seq FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION artecna_contabilita.spese_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $audit$
BEGIN INSERT INTO artecna_contabilita.spese_storico(impresa_id,oggetto,tipo,prima,attore) VALUES(OLD.impresa_id,OLD.id,TG_TABLE_NAME,to_jsonb(OLD),artecna_guardie.utente_jwt_corrente()); RETURN NEW; END $audit$;
REVOKE ALL ON FUNCTION artecna_contabilita.spese_audit() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER spese_audit BEFORE UPDATE ON artecna_contabilita.spese_autonome FOR EACH ROW EXECUTE FUNCTION artecna_contabilita.spese_audit();
CREATE TRIGGER categorie_audit BEFORE UPDATE ON artecna_contabilita.categorie_spese FOR EACH ROW EXECUTE FUNCTION artecna_contabilita.spese_audit();
CREATE UNIQUE INDEX m2_fonte_unica ON artecna_contabilita.spese_autonome(impresa_id,(dati->>'fonte'),(dati->>'fonteId')) WHERE NOT archiviata AND dati->>'fonte' NOT IN('autonoma','spesa');
ALTER TABLE artecna_contabilita.categorie_spese ENABLE ROW LEVEL SECURITY;
ALTER TABLE artecna_contabilita.categorie_spese FORCE ROW LEVEL SECURITY;
ALTER TABLE artecna_contabilita.spese_autonome ENABLE ROW LEVEL SECURITY;
ALTER TABLE artecna_contabilita.spese_autonome FORCE ROW LEVEL SECURITY;
REVOKE ALL ON artecna_contabilita.categorie_spese,artecna_contabilita.spese_autonome FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.gestisci_spese_aziendali(p_operazione text,p_id uuid DEFAULT NULL,p_revisione bigint DEFAULT NULL,p_dati jsonb DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $m2$
DECLARE u uuid;i uuid;r artecna_contabilita.spese_autonome;c artecna_contabilita.categorie_spese;k text;v numeric;pag numeric;f text;fid uuid;ci uuid;ris jsonb;
BEGIN
 u:=artecna_guardie.utente_jwt_corrente();
 IF u IS NULL OR NOT EXISTS(SELECT FROM public.utenti_impresa x WHERE x.user_id=u AND x.attivo AND x.ruolo='titolare') THEN RAISE EXCEPTION 'Titolare attivo richiesto' USING ERRCODE='42501'; END IF;
 i:=artecna_contabilita.impresa_corrente();
 IF i IS NULL OR artecna_contabilita.autorizza_impresa(i) IS DISTINCT FROM u OR NOT EXISTS(SELECT FROM artecna_contabilita.operatori_contabili o JOIN artecna_contabilita.imprese_contabili a ON a.id=o.impresa_id WHERE o.user_id=u AND o.impresa_id=i AND o.attivo AND a.attiva) THEN RAISE EXCEPTION 'Impresa non autorizzata' USING ERRCODE='42501'; END IF;
 IF p_operazione='elenco' THEN
  IF (SELECT count(*) FROM artecna_contabilita.spese_storico WHERE impresa_id=i)>10000 THEN RAISE EXCEPTION 'Storico oltre limite: nessun troncamento' USING ERRCODE='54000'; END IF; IF (SELECT count(*) FROM artecna_contabilita.spese_autonome WHERE impresa_id=i)>5000 OR (SELECT count(*) FROM artecna_contabilita.categorie_spese WHERE impresa_id=i)>500 THEN RAISE EXCEPTION 'Archivio oltre limite: nessun troncamento' USING ERRCODE='54000'; END IF;
  RETURN jsonb_build_object('versione',1,'impresa',i,'spese',coalesce((SELECT jsonb_agg(dati||jsonb_build_object('id',id,'revisione',revisione,'archiviata',archiviata) ORDER BY id) FROM artecna_contabilita.spese_autonome WHERE impresa_id=i),'[]'::jsonb),'storico',coalesce((SELECT jsonb_agg(jsonb_build_object('oggetto',oggetto,'tipo',tipo,'prima',prima,'registrato_at',registrato_at) ORDER BY id) FROM artecna_contabilita.spese_storico WHERE impresa_id=i),'[]'::jsonb),'categorie',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'nome',nome,'archiviata',archiviata,'revisione',revisione,'personalizzata',true) ORDER BY nome,id) FROM artecna_contabilita.categorie_spese WHERE impresa_id=i),'[]'::jsonb));
 END IF;
 IF p_id IS NULL OR p_revisione IS NULL OR p_revisione<0 OR p_revisione>9007199254740990 THEN RAISE EXCEPTION 'Identità/revisione non valida' USING ERRCODE='22023'; END IF;
 -- Serializza le operazioni della sola impresa; nessun lock o privilegio sui registri legacy.
 PERFORM pg_advisory_xact_lock(hashtextextended('M2:'||i::text,0));
 IF p_operazione='categoria' THEN
  IF jsonb_typeof(p_dati)<>'object' OR NOT p_dati ?& ARRAY['nome','archiviata'] OR (SELECT count(*) FROM jsonb_object_keys(p_dati))<>2 OR jsonb_typeof(p_dati->'nome')<>'string' OR jsonb_typeof(p_dati->'archiviata')<>'boolean' OR length(btrim(p_dati->>'nome')) NOT BETWEEN 1 AND 100 OR p_dati->>'nome'<>btrim(p_dati->>'nome') OR p_dati->>'nome'=ANY(ARRAY['INPS titolare','INPS dipendenti','INAIL','Cassa Edile','Altri contributi del personale','Commercialista','Consulente del lavoro','IVA','IRPEF','Ritenute','F24','Imposte e tributi','Automezzi e carburante','Assicurazioni','Attrezzature','Manutenzioni','Sicurezza e formazione','Utenze','Software e abbonamenti','Commissioni bancarie','Altre spese']) THEN RAISE EXCEPTION 'Categoria non valida o riservata' USING ERRCODE='22023'; END IF;
  SELECT * INTO c FROM artecna_contabilita.categorie_spese WHERE id=p_id FOR UPDATE;
  IF FOUND THEN
   IF c.impresa_id<>i THEN RAISE EXCEPTION 'Categoria non autorizzata' USING ERRCODE='42501'; END IF;
   IF c.revisione<>p_revisione THEN RAISE EXCEPTION 'Categoria cambiata: rileggere' USING ERRCODE='40001'; END IF;
   UPDATE artecna_contabilita.categorie_spese SET nome=p_dati->>'nome',archiviata=(p_dati->>'archiviata')::boolean,revisione=revisione+1,updated_by=u,updated_at=clock_timestamp() WHERE id=p_id;
  ELSE
   IF p_revisione<>0 THEN RAISE EXCEPTION 'Categoria assente' USING ERRCODE='40001'; END IF;
   INSERT INTO artecna_contabilita.categorie_spese(id,impresa_id,nome,archiviata,updated_by) VALUES(p_id,i,p_dati->>'nome',(p_dati->>'archiviata')::boolean,u);
  END IF;
 ELSIF p_operazione IN('salva','archivia') THEN
  SELECT * INTO r FROM artecna_contabilita.spese_autonome WHERE id=p_id FOR UPDATE;
  IF FOUND AND r.impresa_id<>i THEN RAISE EXCEPTION 'Spesa non autorizzata' USING ERRCODE='42501'; END IF;
  IF p_operazione='archivia' THEN
   IF r.id IS NULL OR r.revisione<>p_revisione OR r.archiviata THEN RAISE EXCEPTION 'Spesa cambiata: rileggere' USING ERRCODE='40001'; END IF;
   IF EXISTS(SELECT FROM artecna_contabilita.spese_autonome WHERE NOT archiviata AND dati->>'fonte'='spesa' AND dati->>'fonteId'=p_id::text) THEN RAISE EXCEPTION 'Archivia prima le componenti collegate' USING ERRCODE='22023'; END IF; UPDATE artecna_contabilita.spese_autonome SET archiviata=true,revisione=revisione+1,updated_by=u,updated_at=clock_timestamp() WHERE id=p_id;
  ELSE
   IF p_dati IS NULL OR jsonb_typeof(p_dati)<>'object' OR NOT p_dati ?& ARRAY['categoria','descrizione','beneficiario','importo','dal','al','stato','pagato','scadenza','dataPagamento','cantiere','trattamento','metodo','riferimento','note','fonte','fonteId','documenti'] OR (SELECT count(*) FROM jsonb_object_keys(p_dati))<>18 THEN RAISE EXCEPTION 'Payload incompleto o riservato' USING ERRCODE='22023'; END IF;
   FOREACH k IN ARRAY ARRAY['categoria','descrizione','beneficiario','dal','al','stato','trattamento','metodo','riferimento','note','fonte'] LOOP IF jsonb_typeof(p_dati->k)<>'string' THEN RAISE EXCEPTION 'Campo testuale non valido' USING ERRCODE='22023'; END IF; END LOOP;
   IF length(btrim(p_dati->>'descrizione')) NOT BETWEEN 1 AND 500 OR length(p_dati->>'beneficiario')>200 OR length(p_dati->>'note')>2000 OR length(p_dati->>'metodo')>80 OR length(p_dati->>'riferimento')>300 THEN RAISE EXCEPTION 'Descrizione/dettagli non validi' USING ERRCODE='22023'; END IF;
   IF NOT(p_dati->>'categoria'=ANY(ARRAY['INPS titolare','INPS dipendenti','INAIL','Cassa Edile','Altri contributi del personale','Commercialista','Consulente del lavoro','IVA','IRPEF','Ritenute','F24','Imposte e tributi','Automezzi e carburante','Assicurazioni','Attrezzature','Manutenzioni','Sicurezza e formazione','Utenze','Software e abbonamenti','Commissioni bancarie','Altre spese']) OR EXISTS(SELECT FROM artecna_contabilita.categorie_spese WHERE impresa_id=i AND nome=p_dati->>'categoria' AND NOT archiviata) OR coalesce(r.dati->>'categoria'=p_dati->>'categoria',false)) THEN RAISE EXCEPTION 'Categoria non disponibile' USING ERRCODE='22023'; END IF;
   IF jsonb_typeof(p_dati->'importo')<>'number' OR p_dati->>'importo'!~'^[0-9]+$' THEN RAISE EXCEPTION 'Importo in centesimi richiesto' USING ERRCODE='22023'; END IF;
   v:=(p_dati->>'importo')::numeric;pag:=(p_dati->>'pagato')::numeric;
   IF v<=0 OR v>99999999999999 OR (p_dati->'pagato'<>'null'::jsonb AND (jsonb_typeof(p_dati->'pagato')<>'number' OR p_dati->>'pagato'!~'^[0-9]+$' OR pag<0 OR pag>v)) THEN RAISE EXCEPTION 'Importo/pagato non valido' USING ERRCODE='22023'; END IF;
   IF p_dati->>'stato' NOT IN('Da verificare','Non pagata','Parzialmente pagata','Interamente pagata') OR p_dati->>'trattamento' NOT IN('da_classificare','costo_gestionale','tributo') OR (p_dati->>'stato'='Da verificare' AND pag IS NOT NULL) OR (p_dati->>'stato'='Non pagata' AND pag IS DISTINCT FROM 0) OR (p_dati->>'stato'='Interamente pagata' AND pag IS DISTINCT FROM v) OR (p_dati->>'stato'='Parzialmente pagata' AND (pag IS NULL OR pag<=0 OR pag>=v)) THEN RAISE EXCEPTION 'Stato/pagato incoerente' USING ERRCODE='22023'; END IF;
   FOREACH k IN ARRAY ARRAY['dal','al','scadenza','dataPagamento'] LOOP
    IF p_dati->k<>'null'::jsonb THEN IF jsonb_typeof(p_dati->k)<>'string' OR p_dati->>k!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR to_char((p_dati->>k)::date,'YYYY-MM-DD')<>p_dati->>k THEN RAISE EXCEPTION 'Data non valida' USING ERRCODE='22023'; END IF; END IF;
   END LOOP;
   IF p_dati->'dal'='null'::jsonb OR p_dati->'al'='null'::jsonb OR (p_dati->>'dal')::date>(p_dati->>'al')::date OR (p_dati->'dataPagamento'<>'null'::jsonb AND coalesce(pag,0)<=0) THEN RAISE EXCEPTION 'Periodo/pagamento non valido' USING ERRCODE='22023'; END IF;
   IF jsonb_typeof(p_dati->'documenti')<>'array' OR jsonb_array_length(p_dati->'documenti')>10 OR (SELECT count(*) FROM jsonb_array_elements_text(p_dati->'documenti'))<>(SELECT count(DISTINCT value) FROM jsonb_array_elements_text(p_dati->'documenti')) THEN RAISE EXCEPTION 'Allegati non validi' USING ERRCODE='22023'; END IF;
   PERFORM d.id FROM artecna_contabilita.documenti_fiscali d WHERE d.id IN(SELECT value::uuid FROM jsonb_array_elements_text(p_dati->'documenti')) AND EXISTS(SELECT FROM artecna_contabilita.operatori_contabili o WHERE o.user_id=d.created_by AND o.impresa_id=i) ORDER BY d.id FOR SHARE; IF EXISTS(SELECT FROM jsonb_array_elements_text(p_dati->'documenti') a WHERE NOT EXISTS(SELECT FROM artecna_contabilita.documenti_fiscali d WHERE d.id=a.value::uuid AND EXISTS(SELECT FROM artecna_contabilita.operatori_contabili o WHERE o.user_id=d.created_by AND o.impresa_id=i AND (SELECT count(DISTINCT impresa_id) FROM artecna_contabilita.operatori_contabili WHERE user_id=d.created_by)=1) AND d.caricato_at IS NOT NULL AND d.archiviata_at IS NULL)) THEN RAISE EXCEPTION 'Documento non autorizzato o non caricato' USING ERRCODE='42501'; END IF;
   ci:=(p_dati->>'cantiere')::uuid; IF ci IS NOT NULL THEN PERFORM id FROM public.cantieri WHERE id=ci AND contabilita_impresa_id=i FOR SHARE; END IF;
   IF ci IS NOT NULL AND NOT EXISTS(SELECT FROM public.cantieri WHERE id=ci AND contabilita_impresa_id=i) THEN RAISE EXCEPTION 'Cantiere non autorizzato' USING ERRCODE='42501'; END IF;
   f:=p_dati->>'fonte';fid:=(p_dati->>'fonteId')::uuid;
   IF f='autonoma' THEN IF fid IS NOT NULL THEN RAISE EXCEPTION 'Fonte incoerente'; END IF;
   ELSIF f='fattura_fornitore' THEN PERFORM id FROM public.fatture_fornitori WHERE id=fid AND (SELECT count(*) FROM artecna_contabilita.imprese_contabili)=1 FOR SHARE;
    IF NOT EXISTS(SELECT FROM public.fatture_fornitori WHERE id=fid AND (SELECT count(*) FROM artecna_contabilita.imprese_contabili)=1) THEN RAISE EXCEPTION 'Fonte non autorizzata' USING ERRCODE='42501'; END IF;
   ELSIF f='pagamento_operaio' THEN PERFORM id FROM public.pagamenti_operai WHERE id=fid AND (SELECT count(*) FROM artecna_contabilita.imprese_contabili)=1 FOR SHARE;
    IF NOT EXISTS(SELECT FROM public.pagamenti_operai p WHERE p.id=fid AND (SELECT count(*) FROM artecna_contabilita.imprese_contabili)=1) THEN RAISE EXCEPTION 'Fonte non autorizzata' USING ERRCODE='42501'; END IF;
   ELSIF f='scadenza' THEN PERFORM id FROM artecna_contabilita.scadenze_fiscali WHERE id=fid AND created_by=u AND archiviata_at IS NULL FOR SHARE;
    IF NOT EXISTS(SELECT FROM artecna_contabilita.scadenze_fiscali WHERE id=fid AND created_by=u AND archiviata_at IS NULL AND (SELECT count(DISTINCT impresa_id) FROM artecna_contabilita.operatori_contabili WHERE user_id=u)=1) THEN RAISE EXCEPTION 'Scadenza non autorizzata' USING ERRCODE='42501'; END IF;
   ELSIF f='spesa' THEN
    IF fid=p_id OR NOT EXISTS(SELECT FROM artecna_contabilita.spese_autonome WHERE id=fid AND impresa_id=i AND NOT archiviata AND dati->>'fonte'='autonoma') THEN RAISE EXCEPTION 'Collegamento F24/spesa non valido' USING ERRCODE='22023'; END IF;
   ELSE RAISE EXCEPTION 'Fonte non valida' USING ERRCODE='22023'; END IF;
   IF f<>'autonoma' AND fid IS NULL THEN RAISE EXCEPTION 'Identità fonte necessaria' USING ERRCODE='22023'; END IF;
   IF r.id IS NULL THEN
    IF p_revisione<>0 THEN RAISE EXCEPTION 'Spesa assente' USING ERRCODE='40001'; END IF;
    INSERT INTO artecna_contabilita.spese_autonome(id,impresa_id,dati,created_by,updated_by) VALUES(p_id,i,p_dati,u,u);
   ELSE
    IF r.revisione<>p_revisione OR r.archiviata THEN
     IF r.dati=p_dati AND NOT r.archiviata AND r.revisione=p_revisione+1 THEN RETURN jsonb_build_object('id',r.id,'revisione',r.revisione); END IF;
     RAISE EXCEPTION 'Spesa cambiata: rileggere' USING ERRCODE='40001';
    END IF;
    IF r.dati=p_dati THEN RETURN jsonb_build_object('id',r.id,'revisione',r.revisione); END IF;
    IF EXISTS(SELECT FROM artecna_contabilita.spese_autonome WHERE impresa_id=i AND NOT archiviata AND dati->>'fonte'='spesa' AND dati->>'fonteId'=p_id::text) AND f<>'autonoma' THEN RAISE EXCEPTION 'Spesa con componenti: mantenere la fonte autonoma' USING ERRCODE='22023'; END IF;
    UPDATE artecna_contabilita.spese_autonome SET dati=p_dati,revisione=revisione+1,updated_by=u,updated_at=clock_timestamp() WHERE id=p_id;
   END IF;
  END IF;
 ELSE RAISE EXCEPTION 'Operazione non consentita' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('id',p_id);
END $m2$;
REVOKE ALL ON FUNCTION public.gestisci_spese_aziendali(text,uuid,bigint,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.gestisci_spese_aziendali(text,uuid,bigint,jsonb) TO authenticated;
-- Rifiuta ACL aggiuntive provenienti dai default: non amplia i privilegi legacy.
DO $acl$ BEGIN
 IF EXISTS(SELECT FROM pg_class c,LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid IN('artecna_contabilita.spese_autonome'::regclass,'artecna_contabilita.categorie_spese'::regclass,'artecna_contabilita.spese_storico'::regclass,'artecna_contabilita.spese_storico_id_seq'::regclass) AND a.grantee<>c.relowner) OR EXISTS(SELECT FROM pg_proc p,LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE p.oid='public.gestisci_spese_aziendali(text,uuid,bigint,jsonb)'::regprocedure AND a.grantee NOT IN(p.proowner,'authenticated'::regrole)) THEN RAISE EXCEPTION 'STOP_M2_ACL_INATTESE'; END IF;
END $acl$;
-- Protegge anche gli originali collegati, senza concedere privilegi né cambiare le guardie legacy.
CREATE FUNCTION artecna_contabilita.spese_proteggi_originali() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $riferimenti$
BEGIN
 IF EXISTS(SELECT FROM artecna_contabilita.spese_autonome s WHERE
  (TG_TABLE_NAME='cantieri' AND s.dati->>'cantiere'=OLD.id::text)
  OR (TG_TABLE_NAME='fatture_fornitori' AND s.dati->>'fonte'='fattura_fornitore' AND s.dati->>'fonteId'=OLD.id::text)
  OR (TG_TABLE_NAME='pagamenti_operai' AND s.dati->>'fonte'='pagamento_operaio' AND s.dati->>'fonteId'=OLD.id::text)
  OR (TG_TABLE_NAME='scadenze_fiscali' AND s.dati->>'fonte'='scadenza' AND s.dati->>'fonteId'=OLD.id::text)
  OR (TG_TABLE_NAME='documenti_fiscali' AND s.dati->'documenti' ? OLD.id::text))
 THEN RAISE EXCEPTION 'Originale collegato a spese aziendali: preservare lo storico' USING ERRCODE='23503'; END IF;
 RETURN OLD;
END $riferimenti$;
REVOKE ALL ON FUNCTION artecna_contabilita.spese_proteggi_originali() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER m2_spese_originali BEFORE DELETE ON public.cantieri FOR EACH ROW EXECUTE FUNCTION artecna_contabilita.spese_proteggi_originali();
CREATE TRIGGER m2_spese_originali BEFORE DELETE ON public.fatture_fornitori FOR EACH ROW EXECUTE FUNCTION artecna_contabilita.spese_proteggi_originali();
CREATE TRIGGER m2_spese_originali BEFORE DELETE ON public.pagamenti_operai FOR EACH ROW EXECUTE FUNCTION artecna_contabilita.spese_proteggi_originali();
CREATE TRIGGER m2_spese_originali BEFORE DELETE ON artecna_contabilita.scadenze_fiscali FOR EACH ROW EXECUTE FUNCTION artecna_contabilita.spese_proteggi_originali();
CREATE TRIGGER m2_spese_originali BEFORE DELETE ON artecna_contabilita.documenti_fiscali FOR EACH ROW EXECUTE FUNCTION artecna_contabilita.spese_proteggi_originali();
DO $finale$ BEGIN
 IF EXISTS(SELECT FROM pg_proc p,LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE p.oid IN('artecna_contabilita.spese_audit()'::regprocedure,'artecna_contabilita.spese_proteggi_originali()'::regprocedure) AND a.grantee<>p.proowner) THEN RAISE EXCEPTION 'STOP_M2_GUARDIE_ACL'; END IF;
 IF EXISTS(SELECT FROM pg_proc p WHERE p.oid IN('public.gestisci_spese_aziendali(text,uuid,bigint,jsonb)'::regprocedure,'artecna_contabilita.spese_audit()'::regprocedure,'artecna_contabilita.spese_proteggi_originali()'::regprocedure) AND (NOT p.prosecdef OR p.proowner<>'postgres'::regrole OR p.proconfig<>ARRAY['search_path=pg_catalog, pg_temp'])) THEN RAISE EXCEPTION 'STOP_M2_ATTRIBUTI'; END IF;
END $finale$;
COMMIT;
