-- Nach Migration 017 in einer Supabase-Testdatenbank ausführen.
do $$
begin
  if has_function_privilege('anon','public.naechste_nummer(text)','EXECUTE') then raise exception 'Anonyme Nummernvergabe möglich'; end if;
  if has_function_privilege('anon','public.rechnung_festschreiben(uuid)','EXECUTE') then raise exception 'Anonyme Festschreibung möglich'; end if;
  if has_table_privilege('anon','public.v_lagerbestand','SELECT') then raise exception 'Anonymer Lagerzugriff möglich'; end if;
  if not has_function_privilege('anon','public.portal_lesen(uuid)','EXECUTE') then raise exception 'Portal gesperrt'; end if;
  if not has_function_privilege('authenticated','public.rechnung_festschreiben(uuid)','EXECUTE') then raise exception 'Festschreibung gesperrt'; end if;
end $$;
