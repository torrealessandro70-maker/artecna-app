-- Ripristino del solo comportamento degli avvisi di registri.sql.
-- Usare insieme al ripristino del client precedente. Si torna agli avvisi
-- ordinari, anche per chi li aveva personalizzati o disattivati per scheda.
-- La tabella privata è conservata e sarà riutilizzata da promemoria.sql.
begin;
set local search_path=pg_catalog,pg_temp;
set local lock_timeout='4s';
set local statement_timeout='30s';
lock table artecna_push.dispositivi in access exclusive mode;
do $verifica$
begin
  if current_user<>'postgres' or exists(
    select from (values
      ('artecna_push.occorrenze(artecna_push.dispositivi,timestamptz)'::regprocedure,
       'bf45df0f0f0a603fd630aac4ad4c5ea3689a2058ead19b4c39f7e59de4afd8ab'),
      ('public.promemoria_registro_v1(text,uuid,text,integer,date,text,timestamp,integer,timestamp)'::regprocedure,
       '33237a1c67cb9225c276e1064c6f882b0e35557ba3473902c4e1e05cdb65b784')
    ) v(id,impronta) join pg_proc p on p.oid=v.id
    where p.proowner<>'postgres'::regrole
      or encode(sha256(convert_to(trim(regexp_replace(p.prosrc,'[[:space:]]+',' ','g')),'UTF8')),'hex')<>v.impronta)
    then raise exception 'Versione dei promemoria da riesaminare'; end if;
end $verifica$;

create or replace function artecna_push.occorrenze(d artecna_push.dispositivi, istante timestamptz)
returns table(categoria text, chiave text)
language plpgsql stable set search_path=pg_catalog,pg_temp as $$
declare
  azienda uuid;
  giorno_avvisi date:=((istante at time zone 'Europe/Rome')-interval '8 hours')::date;
  prefisso text:='manutenzione.v1.'||d.utente::text||'.';
begin
  if not (d.dal ?| array['interventi','manutenzioni']) then return; end if;
  azienda:=artecna_push.impresa_registri(d.utente);
  if azienda is null then return; end if;
  if d.dal ? 'interventi' then
    return query
    select 'interventi'::text,'i:'||t.id||':'||(t.giorno-date '2000-01-01')
    from (select distinct on (i.id) i.id,i.stato,i.giorno
          from artecna_contabilita.interventi_chiamata i
          where i.impresa_id=azienda order by i.id,i.revisione desc) t
    where t.stato='da_eseguire' and t.giorno<=giorno_avvisi;
  end if;
  if d.dal ? 'manutenzioni' then
    return query
    with piani as materialized (
      select substr(r.chiave,length(prefisso)+1) id,
        artecna_push.scadenza_piano(r.valore,substr(r.chiave,length(prefisso)+1),giorno_avvisi) prossima
      from public.impostazioni_app r where r.chiave like prefisso||'%'
    )
    select 'manutenzioni'::text,'m:'||p.id||':'||(p.prossima-date '2000-01-01')
    from piani p where p.prossima is not null;
  end if;
end;
$$;
revoke all on function artecna_push.occorrenze(artecna_push.dispositivi,timestamptz)
  from public,anon,authenticated,service_role;
drop function public.promemoria_registro_v1(text,uuid,text,integer,date,text,timestamp,integer,timestamp);
notify pgrst,'reload schema';
commit;
