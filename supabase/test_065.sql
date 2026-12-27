-- 065: Zwei-Faktor, Chef-Rechte, Massenschutz; keine bleibenden Testdaten
begin;
delete from mitarbeiter_zugang;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000065a1', 'chef065@example.org'), ('00000000-0000-0000-0000-0000000065b2', 'helfer065@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000065a1', 'chef065@example.org', 'chef'), ('00000000-0000-0000-0000-0000000065b2', 'helfer065@example.org', 'mitarbeiter');
update mitarbeiter_zugang set rechte = array['einstellungen'] where email = 'helfer065@example.org';   -- ab 096 einzeln vergeben
insert into firma (id, name, iban) values (1, 'Test', 'DE00ALT') on conflict (id) do update set iban = 'DE00ALT';
insert into kunde (typ, nachname) select 'privat', 'Masse 065' from generate_series(1, 101);

-- 1) Mitarbeiter ohne Chef-Rechte
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000065b2","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$
begin
  perform werkstatt_intern.zugang_pruefen();
  if (zugang_ich() ->> 'chef')::boolean then raise exception 'TEST: Mitarbeiter gilt als Chef'; end if;
  begin update firma set iban = 'DE89370400440532013000'; raise exception 'TEST: Mitarbeiter ändert IBAN';
  exception when insufficient_privilege then null; end;
  update firma set termin_tage = termin_tage;   -- übrige Einstellungen gehen weiter
  begin perform zugang_setzen('00000000-0000-0000-0000-0000000065a1', false); raise exception 'TEST: Mitarbeiter sperrt Chef'; exception when insufficient_privilege then null; end;
  begin perform zugang_rolle('00000000-0000-0000-0000-0000000065b2', true); raise exception 'TEST: Mitarbeiter macht sich zum Chef'; exception when insufficient_privilege then null; end;
  begin perform zugang_pflicht(false); raise exception 'TEST: Mitarbeiter ändert Pflicht'; exception when insufficient_privilege then null; end;
  begin update sicherheit set zwei_faktor_pflicht = false; raise exception 'TEST: Einstellung direkt änderbar'; exception when insufficient_privilege then null; end;
  begin perform werkstatt_intern.nur_chef(); raise exception 'TEST: interne Funktion aufrufbar'; exception when insufficient_privilege then null; end;
  if jsonb_array_length(zugang_liste() -> 'konten') <> 1 then raise exception 'TEST: Mitarbeiter sieht fremde Konten'; end if;
  -- Massenschutz
  begin delete from kunde where nachname = 'Masse 065'; raise exception 'TEST: 101 Kunden auf einmal gelöscht';
  exception when insufficient_privilege then if sqlerrm not like 'Schutz vor Massen%' and sqlerrm not like 'permission denied%' then raise; end if; end;   -- ab 072 gar kein Löschrecht mehr
  if (select count(*) from kunde where nachname = 'Masse 065') <> 101 then raise exception 'TEST: Kunden fehlen'; end if;
end $$;
reset role;

-- 2) Chef: zweite Stufe
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000065a1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$ begin
  update firma set iban = 'DE02120300000000202051';
  begin perform zugang_pflicht(true); raise exception 'TEST: Pflicht ohne eigenen Code (sperrt aus)'; exception when raise_exception then if sqlerrm not like 'Bitte zuerst%' then raise; end if; end;
  begin perform zugang_rolle('00000000-0000-0000-0000-0000000065a1', false); raise exception 'TEST: eigene Rolle geändert'; exception when raise_exception then if sqlerrm not like 'Die eigene%' then raise; end if; end;
end $$;
reset role;
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0000-0000000065a1', 'unverified');
set local role authenticated;
do $$ begin if not ist_mitarbeiter() then raise exception 'TEST: angefangene Einrichtung sperrt aus'; end if; end $$;
reset role;
update auth.mfa_factors set status = 'verified' where user_id = '00000000-0000-0000-0000-0000000065a1';
set local role authenticated;
do $$ begin   -- nur Passwort: nichts geht mehr
  if (zugang_ich() ->> 'freigeschaltet')::boolean or zugang_ich() ->> 'zwei_faktor' <> 'code' then raise exception 'TEST: Passwort allein reicht: %', zugang_ich(); end if;
  begin perform werkstatt_intern.zugang_pruefen(); raise exception 'TEST: Vorprüfung ohne Code'; exception when insufficient_privilege then null; end;
  if (select count(*) from kunde) <> 0 then raise exception 'TEST: Kunden ohne Code sichtbar'; end if;
  begin perform zugang_setzen('00000000-0000-0000-0000-0000000065b2', false); raise exception 'TEST: Verwaltung ohne Code'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000065a1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
do $$ begin
  perform werkstatt_intern.zugang_pruefen();
  if (select count(*) from kunde where nachname = 'Masse 065') <> 101 then raise exception 'TEST: mit Code kein Zugriff'; end if;
  perform zugang_pflicht(true);
end $$;
reset role;

-- 3) Pflicht: Mitarbeiter ohne zweite Stufe muss sie einrichten
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000065b2","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$ begin
  if zugang_ich() ->> 'zwei_faktor' <> 'einrichten' or ist_mitarbeiter() then raise exception 'TEST: Pflicht wirkt nicht'; end if;
end $$;
reset role;

-- 4) Kein Chef eingetragen (Notfall): niemand ist ausgesperrt, wer verwaltet wird Chef, der Neue nicht
update sicherheit set zwei_faktor_pflicht = false;
delete from mitarbeiter_zugang where user_id = '00000000-0000-0000-0000-0000000065a1';
delete from auth.mfa_factors;
set local role authenticated;
do $$ begin
  if not ist_chef() then raise exception 'TEST: ausgesperrt ohne Chef'; end if;
  perform zugang_setzen('00000000-0000-0000-0000-0000000065a1', true);
end $$;
reset role;
do $$ begin
  if (select string_agg(rolle, ',' order by user_id) from mitarbeiter_zugang) <> 'mitarbeiter,chef' then raise exception 'TEST: Rollen nach Notfall falsch'; end if;
  if exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') and c.relname <> 'mitarbeiter_zugang'
              and not exists (select 1 from pg_trigger t where t.tgrelid = c.oid and t.tgname = 'massenloeschung')) then raise exception 'TEST: Tabelle ohne Löschschutz'; end if;
  if not exists (select 1 from audit_log where tabelle = 'sicherheit') then raise exception 'TEST: Pflicht nicht protokolliert'; end if;
end $$;
rollback;
