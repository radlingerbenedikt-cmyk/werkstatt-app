-- Nach Migration 023 in einer Testdatenbank ausführen.
begin;
do $$ declare j jsonb; begin
 j := kapazitaet_woche(date '2026-12-21');
 if jsonb_array_length(j) <> 7 then raise exception 'Sieben Tage erwartet'; end if;
 if (j->0->>'tag') <> '2026-12-21' then raise exception 'Falscher Wochenbeginn'; end if;
 if not (j->4->>'geschlossen')::boolean then raise exception 'Weihnachten fehlt'; end if;
 if exists(select 1 from pg_roles where rolname='anon') then
  if has_function_privilege('anon','kapazitaet_woche(date)','EXECUTE') then raise exception 'Anonymer Zugriff'; end if;
 end if;
end $$;
rollback;
