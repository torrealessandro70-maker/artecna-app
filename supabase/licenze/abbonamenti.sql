-- Dopo quote.sql e verifica-traffico.sql. Nessuna assegnazione implicita.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

do $$
begin
  if to_regprocedure('artecna_licenze.consumi_v2(jsonb)') is null
    or to_regprocedure('public.artecna_consumi_v2(jsonb)') is null
    or to_regprocedure('artecna_filtro.verifica_traffico_utente()') is null
    or not exists(select from pg_db_role_setting s where s.setrole='authenticator'::regrole
      and 'pgrst.db_pre_request=public.verifica_traffico_artecna'=any(s.setconfig))
    then raise exception 'Installare prima il controllo del traffico ARTECNA'; end if;
end $$;

create table artecna_licenze.piani (
  codice text primary key check(codice in ('base','professional','premium')),
  versione integer not null default 1 check(versione>0),
  attivo boolean not null default false,
  mensile integer check(mensile between 0 and 100000000),
  annuale integer check(annuale between 0 and 100000000),
  spazio bigint check(spazio between 1 and 1000000000000000),
  traffico bigint check(traffico between 1 and 1000000000000000),
  moduli text[] not null check(moduli <@ array['creaPreventivo','creaPos','creaPimus','prezzari','quaderno3D',
    'rapportini','attivita','economia','registro','pagamenti','operai','agenda']),
  check(not attivo or mensile is not null or annuale is not null)
);
insert into artecna_licenze.piani(codice,moduli)
select c,array['creaPreventivo','creaPos','creaPimus','prezzari','quaderno3D','rapportini','attivita',
  'economia','registro','pagamenti','operai','agenda']
from unnest(array['base','professional','premium']) c;

-- Condizioni fissate all'assegnazione. Le soglie precedenti si mantengono
-- anche quando si sostituisce un abbonamento già in corso con un altro.
create table artecna_licenze.abbonamenti (
  chiave text primary key references artecna_licenze.limiti_consumi(chiave),
  codice text not null references artecna_licenze.piani(codice),
  versione integer not null check(versione>0),
  periodicita text not null check(periodicita in ('mensile','annuale')),
  centesimi integer not null check(centesimi between 0 and 100000000),
  spazio bigint,
  traffico bigint,
  moduli text[] not null,
  dal date not null,
  scadenza date not null check(scadenza>dal),
  spazio_prima bigint,
  traffico_prima bigint,
  modalita_prima text not null check(modalita_prima in ('avviso','parziale','blocco'))
);
create table artecna_licenze.storico_abbonamenti (
  id uuid primary key default gen_random_uuid(),
  istante timestamptz not null default statement_timestamp(),
  gestore uuid not null,
  azione text not null,
  riferimento text not null,
  prima jsonb,
  dopo jsonb
);
alter table artecna_licenze.piani enable row level security;
alter table artecna_licenze.abbonamenti enable row level security;
alter table artecna_licenze.storico_abbonamenti enable row level security;
revoke all on artecna_licenze.piani,artecna_licenze.abbonamenti,artecna_licenze.storico_abbonamenti
  from public,anon,authenticated,service_role;

create function artecna_licenze.scheda_abbonamento(a artecna_licenze.abbonamenti)
returns jsonb language sql stable strict security invoker
set search_path=pg_catalog,pg_temp
set timezone='Europe/Rome'
as $$
  select jsonb_build_object('codice',a.codice,'versione',a.versione,'periodicita',a.periodicita,
    'centesimi',a.centesimi,'spazio',a.spazio,'traffico',a.traffico,'moduli',a.moduli,
    'dal',a.dal,'scadenza',a.scadenza,'scaduto',statement_timestamp()::date>=a.scadenza)
$$;

create function artecna_licenze.consumi_con_piani(p jsonb)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,artecna_licenze,pg_temp
set timezone='Europe/Rome'
as $$
declare
  az text:=p->>'azione';
  attore uuid:=(p->>'utente')::uuid;
  k text:=p->>'chiave';
  oggi date:=statement_timestamp()::date;
  piano piani%rowtype;
  attuale abbonamenti%rowtype;
  nuovo abbonamenti%rowtype;
  esito jsonb;
  vista jsonb;
  soglie jsonb;
  modo text;
  estendi boolean;
  conto uuid;
  gruppo uuid;
  ok constant jsonb:='{"ok":true}';
  dati constant jsonb:='{"ok":false,"errore":"dati"}';
  negato constant jsonb:='{"ok":false,"errore":"negato"}';
  conflitto constant jsonb:='{"ok":false,"errore":"conflittoConsumi"}';
  presente constant jsonb:='{"ok":false,"errore":"pianoAttivo"}';
  assente constant jsonb:='{"ok":false,"errore":"pianoAssente"}';
begin
  -- L'impresa del cliente proviene sempre dalla quota calcolata per l'utente verificato.
  if az in ('traffico','quotaTraffico','offerteTraffico') then
    esito:=consumi_v2(p);
    if esito->>'ok' is distinct from 'true' then return esito; end if;
    select scheda_abbonamento(a) into vista from abbonamenti a where a.chiave=esito#>>'{quota,chiave}';
    return jsonb_set(esito,'{quota,abbonamento}',coalesce(vista,'null'::jsonb));
  end if;
  if az='ordinaTraffico' then
    perform pg_advisory_xact_lock(619263,4105);
    if exists(select from abbonamenti a where a.chiave=coalesce(
      (select 'p:'||g.persona::text from gruppi_consumi g where g.account=attore),'a:'||attore::text)
      and oggi>=a.scadenza) then return '{"ok":false,"errore":"pianoScaduto"}'; end if;
    return consumi_v2(p);
  end if;
  if az is null or az not in ('consumi','salvaPiano','assegnaPiano','rimuoviPiano','limitiConsumi','associaConsumi')
    then return consumi_v2(p); end if;
  if not exists(select from titolare t join auth.users u on u.id=t.utente where t.utente=attore
    and u.deleted_at is null and not coalesce(u.is_anonymous,false)) then return negato; end if;

  if az='consumi' then
    perform pg_advisory_xact_lock_shared(619263,4105);
    esito:=consumi_v2(p);
    if esito->>'ok' is distinct from 'true' then return esito; end if;
    select coalesce(jsonb_agg(x.riga||jsonb_build_object('abbonamento',scheda_abbonamento(a))
      order by x.pos),'[]'::jsonb) into vista
    from jsonb_array_elements(esito#>'{quadro,imprese}') with ordinality as x(riga,pos)
    left join abbonamenti a on a.chiave=x.riga->>'chiave';
    return jsonb_set(jsonb_set(esito,'{quadro,imprese}',vista),'{quadro,piani}',
      (select jsonb_agg(to_jsonb(c) order by c.codice='base' desc,c.codice='professional' desc) from piani c));
  end if;

  -- Lo stesso lock della v2 copre listino, cambi di gruppo, soglie, ordini e accrediti.
  perform pg_advisory_xact_lock(619263,4105);
  if az='associaConsumi' then
    conto:=(p->>'account')::uuid;
    gruppo:=(p->>'precedente')::uuid;
    if p->>'persona' is not null then
      if exists(select from abbonamenti where chiave='a:'||conto::text)
        or (conto=attore and exists(select from abbonamenti where chiave='p:'||(p->>'persona')::uuid::text))
        then return presente; end if;
    elsif exists(select from abbonamenti where chiave='p:'||gruppo::text)
      and not exists(select from gruppi_consumi g join auth.users u on u.id=g.account where g.persona=gruppo
        and g.account<>conto and u.deleted_at is null and not coalesce(u.is_anonymous,false))
      then return presente; end if;
    return consumi_v2(p);
  end if;

  if az='salvaPiano' then
    if not (p ?& array['mensile','annuale','spazio','traffico','moduli','versione'])
      or jsonb_typeof(p->'attivo') is distinct from 'boolean'
      or jsonb_typeof(p->'versione') is distinct from 'number'
      or jsonb_typeof(p->'moduli') is distinct from 'array'
      or exists(select from jsonb_each(p) x where x.key in ('mensile','annuale','spazio','traffico')
        and jsonb_typeof(x.value) not in ('number','null'))
      then return dati; end if;
    if jsonb_array_length(p->'moduli')>12 or
      jsonb_array_length(p->'moduli')<>(select count(distinct value) from jsonb_array_elements_text(p->'moduli'))
      then return dati; end if;
    select * into piano from piani where codice=p->>'codice';
    if not found then return dati; end if;
    if piano.versione is distinct from (p->>'versione')::integer then return conflitto; end if;
    update piani as c set versione=c.versione+1,attivo=(p->>'attivo')::boolean,
      mensile=(p->>'mensile')::integer,annuale=(p->>'annuale')::integer,
      spazio=(p->>'spazio')::bigint,traffico=(p->>'traffico')::bigint,
      moduli=array(select jsonb_array_elements_text(p->'moduli'))
    where c.codice=piano.codice returning to_jsonb(c) into vista;
    insert into storico_abbonamenti(gestore,azione,riferimento,prima,dopo)
      values(attore,az,piano.codice,to_jsonb(piano),vista);
    return ok;
  end if;
  select * into attuale from abbonamenti where chiave=k;
  if az='limitiConsumi' then
    if attuale.chiave is not null and ((p->>'spazio')::bigint is distinct from attuale.spazio
      or (p->>'traffico')::bigint is distinct from attuale.traffico) then return presente; end if;
    return consumi_v2(p);
  end if;
  if k is null or k !~ '^[ap]:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or jsonb_typeof(p->'versione') is distinct from 'number' then return dati; end if;
  if (p->>'versione')::integer is distinct from coalesce((select versione from limiti_consumi where chiave=k),0)
    then return conflitto; end if;
  if az='rimuoviPiano' then
    if attuale.chiave is null then return assente; end if;
    soglie:=jsonb_build_object('spazio',attuale.spazio_prima,'traffico',attuale.traffico_prima,'modalita',attuale.modalita_prima);
  else
    if jsonb_typeof(p->'rinnovo') is distinct from 'boolean'
      or jsonb_typeof(p->'versionePiano') is distinct from 'number'
      or coalesce(p->>'periodicita','') not in ('mensile','annuale')
      or coalesce(p->>'modalita','') not in ('avviso','parziale','blocco') then return dati; end if;
    if not exists(select from auth.users u left join gruppi_consumi g on g.account=u.id
      where u.deleted_at is null and not coalesce(u.is_anonymous,false)
        and coalesce('p:'||g.persona::text,'a:'||u.id::text)=k)
      or k='a:'||attore::text or exists(select from gruppi_consumi g where g.account=attore and 'p:'||g.persona::text=k)
      then return conflitto; end if;
    select * into piano from piani where codice=p->>'codice';
    if not found then return dati; end if;
    if piano.versione is distinct from (p->>'versionePiano')::integer then return conflitto; end if;
    if not piano.attivo then return assente; end if;
    nuovo.chiave:=k;
    nuovo.codice:=piano.codice;
    nuovo.versione:=piano.versione;
    nuovo.periodicita:=p->>'periodicita';
    nuovo.centesimi:=case when nuovo.periodicita='mensile' then piano.mensile else piano.annuale end;
    if nuovo.centesimi is null then return assente; end if;
    nuovo.spazio:=piano.spazio;
    nuovo.traffico:=piano.traffico;
    nuovo.moduli:=piano.moduli;
    estendi:=(p->>'rinnovo')::boolean;
    if estendi then
      if attuale.chiave is null then return assente; end if;
      if attuale.codice<>nuovo.codice or attuale.versione<>nuovo.versione or attuale.periodicita<>nuovo.periodicita
        then return conflitto; end if;
    end if;
    nuovo.dal:=case when estendi and attuale.scadenza>oggi then attuale.dal else oggi end;
    nuovo.scadenza:=(case when estendi then greatest(oggi,attuale.scadenza) else oggi end)
      + case when nuovo.periodicita='mensile' then interval '1 month' else interval '12 months' end;
    if attuale.chiave is not null then
      nuovo.spazio_prima:=attuale.spazio_prima;
      nuovo.traffico_prima:=attuale.traffico_prima;
      nuovo.modalita_prima:=attuale.modalita_prima;
    else
      select spazio,traffico into nuovo.spazio_prima,nuovo.traffico_prima from limiti_consumi where chiave=k;
      select modalita into modo from modalita_consumi where chiave=k;
      nuovo.modalita_prima:=coalesce(modo,'avviso');
    end if;
    soglie:=jsonb_build_object('spazio',nuovo.spazio,'traffico',nuovo.traffico,'modalita',p->>'modalita');
  end if;
  if soglie->>'traffico' is null and extra_traffico(k)>0 then return '{"ok":false,"errore":"extraAttivo"}'; end if;
  esito:=consumi_v2(soglie||jsonb_build_object('azione','limitiConsumi','chiave',k,'versione',p->'versione','utente',attore));
  if esito<>ok then return esito; end if;
  delete from abbonamenti where chiave=k;
  if az='assegnaPiano' then insert into abbonamenti select nuovo.*; end if;
  insert into storico_abbonamenti(gestore,azione,riferimento,prima,dopo)
    values(attore,case when estendi then 'rinnovaPiano' else az end,k,
      case when attuale.chiave is not null then to_jsonb(attuale) end,
      case when nuovo.chiave is not null then to_jsonb(nuovo) end);
  return ok;
exception
  when unique_violation then return conflitto;
  when data_exception or check_violation or not_null_violation then return dati;
end $$;

create or replace function public.artecna_consumi_v2(p jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp
as $$ select artecna_licenze.consumi_con_piani(p) $$;
revoke all on function artecna_licenze.scheda_abbonamento(artecna_licenze.abbonamenti),
  artecna_licenze.consumi_con_piani(jsonb),public.artecna_consumi_v2(jsonb) from public,anon,authenticated,service_role;
grant execute on function artecna_licenze.consumi_con_piani(jsonb),public.artecna_consumi_v2(jsonb) to service_role;

-- Il controllo pre-request mantiene le eccezioni esistenti. A piano attivo
-- Home e cantieri possono ancora leggere i dati comuni a più sezioni.
create or replace function artecna_filtro.verifica_traffico_utente()
returns void language plpgsql stable security definer
set search_path=pg_catalog,pg_temp
set timezone='Europe/Rome'
as $$
declare
  utente_corrente uuid:=auth.uid();
  k text;
  scadenza date;
  moduli text[];
  richiesto text;
  modo text;
  risorsa text;
  metodo text;
  stato text;
begin
  if utente_corrente is null
    or exists(select from artecna_licenze.titolare t where t.utente=utente_corrente)
    then return; end if;
  k:=coalesce((select 'p:'||g.persona::text from artecna_licenze.gruppi_consumi g where g.account=utente_corrente),
    'a:'||utente_corrente::text);
  select a.scadenza,a.moduli into scadenza,moduli from artecna_licenze.abbonamenti a where a.chiave=k;
  if scadenza<=statement_timestamp()::date then
    raise sqlstate 'PT403' using message='ARTECNA_ABBONAMENTO_SCADUTO';
  end if;
  select m.modalita into modo from artecna_licenze.modalita_consumi m where m.chiave=k;
  if moduli is not null or modo='parziale' then
    risorsa:=regexp_replace(rtrim(split_part(coalesce(current_setting('request.path',true),''),'?',1),'/'),'^/rest/v1/','/');
    metodo:=upper(coalesce(current_setting('request.method',true),''));
    if moduli is not null and metodo in ('POST','PUT','PATCH','DELETE') then
      richiesto:=case risorsa when '/operai' then 'operai' when '/rapportini' then 'rapportini'
        when '/rpc/elimina_rapportino_legacy_senza_allegati' then 'rapportini'
        when '/pagamenti_operai' then 'pagamenti' when '/prezzi_lavorazioni' then 'prezzari' end;
      if richiesto is not null and not (richiesto=any(moduli)) then
        raise sqlstate 'PT403' using message='ARTECNA_MODULO_ESCLUSO';
      end if;
    end if;
  end if;
  if modo is null or modo='avviso' then return; end if;
  if modo='parziale' and not ((risorsa='/prezzi_lavorazioni' and metodo in ('GET','HEAD'))
    or (risorsa='/rpc/versione_prezzi_artecna' and metodo in ('GET','HEAD','POST'))) then return; end if;
  stato:=artecna_licenze.quota_traffico(utente_corrente)->>'stato';
  if stato='blocco' then
    raise sqlstate 'PT429' using message='ARTECNA_TRAFFICO_BLOCCO';
  elsif stato='parziale' then
    raise sqlstate 'PT429' using message='ARTECNA_TRAFFICO_PARZIALE';
  end if;
end $$;
notify pgrst,'reload schema';
commit;
