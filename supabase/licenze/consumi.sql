-- Dopo anagrafica.sql. Installazione atomica, nessuna scrittura sui registri applicativi.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

create table artecna_licenze.gruppi_consumi (
  account uuid primary key references auth.users(id) on delete cascade,
  persona uuid not null references artecna_licenze.persone(id)
);
create table artecna_licenze.limiti_consumi (
  chiave text primary key,
  spazio bigint check(spazio between 1 and 1000000000000000),
  traffico bigint check(traffico between 1 and 1000000000000000),
  versione integer not null check(versione>0)
);
create table artecna_licenze.traffico_mese (
  account uuid not null references auth.users(id) on delete cascade,
  mese date not null,
  byte bigint not null check(byte>0),
  dal timestamptz not null,
  primary key(mese,account)
);
-- I lotti servono solo contro i doppi invii del client, anche a cavallo di due mesi.
create table artecna_licenze.lotti_consumi (
  account uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  ricevuto timestamptz not null,
  primary key(account,id)
);
create index lotti_consumi_tempo on artecna_licenze.lotti_consumi(ricevuto);
alter table artecna_licenze.gruppi_consumi enable row level security;
alter table artecna_licenze.limiti_consumi enable row level security;
alter table artecna_licenze.traffico_mese enable row level security;
alter table artecna_licenze.lotti_consumi enable row level security;
revoke all on artecna_licenze.gruppi_consumi,artecna_licenze.limiti_consumi,
  artecna_licenze.traffico_mese,artecna_licenze.lotti_consumi from public,anon,authenticated,service_role;

-- L'identità viene verificata sul server prima dell'invocazione con service_role.
-- Il ruolo del servizio non riceve accesso diretto ad auth.users o ai nuovi registri.
create function artecna_licenze.consumi_v1(p jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog,artecna_licenze,pg_temp
set timezone = 'Europe/Rome'
as $$
declare
  az text := p->>'azione';
  attore uuid := (p->>'utente')::uuid;
  ora timestamptz := statement_timestamp();
  periodo date := date_trunc('month',ora)::date;
  conto uuid;
  gruppo uuid;
  target uuid;
  prima uuid;
  k text := p->>'chiave';
  ver integer;
  b bigint;
  quadro jsonb;
  ok constant jsonb := '{"ok":true}';
  dati constant jsonb := '{"ok":false,"errore":"dati"}';
  negato constant jsonb := '{"ok":false,"errore":"negato"}';
  conflitto constant jsonb := '{"ok":false,"errore":"conflittoConsumi"}';
begin
  if attore is null then return negato; end if;
  if az='traffico' then
    if not exists(select from auth.users u where u.id=attore and not coalesce(u.is_anonymous,false) and u.deleted_at is null)
      then return negato; end if;
    b:=(p->>'byte')::bigint;
    if b is null or b not between 1 and 1073741824 or p->>'id' is null then return dati; end if;
    insert into lotti_consumi values(attore,(p->>'id')::uuid,ora) on conflict do nothing;
    if not found then return ok; end if;
    insert into traffico_mese values(attore,periodo,b,ora)
      on conflict (mese,account) do update set byte=traffico_mese.byte+excluded.byte,
        dal=least(traffico_mese.dal,excluded.dal);
    delete from lotti_consumi where (account,id) in (
      select l.account,l.id from lotti_consumi l where l.ricevuto < ora-interval '2 days'
      order by l.ricevuto limit 64 for update skip locked);
    return ok;
  end if;
  if not exists(select from titolare t where t.utente=attore) then return negato; end if;

  if az in ('associaConsumi','limitiConsumi') then
    -- Serializza solo le modifiche amministrative del titolare, mai le misure.
    perform pg_advisory_xact_lock(619263,4105);
    if az='associaConsumi' then
      conto:=(p->>'account')::uuid;
      gruppo:=(p->>'persona')::uuid;
      prima:=(p->>'precedente')::uuid;
      if not (p ?& array['persona','precedente']) or (gruppo is null)=(prima is null) or
        not exists(select from auth.users u where u.id=conto and not coalesce(u.is_anonymous,false) and u.deleted_at is null)
        then return dati; end if;
      if (select g.persona from gruppi_consumi g where g.account=conto) is distinct from prima then return conflitto; end if;
      if gruppo is null then
        delete from gruppi_consumi where account=conto and persona=prima;
      else
        if not exists(select from persone where id=gruppo) then return dati; end if;
        insert into gruppi_consumi values(conto,gruppo);
      end if;
      return ok;
    end if;
    if k is null or k !~ '^[ap]:[0-9a-f-]{36}$' or not (p ?& array['spazio','traffico','versione']) then return dati; end if;
    target:=substr(k,3)::uuid;
    if left(k,1)='p' then
      if not exists(select from persone where id=target) then return dati; end if;
    elsif not exists(select from auth.users u where u.id=target and not coalesce(u.is_anonymous,false) and u.deleted_at is null)
      or exists(select from gruppi_consumi g where g.account=target) then return conflitto;
    end if;
    ver:=(p->>'versione')::integer;
    if ver is distinct from coalesce((select versione from limiti_consumi where chiave=k),0) then return conflitto; end if;
    insert into limiti_consumi values(k,(p->>'spazio')::bigint,(p->>'traffico')::bigint,ver+1)
      on conflict(chiave) do update set spazio=excluded.spazio,traffico=excluded.traffico,versione=excluded.versione;
    return ok;
  end if;
  if az is distinct from 'consumi' then return dati; end if;

  -- Un singolo aggregato per account prima del raggruppamento. Mai un join tra singoli file e registri.
  with online as materialized (
    select u.id,coalesce(u.email,'') as email,
      coalesce('p:'||g.persona::text,'a:'||u.id::text) as chiave,g.persona
    from auth.users u left join gruppi_consumi g on g.account=u.id
    where u.deleted_at is null and not coalesce(u.is_anonymous,false)
  ), soggetti as (
    select 'p:'||p1.id::text as chiave,p1.id as persona,
      coalesce(nullif(btrim(p1."ragioneSociale"),''),p1.nome||' '||p1.cognome) as nome
    from persone p1
    union all
    select o.chiave,null::uuid,case when o.id=attore then 'ARTECNA · Titolare'
      else coalesce(nullif(o.email,''),'Account '||left(o.id::text,8)) end
    from online o where o.persona is null
  ), oggetti as materialized (
    select o.id as account,sum((f.metadata->>'size')::bigint) as peso
      from storage.objects f left join online o on o.id::text=f.owner_id
      where (f.metadata->>'size') ~ '^[0-9]{1,18}$' group by o.id
  ), righe as (
      select user_id as account, sum(pg_column_size(t)) as peso from public.agenda_attivita t group by user_id
      union all
      select user_id as account, sum(pg_column_size(t)) as peso from public.note_allegati t group by user_id
      union all
      select user_id as account, sum(pg_column_size(t)) as peso from public.note_sopralluogo t group by user_id
      union all
      select user_id as account, sum(pg_column_size(t)) as peso from public.quaderno_allegati t group by user_id
      union all
      select user_id as account, sum(pg_column_size(t)) as peso from public.quaderno_copie_allegati t group by user_id
      union all
      select user_id as account, sum(pg_column_size(t)) as peso from public.quaderno_gestioni t group by user_id
      union all
      select user_id as account, sum(pg_column_size(t)) as peso from public.quaderno_progetti t group by user_id
      union all
      select user_id as account, sum(pg_column_size(t)) as peso from public.quaderno_richiami_sopralluogo t group by user_id
      union all
      select user_id as account, sum(pg_column_size(t)) as peso from public.variante_osservatore_analisi t group by user_id
  ), dati_account as (select account,sum(peso) as peso from righe group by account),
  riepilogo as (
    select o.chiave,
      jsonb_agg(jsonb_build_object('id',o.id,'email',o.email) order by o.email,o.id) as accounts,
      sum(f.peso) as file,sum(d.peso) as registri,sum(m.byte) as misurati,min(m.dal) as inizio
    from online o left join oggetti f on f.account=o.id left join dati_account d on d.account=o.id
    left join traffico_mese m on m.account=o.id and m.mese=periodo group by o.chiave
  )
  select jsonb_build_object('al',ora,'mese',to_char(periodo,'YYYY-MM'),
    'nonAttribuiti',coalesce((select peso from oggetti where account is null),0),
    'imprese',coalesce(jsonb_agg(jsonb_build_object(
      'chiave',s.chiave,'nome',s.nome,'persona',s.persona,'account',coalesce(r.accounts,'[]'::jsonb),
      'file',coalesce(r.file,0),'dati',coalesce(r.registri,0),'traffico',r.misurati,'dal',r.inizio,
      'limiteSpazio',l.spazio,'limiteTraffico',l.traffico,'versione',coalesce(l.versione,0)
    ) order by s.chiave),'[]'::jsonb)) into quadro
  from soggetti s left join riepilogo r on r.chiave=s.chiave left join limiti_consumi l on l.chiave=s.chiave;
  return ok||jsonb_build_object('quadro',quadro);
end $$;

create function public.artecna_consumi_v1(p jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp
as $$ select artecna_licenze.consumi_v1(p) $$;
revoke all on function artecna_licenze.consumi_v1(jsonb),public.artecna_consumi_v1(jsonb)
  from public,anon,authenticated,service_role;
grant execute on function artecna_licenze.consumi_v1(jsonb),public.artecna_consumi_v1(jsonb) to service_role;
notify pgrst,'reload schema';
commit;
