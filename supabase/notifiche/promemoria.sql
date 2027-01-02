-- Dopo push.sql e registri.sql. Nessuna riscrittura dei dispositivi, dei
-- registri o dell'Agenda. Ripristino separato in promemoria-rollback.sql.
begin;
set local search_path=pg_catalog,pg_temp;
set local lock_timeout='4s';
set local statement_timeout='30s';
lock table artecna_push.dispositivi in access exclusive mode;

do $verifica$
begin
  if current_user<>'postgres' or to_regprocedure('auth.uid()') is null
     or has_schema_privilege('authenticated','artecna_push','usage')
     or has_schema_privilege('anon','artecna_push','usage')
     or has_schema_privilege('service_role','artecna_push','usage')
     or has_function_privilege('authenticated','public.artecna_push_v1(jsonb)','execute')
     or has_function_privilege('anon','public.artecna_push_v1(jsonb)','execute')
     or not has_function_privilege('service_role','public.artecna_push_v1(jsonb)','execute')
     or exists(select from pg_class where oid in ('artecna_push.dispositivi'::regclass,
         'public.impostazioni_app'::regclass,'artecna_contabilita.interventi_chiamata'::regclass)
         and not relrowsecurity)
     or exists(select from pg_class where oid=to_regclass('artecna_push.promemoria')
         and (relkind<>'r' or relowner<>'postgres'::regrole or not relrowsecurity))
     or exists(select from pg_trigger where tgrelid=to_regclass('artecna_push.promemoria') and not tgisinternal)
  then raise exception 'Verificare il registro delle notifiche e le protezioni aziendali'; end if;

  -- Accetta il calcolo originale o questa versione. Non sovrascrivere una
  -- versione successiva, né aggiungere una seconda firma della stessa RPC.
  if exists(select from pg_proc p where p.oid='artecna_push.occorrenze(artecna_push.dispositivi,timestamptz)'::regprocedure
    and (p.proowner<>'postgres'::regrole or p.prosecdef or
      encode(sha256(convert_to(trim(regexp_replace(p.prosrc,'[[:space:]]+',' ','g')),'UTF8')),'hex') not in
      ('6162c1a967e87d2f87befd07d15e73c57a3734c0c037510ec5ea06c69cd2e9ea','bf45df0f0f0a603fd630aac4ad4c5ea3689a2058ead19b4c39f7e59de4afd8ab')))
    or exists(select from pg_proc p where p.pronamespace='public'::regnamespace and p.proname='promemoria_registro_v1'
      and (p.proowner<>'postgres'::regrole or p.oid is distinct from
         to_regprocedure('public.promemoria_registro_v1(text,uuid,text,integer,date,text,timestamp,integer,timestamp)')
         or encode(sha256(convert_to(trim(regexp_replace(p.prosrc,'[[:space:]]+',' ','g')),'UTF8')),'hex')<>
         '33237a1c67cb9225c276e1064c6f882b0e35557ba3473902c4e1e05cdb65b784'))
  then raise exception 'Versione dei promemoria da riesaminare'; end if;
end $verifica$;

-- Solo identificativi tecnici e scarti in minuti di calendario locale.
-- Se cambia la data del lavoro, anche la finestra degli avvisi si sposta.
create table if not exists artecna_push.promemoria (
  utente uuid not null references auth.users(id) on delete cascade,
  impresa uuid not null,
  tipo text not null check (tipo in ('interventi','manutenzioni')),
  scheda uuid not null,
  revisione integer not null check (revisione>0),
  modo text not null check (modo in ('standard','personalizzato','spento')),
  scarto integer not null check (scarto between -525600 and 527025 and scarto%15=0),
  ogni integer not null check (ogni between 0 and 10080 and ogni%15=0),
  durata integer not null check (durata between 0 and 527040 and durata%15=0),
  fermato_per date,
  primary key (utente,impresa,tipo,scheda),
  check (modo='personalizzato' or (scarto=0 and ogni=0 and durata=0)),
  check ((ogni=0 and durata=0) or (ogni>0 and durata>=ogni))
);
alter table artecna_push.promemoria enable row level security;
revoke all on table artecna_push.promemoria from public,anon,authenticated,service_role;

create or replace function public.promemoria_registro_v1(
  p_tipo text, p_id uuid, p_azione text default 'leggi', p_revisione integer default null,
  p_giorno date default null, p_modo text default null, p_da timestamp default null,
  p_ogni integer default null, p_fino timestamp default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  u uuid:=auth.uid();
  azienda uuid;
  g date;
  anticipo integer:=0;
  attivo boolean;
  testo text;
  piano jsonb;
  scelta artecna_push.promemoria%rowtype;
  inizio timestamp;
  negato constant jsonb:='{"ok":false,"errore":"negato"}';
  dati constant jsonb:='{"ok":false,"errore":"dati"}';
  conflitto constant jsonb:='{"ok":false,"errore":"conflitto"}';
begin
  if u is null then return negato; end if;
  azienda:=artecna_push.impresa_registri(u);
  if azienda is null then return negato; end if;
  if p_id is null or p_tipo is null or p_tipo not in ('interventi','manutenzioni')
    or p_azione is null or p_azione not in ('leggi','salva','ferma') then return dati; end if;

  if p_azione<>'leggi' then
    if p_revisione is null or p_revisione<0 or p_giorno is null then return dati; end if;
    -- Stessa serializzazione usata da artecna_push_v1 anche al primo inserimento.
    perform pg_advisory_xact_lock(281226,hashtext(u::text));
  end if;
  if p_tipo='interventi' then
    select i.giorno,i.stato='da_eseguire' into g,attivo
      from artecna_contabilita.interventi_chiamata i
      where i.impresa_id=azienda and i.id=p_id order by i.revisione desc limit 1;
  else
    select r.valore into testo from public.impostazioni_app r
      where r.chiave='manutenzione.v1.'||u||'.'||p_id;
    if testo is null or octet_length(testo)>16384 then return negato; end if;
    begin
      piano:=testo::jsonb;
      g:=(piano->>'prossima')::date;
      anticipo:=(piano->>'anticipo')::integer;
      attivo:=artecna_push.scadenza_piano(testo,p_id::text,date '9999-12-31') is not null;
      if (piano->>'id'=p_id::text and anticipo between 0 and 365
          and (attivo or piano->'attiva'='false'::jsonb or piano->>'avvisata'=piano->>'prossima')) is not true
        then return negato; end if;
    exception when data_exception or program_limit_exceeded then return negato;
    end;
  end if;
  if g is null or g not between date '0001-01-01' and date '9999-12-31' then return negato; end if;

  select * into scelta from artecna_push.promemoria p
    where p.utente=u and p.impresa=azienda and p.tipo=p_tipo and p.scheda=p_id;
  if not found then
    scelta:=row(u,azienda,p_tipo,p_id,0,'standard',0,0,0,null);
  end if;
  if p_azione<>'leggi' then
    if not attivo or p_giorno<>g or p_revisione<>scelta.revisione then return conflitto; end if;
    if p_azione='ferma' then
      scelta.fermato_per:=g;
    else
      if p_modo is null or p_modo not in ('standard','spento','personalizzato') then return dati; end if;
      scelta.modo:=p_modo;
      scelta.fermato_per:=null;
      scelta.scarto:=0;
      scelta.ogni:=0;
      scelta.durata:=0;
      if p_modo='personalizzato' then
        -- Rifiuta ore non esistenti in primavera, secondi e intervalli non
        -- rappresentabili dal controllo già programmato ogni 15 minuti.
        if p_da is null or p_da::date not between g-365 and g+365
           or p_ogni is null or p_ogni not between 0 and 10080 or p_ogni%15<>0
           or (p_ogni=0)<>(p_fino is null)
           or p_fino<p_da+p_ogni*interval '1 minute' or p_fino>p_da+interval '366 days'
           or exists(select from (values (p_da),(p_fino)) as estremi(t)
             where t is not null and (t not between timestamp '0001-01-01' and timestamp '9999-12-31 23:45'
             or t<>date_trunc('minute',t) or extract(minute from t)::int%15<>0
             or (t at time zone 'Europe/Rome') at time zone 'Europe/Rome'<>t))
        then return dati; end if;
        scelta.scarto:=extract(epoch from p_da-g::timestamp)::integer/60;
        scelta.ogni:=p_ogni;
        scelta.durata:=coalesce(extract(epoch from p_fino-p_da)::integer/60,0);
      elsif p_da is not null or p_fino is not null or coalesce(p_ogni,0)<>0 then return dati;
      end if;
    end if;
    scelta.revisione:=scelta.revisione+1;
    insert into artecna_push.promemoria select scelta.*
      on conflict (utente,impresa,tipo,scheda) do update set
        revisione=excluded.revisione,modo=excluded.modo,scarto=excluded.scarto,
        ogni=excluded.ogni,durata=excluded.durata,fermato_per=excluded.fermato_per;
  end if;

  if scelta.modo='personalizzato' then inizio:=g+scelta.scarto*interval '1 minute'; end if;
  return jsonb_build_object('ok',true,'giorno',to_char(g,'YYYY-MM-DD'),'revisione',scelta.revisione,
    'modo',scelta.modo,'da',to_char(inizio,'YYYY-MM-DD"T"HH24:MI'),'ogni',scelta.ogni,
    'fino',case when scelta.ogni>0 then to_char(inizio+scelta.durata*interval '1 minute','YYYY-MM-DD"T"HH24:MI') end,
    'fermato',coalesce(scelta.fermato_per=g,false),'attivo',attivo,'anticipo',anticipo);
exception when datetime_field_overflow or interval_field_overflow then return dati;
end;
$$;
revoke all on function public.promemoria_registro_v1(text,uuid,text,integer,date,text,timestamp,integer,timestamp)
  from public,anon,service_role;
grant execute on function public.promemoria_registro_v1(text,uuid,text,integer,date,text,timestamp,integer,timestamp)
  to authenticated;

-- Un'unica chiave attiva per scheda. Stessa chiave di registri.sql per la
-- modalità standard. Il Centro può leggere un singolo intervallo, mentre
-- «Presa visione» ferma la scadenza su tutti i dispositivi dello stesso utente.
create or replace function artecna_push.occorrenze(d artecna_push.dispositivi, istante timestamptz)
returns table(categoria text, chiave text)
language plpgsql stable set search_path=pg_catalog,pg_temp as $$
declare
  azienda uuid;
  locale timestamp:=istante at time zone 'Europe/Rome';
  prefisso text:='manutenzione.v1.'||d.utente::text||'.';
begin
  if not (d.dal ?| array['interventi','manutenzioni']) then return; end if;
  azienda:=artecna_push.impresa_registri(d.utente);
  if azienda is null then return; end if;

  -- L'ora ripetuta a ottobre non deve riemettere i quarti già trascorsi.
  -- A marzo si passa direttamente all'ultimo intervallo locale maturato.
  if (istante-interval '1 hour') at time zone 'Europe/Rome'=locale then
    locale:=date_trunc('hour',locale)+interval '45 minutes';
  end if;

  return query
  with piani as materialized (
    select substr(r.chiave,length(prefisso)+1) id,r.valore,
      artecna_push.scadenza_piano(r.valore,substr(r.chiave,length(prefisso)+1),date '9999-12-31') giorno
    from public.impostazioni_app r
    where d.dal ? 'manutenzioni' and r.chiave like prefisso||'%'
  ), schede as materialized (
    select 'interventi'::text tipo,t.id::text id,t.giorno,0 anticipo
    from (select distinct on (i.id) i.id,i.stato,i.giorno
          from artecna_contabilita.interventi_chiamata i
          where d.dal ? 'interventi' and i.impresa_id=azienda order by i.id,i.revisione desc) t
    where t.stato='da_eseguire'
    union all
    select 'manutenzioni',p.id,p.giorno,(p.valore::jsonb->>'anticipo')::int
    from piani p where p.giorno is not null
  ), regole as (
    select s.*,coalesce(p.modo,'standard') modo,p.revisione,p.ogni,p.durata,
           s.giorno+p.scarto*interval '1 minute' inizio
    from schede s left join artecna_push.promemoria p
      on p.utente=d.utente and p.impresa=azienda and p.tipo=s.tipo and p.scheda=s.id::uuid
    where p.fermato_per is distinct from s.giorno
  )
  select r.tipo,left(r.tipo,1)||':'||r.id||':'||(r.giorno-date '2000-01-01')||
    case when r.modo='standard' then '' else ':p:'||r.revisione||':'||
      case when r.ogni=0 then 0 else
        floor(least(extract(epoch from (locale-r.inizio)),r.durata*60)/(r.ogni*60))::integer end
    end
  from regole r
  where (r.modo='standard' and r.giorno-r.anticipo<=(locale-interval '8 hours')::date)
     or (r.modo='personalizzato' and locale>=r.inizio);
end;
$$;
revoke all on function artecna_push.occorrenze(artecna_push.dispositivi,timestamptz)
  from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
