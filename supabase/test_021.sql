-- Nach Migration 021 auf Testdatenbank ausführen.
do $$ declare a text; j jsonb; begin
  foreach a in array array['offene_posten','umsatz','hu','lager','auftraege','reifen'] loop
    j := public.assistent_abfrage(a, current_date, 'Öl');
    if jsonb_typeof(j) is distinct from 'array' then raise exception 'Keine Ergebnisliste: %', a; end if;
  end loop;
  begin
    perform public.assistent_sql('select 1');
    raise exception 'Freies SQL wurde nicht blockiert';
  exception when raise_exception then
    if sqlerrm not like 'Freie SQL-Abfragen sind deaktiviert.%' then raise; end if;
  end;
  begin
    perform public.assistent_abfrage('select 1');
    raise exception 'Unbekannte Abfrage zugelassen';
  exception when raise_exception then
    if sqlerrm <> 'Unbekannte Assistenten-Abfrage.' then raise; end if;
  end;
  if exists(select 1 from pg_roles where rolname='anon') then
    if has_function_privilege('anon','public.assistent_abfrage(text,date,text)','execute') then raise exception 'Anon-Zugriff'; end if;
  end if;
  if exists(select 1 from pg_roles where rolname='authenticated') then
    if has_function_privilege('authenticated','public.assistent_sql(text)','execute') then raise exception 'Freies SQL erlaubt'; end if;
  end if;
end $$;
