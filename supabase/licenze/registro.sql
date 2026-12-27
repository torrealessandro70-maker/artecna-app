-- Installazione unica. Se lo schema o la funzione esistono, l'intera operazione si annulla.
-- Il titolare si assegna separatamente indicando l'UUID del suo account verificato.
begin;
set local lock_timeout = '5s';

create schema artecna_licenze;
revoke all on schema artecna_licenze from public, anon, authenticated, service_role;
grant usage on schema artecna_licenze to service_role;

create table artecna_licenze.titolare (
  utente uuid primary key references auth.users(id) on delete cascade
);
create unique index unico_titolare on artecna_licenze.titolare ((true));

create table artecna_licenze.licenze (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 1 and 80),
  codice text not null unique check (codice ~ '^[0-9a-f]{64}$'),
  limite smallint not null check (limite between 1 and 20),
  creata timestamptz not null default clock_timestamp(),
  scadenza timestamptz,
  attiva boolean not null default true
);

create table artecna_licenze.dispositivi (
  id uuid primary key default gen_random_uuid(),
  licenza uuid not null references artecna_licenze.licenze(id),
  impronta text not null check (impronta ~ '^[0-9a-f]{64}$'),
  nome text not null check (length(btrim(nome)) between 1 and 80),
  prima timestamptz not null default clock_timestamp(),
  ultima timestamptz not null default clock_timestamp(),
  attiva boolean not null default true,
  corrente boolean not null default true,
  unique (licenza, impronta)
);
-- Un altro codice può sostituire la licenza corrente solo con un'attivazione esplicita.
create unique index una_corrente on artecna_licenze.dispositivi (impronta) where corrente;

alter table artecna_licenze.titolare enable row level security;
alter table artecna_licenze.licenze enable row level security;
alter table artecna_licenze.dispositivi enable row level security;
revoke all on all tables in schema artecna_licenze from public, anon, authenticated, service_role;
grant select on artecna_licenze.titolare to service_role;
grant select,insert,update on artecna_licenze.licenze to service_role;
grant select,insert,update,delete on artecna_licenze.dispositivi to service_role;

create function public.artecna_licenze_v1(p jsonb)
returns jsonb language plpgsql security invoker
set search_path = pg_catalog, artecna_licenze, pg_temp
set timezone = 'UTC'
as $$
declare
  az text := p->>'azione';
  cod text := p->>'hashCodice';
  disp text := p->>'hashDispositivo';
  etichetta text := btrim(p->>'nome');
  proprietario boolean;
  giorni integer;
  bersaglio uuid;
  l licenze%rowtype;
  d dispositivi%rowtype;
  ora timestamptz;
  ok constant jsonb := '{"ok":true}';
  dati constant jsonb := '{"ok":false,"errore":"dati"}';
  negato constant jsonb := '{"ok":false,"errore":"negato"}';
  assente constant jsonb := '{"ok":false,"errore":"assente"}';
  bloccata constant jsonb := '{"ok":false,"errore":"bloccata"}';
begin
  if current_user <> 'service_role' then return negato; end if;
  if az in ('attiva','crea','sostituisci') and coalesce(cod,'') !~ '^[0-9a-f]{64}$' then return dati; end if;
  if az in ('attiva','crea') and (jsonb_typeof(p->'nome') is distinct from 'string'
      or length(etichetta) not between 1 and 80) then return dati; end if;

  if az in ('verifica','attiva') then
    if coalesce(disp,'') !~ '^[0-9a-f]{64}$' then return dati; end if;
    -- Serializza il cambio di licenza tra finestre dello stesso browser.
    perform pg_advisory_xact_lock(17924601,hashtext(disp));
    if az='attiva' then
      -- Lo stesso lock tutela conteggio, attivazione, blocco e rotazione del codice.
      select * into l from licenze where codice=cod for update;
      if not found then return '{"ok":false,"errore":"codice"}'; end if;
    else
      select * into l from licenze where id=(
        select licenza from dispositivi where impronta=disp and corrente
      ) for share;
      if not found then return '{"ok":false,"errore":"attivazione"}'; end if;
    end if;
    select * into d from dispositivi where licenza=l.id and impronta=disp for update;
    if az='verifica' and d.corrente is not true then return '{"ok":false,"errore":"attivazione"}'; end if;
    ora := clock_timestamp();
    if not l.attiva or d.attiva is false then return bloccata; end if;
    if l.scadenza<=ora then return '{"ok":false,"errore":"scaduta"}'; end if;
    if az='attiva' then
      if d.id is null and (select count(*) from dispositivi where licenza=l.id)>=l.limite then
        return '{"ok":false,"errore":"limite"}';
      end if;
      update dispositivi set corrente=false where impronta=disp and corrente and licenza<>l.id;
      if d.id is null then
        insert into dispositivi(licenza,impronta,nome) values(l.id,disp,etichetta);
      else
        update dispositivi set corrente=true, ultima=ora, nome=etichetta where id=d.id;
      end if;
    elsif d.ultima<=ora-interval '5 minutes' then
      update dispositivi set ultima=ora where id=d.id;
    end if;
    return ok || jsonb_build_object('scadenza',l.scadenza);
  end if;

  -- Solo il server passa l'UUID convalidato. Nessuna assegnazione automatica.
  select exists(select from titolare where utente::text=p->>'utente') into proprietario;
  if az='titolare' then return ok || jsonb_build_object('titolare',proprietario); end if;
  if not proprietario then return negato; end if;

  if az='elenco' then
    ora := clock_timestamp();
    return ok || jsonb_build_object('licenze',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',a.id,'nome',a.nome,'creata',a.creata,'attiva',a.attiva,'limite',a.limite,
        'scadenza',a.scadenza,'scaduta',coalesce(a.scadenza<=ora,false),
        'dispositivi',coalesce((
          select jsonb_agg(jsonb_build_object(
            'id',b.id,'nome',b.nome,'attiva',b.attiva,'corrente',b.corrente,'prima',b.prima,'ultima',b.ultima
          ) order by b.ultima desc,b.id) from dispositivi b where b.licenza=a.id
        ),'[]'::jsonb)
      ) order by a.creata desc,a.id) from licenze a
    ),'[]'::jsonb));
  end if;

  if az in ('crea','rinnova') then
    if jsonb_typeof(p->'giorni') is distinct from 'number' or (p->>'giorni') not in ('0','15','30') then return dati; end if;
    giorni := (p->>'giorni')::integer;
  end if;
  if az='crea' then
    if jsonb_typeof(p->'limite') is distinct from 'number' or (p->>'limite') !~ '^([1-9]|1[0-9]|20)$' then return dati; end if;
    ora := clock_timestamp();
    insert into licenze(nome,codice,limite,creata,scadenza)
    values(etichetta,cod,(p->>'limite')::integer,ora,case when giorni>0 then ora+make_interval(days=>giorni) end)
    returning id into bersaglio;
    return ok || jsonb_build_object('id',bersaglio);
  end if;
  if coalesce(p->>'id','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return dati; end if;
  bersaglio := (p->>'id')::uuid;
  if az in ('statoLicenza','statoDispositivo') then
    if jsonb_typeof(p->'attiva') is distinct from 'boolean' then return dati; end if;
    if az='statoLicenza' then
      update licenze set attiva=(p->>'attiva')::boolean where id=bersaglio;
    else
      update dispositivi set attiva=(p->>'attiva')::boolean where id=bersaglio;
    end if;
    if not found then return assente; end if;
  elsif az='rinnova' then
    update licenze set scadenza=case when giorni>0 then
      greatest(clock_timestamp(),scadenza)+make_interval(days=>giorni) end where id=bersaglio;
    if not found then return assente; end if;
  elsif az='sostituisci' then
    update licenze set codice=cod where id=bersaglio and codice<>cod;
    if not found then return assente; end if;
    delete from dispositivi where licenza=bersaglio and not attiva;
  else
    return dati;
  end if;
  return ok;
end;
$$;
revoke all on function public.artecna_licenze_v1(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.artecna_licenze_v1(jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
