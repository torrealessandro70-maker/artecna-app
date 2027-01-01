BEGIN;

-- Proiezione in sola lettura. Il costo dei materiali di cantiere è al netto
-- dell'IVA anche quando il Registro conserva il lordo della riga importata.
CREATE FUNCTION public.leggi_sconti_materiali() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $sconti$
WITH candidati AS MATERIALIZED (
  SELECT m.id AS materiale_id, r.id AS riga_id, r.fattura_id, r.numero_riga,
         m.quantita, m.prezzo_unitario, m.totale AS originale, r.totale_riga, r.aliquota_iva
  FROM public.materiali_cantiere m
  JOIN public.fatture_fornitori_righe r ON r.id=m.fattura_riga_id
  WHERE m.quantita=r.quantita AND m.quantita>0 AND m.prezzo_unitario=r.prezzo_unitario
    AND m.prezzo_unitario>0 AND m.totale=m.quantita*m.prezzo_unitario
    AND m.totale=round(m.totale,2) AND m.totale BETWEEN 0.01 AND 9000000000000
    AND r.numero_riga>0 AND coalesce(r.categoria_economica,'') IN ('','materiale_cantiere')
    AND NOT EXISTS (SELECT FROM public.fatture_fornitori_righe r2 WHERE r2.fattura_id=r.fattura_id
                    AND r2.numero_riga=r.numero_riga AND r2.id<>r.id)
    AND NOT EXISTS (SELECT FROM public.materiali_cantiere m2 WHERE m2.fattura_riga_id=r.id AND m2.id<>m.id)
), documenti AS MATERIALIZED (
  SELECT f.id, f.numero_fattura, f.data_fattura,
    CASE WHEN f.xml_testo !~* '<!DOCTYPE|<!ENTITY' THEN
      CASE WHEN xml_is_well_formed_document(f.xml_testo) THEN xmlparse(document f.xml_testo) END
    END AS documento
  FROM public.fatture_fornitori f
  WHERE f.id IN (SELECT fattura_id FROM candidati) AND f.xml_testo LIKE '%ScontoMaggiorazione%'
    AND upper(btrim(coalesce(f.tipo_documento,''))) NOT IN ('TD04','TD08')
), linee AS MATERIALIZED (
  SELECT d.id, d.numero_fattura, d.data_fattura, x.*,
         count(*) OVER (PARTITION BY d.id, ltrim(x.numero,'0')) AS occorrenze
  FROM documenti d
  CROSS JOIN LATERAL XMLTABLE(
    '/*[local-name()="FatturaElettronica" and count(*[local-name()="FatturaElettronicaBody"])=1]
      /*[local-name()="FatturaElettronicaBody"]/*[local-name()="DatiBeniServizi"]/*[local-name()="DettaglioLinee"]'
    PASSING d.documento COLUMNS
      numero text PATH 'normalize-space(*[local-name()="NumeroLinea"])',
      tipo text PATH 'normalize-space(../../*[local-name()="DatiGenerali"]/*[local-name()="DatiGeneraliDocumento"]/*[local-name()="TipoDocumento"])',
      riferimento text PATH 'normalize-space(../../*[local-name()="DatiGenerali"]/*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Numero"])',
      giorno text PATH 'normalize-space(../../*[local-name()="DatiGenerali"]/*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Data"])',
      divisa text PATH 'normalize-space(../../*[local-name()="DatiGenerali"]/*[local-name()="DatiGeneraliDocumento"]/*[local-name()="Divisa"])',
      q text PATH 'normalize-space(*[local-name()="Quantita"])',
      u text PATH 'normalize-space(*[local-name()="PrezzoUnitario"])',
      t text PATH 'normalize-space(*[local-name()="PrezzoTotale"])',
      a text PATH 'normalize-space(*[local-name()="AliquotaIVA"])',
      p text PATH 'normalize-space(*[local-name()="ScontoMaggiorazione"]/*[local-name()="Percentuale"])',
      i text PATH 'normalize-space(*[local-name()="ScontoMaggiorazione"]/*[local-name()="Importo"])',
      univoca boolean PATH 'count(*[local-name()="NumeroLinea"])=1 and count(*[local-name()="Quantita"])=1
        and count(*[local-name()="PrezzoUnitario"])=1 and count(*[local-name()="PrezzoTotale"])=1
        and count(*[local-name()="AliquotaIVA"])=1 and count(*[local-name()="ScontoMaggiorazione"])=1
        and count(*[local-name()="ScontoMaggiorazione"]/*[local-name()="Tipo"])=1
        and normalize-space(*[local-name()="ScontoMaggiorazione"]/*[local-name()="Tipo"])="SC"
        and count(*[local-name()="ScontoMaggiorazione"]/*[local-name()="Percentuale"])<=1
        and count(*[local-name()="ScontoMaggiorazione"]/*[local-name()="Importo"])<=1'
  ) x
), numeri AS MATERIALIZED (
  SELECT id, ltrim(numero,'0') AS numero,
    CASE WHEN q ~ '^[0-9]{1,14}([.][0-9]{1,8})?$' THEN q::numeric END AS quantita,
    CASE WHEN u ~ '^[0-9]{1,14}([.][0-9]{1,8})?$' THEN u::numeric END AS prezzo,
    CASE WHEN t ~ '^[0-9]{1,14}([.][0-9]{1,8})?$' THEN t::numeric END AS netto,
    CASE WHEN a ~ '^[0-9]{1,3}([.][0-9]{1,2})?$' THEN a::numeric END AS iva,
    CASE WHEN p ~ '^[0-9]{1,3}([.][0-9]{1,8})?$' THEN p::numeric WHEN p<>'' THEN -1 END AS percentuale,
    CASE WHEN i ~ '^[0-9]{1,14}([.][0-9]{1,8})?$' THEN i::numeric WHEN i<>'' THEN -1 END AS sconto
  FROM linee WHERE univoca AND occorrenze=1 AND numero ~ '^[0-9]+$'
    AND tipo IN ('TD01','TD02','TD03','TD05','TD06','TD24','TD25') AND divisa='EUR'
    AND riferimento=btrim(numero_fattura) AND giorno=to_char(data_fattura,'YYYY-MM-DD')
), verificati AS MATERIALIZED (
  SELECT c.*, x.netto AS corretto, round(x.netto/c.quantita,8) AS unitario
  FROM candidati c JOIN numeri x ON x.id=c.fattura_id AND x.numero=c.numero_riga::text
  WHERE c.quantita=x.quantita AND c.prezzo_unitario=x.prezzo AND x.iva BETWEEN 0 AND 100
    AND (coalesce(c.aliquota_iva,0)=0 OR c.aliquota_iva=x.iva)
    AND x.netto>0 AND x.netto=round(x.netto,2) AND x.netto<c.originale
    AND (abs(c.totale_riga-x.netto)<=0.01 OR abs(c.totale_riga-x.netto*(1+x.iva/100))<=0.01)
    AND (x.percentuale IS NOT NULL OR x.sconto IS NOT NULL)
    AND (x.percentuale IS NULL OR (x.percentuale>0 AND x.percentuale<100
      AND round(c.originale*(1-x.percentuale/100),2)=x.netto))
    AND (x.sconto IS NULL OR (x.sconto>0 AND round(c.originale-c.quantita*x.sconto,2)=x.netto))
), controlli AS MATERIALIZED (
  -- Le altre destinazioni e le rettifiche sono protette. Riusa la lettura
  -- autorizzata del titolare, senza concedere accesso diretto alle tabelle.
  SELECT CASE WHEN EXISTS (SELECT FROM verificati)
    THEN public.leggi_costi_fornitori_rettificati(NULL,NULL,NULL) END AS dati
), quote AS (
  SELECT q.*, count(*) OVER (PARTITION BY q.origine_riga_id) AS numero
  FROM controlli, jsonb_to_recordset(dati->'quote')
    AS q(tipo text, id uuid, origine_riga_id uuid, documento_id uuid, quantita numeric, costo numeric)
)
SELECT coalesce(jsonb_agg(jsonb_build_object(
  'materiale_id', v.materiale_id, 'riga_id', v.riga_id, 'fattura_id', v.fattura_id,
  'originale', v.originale, 'corretto', v.corretto, 'unitario', v.unitario
) ORDER BY v.fattura_id,v.numero_riga), '[]'::jsonb)
FROM verificati v JOIN quote q ON q.tipo='cantiere' AND q.numero=1 AND q.id=v.materiale_id
  AND q.origine_riga_id=v.riga_id AND q.documento_id=v.fattura_id AND q.quantita=v.quantita AND q.costo=v.originale
CROSS JOIN controlli
WHERE v.unitario>0 AND round(v.unitario*v.quantita,2)=v.corretto
  AND jsonb_typeof(dati->'rettifiche')='array'
  AND NOT EXISTS (
    SELECT FROM jsonb_to_recordset(dati->'rettifiche')
      AS r(origine_riga_id uuid, nota_riga_id uuid, materiale_cantiere_id uuid)
    WHERE v.riga_id IN (r.origine_riga_id,r.nota_riga_id) OR r.materiale_cantiere_id=v.materiale_id
  )
$sconti$;

REVOKE ALL ON FUNCTION public.leggi_sconti_materiali() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.leggi_sconti_materiali() TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
