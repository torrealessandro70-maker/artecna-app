-- Le note conservano il formato esistente. L'indice è solo una vista di lettura.
begin;
set local lock_timeout = '3s';

create function public.quaderno_su_richiesta(
  p_sopralluogo text, p_azione text, p_versione timestamptz, p_documento jsonb, p_voce jsonb
) returns jsonb language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
declare
  u uuid := auth.uid();
  n public.note_sopralluogo;
  raccolta jsonb;
  elenco jsonb := '[]'::jsonb;
  indice jsonb;
  metadati jsonb;
  precedente jsonb;
  nuovo jsonb := p_voce->'disegno';
  modello json;
  posizione integer;
  documento jsonb := p_documento;
  salvato jsonb;
begin
  if u is null or p_voce->>'utente' is distinct from u::text
      or public.quaderno_target_accessibile(p_sopralluogo) is not true then
    raise exception 'Sopralluogo non accessibile' using errcode='42501';
  end if;

  select * into n from public.note_sopralluogo where user_id=u and sopralluogo_id=p_sopralluogo;
  if p_azione='indice' and n.id is null then return null; end if;
  if p_azione not in ('indice','archivio') and n.updated_at is distinct from p_versione then
    raise exception 'Nota aggiornata altrove' using errcode='40001';
  end if;
  raccolta := n.disegni#>'{0,quaderno3D}';

  -- Una modifica 2D conserva anche modelli di versioni sconosciute, opachi al client.
  if raccolta is not null and (p_azione <> 'salva' or nuovo is not null) then
    if raccolta->'versione'='1'::jsonb and jsonb_typeof(raccolta->'json')='string'
        and raccolta - array['versione','revisione','json'] = '{}'::jsonb then
      begin
        modello := (raccolta->>'json')::json;
        elenco := jsonb_build_array(raccolta || jsonb_build_object(
          'id','originale','nome',btrim(modello#>>'{scene,name}'),'aggiornato',''));
      exception when invalid_text_representation or untranslatable_character then
        elenco := null;
      end;
    elsif raccolta->'versione'='2'::jsonb and jsonb_typeof(raccolta->'disegni')='array'
        and raccolta - array['versione','disegni'] = '{}'::jsonb then
      elenco := raccolta->'disegni';
    else
      elenco := null;
    end if;
    if elenco is null or exists(select 1 from jsonb_array_elements(elenco) d where
        jsonb_typeof(d) is distinct from 'object' or d->'versione' is distinct from '1'::jsonb
        or jsonb_typeof(d->'json') is distinct from 'string' or jsonb_typeof(d->'nome') is distinct from 'string'
        or jsonb_typeof(d->'revisione') is distinct from 'string' or jsonb_typeof(d->'id') is distinct from 'string'
        or jsonb_typeof(d->'aggiornato') is distinct from 'string'
        or d - array['id','versione','nome','aggiornato','revisione','json'] <> '{}'::jsonb)
        or exists(select 1 from jsonb_array_elements(elenco) d group by lower(d->>'id') having count(*)>1) then
      if p_azione not in ('indice','archivio') then
        raise exception 'Raccolta 3D non leggibile' using errcode='22023';
      end if;
      indice := '{"versione":"indice","bloccato":true,"disegni":[]}'::jsonb;
    elsif p_azione in ('indice','archivio') then
      select coalesce(jsonb_agg(d - 'json' order by i),'[]'::jsonb) into metadati
        from jsonb_array_elements(elenco) with ordinality as x(d,i);
      indice := jsonb_build_object('versione','indice','disegni',metadati);
    end if;
  end if;

  if p_azione='indice' then
    if raccolta is null then return to_jsonb(n); end if;
    n.disegni := jsonb_set(n.disegni,'{0,quaderno3D}',indice);
    return to_jsonb(n);
  elsif p_azione='archivio' then
    -- Solo export esplicito o richiamo di progetto. Una bozza 2D può avere
    -- una versione nota superata, ma deve avere le stesse revisioni 3D.
    if raccolta is null or p_voce->'indice' is distinct from indice
        or (indice ? 'bloccato' and n.updated_at is distinct from p_versione) then
      raise exception 'Raccolta modificata altrove' using errcode='40001';
    end if;
    return raccolta;
  elsif p_azione='apri' then
    select d into precedente from jsonb_array_elements(elenco) d where d->>'id'=p_voce->>'id';
    if precedente is null or precedente->>'revisione' is distinct from p_voce->>'base' then
      raise exception 'Disegno modificato altrove' using errcode='40001';
    end if;
    return precedente;
  elsif p_azione is distinct from 'salva' then
    raise exception 'Azione non valida' using errcode='22023';
  end if;

  if nuovo is not null then
    if jsonb_typeof(nuovo) is distinct from 'object' or nuovo->'versione' is distinct from '1'::jsonb
        or nuovo - array['id','versione','nome','aggiornato','revisione','json'] <> '{}'::jsonb
        or jsonb_typeof(nuovo->'id') is distinct from 'string'
        or nuovo->>'id' !~* '^(originale|[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12})$'
        or jsonb_typeof(nuovo->'nome') is distinct from 'string'
        or length(btrim(nuovo->>'nome')) not between 1 and 90 or nuovo->>'nome' ~ '[[:cntrl:]]'
        or jsonb_typeof(nuovo->'aggiornato') is distinct from 'string'
        or jsonb_typeof(nuovo->'revisione') is distinct from 'string' or btrim(nuovo->>'revisione')=''
        or jsonb_typeof(nuovo->'json') is distinct from 'string' or octet_length(nuovo->>'json')>16000000 then
      raise exception 'Disegno non valido' using errcode='22023';
    end if;
    modello := (nuovo->>'json')::json;
    if modello->>'formato' is distinct from 'ARTECNA-MODELLO-3'
        or json_typeof(modello#>'{scene,items}') is distinct from 'array'
        or json_typeof(modello#>'{scene,name}') is distinct from 'string'
        or btrim(modello#>>'{scene,name}') is distinct from nuovo->>'nome' then
      raise exception 'Modello non valido' using errcode='22023';
    end if;
    select d,i-1 into precedente,posizione from jsonb_array_elements(elenco) with ordinality as x(d,i)
      where lower(d->>'id')=lower(nuovo->>'id');
    if precedente->>'revisione' is distinct from p_voce->>'base'
        or precedente->>'revisione'=nuovo->>'revisione'
        or (precedente is not null and precedente->>'id'<>nuovo->>'id')
        or (precedente is null and lower(nuovo->>'id')='originale' and raccolta is not null)
        or exists(select 1 from jsonb_array_elements(elenco) d where d->>'id'<>nuovo->>'id'
          and lower(normalize(btrim(d->>'nome')))=lower(normalize(btrim(nuovo->>'nome')))) then
      raise exception 'Conflitto nella raccolta 3D' using errcode='40001';
    end if;
    if posizione is null then elenco := elenco || jsonb_build_array(nuovo);
    else elenco := jsonb_set(elenco,array[posizione::text],nuovo,false);
    end if;
    raccolta := jsonb_build_object('versione',2,'disegni',elenco);
  end if;

  if documento is null and nuovo is not null and n.id is not null then
    -- Il salvataggio solo 3D riusa le pagine originali, comprese le risorse private.
    documento := jsonb_build_object('titolo',n.titolo,'testo',n.testo,'checklist',n.checklist,
      'analisi_ai',n.analisi_ai,'disegni',n.disegni);
  elsif documento is null or documento#>'{disegni,0,quaderno3D}' is not null then
    raise exception 'Inviare solo le pagine 2D' using errcode='22023';
  end if;
  if raccolta is not null then
    if jsonb_typeof(documento#>'{disegni,0}') is distinct from 'object' then
      raise exception 'Manca la pagina del sopralluogo' using errcode='22023';
    end if;
    documento := jsonb_set(documento,'{disegni,0,quaderno3D}',raccolta);
  end if;

  -- Lo stesso writer ricontrolla la versione sotto lock e il limite sul documento intero.
  salvato := public.salva_nota_quaderno(p_sopralluogo,documento,p_versione);
  if salvato->>'user_id' is distinct from u::text or salvato->>'sopralluogo_id' is distinct from p_sopralluogo
      or salvato->>'id' is null or salvato->>'updated_at' is null
      or salvato->'disegni' is distinct from documento->'disegni' then
    raise exception 'Salvataggio non confermato';
  end if;
  return jsonb_build_object('id',salvato->'id','updated_at',salvato->'updated_at','user_id',u,
    'sopralluogo_id',p_sopralluogo,'revisione',nuovo->'revisione');
end;
$$;
revoke all on function public.quaderno_su_richiesta(text,text,timestamptz,jsonb,jsonb) from public, anon;
grant execute on function public.quaderno_su_richiesta(text,text,timestamptz,jsonb,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
