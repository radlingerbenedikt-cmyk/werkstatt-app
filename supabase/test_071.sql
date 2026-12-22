-- 071: Tickets, Neuigkeiten, eigene Übersicht; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000071a1', 'chef071@example.org'), ('00000000-0000-0000-0000-0000000071b2', 'helfer071@example.org'), ('00000000-0000-0000-0000-0000000071c3', 'fremd071@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000071a1', 'chef071@example.org', 'chef'), ('00000000-0000-0000-0000-0000000071b2', 'helfer071@example.org', 'mitarbeiter');
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0071-000000000001', 'privat', 'Test071');
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0071-000000000002', '00000000-0000-0000-0071-000000000001');
delete from meldung;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000071b2","email":"helfer071@example.org","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$ declare t ticket; z jsonb; begin
  insert into ticket (titel, auftrag_id, erstellt_von) values ('  Bremse quietscht ', '00000000-0000-0000-0071-000000000002', 'chef071@example.org') returning * into t;
  if t.titel <> 'Bremse quietscht' or t.kunde_id is null or t.erstellt_von <> 'helfer071@example.org' then raise exception 'TEST: Ticket %', to_jsonb(t); end if;
  z := neues_zaehler();
  if (z ->> 'tickets')::int <> 1 or (z ->> 'neues')::int <> 0 then raise exception 'TEST: eigenes Ticket zählt als Neuigkeit: %', z; end if;
  update ticket set status = 'erledigt', zustaendig = 'chef071@example.org' where id = t.id returning * into t;
  if t.erledigt_am is null then raise exception 'TEST: erledigt_am'; end if;
  update ticket set status = 'in_arbeit' where id = t.id returning * into t;
  if t.erledigt_am is not null then raise exception 'TEST: wieder geöffnet'; end if;
  insert into ticket_eintrag (ticket_id, text) values (t.id, 'Kunde angerufen');
  if (select string_agg(text, '; ' order by id) from ticket_eintrag where ticket_id = t.id) <> 'Neu → Erledigt; Zuständig: chef071@example.org; Erledigt → In Arbeit; Kunde angerufen' then raise exception 'TEST: Verlauf'; end if;
  begin insert into ticket_eintrag (ticket_id, art, text) values (t.id, 'aenderung', 'gefälscht'); raise exception 'TEST: Verlauf fälschbar'; exception when insufficient_privilege then null; end;
  begin update ticket_eintrag set text = 'x'; raise exception 'TEST: Kommentar änderbar'; exception when insufficient_privilege then null; end;
  begin delete from ticket; raise exception 'TEST: Ticket löschbar'; exception when insufficient_privilege then null; end;
  if (team_liste() -> 'team') <> '["chef071@example.org", "helfer071@example.org"]' then raise exception 'TEST: Team'; end if;
  perform uebersicht_speichern('{"a":1}');
  begin perform 1 from uebersicht; raise exception 'TEST: Notizen anderer lesbar'; exception when insufficient_privilege then null; end;
  begin insert into uebersicht (benutzer, daten) values ('chef071@example.org', '{}'); raise exception 'TEST: fremde Übersicht'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Anderes Konto sieht es als neu, bis es gelesen ist
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000071a1","email":"chef071@example.org","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$ declare z jsonb; begin
  if uebersicht_lesen() is not null then raise exception 'TEST: Übersicht vermischt'; end if;
  z := neues_zaehler();
  if (z ->> 'neues')::int <> 4 or (z ->> 'tickets')::int <> 1 then raise exception 'TEST: Zähler %', z; end if;
  perform neues_gelesen((select max(id) from meldung));
  if (neues_zaehler() ->> 'neues')::int <> 0 then raise exception 'TEST: gelesen'; end if;
  perform neues_gelesen(1);
  if (neues_zaehler() ->> 'neues')::int <> 0 then raise exception 'TEST: gelesen zurückgesetzt'; end if;
  perform uebersicht_speichern('{"b":2}'); perform uebersicht_speichern('{"b":3}');
  if uebersicht_lesen() <> '{"b":3}' then raise exception 'TEST: Übersicht'; end if;
end $$;
do $$ declare j jsonb; begin
  j := kunde_auskunft('00000000-0000-0000-0071-000000000001');
  if j #>> '{tickets,0,titel}' <> 'Bremse quietscht' or j #>> '{tickets,0,kommentare}' <> 'Kunde angerufen' or not j ? 'bonus' then raise exception 'TEST: Auskunft %', j -> 'tickets'; end if;
end $$;
reset role;
insert into posteingang (dateiname, inhalt_base64) values ('r.pdf', 'eA==');
set local role authenticated;
do $$ begin if (neues_zaehler() ->> 'posteingang')::int <> 1 then raise exception 'TEST: Posteingang'; end if; end $$;
reset role;
update kunde set anonymisiert_am = now() where id = '00000000-0000-0000-0071-000000000001';
do $$ begin
  if exists (select 1 from ticket where titel like '%quietscht%') or exists (select 1 from ticket_eintrag where text like '%angerufen%') or exists (select 1 from meldung where text like '%quietscht%') then raise exception 'TEST: Kundendaten bleiben im Ticket'; end if;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000071c3","email":"fremd071@example.org","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$ declare f text; begin
  if (select count(*) from ticket) + (select count(*) from ticket_eintrag) > 0 then raise exception 'TEST: Fremdes Konto liest Tickets'; end if;
  foreach f in array array['team_liste()', 'neues_gelesen(1)', 'uebersicht_lesen()', 'uebersicht_speichern(''{}'')'] loop
    begin execute 'select ' || f; raise exception 'TEST: Fremdes Konto darf %', f; exception when insufficient_privilege then null; end;
  end loop;
end $$;
reset role;
rollback;
