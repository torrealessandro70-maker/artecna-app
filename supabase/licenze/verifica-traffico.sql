-- Dopo quote.sql. Solo Data API PostgREST. Nessuna variazione alle policy RLS.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

do $$
begin
  if to_regrole('authenticator') is null or to_regrole('authenticated') is null
    or to_regprocedure('auth.uid()') is null or to_regprocedure('artecna_licenze.quota_traffico(uuid)') is null
    or to_regclass('artecna_licenze.modalita_consumi') is null
    then raise exception 'Prerequisiti della verifica traffico assenti'; end if;
  if coalesce(current_setting('pgrst.db_pre_request',true),'')<>'' or exists(
    select from pg_db_role_setting s cross join lateral unnest(s.setconfig) c
    where s.setrole in (0,'authenticator'::regrole) and split_part(c,'=',1)='pgrst.db_pre_request'
  ) then raise exception 'Pre-request già configurata. Nessuna modifica.'; end if;
end $$;

-- Schema separato per non estendere i permessi sul registro delle licenze.
create schema artecna_filtro;
revoke all on schema artecna_filtro from public,anon,authenticated,service_role;
grant usage on schema artecna_filtro to authenticated;

create function artecna_filtro.verifica_traffico_utente()
returns void language plpgsql stable security definer
set search_path=pg_catalog,pg_temp
as $$
declare
  utente_corrente uuid:=auth.uid();
  modo text;
  risorsa text;
  metodo text;
  stato text;
begin
  if utente_corrente is null
    or exists(select from artecna_licenze.titolare t where t.utente=utente_corrente)
    then return; end if;
  -- Due sole chiavi primarie prima di qualsiasi aggregazione per impresa.
  select m.modalita into modo from artecna_licenze.modalita_consumi m
  where m.chiave=coalesce(
    (select 'p:'||g.persona::text from artecna_licenze.gruppi_consumi g where g.account=utente_corrente),
    'a:'||utente_corrente::text);
  if modo is null or modo='avviso' then return; end if;
  if modo='parziale' then
    risorsa:=regexp_replace(rtrim(split_part(coalesce(current_setting('request.path',true),''),'?',1),'/'),'^/rest/v1/','/');
    metodo:=upper(coalesce(current_setting('request.method',true),''));
    if not ((risorsa='/prezzi_lavorazioni' and metodo in ('GET','HEAD'))
      or (risorsa='/rpc/versione_prezzi_artecna' and metodo in ('GET','HEAD','POST'))) then return; end if;
  end if;
  stato:=artecna_licenze.quota_traffico(utente_corrente)->>'stato';
  if stato='blocco' then
    raise sqlstate 'PT429' using message='ARTECNA_TRAFFICO_BLOCCO';
  elsif stato='parziale' then
    raise sqlstate 'PT429' using message='ARTECNA_TRAFFICO_PARZIALE';
  end if;
end $$;
revoke all on function artecna_filtro.verifica_traffico_utente() from public,anon,authenticated,service_role;
grant execute on function artecna_filtro.verifica_traffico_utente() to authenticated;

-- PostgREST esegue il controllo dopo l'autenticazione. I ruoli di servizio
-- continuano a gestire i consumi e gli acquisti anche durante un blocco.
create function public.verifica_traffico_artecna()
returns void language plpgsql stable security invoker
set search_path=pg_catalog,pg_temp
as $$
begin
  if current_user<>'authenticated' then return; end if;
  if nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role' is distinct from 'authenticated'
    then return; end if;
  perform artecna_filtro.verifica_traffico_utente();
end $$;
grant execute on function public.verifica_traffico_artecna() to public;

alter role authenticator set pgrst.db_pre_request='public.verifica_traffico_artecna';
notify pgrst,'reload schema';
notify pgrst,'reload config';
commit;
