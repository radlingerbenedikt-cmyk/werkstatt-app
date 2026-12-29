-- 115: Portal-Ansicht und Google Kalender; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0115-0000000000c1', 'chef115@example.org'), ('00000000-0000-0000-0115-0000000000b1', 'mit115@example.org');
delete from mitarbeiter_zugang where user_id::text like '00000000-0000-0000-0115-%';
insert into mitarbeiter_zugang (user_id, email, rolle, rechte) values ('00000000-0000-0000-0115-0000000000c1', 'chef115@example.org', 'chef', '{}'), ('00000000-0000-0000-0115-0000000000b1', 'mit115@example.org', 'mitarbeiter', '{lager}');
insert into kunde (id, nachname, portal_token) values ('00000000-0000-0000-0115-0000000000d1', 'Portal 115', '00000000-0000-0000-0115-0000000000f1');
-- Seit 118 öffnet nur eine Sitzung das Portal: hier steht der Link selbst als Kennung einer Sitzung
insert into werkstatt_intern.portal_sitzung (pruefwert, kunde_id, link, gueltig_bis) select h, id, h, now() + interval '1 day' from (select id, werkstatt_intern.portal_pruefwert(portal_token) h from kunde where portal_token is not null) x on conflict do nothing;
insert into firma (name) select 'Test 115' where not exists (select 1 from firma);
create function pg_temp.als(p text) returns void language sql as $$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0115-0000000000%s","role":"authenticated"}', p), true) $$;
grant execute on function pg_temp.als(text) to authenticated;
do $$ begin
  if portal_aussehen('00000000-0000-0000-0115-0000000000f1') is null or portal_aussehen(gen_random_uuid()) is not null then raise exception 'TEST: Ansicht'; end if;
  insert into nachricht (kanal, kunde_id, von, text) values ('kunde', '00000000-0000-0000-0115-0000000000d1', 'werkstatt', 'Auto fertig');
  if portal_nachrichten_stand('00000000-0000-0000-0115-0000000000f1') -> 0 ->> 'gelesen' <> 'false' or exists (select 1 from nachricht where kunde_id = '00000000-0000-0000-0115-0000000000d1' and gelesen_am is not null) then raise exception 'TEST: zu früh gelesen'; end if;
  perform portal_nachrichten('00000000-0000-0000-0115-0000000000f1');
  if portal_nachrichten_stand('00000000-0000-0000-0115-0000000000f1') -> 0 ->> 'gelesen' <> 'true' then raise exception 'TEST: gelesen fehlt'; end if;
  update kunde set portal_bis = now() - interval '1 day' where id = '00000000-0000-0000-0115-0000000000d1';
  if portal_nachrichten_stand('00000000-0000-0000-0115-0000000000f1') is not null then raise exception 'TEST: Nachrichten über abgelaufenen Link'; end if;
  if portal_aussehen('00000000-0000-0000-0115-0000000000f1') is not null then raise exception 'TEST: abgelaufener Link'; end if;
  begin update firma set portal_stil = 'bunt'; raise exception 'TEST: unbekannte Ansicht'; exception when check_violation then null; end;
end $$;
select pg_temp.als('c1'); set local role authenticated;
do $$ declare q jsonb; i uuid; a text := 'https://calendar.google.com/calendar/ical/test115%40gmail.com/private-0123456789abcdef0123/basic.ics'; begin
  q := kalender_quelle_setzen(null, '  Werkstatt   115 ', a, false, true, true);
  select (x ->> 'id')::uuid into i from jsonb_array_elements(q) x where x ->> 'name' = 'Werkstatt 115';
  if i is null or q::text ~ 'private-' then raise exception 'TEST: anlegen %', q; end if;
  perform set_config('test.quelle', i::text, true);
  begin perform kalender_quelle_setzen(null, 'x', a, false, false, true); raise exception 'TEST: doppelt'; exception when others then if sqlerrm not like '%schon verbunden%' then raise; end if; end;
  begin perform kalender_quelle_setzen(null, 'x', 'https://calendar.google.com.boese.de/calendar/ical/abc/public/basic.ics', false, false, true); raise exception 'TEST: fremde Adresse'; exception when others then if sqlerrm not like '%iCal-Adresse%' then raise; end if; end;
  begin perform kalender_faellig(); raise exception 'TEST: Chef sieht Adressen'; exception when insufficient_privilege then null; end;
  begin perform kalender_ablegen(i, '[]'); raise exception 'TEST: Chef legt ab'; exception when insufficient_privilege then null; end;
  begin perform 1 from werkstatt_intern.kalender_quelle; raise exception 'TEST: Tabelle lesbar'; exception when insufficient_privilege then null; end;
end $$;
reset role; set local role service_role;
do $$ declare i uuid := current_setting('test.quelle')::uuid; begin
  if (select count(*) from kalender_faellig(60) f where f.id = i and f.adresse like '%private-%') <> 1 then raise exception 'TEST: fällig'; end if;
  if exists (select 1 from kalender_faellig(1) f where f.id = i) then raise exception 'TEST: öfter als einmal in der Minute'; end if;
  if kalender_ablegen(i, '[{"schluessel":"a|1","start":"2031-03-04T08:00:00Z","ende":"2031-03-04T10:00:00Z","titel":"Privat beim Arzt","ort":"Prien","belegt":true},
    {"schluessel":"a|1","start":"2031-03-04T08:00:00Z","ende":"2031-03-04T10:00:00Z"},{"schluessel":"b|1","start":"2031-03-05T08:00:00Z","ende":"2031-03-05T10:00:00Z","titel":"nur Info","belegt":false}]') <> 2 then raise exception 'TEST: ablegen'; end if;
end $$;
reset role;
do $$ declare vorher int; begin
  update hebebuehne set aktiv = true where id = (select id from hebebuehne order by sort limit 1);
  if not exists (select 1 from hebebuehne where aktiv) then insert into hebebuehne (name) values ('T115'); end if;
  if termin_frei('2031-03-04T08:30:00Z', 60) <> 0 or termin_frei('2031-03-04T07:30:00Z', 60) <> 0 then raise exception 'TEST: sperrt nicht'; end if;
  vorher := termin_frei('2031-03-04T10:00:00Z', 60);
  if vorher <= 0 or termin_frei('2031-03-04T07:00:00Z', 60) <> vorher or termin_frei('2031-03-05T08:30:00Z', 60) <> vorher then raise exception 'TEST: sperrt zu viel'; end if;
end $$;
do $$ declare l uuid; tag date := current_date + 10; alle int; begin   -- Prüfung einer Buchung: nur der eine Tag, mit denselben Zeiten wie in der Auswahl
  while extract(isodow from tag) > 5 or feiertag_by(tag) is not null loop tag := tag + 1; end loop;
  delete from betriebsruhe; update firma set termin_online = true, termin_tage = 28, termin_vorlauf_std = 0, termin_zeiten = '{"1":["08:00","12:00"],"2":["08:00","12:00"],"3":["08:00","12:00"],"4":["08:00","12:00"],"5":["08:00","12:00"]}';
  insert into termin_leistung (name, dauer_min) values ('T115', 60) returning id into l;
  select count(*) into alle from termin_slots(l, null, 28) s where (s.start at time zone 'Europe/Berlin')::date = tag;
  if alle = 0 or (select count(*) from termin_slots(l, tag, 0)) <> alle then raise exception 'TEST: ein Tag'; end if;
  if (select count(distinct (s.start at time zone 'Europe/Berlin')::date) from termin_slots(l, null, 28) s) < 10 then raise exception 'TEST: Auswahl zu kurz'; end if;
  if exists (select 1 from termin_slots(l, current_date + 29, 0)) then raise exception 'TEST: zu weit voraus'; end if;
end $$;
select pg_temp.als('b1'); set local role authenticated;
do $$ declare t jsonb; begin
  t := kalender_termine('2031-03-01', '2031-04-01');
  if jsonb_array_length(t) <> 2 or t -> 0 ->> 'titel' <> 'Privat beim Arzt' then raise exception 'TEST: lesen %', t; end if;
  begin perform kalender_termine('2031-01-01', '2032-01-01'); raise exception 'TEST: Zeitraum'; exception when others then if sqlerrm <> 'Zeitraum ungültig.' then raise; end if; end;
  begin perform kalender_quelle_setzen(current_setting('test.quelle')::uuid, 'x', null, false, false, true); raise exception 'TEST: Mitarbeiter ändert'; exception when insufficient_privilege then null; end;
  begin perform kalender_quelle_trennen(current_setting('test.quelle')::uuid); raise exception 'TEST: Mitarbeiter trennt'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.als('c1');
do $$ declare i uuid := current_setting('test.quelle')::uuid; begin
  perform kalender_quelle_setzen(i, 'Privat', null, true, true, true);
  if kalender_termine('2031-03-01', '2031-04-01')::text ~ 'Arzt|Prien|Info' then raise exception 'TEST: Titel bleiben sichtbar'; end if;
end $$;
reset role;
do $$ declare i uuid := current_setting('test.quelle')::uuid; begin
  if kalender_ablegen(i, '[{"schluessel":"alt|1","start":"2031-03-04T08:00:00Z","ende":"2031-03-04T10:00:00Z","titel":"alt"}]') <> 0 then raise exception 'TEST: verspätetes Ergebnis nach einer Änderung'; end if;
  perform kalender_faellig(60);
  perform kalender_ablegen(i, null, 'Google antwortet nicht');
  if (select count(*) from werkstatt_intern.kalender_termin where quelle = i) <> 2 then raise exception 'TEST: Fehler löscht Termine'; end if;
  perform kalender_ablegen(i, '[{"schluessel":"c|1","start":"2031-03-04T08:00:00Z","ende":"2031-03-04T10:00:00Z","titel":"geheim","ort":"dort"}]');
  if (select titel || ort from werkstatt_intern.kalender_termin where quelle = i) <> 'Belegt' then raise exception 'TEST: nur belegt'; end if;
end $$;
select pg_temp.als('c1'); set local role authenticated;
do $$ declare i uuid := current_setting('test.quelle')::uuid; begin
  perform kalender_quelle_setzen(i, 'Privat', null, true, true, false);
  if jsonb_array_length(kalender_termine('2031-03-01', '2031-04-01')) <> 0 then raise exception 'TEST: ausgeschaltet'; end if;
  if kalender_quelle_trennen(i)::text ~ i::text then raise exception 'TEST: trennen'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from werkstatt_intern.kalender_termin where quelle = current_setting('test.quelle')::uuid) then raise exception 'TEST: Reste'; end if;
  if has_function_privilege('anon', 'public.kalender_termine(timestamptz, timestamptz)', 'execute') or has_function_privilege('anon', 'public.kalender_quellen()', 'execute') or not has_function_privilege('anon', 'public.portal_aussehen(uuid)', 'execute') then raise exception 'TEST: anon'; end if;
end $$;
rollback;
