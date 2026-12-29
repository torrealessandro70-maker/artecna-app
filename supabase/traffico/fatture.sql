-- Riepilogo in lettura. Non conserva copie degli XML e non aggira la RLS.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '20s';
create schema if not exists artecna_fornitori_lettura;
revoke all on schema artecna_fornitori_lettura from public, anon, authenticated;
grant usage on schema artecna_fornitori_lettura to authenticated;

-- Liste ordinate: un campo mancante, ripetuto o con figli (null) resta
-- distinguibile da un valore vuoto. Il motore IVA applica gli stessi controlli.
create or replace function artecna_fornitori_lettura.campi(nodo xml, ammessi text[])
returns jsonb language sql immutable strict security invoker set search_path = pg_catalog
as $$
  select coalesce(jsonb_object_agg(nome, valori), '{}'::jsonb)
  from (
    select nome, jsonb_agg(case when semplice then valore end order by posizione) as valori
    from xmltable('//*' passing nodo columns
      posizione for ordinality, nome text path 'local-name(.)',
      semplice boolean path 'not(*)', valore text path 'string(.)') x
    where nome = any(ammessi)
    group by nome
  ) t
$$;

create or replace function artecna_fornitori_lettura.estratto(raw text, solo_tipo boolean)
returns jsonb language plpgsql immutable strict security invoker set search_path = pg_catalog
as $$
declare
  doc xml;
  h record;
  generali xml[];
  cedenti xml[];
  partita xml[];
  cedente jsonb;
  gruppi jsonb;
begin
  if btrim(raw, E' \t\r\n' || chr(65279)) = '' then return null; end if;
  -- Escludere dichiarazioni esterne e DTD prima di invocare il parser.
  if raw ~* '<!(DOCTYPE|ENTITY)' then return '{"errore":"xml","tipo":""}'::jsonb; end if;
  doc := xmlparse(document ltrim(raw, chr(65279)));
  select * into h from xmltable('/*' passing doc columns
    errore boolean path 'boolean(//*[local-name()="parsererror"])',
    corpi int path 'count(//*[local-name()="FatturaElettronicaBody"])',
    beni int path 'count(//*[local-name()="DatiBeniServizi"])',
    tipo text path 'string(((//*[local-name()="DatiGeneraliDocumento"])[1]//*[local-name()="TipoDocumento"])[1])'
  ) t;
  if h.errore then return '{"errore":"xml","tipo":""}'::jsonb; end if;
  if h.corpi <> 1 then return '{"errore":"corpi","tipo":""}'::jsonb; end if;
  if solo_tipo then return jsonb_build_object('tipo', h.tipo); end if;

  generali := xpath('//*[local-name()="DatiGeneraliDocumento"]', doc);
  if cardinality(generali) <> 1 or h.beni <> 1 then
    return jsonb_build_object('tipo', h.tipo, 'errore', 'testata');
  end if;
  cedenti := xpath('//*[local-name()="CedentePrestatore"]', doc);
  if cardinality(cedenti) = 1 then
    partita := xpath('//*[local-name()="IdFiscaleIVA"]', cedenti[1]);
    if cardinality(partita) = 1 then
      cedente := jsonb_build_object('IdFiscaleIVA', artecna_fornitori_lettura.campi(partita[1], array['IdPaese','IdCodice']));
    else
      cedente := artecna_fornitori_lettura.campi(cedenti[1], array['CodiceFiscale']);
    end if;
  end if;
  select coalesce(jsonb_agg(artecna_fornitori_lettura.campi(g.nodo,
    array['AliquotaIVA','Natura','ImponibileImporto','Imposta','EsigibilitaIVA']) order by g.ordine), '[]'::jsonb)
  into gruppi
  from unnest(xpath('//*[local-name()="DatiBeniServizi"]//*[local-name()="DatiRiepilogo"]', doc))
       with ordinality as g(nodo, ordine);
  return jsonb_build_object('tipo', h.tipo, 'generali', artecna_fornitori_lettura.campi(
    generali[1], array['TipoDocumento','Divisa','Numero','Data']), 'cedente', cedente, 'gruppi', gruppi);
exception when data_exception then
  -- Mai trattare un XML presente ma illeggibile come un documento privo di XML.
  return '{"errore":"xml","tipo":""}'::jsonb;
end
$$;

revoke all on function artecna_fornitori_lettura.campi(xml,text[]), artecna_fornitori_lettura.estratto(text,boolean) from public, anon, authenticated;
grant execute on function artecna_fornitori_lettura.campi(xml,text[]), artecna_fornitori_lettura.estratto(text,boolean) to authenticated;

create or replace view public.artecna_fornitori_sintesi_v1
with (security_invoker = true, security_barrier = true) as
select f.id, f.fornitore, f.numero_fattura, f.data_fattura, f.tipo_documento, f.importo_totale,
       f.nome_file, f.stato, f.created_at,
       artecna_fornitori_lettura.estratto(f.xml_testo, true) ->> 'tipo' as tipo_xml,
       artecna_fornitori_lettura.estratto(f.xml_testo, false) as estratto_iva
from public.fatture_fornitori f
cross join (select 1) sola_lettura; -- vista non aggiornabile, nessun nuovo criterio di accesso

revoke all on public.artecna_fornitori_sintesi_v1 from public, anon, authenticated, service_role;
grant select on public.artecna_fornitori_sintesi_v1 to authenticated;
notify pgrst, 'reload schema';
commit;
