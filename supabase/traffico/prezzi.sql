-- Identifica la sola porzione di catalogo che l'utente può leggere.
-- xmin cambia anche per le scritture che non impostano updated_at.
create function public.versione_prezzi_artecna()
returns jsonb language sql stable security invoker
set search_path = pg_catalog, pg_temp
as $$
  select jsonb_build_object(
    'utente', auth.uid(),
    'totale', count(*),
    'versione', md5(coalesce(string_agg(p.id::text || ':' || p.xmin::text, ',' order by p.id),''))
  )
  from public.prezzi_lavorazioni p
$$;
revoke all on function public.versione_prezzi_artecna() from public, anon, authenticated;
grant execute on function public.versione_prezzi_artecna() to authenticated;
