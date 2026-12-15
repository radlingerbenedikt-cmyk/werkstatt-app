-- Nach Migration 020 auf Testdatenbank ausführen.
do $$ declare j jsonb; begin
 j := cockpit_tag(date '1900-01-01');
 if (j->>'umsatz')::numeric <> 0 or (j->>'ist_minuten')::numeric <> 0 then raise exception 'Leerer Tag falsch'; end if;
 if exists(select 1 from pg_roles where rolname='anon') then
  if has_function_privilege('anon','cockpit_tag(date)','execute') then raise exception 'Anon darf Cockpit lesen'; end if;
 end if;
end $$;
