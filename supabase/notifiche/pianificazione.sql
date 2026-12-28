-- Solo sul progetto ARTECNA di produzione dopo push.sql e il rilascio del server.
begin;
set local lock_timeout='5s';
do $$
begin
  if to_regnamespace('net') is not null or exists(select from cron.job where jobname='artecna-push')
    then raise exception 'Configurazione preesistente, intervento annullato'; end if;
end $$;
create extension pg_net with schema extensions;
-- La nuova estensione è usata solo dal processo interno.
revoke all on schema net from public, anon, authenticated, service_role;
revoke all on all functions in schema net from public, anon, authenticated, service_role;
revoke all on all tables in schema net from public, anon, authenticated, service_role;
create function artecna_push.controlla(collaudo boolean default false)
returns bigint language plpgsql set search_path=pg_catalog,artecna_push,pg_temp as $$
declare
  segnale uuid;
begin
  delete from segnali where creato<now()-interval '2 minutes';
  if not collaudo and not exists(select from dispositivi) then return null; end if;
  insert into segnali default values returning id into segnale;
  return net.http_post(
    url:='https://artecna-app.vercel.app/api/notifiche',
    body:=jsonb_build_object('azione','distribuisci','id',segnale),
    timeout_milliseconds:=37000
  );
end;
$$;
revoke all on function artecna_push.controlla(boolean) from public,anon,authenticated,service_role;
select cron.schedule('artecna-push','*/5 * * * *','select artecna_push.controlla();');
commit;
