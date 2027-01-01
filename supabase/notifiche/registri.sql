-- Dopo push.sql, interventi su chiamata e protezione dello storico aziendale.
-- Nessuna iscrizione automatica. Solo riferimenti tecnici per dispositivo.
begin;
set local search_path=pg_catalog,pg_temp;
set local lock_timeout='4s';
set local statement_timeout='30s';
lock table artecna_push.dispositivi in access exclusive mode;
do $verifica$
begin
  if current_user<>'postgres'
     or not exists(select from pg_class where oid='artecna_push.dispositivi'::regclass
                   and relrowsecurity and relowner='postgres'::regrole)
     or has_schema_privilege('anon','artecna_push','usage')
     or has_schema_privilege('authenticated','artecna_push','usage')
     or has_schema_privilege('service_role','artecna_push','usage')
     or has_function_privilege('anon','public.artecna_push_v1(jsonb)','execute')
     or has_function_privilege('authenticated','public.artecna_push_v1(jsonb)','execute')
     or not has_function_privilege('service_role','public.artecna_push_v1(jsonb)','execute')
     or not exists(select from pg_class where oid='public.impostazioni_app'::regclass and relrowsecurity)
     or not exists(select from pg_class where oid='artecna_contabilita.interventi_chiamata'::regclass and relrowsecurity)
  then raise exception 'Verificare il registro delle notifiche e le protezioni aziendali'; end if;

  -- Accetta la versione originale e questa stessa estensione. Non sovrascrivere
  -- una revisione diversa del servizio che gestisce gli altri avvisi.
  if exists(select from (values
    ('artecna_push.attivi(artecna_push.dispositivi)'::regprocedure,'1d65f66fccbe2d0a567f9d552917c2644f656744751ffea985360727534ef48a','9cbebeff9affe0841a91ed8a0e60fcf273930d5577f1c9b518f12c2858bdd7d1'),
    ('public.artecna_push_v1(jsonb)'::regprocedure,'53626d9b8b2888b95338b9faf815c75ef5bad636b74b79203bc8f5af8f772e11','b09001cf5f67869877da3398b3a1122645f089bb5ec26a053b78a66984221648')
  ) v(id,prima,dopo) join pg_proc p on p.oid=v.id where p.proowner<>'postgres'::regrole or
     encode(sha256(convert_to(trim(regexp_replace(p.prosrc,'[[:space:]]+',' ','g')),'UTF8')),'hex') not in (v.prima,v.dopo))
  then raise exception 'Versione del servizio notifiche da riesaminare'; end if;
end $verifica$;

alter table artecna_push.dispositivi
  add column if not exists registri_letti text[] not null default '{}',
  add column if not exists registri_visibili text[] not null default '{}',
  add column if not exists registri_dal timestamptz;

-- Il controllo periodico non ha una sessione del titolare. Applica la stessa
-- guardia aziendale all'identità verificata del dispositivo, senza impersonarla.
create or replace function artecna_push.impresa_registri(u uuid)
returns uuid language sql stable set search_path=pg_catalog,pg_temp as $$
  select i.id from artecna_contabilita.imprese_contabili i
  join artecna_contabilita.operatori_contabili o on o.impresa_id=i.id
  where o.user_id=u and o.attivo and i.attiva
    and (select count(*) from artecna_contabilita.imprese_contabili)=1
    and exists(select from public.utenti_impresa where user_id=u and attivo and ruolo='titolare')
    and artecna_guardie.utente_puo_operare_impresa(u);
$$;

-- Ogni valore viene verificato separatamente. Una riga incompleta o una data
-- impossibile non deve interrompere l'invio delle notifiche degli altri canali.
create or replace function artecna_push.scadenza_piano(testo text, id_piano text, giorno date)
returns date language plpgsql stable strict set search_path=pg_catalog,pg_temp as $$
declare
  p jsonb;
  prossima date;
begin
  if octet_length(testo)>16384 or id_piano !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then return null; end if;
  p:=testo::jsonb;
  if (p->>'id'=id_piano and p->'attiva'='true'::jsonb and p->>'avvisata'=''
      and jsonb_typeof(p->'revisione')='number' and p->>'revisione' ~ '^[1-9][0-9]{0,15}$'
      and testo like '{"revisione":'||(p->>'revisione')||',%'
      and jsonb_typeof(p->'mesi')='number' and p->>'mesi' ~ '^[1-9][0-9]{0,2}$'
      and (p->>'mesi')::integer between 1 and 120
      and jsonb_typeof(p->'anticipo')='number' and p->>'anticipo' ~ '^[0-9]{1,3}$'
      and (p->>'anticipo')::integer between 0 and 365
      and jsonb_typeof(p->'cliente')='string' and (p->>'cliente') ~ '[^[:space:]]' and length(p->>'cliente')<=160
      and jsonb_typeof(p->'lavoro')='string' and (p->>'lavoro') ~ '[^[:space:]]' and length(p->>'lavoro')<=350
      and jsonb_typeof(p->'indirizzo')='string' and length(p->>'indirizzo')<=250
      and jsonb_typeof(p->'telefono')='string' and length(p->>'telefono')<=60
      and jsonb_typeof(p->'email')='string' and length(p->>'email')<=254
      and p->>'prossima' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and (p->>'ultima'='' or (p->>'ultima' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
           and (p->>'ultima')::date<(p->>'prossima')::date))) is not true then return null; end if;
  prossima:=(p->>'prossima')::date;
  if prossima-(p->>'anticipo')::integer<=giorno then return prossima; end if;
  return null;
exception when data_exception or program_limit_exceeded then return null;
end;
$$;

-- Chiave per occorrenza. Correzioni a note o importi non creano un secondo
-- avviso. Il giorno cambia alle 08:00 locali, anche durante l'ora legale.
create or replace function artecna_push.occorrenze(d artecna_push.dispositivi, istante timestamptz)
returns table(categoria text, chiave text)
language plpgsql stable set search_path=pg_catalog,pg_temp as $$
declare
  azienda uuid;
  giorno_avvisi date:=((istante at time zone 'Europe/Rome')-interval '8 hours')::date;
  prefisso text:='manutenzione.v1.'||d.utente::text||'.';
begin
  if not (d.dal ?| array['interventi','manutenzioni']) then return; end if;
  azienda:=artecna_push.impresa_registri(d.utente);
  if azienda is null then return; end if;
  if d.dal ? 'interventi' then
    return query
    select 'interventi'::text,'i:'||t.id||':'||(t.giorno-date '2000-01-01')
    from (select distinct on (i.id) i.id,i.stato,i.giorno
          from artecna_contabilita.interventi_chiamata i
          where i.impresa_id=azienda order by i.id,i.revisione desc) t
    where t.stato='da_eseguire' and t.giorno<=giorno_avvisi;
  end if;
  if d.dal ? 'manutenzioni' then
    return query
    with piani as materialized (
      select substr(r.chiave,length(prefisso)+1) id,
        artecna_push.scadenza_piano(r.valore,substr(r.chiave,length(prefisso)+1),giorno_avvisi) prossima
      from public.impostazioni_app r where r.chiave like prefisso||'%'
    )
    select 'manutenzioni'::text,'m:'||p.id||':'||(p.prossima-date '2000-01-01')
    from piani p where p.prossima is not null;
  end if;
end;
$$;

create or replace function artecna_push.attivi(d artecna_push.dispositivi)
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
    union all
    select o.categoria,o.chiave from artecna_push.occorrenze(d,now()) o
    where not (o.chiave=any(d.registri_letti))
  ) t;
$$;

create or replace function public.artecna_push_v1(p jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,artecna_push,pg_temp as $$
declare
  az text:=p->>'azione';
  u uuid:=(p->>'utente')::uuid;
  impr text:=p->>'impronta';
  d dispositivi%rowtype;
  titolare boolean;
  permesso_registri boolean;
  visibili text[];
  fino timestamptz;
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
  permesso_registri:=impresa_registri(u) is not null;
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
        or (c='licenze' and titolare)
        or (c in ('interventi','manutenzioni') and permesso_registri);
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
    fino:=least(now(),(p->>'fino')::timestamptz);
    -- Un'altra finestra può aver già visto avvisi più recenti. In tal caso
    -- mantieni il conteggio e restituisci l'elenco aggiornato al chiamante.
    if permesso_registri and d.registri_dal<=fino and cardinality(d.registri_visibili)>0 then
      d.registri_letti:=array(select o.chiave from occorrenze(d,now()) o
        where o.chiave=any(d.registri_visibili) or o.chiave=any(d.registri_letti));
    end if;
    update dispositivi set lette=greatest(lette,fino),registri_letti=d.registri_letti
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
      || case when permesso_registri and d.dal ?| array['interventi','manutenzioni']
              then jsonb_build_object('interventi',count(*) filter(where categoria='interventi'),
                'manutenzioni',count(*) filter(where categoria='manutenzioni'))
              else '{}'::jsonb end,
      coalesce(array_agg(chiave order by chiave) filter(where categoria in ('interventi','manutenzioni')),'{}')
      into numero,extra,visibili from attivi(d);
    if d.registri_visibili is distinct from visibili then
      update dispositivi set registri_visibili=visibili,registri_dal=now() where impronta=impr;
    end if;
  end if;
  return jsonb_build_object('ok',true,'titolare',titolare,'registri',permesso_registri,'attivo',d.impronta is not null,
    'categorie',coalesce((select jsonb_agg(k order by k) from jsonb_object_keys(d.dal) k where (k<>'licenze' or titolare)
        and (k not in ('interventi','manutenzioni') or permesso_registri)),'[]'),
    'extra',extra,'numero',numero,'fino',now());
end;
$$;
revoke all on function artecna_push.impresa_registri(uuid),
  artecna_push.scadenza_piano(text,text,date),
  artecna_push.occorrenze(artecna_push.dispositivi,timestamptz),
  artecna_push.attivi(artecna_push.dispositivi)
  from public,anon,authenticated,service_role;
revoke all on function public.artecna_push_v1(jsonb) from public,anon,authenticated;
grant execute on function public.artecna_push_v1(jsonb) to service_role;
notify pgrst,'reload schema';
commit;
