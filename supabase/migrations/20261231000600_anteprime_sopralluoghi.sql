-- Derivati privati, separati dalle foto originali e dal catalogo di eliminazione.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
DO $pre$
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres'
  OR to_regprocedure('artecna_guardie.impresa_spese_personali()') IS NULL
  OR NOT has_table_privilege('authenticated','public.foto_sopralluogo','SELECT') THEN
   RAISE EXCEPTION 'Verificare i permessi delle foto e il controllo del titolare';
 END IF;
END $pre$;

CREATE SCHEMA artecna_anteprime;
REVOKE ALL ON SCHEMA artecna_anteprime FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA artecna_anteprime TO authenticated;

-- L'archivio storico non ha impresa_id. Stessa guardia del registro interventi:
-- un'unica impresa e titolare autorizzato. Non espone dati del registro.
CREATE FUNCTION artecna_anteprime.impresa_autorizzata() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT artecna_guardie.impresa_spese_personali()
$$;
REVOKE ALL ON FUNCTION artecna_anteprime.impresa_autorizzata() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION artecna_anteprime.impresa_autorizzata() TO authenticated;

CREATE TABLE artecna_anteprime.foto (
 impresa uuid NOT NULL, utente uuid NOT NULL, foto_id uuid NOT NULL, sopralluogo_id uuid NOT NULL,
 versione text NOT NULL CHECK(versione ~ '^[0-9a-f]{64}$'),
 webp bytea NOT NULL CHECK (octet_length(webp) BETWEEN 20 AND 49152 AND
   substring(webp from 1 for 4)=decode('52494646','hex') AND substring(webp from 9 for 4)=decode('57454250','hex')),
 creata timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(impresa,utente,foto_id)
);
ALTER TABLE artecna_anteprime.foto ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON artecna_anteprime.foto FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON artecna_anteprime.foto TO authenticated;
CREATE POLICY propria ON artecna_anteprime.foto TO authenticated
 USING (utente=(SELECT auth.uid()) AND impresa=(SELECT artecna_anteprime.impresa_autorizzata()))
 WITH CHECK (utente=(SELECT auth.uid()) AND impresa=(SELECT artecna_anteprime.impresa_autorizzata()));

-- Controlla sempre che l'originale sia ancora leggibile e identico. Un cambio
-- di foto con lo stesso id non può riutilizzare la vecchia miniatura.
CREATE FUNCTION public.leggi_anteprima_sopralluogo(p_foto uuid,p_sopralluogo uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on AS $$
DECLARE azienda uuid:=artecna_anteprime.impresa_autorizzata(); immagine text; firma text; mini bytea;
BEGIN
 SELECT f.immagine_base64 INTO immagine FROM public.foto_sopralluogo f
 WHERE f.id=p_foto AND f.sopralluogo_id=p_sopralluogo;
 IF immagine IS NULL OR octet_length(immagine) NOT BETWEEN 1 AND 33554432 THEN RETURN NULL; END IF;
 firma:=encode(sha256(convert_to(immagine,'UTF8')),'hex');
 SELECT webp INTO mini FROM artecna_anteprime.foto
 WHERE impresa=azienda AND utente=auth.uid() AND foto_id=p_foto AND sopralluogo_id=p_sopralluogo AND versione=firma;
 IF mini IS NOT NULL THEN RETURN jsonb_build_object('webp',encode(mini,'base64')); END IF;
 RETURN jsonb_build_object('versione',firma,'originale',immagine);
END $$;

CREATE FUNCTION public.salva_anteprima_sopralluogo(p_foto uuid,p_sopralluogo uuid,p_versione text,p_webp text) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,pg_temp SET row_security=on AS $$
DECLARE azienda uuid:=artecna_anteprime.impresa_autorizzata();
BEGIN
 IF p_webp IS NULL OR octet_length(p_webp)>65536 OR p_versione IS NULL OR p_versione !~ '^[0-9a-f]{64}$'
 THEN RAISE EXCEPTION 'Miniatura non valida' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS (SELECT FROM public.foto_sopralluogo f WHERE f.id=p_foto AND f.sopralluogo_id=p_sopralluogo
   AND encode(sha256(convert_to(f.immagine_base64,'UTF8')),'hex')=p_versione) THEN RETURN false; END IF;
 INSERT INTO artecna_anteprime.foto (impresa,utente,foto_id,sopralluogo_id,versione,webp)
 VALUES(azienda,auth.uid(),p_foto,p_sopralluogo,p_versione,decode(p_webp,'base64'))
 ON CONFLICT(impresa,utente,foto_id) DO UPDATE SET sopralluogo_id=excluded.sopralluogo_id,
 versione=excluded.versione,webp=excluded.webp,creata=clock_timestamp();
 -- Non aggiungere FK o trigger sulle tabelle originali. Una miniatura orfana
 -- è esclusa immediatamente dalla lettura e rimossa al prossimo salvataggio.
 DELETE FROM artecna_anteprime.foto m WHERE m.impresa=azienda AND m.utente=auth.uid()
 AND NOT EXISTS (SELECT FROM public.foto_sopralluogo f WHERE f.id=m.foto_id AND f.sopralluogo_id=m.sopralluogo_id);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.leggi_anteprima_sopralluogo(uuid,uuid),public.salva_anteprima_sopralluogo(uuid,uuid,text,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.leggi_anteprima_sopralluogo(uuid,uuid),public.salva_anteprima_sopralluogo(uuid,uuid,text,text)
 TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
