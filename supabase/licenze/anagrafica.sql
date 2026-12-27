-- Dopo registro.sql. La migrazione conserva tutte le licenze e le attivazioni esistenti.
begin;
set local lock_timeout = '5s';

create table artecna_licenze.persone (
  id uuid primary key default gen_random_uuid(),
  nome text not null check(length(nome) between 1 and 60),
  cognome text not null check(length(cognome) between 1 and 60),
  email text not null unique check(email=lower(btrim(email)) and length(email)<=254),
  telefono text not null check(length(telefono)<=35),
  "ragioneSociale" text not null check(length("ragioneSociale")<=120),
  "partitaIva" text not null check(length("partitaIva")<=24),
  citta text not null check(length(citta)<=90),
  note text not null check(length(note)<=1000),
  "verificataIl" timestamptz
);
alter table artecna_licenze.licenze
  add column persona uuid references artecna_licenze.persone,
  add column tipo text not null default 'demo' check(tipo in ('demo','annuale','permanente'));
update artecna_licenze.licenze set tipo='permanente' where scadenza is null;
create index licenze_per_persona on artecna_licenze.licenze(persona);

create table artecna_licenze.storico (
  licenza uuid not null references artecna_licenze.licenze,
  data timestamptz not null default clock_timestamp(),
  evento text not null
);
create index eventi_licenza on artecna_licenze.storico(licenza,data desc);
insert into artecna_licenze.storico(licenza,data,evento)
  select id,creata,'Creazione della licenza precedente all’anagrafica' from artecna_licenze.licenze;

-- Valori monouso. Le sole impronte sono calcolate dal server. Non conservare il codice in chiaro.
create table artecna_licenze.richieste (
  id uuid primary key,
  licenza uuid not null references artecna_licenze.licenze,
  impronta text not null,
  dispositivo text not null,
  creata timestamptz not null,
  scadenza timestamptz not null,
  otp text check(otp ~ '^[0-9a-f]{64}$'),
  errori smallint not null default 0
);
create index richieste_recenti on artecna_licenze.richieste(licenza,creata);
create unique index richiesta_valida on artecna_licenze.richieste(licenza,impronta) where otp is not null;
alter table artecna_licenze.persone enable row level security;
alter table artecna_licenze.storico enable row level security;
alter table artecna_licenze.richieste enable row level security;
revoke all on artecna_licenze.persone,artecna_licenze.storico,artecna_licenze.richieste from public,anon,authenticated,service_role;
grant select,insert,update on artecna_licenze.persone to service_role;
grant select,insert on artecna_licenze.storico to service_role;
grant select,insert,update,delete on artecna_licenze.richieste to service_role;

-- Il meccanismo originale di assegnazione posti rimane solo nello schema privato.
alter function public.artecna_licenze_v1(jsonb) set schema artecna_licenze;

create function public.artecna_licenze_v2(p jsonb)
returns jsonb language plpgsql security invoker
set search_path = pg_catalog,artecna_licenze,pg_temp
set timezone = 'UTC'
as $$
declare
  az text := p->>'azione';
  cod text := p->>'hashCodice';
  disp text := p->>'hashDispositivo';
  pin text := p->>'hashOtp';
  profilo jsonb := p->'persona';
  id_p uuid;
  chiave uuid;
  nome_d text := btrim(p->>'nome');
  indirizzo text;
  dati_persona persone%rowtype;
  scheda licenze%rowtype;
  richiesta richieste%rowtype;
  dispositivo dispositivi%rowtype;
  precedente text;
  ora timestamptz;
  termine timestamptz;
  piano text;
  durata text;
  evento_nuovo text;
  r jsonb;
  ok constant jsonb := '{"ok":true}';
  dati constant jsonb := '{"ok":false,"errore":"dati"}';
  negato constant jsonb := '{"ok":false,"errore":"negato"}';
  assente constant jsonb := '{"ok":false,"errore":"assente"}';
  err_cod constant jsonb := '{"ok":false,"errore":"codice"}';
  scaduto constant jsonb := '{"ok":false,"errore":"scadutoOtp"}';
begin
  if current_user <> 'service_role' or az is null then return negato; end if;
  if az in ('verifica','titolare') then return artecna_licenze.artecna_licenze_v1(p); end if;
  if az not in ('richiediOtp','confermaOtp','annullaOtp') and
     not exists(select from titolare where utente::text=p->>'utente') then return negato; end if;

  if az='elenco' then
    ora := clock_timestamp();
    r := artecna_licenze.artecna_licenze_v1(p);
    return ok || jsonb_build_object(
      'persone',coalesce((select jsonb_agg(a order by a.cognome,a.nome,a.id) from persone a),'[]'),
      'richieste',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'licenza',q.licenza,
        'dispositivo',q.dispositivo,'creata',q.creata,'scadenza',q.scadenza,'pronta',true) order by q.creata desc)
        from richieste q where q.otp is not null and q.scadenza>ora),'[]'),
      'licenze',coalesce((select jsonb_agg(v || jsonb_build_object('personaId',l.persona,'tipo',l.tipo,
        'storico',coalesce((select jsonb_agg(jsonb_build_object('data',s.data,'evento',s.evento) order by s.data desc)
         from storico s where s.licenza=l.id),'[]')) order by l.creata desc,l.id)
        from jsonb_array_elements(r->'licenze') v join licenze l on l.id=(v->>'id')::uuid),'[]')
    );
  end if;

  -- Un solo ordine per modifiche, rotazioni e conferme concorrenti. Nessuna chiamata di rete sotto lock.
  perform pg_advisory_xact_lock(17924602::bigint);
  ora := clock_timestamp();
  chiave := (p->>'id')::uuid;
  if az in ('richiediOtp','confermaOtp','annullaOtp') then
    if chiave is null or coalesce(disp,'') !~ '^[0-9a-f]{64}$' then return dati; end if;
    if az='annullaOtp' then
      update richieste set otp=null where id=chiave and impronta=disp;
      return ok;
    end if;
    if coalesce(pin,'') !~ '^[0-9a-f]{64}$' then return dati; end if;
    perform pg_advisory_xact_lock(17924601,hashtext(disp));
    if az='richiediOtp' then
      if jsonb_typeof(p->'nome') is distinct from 'string' or length(nome_d) not between 1 and 80 then return dati; end if;
      select * into scheda from licenze where codice=cod for update;
      if not found then return err_cod; end if;
      if scheda.persona is null then return '{"ok":false,"errore":"anagrafica"}'; end if;
      select email into indirizzo from persone where id=scheda.persona;
      if indirizzo is distinct from lower(btrim(p->>'email')) then return err_cod; end if;
      select * into dispositivo from dispositivi where licenza=scheda.id and impronta=disp;
      if not scheda.attiva or dispositivo.attiva is false then return '{"ok":false,"errore":"bloccata"}'; end if;
      if scheda.scadenza<=ora then return '{"ok":false,"errore":"scaduta"}'; end if;
      if dispositivo.id is null and (select count(*) from dispositivi where licenza=scheda.id)>=scheda.limite
        then return '{"ok":false,"errore":"limite"}'; end if;
      -- Le richieste annullate o consumate contano comunque ai fini del limite di invio.
      delete from richieste where creata<=ora-interval '15 minutes';
      if (select count(*)>=5 or max(creata)>ora-interval '60 seconds' from richieste where licenza=scheda.id)
        then return '{"ok":false,"errore":"frequenza"}'; end if;
      update richieste set otp=null where licenza=scheda.id and impronta=disp and otp is not null;
      termine := ora+interval '10 minutes';
      insert into richieste(id,licenza,impronta,dispositivo,creata,scadenza,otp)
        values(chiave,scheda.id,disp,nome_d,ora,termine,pin);
      return ok || jsonb_build_object('id',chiave,'scadenza',termine,'pronta',true,'email',indirizzo);
    end if;
    select * into richiesta from richieste where id=chiave and impronta=disp for update;
    if not found or richiesta.otp is null or richiesta.scadenza<=clock_timestamp() then return scaduto; end if;
    if richiesta.otp<>pin then
      update richieste set errori=errori+1,otp=case when errori<4 then otp end where id=chiave;
      if richiesta.errori>=4 then return '{"ok":false,"errore":"tentativi"}'; end if;
      return '{"ok":false,"errore":"otp"}';
    end if;
    update richieste set otp=null where id=chiave;
    select * into strict scheda from licenze where id=richiesta.licenza for update;
    -- Riapplica tutti i vincoli (scadenza, blocchi, posti) al momento dell'assegnazione.
    r := artecna_licenze.artecna_licenze_v1(jsonb_build_object('azione','attiva','hashDispositivo',disp,
      'hashCodice',scheda.codice,'nome',richiesta.dispositivo));
    if r->>'ok'='true' then
      update persone set "verificataIl"=clock_timestamp() where id=scheda.persona;
      insert into storico(licenza,evento) values(scheda.id,'Email verificata e dispositivo attivato · '||richiesta.dispositivo);
    end if;
    return r;
  end if;

  if az in ('crea','rinnova') then
    if jsonb_typeof(p->'giorni') is distinct from 'number' or (p->>'giorni') not in ('0','15','30','365')
       then return dati; end if;
    piano := case p->>'giorni' when '0' then 'permanente' when '365' then 'annuale' else 'demo' end;
    durata := case piano when 'permanente' then 'Permanente' when 'annuale' then 'Annuale · 12 mesi'
      else 'Demo · '||(p->>'giorni')||' giorni' end;
    termine := ora;
    if az='rinnova' then
      select * into scheda from licenze where id=chiave for update;
      if not found then return assente; end if;
      if scheda.scadenza is null then return dati; end if;
      termine := greatest(ora,scheda.scadenza);
    end if;
    termine := case piano when 'annuale' then
      ((termine at time zone 'Europe/Rome') + interval '12 months') at time zone 'Europe/Rome'
      when 'demo' then termine+make_interval(days=>(p->>'giorni')::int) end;
  end if;
  if az='crea' and (coalesce(cod,'') !~ '^[0-9a-f]{64}$' or
      jsonb_typeof(p->'limite') is distinct from 'number' or (p->>'limite') !~ '^([1-9]|1[0-9]|20)$' or
      (p ? 'personaId')=(p ? 'persona')) then return dati; end if;
  if az in ('crea','associa','salvaPersona') then
    if az='salvaPersona' or (az='crea' and p ? 'persona') then
      if jsonb_typeof(profilo) is distinct from 'object' then return dati; end if;
      if exists(select from jsonb_each(profilo) where jsonb_typeof(value)<>'string') then return dati; end if;
      dati_persona.nome := btrim(profilo->>'nome');
      dati_persona.cognome := btrim(profilo->>'cognome');
      dati_persona.email := lower(btrim(profilo->>'email'));
      dati_persona.telefono := btrim(coalesce(profilo->>'telefono',''));
      dati_persona."ragioneSociale" := btrim(coalesce(profilo->>'ragioneSociale',''));
      dati_persona."partitaIva" := btrim(coalesce(profilo->>'partitaIva',''));
      dati_persona.citta := btrim(coalesce(profilo->>'citta',''));
      dati_persona.note := btrim(coalesce(profilo->>'note',''));
      if coalesce(dati_persona.nome,'')='' or coalesce(dati_persona.cognome,'')='' or
        coalesce(dati_persona.email,'') !~ '^[^@[:space:][:cntrl:]]+@[^@[:space:][:cntrl:]]+[.][^@[:space:][:cntrl:]]+$'
        then return dati; end if;
      if az='salvaPersona' and chiave is not null then
        select email into precedente from persone where id=chiave for update;
        if not found then return assente; end if;
        update persone set nome=dati_persona.nome,cognome=dati_persona.cognome,email=dati_persona.email,
          telefono=dati_persona.telefono,"ragioneSociale"=dati_persona."ragioneSociale",
          "partitaIva"=dati_persona."partitaIva",citta=dati_persona.citta,note=dati_persona.note,
          "verificataIl"=case when precedente=dati_persona.email then "verificataIl" end where id=chiave;
        id_p := chiave;
        update licenze set nome=left(dati_persona.nome||' '||dati_persona.cognome,80) where persona=id_p;
        if precedente<>dati_persona.email then
          update richieste set otp=null where licenza in (select id from licenze where persona=id_p);
          insert into storico(licenza,evento) select id,'Cambio email del licenziatario' from licenze where persona=id_p;
        end if;
      else
        dati_persona.id := gen_random_uuid();
        insert into persone select dati_persona.*;
        id_p := dati_persona.id;
      end if;
      if az='salvaPersona' then return ok || jsonb_build_object('id',id_p); end if;
    else
      id_p := (p->>'personaId')::uuid;
      select * into dati_persona from persone where id=id_p;
      if not found then return assente; end if;
    end if;
    if az='crea' then
      insert into licenze(nome,codice,limite,creata,scadenza,persona,tipo)
        values(left(dati_persona.nome||' '||dati_persona.cognome,80),cod,(p->>'limite')::int,ora,termine,id_p,piano)
        returning id into chiave;
      evento_nuovo := 'Creazione · '||durata;
    else
      update licenze set persona=id_p,nome=left(dati_persona.nome||' '||dati_persona.cognome,80)
        where id=chiave and persona is null;
      if not found then return assente; end if;
      evento_nuovo := 'Associazione del licenziatario';
    end if;
    r := ok || jsonb_build_object('id',chiave);
  elsif az='rinnova' then
    update licenze set scadenza=termine,tipo=piano where id=chiave;
    evento_nuovo := 'Rinnovo · '||durata;
    r := ok;
  elsif az in ('statoLicenza','statoDispositivo','sostituisci') then
    r := artecna_licenze.artecna_licenze_v1(p);
    if r->>'ok'<>'true' then return r; end if;
    evento_nuovo := case when az='sostituisci' then 'Sostituzione del codice'
      when p->>'attiva'='true' then 'Riattivazione' else 'Blocco' end;
    if az='statoDispositivo' then
      select * into strict dispositivo from dispositivi where id=chiave;
      chiave := dispositivo.licenza;
      evento_nuovo := evento_nuovo||' dispositivo · '||dispositivo.nome;
    elsif az='statoLicenza' then
      evento_nuovo := evento_nuovo||' licenza';
    end if;
    if az='sostituisci' or p->>'attiva'='false' then
      update richieste set otp=null where licenza=chiave and (az<>'statoDispositivo' or impronta=dispositivo.impronta);
    end if;
  else
    return negato;
  end if;
  insert into storico(licenza,evento) values(chiave,evento_nuovo);
  return r;
exception
  when unique_violation then
    if az in ('salvaPersona','crea') then return '{"ok":false,"errore":"duplicata"}'; end if;
    return dati;
  when invalid_text_representation or check_violation or not_null_violation then return dati;
end;
$$;

-- Le versioni precedenti possono continuare a verificare archivi già autorizzati.
create function public.artecna_licenze_v1(p jsonb)
returns jsonb language sql security invoker
set search_path = pg_catalog,pg_temp
as $$
  select case when p->>'azione' in ('titolare','elenco','verifica') then artecna_licenze.artecna_licenze_v1(p)
    else '{"ok":false,"errore":"negato"}'::jsonb end;
$$;
revoke all on function public.artecna_licenze_v1(jsonb),public.artecna_licenze_v2(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.artecna_licenze_v1(jsonb),public.artecna_licenze_v2(jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
