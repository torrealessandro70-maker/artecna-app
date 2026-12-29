-- Dopo consumi.sql. L'assenza di una modalità equivale sempre a Solo avviso.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

create table artecna_licenze.modalita_consumi (
  chiave text primary key references artecna_licenze.limiti_consumi(chiave),
  modalita text not null check(modalita in ('avviso','parziale','blocco'))
);
create table artecna_licenze.pacchetti_traffico (
  id uuid primary key,
  byte bigint not null check(byte between 1 and 1000000000000),
  centesimi integer not null check(centesimi between 1 and 100000000),
  attivo boolean not null default true,
  versione integer not null default 1 check(versione>0)
);
create unique index offerta_attiva on artecna_licenze.pacchetti_traffico(byte,centesimi) where attivo;

-- Quantità e prezzo sono quelli dell'offerta al momento dell'ordine.
-- L'ordine stesso è l'unico accredito. Nessun saldo viene sommato due volte.
create table artecna_licenze.ordini_traffico (
  id uuid primary key,
  chiave text not null references artecna_licenze.limiti_consumi(chiave),
  richiedente uuid not null,
  pacchetto uuid not null references artecna_licenze.pacchetti_traffico(id),
  versione integer not null,
  byte bigint not null check(byte between 1 and 1000000000000),
  centesimi integer not null check(centesimi between 1 and 100000000),
  stato text not null default 'attesa' check(stato in ('attesa','accreditato','annullato')),
  creato timestamptz not null default statement_timestamp(),
  concluso timestamptz,
  gestore uuid,
  mese date,
  check((stato='attesa')=(concluso is null) and (stato='attesa')=(gestore is null)
    and (stato='accreditato')=(mese is not null)),
  check(mese=date_trunc('month',concluso at time zone 'Europe/Rome')::date)
);
create unique index un_ordine_aperto on artecna_licenze.ordini_traffico(chiave) where stato='attesa';
create index extra_impresa_mese on artecna_licenze.ordini_traffico(chiave,mese) where stato='accreditato';
create index storico_traffico on artecna_licenze.ordini_traffico(chiave,creato desc);
create index ultimi_ordini_traffico on artecna_licenze.ordini_traffico(concluso desc) where stato<>'attesa';

alter table artecna_licenze.modalita_consumi enable row level security;
alter table artecna_licenze.pacchetti_traffico enable row level security;
alter table artecna_licenze.ordini_traffico enable row level security;
revoke all on artecna_licenze.modalita_consumi,artecna_licenze.pacchetti_traffico,
  artecna_licenze.ordini_traffico from public,anon,authenticated,service_role;

create function artecna_licenze.extra_traffico(k text)
returns bigint language sql stable security invoker
set search_path=pg_catalog,artecna_licenze,pg_temp
set timezone='Europe/Rome'
as $$
  select coalesce(sum(o.byte),0)::bigint from ordini_traffico o
  where o.chiave=k and o.stato='accreditato' and o.mese=date_trunc('month',statement_timestamp())::date
$$;

-- Solo gli account online ancora validi del gruppo. Nessuna lettura dei file
-- o delle tabelle di cantiere nel percorso di verifica e rendicontazione.
create function artecna_licenze.quota_traffico(u uuid)
returns jsonb language sql stable security invoker
set search_path=pg_catalog,artecna_licenze,pg_temp
set timezone='Europe/Rome'
as $$
  with impresa as (
    select coalesce('p:'||g.persona::text,'a:'||a.id::text) as k,g.persona,
      exists(select from titolare t where t.utente=a.id) as capo,
      date_trunc('month',statement_timestamp())::date as mese
    from auth.users a left join gruppi_consumi g on g.account=a.id
    where a.id=u and a.deleted_at is null and not coalesce(a.is_anonymous,false)
  ), quote as materialized (
    select i.*,l.traffico as base,extra_traffico(i.k) as extra,
      coalesce(m.modalita,'avviso') as modo,
      coalesce((select sum(t.byte) from traffico_mese t
        join auth.users a on a.id=t.account
        where t.mese=i.mese and a.deleted_at is null and not coalesce(a.is_anonymous,false)
          and (t.account=u or t.account in (select g.account from gruppi_consumi g where g.persona=i.persona))),0) as usato
    from impresa i left join limiti_consumi l on l.chiave=i.k
    left join modalita_consumi m on m.chiave=i.k
  )
  select jsonb_build_object('chiave',k,'titolare',capo,'mese',to_char(mese,'YYYY-MM'),
    'modalita',modo,'traffico',usato,'limiteTraffico',base,'extra',extra,'limiteEffettivo',base+extra,
    'stato',case when capo or modo='avviso' or base is null or usato<base+extra then 'libero' else modo end)
  from quote
$$;

-- Il chiamante passa soltanto l'identità autenticata sul server.
create function artecna_licenze.consumi_v2(p jsonb)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,artecna_licenze,pg_temp
set timezone='Europe/Rome'
as $$
declare
  az text:=p->>'azione';
  attore uuid:=(p->>'utente')::uuid;
  ora timestamptz:=statement_timestamp();
  periodo date:=date_trunc('month',ora)::date;
  k text:=p->>'chiave';
  modo text:=p->>'modalita';
  ver integer;
  conto uuid;
  pac pacchetti_traffico%rowtype;
  ord ordini_traffico%rowtype;
  b bigint;
  prezzo integer;
  extra bigint;
  attesa bigint;
  esito jsonb;
  q jsonb;
  elenco jsonb;
  acquisti jsonb;
  admin boolean;
  ok constant jsonb:='{"ok":true}';
  dati constant jsonb:='{"ok":false,"errore":"dati"}';
  negato constant jsonb:='{"ok":false,"errore":"negato"}';
  conflitto constant jsonb:='{"ok":false,"errore":"conflittoConsumi"}';
  aperto constant jsonb:='{"ok":false,"errore":"ordineAperto"}';
  extra_attivo constant jsonb:='{"ok":false,"errore":"extraAttivo"}';
  assente constant jsonb:='{"ok":false,"errore":"limiteAssente"}';
begin
  if az is null or attore is null or not exists(select from auth.users a where a.id=attore
    and a.deleted_at is null and not coalesce(a.is_anonymous,false)) then return negato; end if;
  admin:=exists(select from titolare t where t.utente=attore);
  if az not in ('traffico','quotaTraffico','offerteTraffico','ordinaTraffico') and not admin then return negato; end if;

  if az in ('traffico','quotaTraffico') then
    if az='traffico' then
      esito:=consumi_v1(p);
      if esito<>ok then return esito; end if;
    end if;
    return ok||jsonb_build_object('quota',quota_traffico(attore));
  end if;

  if az in ('consumi','offerteTraffico') then
    if az='consumi' then
      esito:=consumi_v1(p);
      if esito->>'ok' is distinct from 'true' then return esito; end if;
      select coalesce(jsonb_agg(x.riga||jsonb_build_object(
        'modalita',coalesce(m.modalita,'avviso'),'extra',extra_traffico(x.riga->>'chiave'),
        'limiteEffettivo',(x.riga->>'limiteTraffico')::bigint+extra_traffico(x.riga->>'chiave'))
        order by x.pos),'[]'::jsonb) into q
      from jsonb_array_elements(esito#>'{quadro,imprese}') with ordinality as x(riga,pos)
      left join modalita_consumi m on m.chiave=x.riga->>'chiave';
      q:=(esito->'quadro')||jsonb_build_object('imprese',q);
    else
      q:=quota_traffico(attore);
      k:=q->>'chiave';
    end if;
    select coalesce(jsonb_agg(to_jsonb(c) order by c.attivo desc,c.byte,c.centesimi,c.id),'[]'::jsonb)
      into elenco from pacchetti_traffico c where c.attivo or az='consumi';
    select coalesce(jsonb_agg(
      (to_jsonb(o)-array['gestore','versione','richiedente'])
      ||case when az='consumi' then jsonb_build_object('richiedente',o.richiedente) else '{}'::jsonb end
      ||jsonb_build_object('mese',to_char(o.mese,'YYYY-MM'))
      order by (o.stato='attesa') desc,coalesce(o.concluso,o.creato) desc,o.id),'[]'::jsonb)
    into acquisti from (
      (select * from ordini_traffico o where o.stato='attesa' and (az='consumi' or o.chiave=k))
      union all
      (select * from ordini_traffico o where o.stato<>'attesa' and (az='consumi' or o.chiave=k)
        order by o.concluso desc,o.id
        limit case when az='consumi' then 100 when exists(select from ordini_traffico where chiave=k and stato='attesa') then 29 else 30 end)
    ) o;
    esito:=jsonb_build_object('pacchetti',elenco,'ordini',acquisti);
    if az='consumi' then return ok||jsonb_build_object('quadro',q||esito); end if;
    return ok||jsonb_build_object('quota',q)||esito;
  end if;

  -- Lo stesso lock della v1 esclude cambi di impresa tra controllo e accredito.
  -- Non blocca né le letture della quota né le misure di traffico.
  perform pg_advisory_xact_lock(619263,4105);
  if az='limitiConsumi' then
    if not (p ? 'modalita') then
      if exists(select from modalita_consumi where chiave=k and modalita<>'avviso') then return conflitto; end if;
      modo:='avviso';
    end if;
    if modo is null or modo not in ('avviso','parziale','blocco') or
       k is null or k !~ '^[ap]:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return dati; end if;
    b:=(p->>'traffico')::bigint;
    if b is null and modo<>'avviso' then return assente; end if;
    if b is not null and b not between 1 and 1000000000000000 then return dati; end if;
    extra:=extra_traffico(k);
    select byte into attesa from ordini_traffico where chiave=k and stato='attesa';
    if attesa is not null and (b is null or b+extra+attesa>1000000000000000) then return aperto; end if;
    if b+extra>1000000000000000 then return extra_attivo; end if;
    esito:=consumi_v1(p);
    if esito<>ok then return esito; end if;
    insert into modalita_consumi(chiave,modalita) values(k,modo)
      on conflict (chiave) do update set modalita=excluded.modalita;
    return ok;
  elsif az='associaConsumi' then
    conto:=(p->>'account')::uuid;
    if exists(select from ordini_traffico where richiedente=conto and stato='attesa') then return aperto; end if;
    if p->>'persona' is not null and extra_traffico('a:'||conto::text)>0 then return extra_attivo; end if;
    return consumi_v1(p);
  elsif az='creaPacchetto' then
    b:=(p->>'byte')::bigint;
    prezzo:=(p->>'centesimi')::integer;
    if p->>'id' is null or b is null or b not between 1 and 1000000000000 or
       prezzo is null or prezzo not between 1 and 100000000 then return dati; end if;
    select * into pac from pacchetti_traffico where id=(p->>'id')::uuid;
    if found then
      if pac.byte=b and pac.centesimi=prezzo and pac.attivo then return ok; end if;
      return conflitto;
    end if;
    insert into pacchetti_traffico(id,byte,centesimi) values((p->>'id')::uuid,b,prezzo);
    return ok;
  elsif az='statoPacchetto' then
    if jsonb_typeof(p->'attivo') is distinct from 'boolean' then return dati; end if;
    update pacchetti_traffico set attivo=(p->>'attivo')::boolean,versione=versione+1
      where id=(p->>'id')::uuid and versione=(p->>'versione')::integer and versione<2147483647;
    if not found then return conflitto; end if;
    return ok;
  elsif az='ordinaTraffico' then
    q:=quota_traffico(attore);
    if k is distinct from q->>'chiave' then return conflitto; end if;
    if p->>'id' is null or p->>'pacchetto' is null or p->>'versione' is null then return dati; end if;
    ver:=(p->>'versione')::integer;
    select * into ord from ordini_traffico where id=(p->>'id')::uuid;
    if found then
      if ord.chiave=k and ord.richiedente=attore and ord.pacchetto=(p->>'pacchetto')::uuid and ord.versione=ver
        then return ok||jsonb_build_object('id',ord.id); end if;
      return conflitto;
    end if;
    if q->>'limiteTraffico' is null then return assente; end if;
    if exists(select from ordini_traffico where chiave=k and stato='attesa') then return aperto; end if;
    select * into pac from pacchetti_traffico where id=(p->>'pacchetto')::uuid and attivo and versione=ver;
    if not found then return conflitto; end if;
    if (q->>'limiteEffettivo')::bigint+pac.byte>1000000000000000 then return dati; end if;
    insert into ordini_traffico(id,chiave,richiedente,pacchetto,versione,byte,centesimi)
      values((p->>'id')::uuid,k,attore,pac.id,pac.versione,pac.byte,pac.centesimi);
    return ok||jsonb_build_object('id',(p->>'id')::uuid);
  elsif az='esitoOrdine' then
    if p->>'stato' is null or p->>'stato' not in ('accreditato','annullato') then return dati; end if;
    select * into ord from ordini_traffico where id=(p->>'id')::uuid and chiave=k for update;
    if not found then return conflitto; end if;
    if ord.stato=p->>'stato' then return ok; end if;
    if ord.stato<>'attesa' then return conflitto; end if;
    if p->>'stato'='accreditato' then
      q:=quota_traffico(ord.richiedente);
      if k is distinct from q->>'chiave' then return conflitto; end if;
      if q->>'limiteTraffico' is null then return assente; end if;
      if (q->>'limiteEffettivo')::bigint+ord.byte>1000000000000000 then return dati; end if;
    end if;
    update ordini_traffico set stato=p->>'stato',concluso=ora,gestore=attore,
      mese=case when p->>'stato'='accreditato' then periodo end where id=ord.id;
    return ok;
  end if;
  return dati;
exception
  when unique_violation then return conflitto;
  when data_exception or check_violation or not_null_violation then return dati;
end $$;

create function public.artecna_consumi_v2(p jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp
as $$ select artecna_licenze.consumi_v2(p) $$;
revoke all on function artecna_licenze.extra_traffico(text),artecna_licenze.quota_traffico(uuid),
  artecna_licenze.consumi_v2(jsonb),public.artecna_consumi_v2(jsonb) from public,anon,authenticated,service_role;
grant execute on function artecna_licenze.consumi_v2(jsonb),public.artecna_consumi_v2(jsonb) to service_role;
notify pgrst,'reload schema';
commit;
