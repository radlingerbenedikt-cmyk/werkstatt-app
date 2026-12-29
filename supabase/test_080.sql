-- 080: Echtheit von Freigaben und Kundennachrichten, Online-Terminzeiten; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000080a1', 'helfer080@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000080a1', 'helfer080@example.org', 'mitarbeiter') on conflict (user_id) do update set rolle = 'mitarbeiter';
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, typ, nachname, portal_token) values ('00000000-0000-0000-0080-000000000001', 'privat', 'Pruef080', '00000000-0000-0000-0080-0000000000f1');
-- Seit 118 öffnet nur eine Sitzung das Portal: hier steht der Link selbst als Kennung einer Sitzung
insert into werkstatt_intern.portal_sitzung (pruefwert, kunde_id, link, gueltig_bis) select h, id, h, now() + interval '1 day' from (select id, werkstatt_intern.portal_pruefwert(portal_token) h from kunde where portal_token is not null) x on conflict do nothing;
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0080-000000000003', '00000000-0000-0000-0080-000000000001');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000080a1","email":"helfer080@example.org","role":"authenticated"}';
-- erlaubt: anfragen, zurückziehen, schreiben
insert into freigabe (id, auftrag_id, text, betrag_netto, token) values ('00000000-0000-0000-0080-0000000000a1', '00000000-0000-0000-0080-000000000003', 'Bremse', 100, '00000000-0000-0000-0080-0000000000f2'),
  ('00000000-0000-0000-0080-0000000000a2', '00000000-0000-0000-0080-000000000003', 'Reifen', 100, gen_random_uuid());
update freigabe set status = 'zurueckgezogen' where id = '00000000-0000-0000-0080-0000000000a2';
insert into nachricht (kanal, kunde_id, von, text) values ('kunde', '00000000-0000-0000-0080-000000000001', 'werkstatt', 'Hallo');
select check_speichern('00000000-0000-0000-0080-000000000003', 'werkstatt', '{}', '[{"id":"00000000-0000-0000-0080-0000000000b1","punkt":"oel","text":"Öl","netto":10,"antwort":"spaeter"}]');
do $$ declare s text; begin
  foreach s in array array[
    'update freigabe set status = ''freigegeben'' where id = ''00000000-0000-0000-0080-0000000000a1''',
    'update freigabe set status = ''abgelehnt'' where id = ''00000000-0000-0000-0080-0000000000a1''',
    'update freigabe set entschieden_von = ''Kunde'' where id = ''00000000-0000-0000-0080-0000000000a1''',
    'update freigabe set erstellt_am = now() - interval ''9 days'' where id = ''00000000-0000-0000-0080-0000000000a1''',
    'insert into freigabe (auftrag_id, text, betrag_netto, status) values (''00000000-0000-0000-0080-000000000003'', ''x'', 1, ''freigegeben'')',
    'insert into freigabe (auftrag_id, text, betrag_netto, entschieden_von) values (''00000000-0000-0000-0080-000000000003'', ''x'', 1, ''Kunde'')',
    'insert into nachricht (kanal, kunde_id, von, text) values (''kunde'', ''00000000-0000-0000-0080-000000000001'', ''kunde'', ''Ich bestelle alles'')'] loop
    begin execute s; raise exception 'TEST: gefälscht: %', s; exception when others then if sqlerrm not like '%über seinen Link%' then raise; end if; end;
  end loop;
  foreach s in array array['termin_tage = 1000000', 'termin_tage = 0', 'termin_vorlauf_std = -5', 'termin_zeiten = ''{"1":["x","y"]}''', 'termin_zeiten = ''{"1":["17:00","08:00"]}''', 'termin_zeiten = ''{"9":["08:00","17:00"]}''', 'termin_zeiten = ''[]'''] loop
    begin execute 'update firma set ' || s; raise exception 'TEST: angenommen: %', s; exception when others then if sqlerrm not like 'Online-Termine:%' then raise; end if; end;
  end loop;
end $$;
update firma set termin_tage = 60, termin_vorlauf_std = 0, termin_zeiten = '{"1":["07:30","17:00"],"6":["08:00","12:00"]}';
-- Der Kunde selbst kann weiterhin schreiben und zusagen
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select portal_schreiben('00000000-0000-0000-0080-0000000000f1', 'Danke');
select freigabe_entscheiden('00000000-0000-0000-0080-0000000000f2', true, 'Petra Pruef');
reset role;
do $$ begin
  if (select status || entschieden_von from freigabe where id = '00000000-0000-0000-0080-0000000000a1') <> 'freigegebenPetra Pruef' then raise exception 'TEST: Kunde kann nicht zusagen'; end if;
  if (select count(*) from nachricht where kunde_id = '00000000-0000-0000-0080-000000000001' and von = 'kunde') <> 1 then raise exception 'TEST: Kunde kann nicht schreiben'; end if;
end $$;
rollback;
