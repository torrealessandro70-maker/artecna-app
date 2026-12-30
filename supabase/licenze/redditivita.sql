-- Dopo abbonamenti.sql. Solo conteggi, tariffe del titolare e aggregati del mese italiano.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

create table if not exists artecna_licenze.costi (
  unico boolean primary key default true check(unico),
  dal timestamptz not null default statement_timestamp(),
  versione integer not null default 0 check(versione>=0),
  parametri jsonb
);
insert into artecna_licenze.costi default values on conflict do nothing;

-- Una chiave di impresa fissata alla registrazione. Nessun input o risultato AI.
create table if not exists artecna_licenze.misure_ai (
  id uuid primary key,
  istante timestamptz not null default statement_timestamp(),
  chiave text not null,
  modello text not null,
  ingresso integer not null check(ingresso>=0),
  cache integer not null check(cache between 0 and ingresso),
  uscita integer not null check(uscita>=0),
  secondi numeric(12,3) not null check(secondi>=0),
  web integer not null check(web>=0),
  incompleta boolean not null,
  check(modello in ('gpt-4.1-mini','gpt-6.1-sol','whisper-1') or (modello='altro' and incompleta))
);
create index if not exists misure_ai_tempo on artecna_licenze.misure_ai(istante);
alter table artecna_licenze.misure_ai enable row level security;
alter table artecna_licenze.costi enable row level security;
revoke all on artecna_licenze.misure_ai,artecna_licenze.costi from public,anon,authenticated,service_role;

create or replace function artecna_licenze.redditivita_v1(p jsonb)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,artecna_licenze,pg_temp
set timezone='Europe/Rome'
as $$
declare
  az text:=p->>'azione';
  attore uuid;
  k text;
  mese_corrente date:=date_trunc('month',statement_timestamp())::date;
  esito jsonb;
  q jsonb;
  par jsonb:=p->'parametri';
  ver integer;
  campi constant text[]:=array['cambio','supabase','vercel','altriEuro','trafficoIncluso','trafficoGB',
    'fileInclusi','fileGB','discoIncluso','discoGB','miniIn','miniCache','miniOut',
    'solIn','solCache','solOut','whisperMin','webMille'];
  dati constant jsonb:='{"ok":false,"errore":"dati"}';
  negato constant jsonb:='{"ok":false,"errore":"negato"}';
begin
  if jsonb_typeof(p) is distinct from 'object' then return dati; end if;
  attore:=(p->>'utente')::uuid;
  if az='registraAi' then
    -- Chiamata interna del server. L'impresa non è mai accettata dal chiamante.
    if not (p ? 'utente') or p-array['azione','utente','id','modello','ingresso','cache','uscita','secondi','web','incompleta']<>'{}'::jsonb
      or jsonb_typeof(p->'incompleta') is distinct from 'boolean'
      or (p->>'secondi')::numeric<0
      or exists(select from jsonb_each(p) e where e.key in ('ingresso','cache','uscita','secondi','web')
        and jsonb_typeof(e.value)<>'number') then return dati; end if;
    if attore is null then
      k:='non-attribuita';
    else
      select coalesce('p:'||g.persona::text,'a:'||u.id::text) into k
      from auth.users u left join gruppi_consumi g on g.account=u.id
      where u.id=attore and u.deleted_at is null and not coalesce(u.is_anonymous,false);
      if not found then return negato; end if;
    end if;
    insert into misure_ai(id,chiave,modello,ingresso,cache,uscita,secondi,web,incompleta)
      values((p->>'id')::uuid,k,p->>'modello',(p->>'ingresso')::integer,(p->>'cache')::integer,
        (p->>'uscita')::integer,(p->>'secondi')::numeric,coalesce((p->>'web')::integer,0),(p->>'incompleta')::boolean)
      on conflict(id) do nothing;
    return '{"ok":true}';
  end if;
  if not exists(select from titolare t join auth.users u on u.id=t.utente where t.utente=attore
    and u.deleted_at is null and not coalesce(u.is_anonymous,false)) then return negato; end if;
  if az='salvaCosti' then
    if jsonb_typeof(par) is distinct from 'object' or jsonb_typeof(p->'versione') is distinct from 'number'
      or not (par ?& campi) or par-campi<>'{}'::jsonb
      or exists(select from jsonb_each(par) e where jsonb_typeof(e.value)<>'number'
        or e.value::numeric not between 0 and 1000000)
      or (par->>'cambio')::numeric not between 0.01 and 100 then return dati; end if;
    update costi c set parametri=par,versione=c.versione+1 where c.versione=(p->>'versione')::integer
    returning c.versione into ver;
    if not found then return '{"ok":false,"errore":"conflittoConsumi"}'; end if;
    return jsonb_build_object('ok',true,'versione',ver);
  end if;
  if az is distinct from 'redditivita' then return dati; end if;
  perform pg_advisory_xact_lock_shared(619263,4105);
  -- Riusa la misura di file e registri. Non caricare gli ultimi 100 ordini del pannello:
  -- i ricavi dei pacchetti devono comprendere TUTTI e soli gli accrediti del mese.
  esito:=consumi_v1(jsonb_build_object('azione','consumi','utente',attore));
  if esito->>'ok' is distinct from 'true' then return esito; end if;
  q:=esito->'quadro';
  with soggetti as (
    select value->>'chiave' as chiave,value as r from jsonb_array_elements(q->'imprese')
  ), vendite as (
    select chiave,count(*) as ordini,sum(centesimi) as eurocent
    from ordini_traffico where stato='accreditato' and mese=mese_corrente group by chiave
  ), modelli as (
    select chiave,modello,count(*) as richieste,sum(ingresso) as ingresso,sum(cache) as cache,
      sum(uscita) as uscita,sum(secondi) as secondi,sum(web) as web,count(*) filter(where incompleta) as incomplete
    from misure_ai where istante>=mese_corrente and istante<mese_corrente+interval '1 month'
    group by chiave,modello
  ), ai as (
    select chiave,jsonb_agg(to_jsonb(m)-'chiave' order by modello) as misure from modelli m group by chiave
  ), chiavi as (
    select chiave from soggetti union select chiave from vendite
    union select chiave from ai union select chiave from abbonamenti
  ), elenco as (
    select c.chiave,s.r,c.chiave='a:'||attore::text or exists(select from gruppi_consumi g
      where g.account=attore and 'p:'||g.persona::text=c.chiave) as capo,
      row_number() over(order by c.chiave) as n
    from chiavi c left join soggetti s using(chiave)
  )
  select jsonb_agg(jsonb_build_object(
    'chiave',e.chiave,'titolare',e.capo,'account',coalesce(jsonb_array_length(e.r->'account'),0),
    'nome',case when e.chiave='non-attribuita' then 'AI non attribuita'
      when left(e.chiave,2)='p:' then e.r->>'nome'
      when e.capo then 'ARTECNA · Titolare'
      when e.r is null then 'Account precedente '||e.n else 'Account online '||e.n end,
    'file',coalesce(e.r->'file','0'::jsonb),'dati',coalesce(e.r->'dati','0'::jsonb),
    'traffico',e.r->'traffico','dal',e.r->'dal','abbonamento',scheda_abbonamento(a),
    'ordini',coalesce(v.ordini,0),'pacchetti',coalesce(v.eurocent,0),
    'ai',coalesce(ai.misure,'[]'::jsonb)) order by e.chiave) into esito
  from elenco e left join abbonamenti a using(chiave) left join vendite v using(chiave) left join ai using(chiave);
  return jsonb_build_object('ok',true,'redditivita',jsonb_build_object(
    'al',q->'al','mese',q->'mese','nonAttribuiti',q->'nonAttribuiti','imprese',esito,
    'piani',(select jsonb_agg(to_jsonb(c) order by c.codice='base' desc,c.codice='professional' desc) from piani c))
    ||(select to_jsonb(c)-'unico' from costi c));
exception when data_exception or check_violation or not_null_violation then return dati;
end $$;

create or replace function public.artecna_redditivita_v1(p jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp
as $$ select artecna_licenze.redditivita_v1(p) $$;
revoke all on function artecna_licenze.redditivita_v1(jsonb),public.artecna_redditivita_v1(jsonb)
  from public,anon,authenticated,service_role;
grant execute on function artecna_licenze.redditivita_v1(jsonb),public.artecna_redditivita_v1(jsonb) to service_role;
notify pgrst,'reload schema';
commit;
