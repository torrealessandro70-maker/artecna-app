-- Dopo abbonamenti.sql. Solo il modello corrente, senza copie dei documenti.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

create table artecna_licenze.modelli_aziendali (
  chiave text primary key check (chiave ~ '^[ap]:[0-9a-f-]{36}$'),
  versione integer not null check (versione>0),
  modello jsonb check (octet_length(modello::text)<=195000),
  aggiornato timestamptz not null default now()
);
alter table artecna_licenze.modelli_aziendali enable row level security;
revoke all on artecna_licenze.modelli_aziendali from public,anon,authenticated,service_role;

-- La chiave ricevuta serve solo a rifiutare richieste rimaste aperte su
-- un'altra azienda. Identità e appartenenza provengono dal database.
create function public.modello_aziendale_v1(p jsonb)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,artecna_licenze,pg_temp
as $$
declare
  u uuid:=auth.uid();
  az text:=p->>'azione';
  q jsonb;
  k text;
  m jsonb;
  v integer;
  base jsonb;
  risultato jsonb;
  negato constant jsonb:='{"errore":"accesso"}';
  dati constant jsonb:='{"errore":"dati"}';
begin
  if u is null or az is null or az not in ('leggi','salva') then return negato; end if;
  -- Stesso blocco dei collegamenti aziendali. Letture concorrenti ammesse.
  perform pg_advisory_xact_lock_shared(619263,4105);
  q:=consumi_con_piani(jsonb_build_object('azione','quotaTraffico','utente',u))->'quota';
  k:=q->>'chiave';
  if k is null or k is distinct from p->>'chiave' or u::text is distinct from p->>'account'
    or q->>'stato'='blocco' then return negato; end if;
  if q->>'titolare' is distinct from 'true' and q->'abbonamento'<>'null'::jsonb then
    if q#>>'{abbonamento,scaduto}'='true' or (az='salva' and
      not coalesce((q#>'{abbonamento,moduli}') ? 'creaPreventivo',false)) then return negato; end if;
  end if;
  if az='salva' then
    if not (p ? 'modello') or jsonb_typeof(p->'versione') is distinct from 'number'
      or (p->>'versione') !~ '^[0-9]{1,9}$' then return dati; end if;
    v:=(p->>'versione')::integer;
    m:=nullif(p->'modello','null'::jsonb);
    if m is not null then
      if jsonb_typeof(m)<>'object' or octet_length(m::text)>195000 then return dati; end if;
      if not (m ?& array['nome','sottotitolo','indirizzo','piva','telefono','email','origine','simbolo','carattere','colori','usaLogo','png'])
        or (select count(*) from jsonb_object_keys(m))<>12 or btrim(m->>'nome')=''
        or exists (select from (values ('nome',100),('sottotitolo',80),('indirizzo',150),('piva',24),
          ('telefono',35),('email',120),('origine',6),('simbolo',8),('carattere',8)) c(campo,limite)
          where jsonb_typeof(m->campo)<>'string' or length(m->>campo)>limite or (m->>campo) ~ '[[:cntrl:]]')
        or m->>'origine' not in ('crea','carica') or m->>'simbolo' not in ('iniziali','casa','edificio','testo')
        or m->>'carattere' not in ('moderno','classico','tecnico')
        or m->'colori' not in ('0'::jsonb,'1'::jsonb,'2'::jsonb,'3'::jsonb)
        or jsonb_typeof(m->'usaLogo')<>'boolean' or jsonb_typeof(m->'png')<>'string'
        or (m->>'png'='' and m->>'usaLogo'='true')
        or (m->>'png'<>'' and (length(m->>'png') not between 100 and 190000 or
          m->>'png' !~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$'))
        then return dati; end if;
      -- Le testate sono PNG generati dall'editor nelle quattro risoluzioni previste.
      if m->>'png'<>'' then
        if substr(m->>'png',23,32) !~ '^[A-Za-z0-9+/]{32}$' then return dati; end if;
        if encode(decode(substr(m->>'png',23,32),'base64'),'hex') not in (
          '89504e470d0a1a0a0000000d4948445200000320000000c8',
          '89504e470d0a1a0a0000000d4948445200000280000000a0',
          '89504e470d0a1a0a0000000d49484452000001e000000078',
          '89504e470d0a1a0a0000000d49484452000001680000005a'
        ) then return dati; end if;
      end if;
    end if;
    -- Conserva il contatore al ripristino per impedire scritture obsolete.
    if v=0 then
      insert into modelli_aziendali(chiave,versione,modello) values(k,1,m)
        on conflict do nothing returning versione into v;
    else
      update modelli_aziendali s set modello=m,versione=s.versione+1,aggiornato=now()
        where s.chiave=k and s.versione=v returning s.versione into v;
    end if;
    if v is null then return '{"errore":"conflitto"}'; end if;
  else
    select s.versione,s.modello into v,m from modelli_aziendali s where s.chiave=k;
    v:=coalesce(v,0);
  end if;
  risultato:=jsonb_build_object('chiave',k,'versione',v);
  if az='leggi' and p->>'nota'=v::text then return risultato; end if;
  if m is null and left(k,2)='p:' then
    select jsonb_build_object('nome',a."ragioneSociale",'piva',a."partitaIva")
      into base from persone a where a.id=substr(k,3)::uuid;
  end if;
  return risultato||jsonb_build_object('modello',m,'base',base);
end $$;
revoke all on function public.modello_aziendale_v1(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.modello_aziendale_v1(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
