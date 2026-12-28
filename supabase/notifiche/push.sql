-- Installazione unica sul progetto online. Nessun trigger o aggiornamento sui registri esistenti.
begin;
set local lock_timeout = '4s';
create schema artecna_push;
revoke all on schema artecna_push from public, anon, authenticated, service_role;

create table artecna_push.dispositivi (
  impronta text primary key check (impronta ~ '^[0-9a-f]{64}$'),
  utente uuid not null references auth.users(id) on delete cascade,
  iscrizione jsonb not null,
  dal jsonb not null,
  lette timestamptz not null default now(),
  inviate text[] not null default '{}',
  consegna uuid unique, in_corso text[], tentativo timestamptz,
  controllato timestamptz not null default now(),
  prova timestamptz
);
create index per_utente on artecna_push.dispositivi (utente);
create table artecna_push.controlli (
  id uuid primary key default gen_random_uuid(), creato timestamptz not null default now()
);
alter table artecna_push.dispositivi enable row level security;
alter table artecna_push.controlli enable row level security;
revoke all on all tables in schema artecna_push from public, anon, authenticated, service_role;

-- Le sorgenti vengono rivalutate a ogni richiesta, incluse revoche e rinvii.
-- Conserviamo sul dispositivo logico solo i riferimenti agli avvisi già inviati.
create function artecna_push.attivi(d artecna_push.dispositivi)
returns table (categoria text, chiave text)
language sql stable set search_path=pg_catalog,pg_temp as $$
  with abilitato as (
    select 1 where coalesce((select generali from artecna_notifiche.preferenze_notifiche where user_id=d.utente),true)
  ), cantieri as (
    select distinct u.cantiere_id from public.utenti_cantiere u
    where u.user_id=d.utente and u.ruolo='owner'
      and artecna_guardie.utente_puo_modificare_cantiere(u.user_id,u.cantiere_id)
  ), centro as (
    select distinct on (v.modulo,v.record_id) v.modulo,v.id,v.published_at
    from artecna_notifiche.visibili(d.utente) v
    where v.attiva and v.read_at is null and not artecna_notifiche.rinvio_attivo(v.id)
      and d.dal ? v.modulo and v.published_at >= (d.dal->>v.modulo)::timestamptz
    order by v.modulo,v.record_id,v.published_at desc,v.id
  )
  select t.* from abilitato cross join (
    select modulo, modulo||':'||id::text||':'||extract(epoch from published_at)::text from centro
    union all
    select 'licenze', 'l:'||s.licenza::text||':'||extract(epoch from s.data)::text
    from artecna_licenze.storico s where d.dal ? 'licenze'
      and s.data > d.lette and s.data >= (d.dal->>'licenze')::timestamptz
      and s.evento like 'Email verificata e dispositivo attivato · %'
      and exists (select from artecna_licenze.titolare where utente=d.utente)
    union all
    select 'foto', 'f:'||f.id::text from public.foto_cantiere f join cantieri using(cantiere_id)
    where d.dal ? 'foto' and f.created_at > d.lette and f.created_at >= (d.dal->>'foto')::timestamptz
    union all
    select 'consegne','r:'||r.id::text from public.rapportini r join cantieri using(cantiere_id)
    where d.dal ? 'consegne' and r.compilato_da_operaio_id is not null
      and r.created_at > d.lette and r.created_at >= (d.dal->>'consegne')::timestamptz
  ) t;
$$;

create function artecna_push.ritira(segnale uuid)
returns jsonb language plpgsql set search_path=pg_catalog,artecna_push,pg_temp as $$
declare
  d dispositivi%rowtype;
  elenco text[];
  tipo text;
  prossimo uuid;
  invii jsonb := '[]';
begin
  -- Solo identificativi tecnici per verificare le esecuzioni delle ultime 24 ore.
  delete from controlli where creato < now()-interval '24 hours';
  insert into controlli(id) values(segnale) on conflict do nothing;
  if not found then return '{"ok":false,"errore":"negato"}'; end if;
  for d in select * from dispositivi where consegna is null or tentativo<now()-interval '3 minutes'
           order by controllato limit 40 for update skip locked loop
    select coalesce(array_agg(chiave),'{}'), case when count(distinct categoria)=1 then min(categoria) else 'riepilogo' end
      into elenco,tipo from attivi(d);
    if elenco <@ d.inviate then
      update dispositivi set inviate=elenco,consegna=null,in_corso=null,controllato=now() where impronta=d.impronta;
    else
      prossimo:=gen_random_uuid();
      update dispositivi set consegna=prossimo,in_corso=elenco,tentativo=now(),controllato=now() where impronta=d.impronta;
      invii:=invii||jsonb_build_object('id',prossimo,'iscrizione',d.iscrizione,'categoria',tipo,'numero',cardinality(elenco));
      exit when jsonb_array_length(invii)>=10;
    end if;
  end loop;
  return jsonb_build_object('ok',true,'invii',invii);
end;
$$;

-- Solo dal server. L'identità proviene da GoTrue, mai dal modulo della pagina.
create function public.artecna_push_v1(p jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,artecna_push,pg_temp as $$
declare
  az text:=p->>'azione';
  u uuid:=(p->>'utente')::uuid;
  impr text:=p->>'impronta';
  d dispositivi%rowtype;
  titolare boolean;
  canali jsonb;
  elemento jsonb;
  numero integer:=0;
  extra jsonb:='{}';
  negato constant jsonb:='{"ok":false,"errore":"negato"}';
  dati constant jsonb:='{"ok":false,"errore":"dati"}';
begin
  if az='ritira' then return ritira((p->>'id')::uuid); end if;
  if az='esiti' then
    for elemento in select * from jsonb_array_elements(p->'esiti') loop
      if elemento->>'esito'='scaduta' then
        delete from dispositivi where consegna=(elemento->>'id')::uuid;
      else
        update dispositivi set inviate=case when elemento->>'esito'='ok' then in_corso else inviate end,
          consegna=null,in_corso=null where consegna=(elemento->>'id')::uuid;
      end if;
    end loop;
    return '{"ok":true}';
  end if;
  if u is null or az is null or az not in ('stato','salva','lette','prova','disattiva') then return dati; end if;
  titolare:=exists(select from artecna_licenze.titolare where utente=u);
  if impr is not null then
    perform pg_advisory_xact_lock(281226,hashtext(u::text));
    select * into d from dispositivi where impronta=impr for update;
    if found and (d.utente<>u or d.iscrizione is distinct from p->'iscrizione') then return negato; end if;
  end if;
  if az='salva' then
    if impr is null or p->'iscrizione'->>'endpoint' is null or jsonb_typeof(p->'categorie') is distinct from 'array' then return dati; end if;
    if d.impronta is null and (select count(*) from dispositivi where utente=u)>=15 then
      return '{"ok":false,"errore":"limite"}';
    end if;
    select jsonb_object_agg(c,coalesce(d.dal->c,to_jsonb(now()))) into canali
      from jsonb_array_elements_text(p->'categorie') c
      where c in ('agenda','sopralluoghi','scadenziario','pagamenti_fornitori','fatture_da_emettere','rapportini','consegne','foto')
        or (c='licenze' and titolare);
    if canali is null or not (p->'categorie' <@ (select jsonb_agg(k) from jsonb_object_keys(canali) k)) then return negato; end if;
    insert into dispositivi(impronta,utente,iscrizione,dal) values(impr,u,p->'iscrizione',canali)
    on conflict(impronta) do update set dal=excluded.dal
      where dispositivi.utente=u and dispositivi.iscrizione=excluded.iscrizione returning * into d;
    if not found then return negato; end if;
  elsif az='disattiva' then
    delete from dispositivi where impronta=impr and utente=u;
    d:=null;
  elsif az='lette' then
    if d.impronta is null or p->>'fino' is null then return dati; end if;
    update dispositivi set lette=greatest(lette,least(now(),(p->>'fino')::timestamptz))
      where impronta=impr returning * into d;
  elsif az='prova' then
    if d.impronta is null then return negato; end if;
    if exists(select from dispositivi where utente=u and prova>now()-interval '60 seconds') then
      return '{"ok":false,"errore":"frequenza"}';
    end if;
    update dispositivi set prova=now() where impronta=impr;
  end if;
  if d.impronta is not null then
    select count(*), jsonb_build_object('foto',count(*) filter(where categoria='foto'),
      'licenze',count(*) filter(where categoria='licenze'),'consegne',count(*) filter(where categoria='consegne'))
      into numero,extra from attivi(d);
  end if;
  return jsonb_build_object('ok',true,'titolare',titolare,'attivo',d.impronta is not null,
    'categorie',coalesce((select jsonb_agg(k order by k) from jsonb_object_keys(d.dal) k where k<>'licenze' or titolare),'[]'),
    'extra',extra,'numero',numero,'fino',now());
end;
$$;
revoke all on all functions in schema artecna_push from public, anon, authenticated, service_role;
revoke all on function public.artecna_push_v1(jsonb) from public, anon, authenticated;
grant execute on function public.artecna_push_v1(jsonb) to service_role;
notify pgrst,'reload schema';
commit;
