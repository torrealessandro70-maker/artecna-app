-- Solo bozze con lavorazioni nuove e indipendenti. Nessuna riscrittura all'installazione.
begin;
set local lock_timeout = '3s';

grant update (numero_riga, descrizione, unita_misura, quantita_delta, prezzo_unitario, delta_contratto, note),
  delete on public.variante_lavorazioni to artecna_varianti_rpc;
grant update (importo_totale, json_voci_ai, descrizione_ai) on public.preventivi_cantiere to artecna_varianti_rpc;

-- PostgreSQL 16 o successivo. Eseguire come postgres in una sola transazione.
-- L'owner tecnico riceve CREATE e postgres riceve SET solo se necessari.
-- Qualsiasi mancato ripristino annulla anche la creazione della funzione.
set local search_path = pg_catalog, pg_temp;
set local check_function_bodies = on;

do $install$
declare
  proprietario constant oid := 'artecna_varianti_rpc'::regrole;
  installatore constant oid := 'postgres'::regrole;
  firma constant text := 'public.revisiona_bozza_variante(uuid,jsonb,jsonb,jsonb)';
  funzione oid;
  membership_prima jsonb;
  acl_prima jsonb;
  grant_proprio boolean;
  crea_temporaneo boolean;
  set_temporaneo boolean;
begin
  if current_user <> 'postgres' or current_setting('server_version_num')::int < 160000 then
    raise exception 'Installazione riservata a postgres su PostgreSQL 16 o successivo';
  end if;
  if not exists (select from pg_roles where oid = proprietario and not rolcanlogin and not rolsuper and rolbypassrls)
    or pg_has_role('anon',proprietario,'MEMBER')
    or pg_has_role('authenticated',proprietario,'MEMBER')
    or pg_has_role('service_role',proprietario,'MEMBER') then
    raise exception 'Ruolo tecnico delle varianti non conforme';
  end if;
  funzione := to_regprocedure(firma);
  if exists (select from pg_proc where pronamespace='public'::regnamespace and proname='revisiona_bozza_variante'
             and (oid is distinct from funzione or proowner <> proprietario or prokind <> 'f')) then
    raise exception 'Firma aggiuntiva o proprietario della funzione inattesi';
  end if;

  select jsonb_agg(to_jsonb(m) order by m.oid),
         coalesce(bool_or(m.member=installatore and m.grantor=installatore),false)
    into membership_prima,grant_proprio
    from pg_auth_members m where m.roleid=proprietario;
  select jsonb_agg(to_jsonb(a) order by a.grantor,a.grantee,a.privilege_type,a.is_grantable)
    into acl_prima from pg_namespace n,
    lateral aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a where n.nspname='public';
  crea_temporaneo := not has_schema_privilege(proprietario,'public','CREATE');
  set_temporaneo := not pg_has_role(installatore,proprietario,'SET');

  if set_temporaneo then
    if grant_proprio then
      grant artecna_varianti_rpc to postgres with set true granted by postgres;
    else
      grant artecna_varianti_rpc to postgres with inherit false, set true granted by postgres;
    end if;
  end if;
  if crea_temporaneo then
    grant create on schema public to artecna_varianti_rpc;
  end if;
  if not pg_has_role(installatore,proprietario,'SET') or
     not has_schema_privilege(proprietario,'public','CREATE') then
    raise exception 'Impossibile predisporre i permessi temporanei del proprietario';
  end if;
  set local role artecna_varianti_rpc;
  execute $ddl$
create or replace function public.revisiona_bozza_variante(
  p_variante_id uuid, p_precedenti jsonb, p_righe jsonb, p_documento jsonb default null
) returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','pg_temp'
as $rev$
declare
  u uuid; c uuid; base uuid; v public.varianti_cantiere%rowtype;
  doc public.preventivi_cantiere%rowtype; contesto jsonb; descrizione_documento text;
  precedenti jsonb; attuali jsonb; prima jsonb; x jsonb; voce jsonb;
  ids jsonb := '[]'; voci jsonb := '[]'; mappa jsonb := '{}';
  presenti text[]; conservati text[] := '{}';
  chiave bigint; i int := 0; scarto int; q numeric; prezzo numeric; euro numeric; totale numeric := 0;
begin
  u := artecna_guardie.utente_jwt_corrente();
  select cantiere_id into c from public.varianti_cantiere where id=p_variante_id;
  if current_user <> 'artecna_varianti_rpc' or u is null or c is null or
     artecna_guardie.utente_puo_modificare_cantiere(u,c) is not true then
    raise exception using errcode='42501',message='Variante non accessibile';
  end if;
  select preventivo_contrattuale_id into base from public.cantieri where id=c for update;
  select * into v from public.varianti_cantiere where id=p_variante_id and cantiere_id=c for update;
  if not found or v.stato is distinct from 'bozza' or v.numero is not null or
     v.approvata_at is not null or base is distinct from v.preventivo_contrattuale_id or
     artecna_guardie.utente_puo_modificare_cantiere(u,c) is not true then
    raise exception using errcode='22023',message='La variante non è più una bozza modificabile';
  end if;
  if exists(select from public.variante_sorgenti where variante_id=v.id) or
     exists(select from public.variante_lavorazioni where variante_id=v.id and
        (operazione <> 'nuova' or variante_sorgente_id is not null or indice_voce_sorgente is not null
         or riferimento_preventivo_lavorazione_id is not null or riferimento_variante_lavorazione_id is not null)) then
    raise exception using errcode='22023',message='Voci con sorgenti o riferimenti contrattuali protetti';
  end if;
  select * into doc from public.preventivi_cantiere where variante_id=v.id and natura='integrativo' for update;
  if found then
    if doc.cantiere_id is distinct from c or doc.preventivo_contrattuale_id is distinct from base or
       doc.approvato is not false or doc.stato_preventivo is distinct from 'integrativo_confermato' or
       doc.archiviazione_key is not null or doc.data_approvazione is not null or
       jsonb_typeof(doc.provenienza_generazione->'lavorazioni_variante_id') is distinct from 'array' or
       jsonb_typeof(doc.json_voci_ai) is distinct from 'array' then
      raise exception using errcode='22023',message='Documento integrativo non modificabile';
    end if;
    select jsonb_object_agg(t.id,doc.json_voci_ai->(t.n::int-1)) into mappa
      from jsonb_array_elements_text(doc.provenienza_generazione->'lavorazioni_variante_id') with ordinality t(id,n);
  end if;

  -- Le modifiche alle sole lavorazioni non richiedono l'accesso a fonti private.
  -- Un documento letto dal client viene invece ricontrollato sotto lock.
  descrizione_documento := doc.descrizione_ai;
  if p_documento is not null and p_documento <> 'null'::jsonb then
    if jsonb_typeof(p_documento) is distinct from 'object' or
       not (p_documento ?& array['id','descrizione_precedente','descrizione']) or
       jsonb_typeof(p_documento->'id') not in ('string','null') or
       jsonb_typeof(p_documento->'descrizione_precedente') not in ('string','null') or
       jsonb_typeof(p_documento->'descrizione') is distinct from 'string' or
       length(p_documento->>'descrizione')>100000 then
      raise exception using errcode='22023',message='Documento di revisione non valido';
    end if;
    if doc.id::text is distinct from (p_documento->>'id') or
       doc.descrizione_ai is distinct from (p_documento->>'descrizione_precedente') then
      raise exception using errcode='40001',message='Documento cambiato. Riapri la bozza prima di salvare';
    end if;
    if doc.id is not null then
      descrizione_documento := p_documento->>'descrizione';
      if btrim(descrizione_documento)='' then
        raise exception using errcode='22023',message='Inserisci la descrizione del preventivo';
      end if;
    end if;
    if p_documento ? 'firma' then
      if jsonb_typeof(p_documento->'firma') is distinct from 'string' or
         (p_documento->>'firma') !~ '^[0-9a-f]{64}$' then
        raise exception using errcode='22023',message='Firma delle fonti non valida';
      end if;
      contesto := public.leggi_contesto_preventivo_integrativo(v.id);
      if (contesto->>'firma') is distinct from (p_documento->>'firma') or
         (contesto#>'{lettura,analisi}' <> 'null'::jsonb and contesto#>>'{lettura,analisi,allineata}' is distinct from 'true') then
        raise exception using errcode='40001',message='Fonti o analisi cambiate. Verifica di nuovo i suggerimenti';
      end if;
    end if;
  end if;

  if jsonb_typeof(p_righe) is distinct from 'array' or jsonb_typeof(p_precedenti) is distinct from 'array' then
    raise exception using errcode='22023',message='Righe non valide';
  end if;
  if jsonb_array_length(p_righe) not between 1 and 1000 or jsonb_array_length(p_precedenti) not between 1 and 1000 then
    raise exception using errcode='22023',message='La bozza richiede da 1 a 1000 voci';
  end if;

  -- Verifica anche le modifiche a parità di importo, compreso l'ordine.
  select jsonb_agg(jsonb_build_array(id::text,descrizione,unita_misura,quantita_delta,prezzo_unitario) order by numero_riga),
         array_agg(id::text), greatest(max(numero_riga),jsonb_array_length(p_righe))
    into attuali,presenti,scarto from public.variante_lavorazioni where variante_id=v.id;
  select jsonb_agg(jsonb_build_array(r->>'id',r->>'descrizione',r->>'unita_misura',
             (r->>'quantita_delta')::numeric,(r->>'prezzo_unitario')::numeric) order by n)
    into precedenti from jsonb_array_elements(p_precedenti) with ordinality as a(r,n);
  if attuali is distinct from precedenti then
    raise exception using errcode='40001',message='La bozza è cambiata. Riaprila prima di salvare';
  end if;
  for x in select value from jsonb_array_elements(p_righe) loop
    if jsonb_typeof(x) is distinct from 'object' or not (x ? 'id') or
       jsonb_typeof(x->'descrizione') is distinct from 'string' or btrim(x->>'descrizione')='' or
       jsonb_typeof(x->'unita_misura') is distinct from 'string' or btrim(x->>'unita_misura')='' or
       coalesce(x->>'quantita_delta','') !~ '^[0-9]{1,12}([.][0-9]{1,6})?$' or
       coalesce(x->>'prezzo_unitario','') !~ '^[0-9]{1,12}([.][0-9]{1,6})?$' or
       jsonb_typeof(x->'fonte_prezzo') not in ('string','null') or
       jsonb_typeof(x->'note') not in ('string','null') or
       coalesce(x->>'operazione','nuova') <> 'nuova' then
      raise exception using errcode='22023',message='Riga incompleta o precisione non valida';
    end if;
    if x->>'id' is not null then
      if not ((x->>'id')=any(presenti)) or (x->>'id')=any(conservati) then
        raise exception using errcode='22023',message='Riga estranea o ripetuta';
      end if;
      conservati:=array_append(conservati,x->>'id');
    end if;
    euro := round((x->>'quantita_delta')::numeric*(x->>'prezzo_unitario')::numeric,2);
    totale := totale+euro;
    if euro <= 0 or totale >= 10000000000000000 then
      raise exception using errcode='22023',message='Importo non valido';
    end if;
  end loop;

  -- Gli ID delle righe conservate restano stabili anche se si scambiano due posizioni.
  delete from public.variante_lavorazioni where variante_id=v.id and not(id::text=any(conservati));
  update public.variante_lavorazioni set numero_riga=numero_riga+scarto where variante_id=v.id;
  for x in select value from jsonb_array_elements(p_righe) loop
    i:=i+1;
    q:=(x->>'quantita_delta')::numeric;
    prezzo:=(x->>'prezzo_unitario')::numeric;
    euro:=round(q*prezzo,2);
    chiave:=(x->>'id')::bigint;
    if chiave is null then
      insert into public.variante_lavorazioni(variante_id,numero_riga,operazione,descrizione,unita_misura,quantita_delta,prezzo_unitario,delta_contratto,note)
        values(v.id,i,'nuova',btrim(x->>'descrizione'),btrim(x->>'unita_misura'),q,prezzo,euro,coalesce(x->>'note','')) returning id into chiave;
    else
      update public.variante_lavorazioni set numero_riga=i,descrizione=btrim(x->>'descrizione'),
        unita_misura=btrim(x->>'unita_misura'),quantita_delta=q,prezzo_unitario=prezzo,delta_contratto=euro,
        note=case when descrizione=btrim(x->>'descrizione') and
            (coalesce(btrim(x->>'note'),'')='' or
             row(unita_misura,quantita_delta,prezzo_unitario) is not distinct from row(btrim(x->>'unita_misura'),q,prezzo))
          then note else coalesce(x->>'note','') end
        where id=chiave and variante_id=v.id;
      if not found then raise exception using errcode='40001',message='Riga non più presente'; end if;
    end if;
    ids:=ids||jsonb_build_array(chiave::text);
    if doc.id is not null then
      prima:=mappa->(chiave::text);
      if prima->>'descrizione'=btrim(x->>'descrizione') and prima->>'unita_misura'=btrim(x->>'unita_misura')
        and (prima->>'quantita')::numeric=q and (prima->>'prezzo_unitario')::numeric=prezzo then
        voce:=prima-'revisione_artecna';
      else
        voce:=jsonb_build_object('descrizione',btrim(x->>'descrizione'),'unita_misura',btrim(x->>'unita_misura'),
          'quantita',q,'prezzo_unitario',prezzo,'operazione','nuova','origine_documento','manuale',
          'riferimento_preventivo_lavorazione_id',null,'revisione_confermata',true,'da_verificare',false,
          'fonte_prezzo',coalesce(nullif(btrim(x->>'fonte_prezzo'),''),'Prezzo confermato in revisione'),
          'note',case when prima->>'descrizione'=btrim(x->>'descrizione') and coalesce(btrim(x->>'note'),'')=''
            then coalesce(prima->>'note','') else coalesce(x->>'note','') end);
      end if;
      if i=1 then
        voce:=voce||jsonb_build_object('revisione_artecna',coalesce((doc.json_voci_ai#>>'{0,revisione_artecna}')::bigint,0)+1);
      end if;
      voci:=voci||jsonb_build_array(voce);
    end if;
  end loop;
  if doc.id is not null then
    update public.preventivi_cantiere set json_voci_ai=voci,importo_totale=totale,descrizione_ai=descrizione_documento,
      provenienza_generazione=doc.provenienza_generazione||jsonb_build_object('lavorazioni_variante_id',ids,'ultima_revisione',now())
      where id=doc.id and variante_id=v.id and natura='integrativo';
    if not found then raise exception using errcode='40001',message='Documento non aggiornato'; end if;
  end if;
  -- La guardia della testata riserva gli UPDATE di questo ruolo ai passaggi di stato.
  -- La revisione riguarda solo le lavorazioni e il relativo documento.
  return jsonb_build_object('variante_id',v.id,'preventivo_id',doc.id,'totale',totale,'numero_righe',i);
end
$rev$;
$ddl$;
  revoke all on function public.revisiona_bozza_variante(uuid,jsonb,jsonb,jsonb) from public,anon,service_role;
  grant execute on function public.revisiona_bozza_variante(uuid,jsonb,jsonb,jsonb) to authenticated;
  if not has_table_privilege(proprietario,'public.variante_lavorazioni','delete')
     or not has_table_privilege(proprietario,'public.variante_lavorazioni','insert')
     or exists (select from unnest(array['numero_riga','descrizione','unita_misura','quantita_delta','prezzo_unitario','delta_contratto','note']) c
         where not has_column_privilege(proprietario,'public.variante_lavorazioni',c,'update'))
     or exists (select from unnest(array['importo_totale','json_voci_ai','descrizione_ai','provenienza_generazione']) c
         where not has_column_privilege(proprietario,'public.preventivi_cantiere',c,'update'))
     or not has_function_privilege(proprietario,'public.leggi_contesto_preventivo_integrativo(uuid)','execute')
     or not has_function_privilege(proprietario,'artecna_guardie.utente_jwt_corrente()','execute')
     or not has_function_privilege(proprietario,'artecna_guardie.utente_puo_modificare_cantiere(uuid,uuid)','execute') then
    raise exception 'Mancano privilegi necessari alla revisione della bozza';
  end if;
  set local role postgres;

  if crea_temporaneo then
    revoke create on schema public from artecna_varianti_rpc restrict;
  end if;
  if set_temporaneo then
    if grant_proprio then
      revoke set option for artecna_varianti_rpc from postgres granted by postgres restrict;
    else
      revoke artecna_varianti_rpc from postgres granted by postgres restrict;
    end if;
  end if;

  if current_user <> 'postgres' or
     membership_prima is distinct from (select jsonb_agg(to_jsonb(m) order by m.oid) from pg_auth_members m where m.roleid=proprietario)
     or acl_prima is distinct from (
       select jsonb_agg(to_jsonb(a) order by a.grantor,a.grantee,a.privilege_type,a.is_grantable)
       from pg_namespace n,lateral aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a where n.nspname='public')
     or has_schema_privilege(proprietario,'public','CREATE') is distinct from (not crea_temporaneo)
     or pg_has_role(installatore,proprietario,'SET') is distinct from (not set_temporaneo) then
    raise exception 'Ripristino dei privilegi temporanei non verificato';
  end if;
  funzione := to_regprocedure(firma);
  if not exists (
    select from pg_proc p where p.oid=funzione and p.proowner=proprietario and p.prosecdef and p.prokind='f'
      and p.pronargdefaults=1 and p.prorettype='jsonb'::regtype
      and p.proconfig=array['search_path=pg_catalog, pg_temp']
      and p.proargnames=array['p_variante_id','p_precedenti','p_righe','p_documento']
      and not exists (select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
        where a.grantee not in (proprietario,'authenticated'::regrole) or
              (a.grantee='authenticated'::regrole and a.is_grantable))
  ) or has_function_privilege('anon',funzione,'execute')
     or has_function_privilege('service_role',funzione,'execute')
     or not has_function_privilege('authenticated',funzione,'execute') then
    raise exception 'Proprietà, firma o privilegi della revisione non conformi';
  end if;
end
$install$;
commit;
