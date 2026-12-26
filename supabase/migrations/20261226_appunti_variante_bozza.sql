-- Modifica soltanto la descrizione iniziale della variante in bozza.
-- Nessuna riscrittura in installazione. Lavorazioni, Registro e stati restano separati.
begin;
set local lock_timeout = '3s';

-- PostgreSQL 16 o successivo. Eseguire come postgres in una sola transazione.
-- L'owner tecnico riceve CREATE e postgres riceve SET solo se necessari.
-- Qualsiasi mancato ripristino annulla anche la creazione della funzione.
set local search_path = pg_catalog, pg_temp;
set local check_function_bodies = on;

do $install$
declare
  proprietario constant oid := 'artecna_cantieri_delete_rpc'::regrole;
  installatore constant oid := 'postgres'::regrole;
  firma constant text := 'public.modifica_appunti_variante_bozza(uuid,text,text)';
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
  if exists (select from pg_proc where pronamespace='public'::regnamespace and proname='modifica_appunti_variante_bozza'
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
      grant artecna_cantieri_delete_rpc to postgres with set true granted by postgres;
    else
      grant artecna_cantieri_delete_rpc to postgres with inherit false, set true granted by postgres;
    end if;
  end if;
  if crea_temporaneo then
    grant create on schema public to artecna_cantieri_delete_rpc;
  end if;
  if not pg_has_role(installatore,proprietario,'SET') or
     not has_schema_privilege(proprietario,'public','CREATE') then
    raise exception 'Impossibile predisporre i permessi temporanei del proprietario';
  end if;
  -- Stesso proprietario di rinomina_variante_bozza. La guardia della testata
  -- riserva invece al ruolo artecna_varianti_rpc i passaggi di stato.
  if not has_column_privilege(proprietario,'public.varianti_cantiere','descrizione','update') then
    grant update (descrizione) on public.varianti_cantiere to artecna_cantieri_delete_rpc;
  end if;
  set local role artecna_cantieri_delete_rpc;
  execute $ddl$
create or replace function public.modifica_appunti_variante_bozza(
  p_variante_id uuid, p_descrizione_precedente text, p_descrizione text
) returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','pg_temp'
set lock_timeout to '3s'
as $appunti$
declare
  u uuid;
  v public.varianti_cantiere%rowtype;
  dopo public.varianti_cantiere%rowtype;
begin
  u := artecna_guardie.utente_jwt_corrente();
  if current_user <> 'artecna_cantieri_delete_rpc' or u is null or p_variante_id is null then
    raise exception using errcode='42501', message='Identità o variante non disponibile';
  end if;
  if p_descrizione is null or length(p_descrizione)>100000 or p_descrizione !~ '[^[:space:]]' then
    raise exception using errcode='22023', message='Inserisci gli appunti entro 100000 caratteri';
  end if;

  -- Come per la rinomina, il controllo dell'owner e la scrittura sono serializzati.
  lock table public.utenti_cantiere in share mode;
  select * into v from public.varianti_cantiere where id=p_variante_id for update nowait;
  if not found or artecna_guardie.utente_puo_modificare_cantiere(u,v.cantiere_id) is not true or
     not exists(select from public.utenti_cantiere where user_id=u and cantiere_id=v.cantiere_id and ruolo='owner') then
    raise exception using errcode='42501', message='Variante non accessibile';
  end if;
  if v.stato is distinct from 'bozza' or v.numero is not null or v.approvata_at is not null
     or v.importo_delta_approvato is not null or v.riferimento_approvazione is not null then
    raise exception using errcode='22023', message='Solo le varianti in bozza sono modificabili';
  end if;
  if coalesce(v.descrizione,'') is distinct from coalesce(p_descrizione_precedente,'') then
    raise exception using errcode='40001', message='Appunti già modificati. Ricarica la variante';
  end if;
  if v.descrizione is distinct from p_descrizione then
    update public.varianti_cantiere set descrizione=p_descrizione
    where id=v.id and stato='bozza' returning * into dopo;
    if not found or dopo.descrizione is distinct from p_descrizione or
       (to_jsonb(dopo)-'descrizione') is distinct from (to_jsonb(v)-'descrizione') then
      raise exception using errcode='40001', message='Modifica degli appunti non confermata';
    end if;
  end if;
  return jsonb_build_object('id',v.id,'stato',v.stato,'descrizione',p_descrizione);
end
$appunti$;
$ddl$;
  revoke all on function public.modifica_appunti_variante_bozza(uuid,text,text) from public,anon,service_role;
  grant execute on function public.modifica_appunti_variante_bozza(uuid,text,text) to authenticated;
  if not has_table_privilege(proprietario,'public.varianti_cantiere','select')
     or not has_table_privilege(proprietario,'public.utenti_cantiere','select')
     or not has_column_privilege(proprietario,'public.varianti_cantiere','descrizione','update')
     or not has_function_privilege(proprietario,'artecna_guardie.utente_jwt_corrente()','execute')
     or not has_function_privilege(proprietario,'artecna_guardie.utente_puo_modificare_cantiere(uuid,uuid)','execute') then
    raise exception 'Mancano privilegi necessari alla modifica degli appunti';
  end if;
  set local role postgres;

  if crea_temporaneo then
    revoke create on schema public from artecna_cantieri_delete_rpc restrict;
  end if;
  if set_temporaneo then
    if grant_proprio then
      revoke set option for artecna_cantieri_delete_rpc from postgres granted by postgres restrict;
    else
      revoke artecna_cantieri_delete_rpc from postgres granted by postgres restrict;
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
      and p.pronargdefaults=0 and p.prorettype='jsonb'::regtype
      and p.proconfig=array['search_path=pg_catalog, pg_temp','lock_timeout=3s']
      and p.proargnames=array['p_variante_id','p_descrizione_precedente','p_descrizione']
      and not exists (select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
        where a.grantee not in (proprietario,'authenticated'::regrole) or
              (a.grantee='authenticated'::regrole and a.is_grantable))
  ) or has_function_privilege('anon',funzione,'execute')
     or has_function_privilege('service_role',funzione,'execute')
     or not has_function_privilege('authenticated',funzione,'execute') then
    raise exception 'Proprietà, firma o privilegi degli appunti non conformi';
  end if;
end
$install$;
commit;
