-- 084: Steuereinstellungen und Grenzen; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000084a1', 'helfer084@example.org'), ('00000000-0000-0000-0000-0000000084a2', 'chef084@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000084a1', 'helfer084@example.org', 'mitarbeiter'), ('00000000-0000-0000-0000-0000000084a2', 'chef084@example.org', 'chef') on conflict (user_id) do update set rolle = excluded.rolle;
update mitarbeiter_zugang set rechte = array['einstellungen'] where email = 'helfer084@example.org';   -- ab 096 einzeln vergeben
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, typ, nachname, aufschlag_prozent) values ('00000000-0000-0000-0084-000000000001', 'privat', 'Pruef084', 5000);   -- Altbestand außerhalb der Grenze
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0084-000000000003', '00000000-0000-0000-0084-000000000001');
set local role authenticated;
create or replace function pg_temp.scheitert(s text, muster text) returns void language plpgsql as $$ begin
  begin execute s; exception when others then if sqlerrm like muster then return; end if; raise; end;
  raise exception 'TEST: angenommen: %', s;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000084a1","email":"helfer084@example.org","role":"authenticated"}';
select pg_temp.scheitert('update firma set ust_saetze = ''[19, 7]''', 'Steuersätze und DATEV%');
select pg_temp.scheitert('update firma set standard_ust = 7', 'Steuersätze und DATEV%');
select pg_temp.scheitert('update firma set datev_beraternummer = 84084', 'Steuersätze und DATEV%');
select pg_temp.scheitert('update firma set mahn_gebuehr_2 = 99999', 'Mahngebühr muss%');
select pg_temp.scheitert('update firma set basiszinssatz = 90', 'Basiszinssatz%');
select pg_temp.scheitert('update firma set oeffnungszeiten = repeat(''x'', 20001)', 'Diese Einstellung ist zu lang (oeffnungszeiten)%');
update firma set mahn_gebuehr_2 = 3, oeffnungszeiten = 'Mo–Fr 8–17 Uhr', stundensatz_netto = 95;
select pg_temp.scheitert('update kunde set zahlungsziel_tage = 99999 where id = ''00000000-0000-0000-0084-000000000001''', 'Zahlungsziel%');
update kunde set zahlungsziel_tage = 30, notiz = 'Altbestand bleibt bearbeitbar' where id = '00000000-0000-0000-0084-000000000001';
select pg_temp.scheitert('insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values (''00000000-0000-0000-0084-000000000003'', 1, ''x'', 1, 1, 99)', 'Steuersatz%');
select pg_temp.scheitert('insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto) values (''00000000-0000-0000-0084-000000000003'', 1, ''x'', -20000, 100)', 'Eine Position über%');
insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values ('00000000-0000-0000-0084-000000000003', 1, 'Motor', 1, 9000, 19), ('00000000-0000-0000-0084-000000000003', 2, 'Gutschrift', -1, 50, 19), ('00000000-0000-0000-0084-000000000003', 3, 'Ohne Angabe', 1, 5, null);
-- Chef darf, aber nur Sinnvolles
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000084a2","email":"chef084@example.org","role":"authenticated"}';
select pg_temp.scheitert('update firma set ust_saetze = ''[19, 190]''', 'Auswählbare Steuersätze%');
select pg_temp.scheitert('update firma set ust_saetze = ''["19"]''', 'Auswählbare Steuersätze%');
select pg_temp.scheitert('update firma set ust_saetze = ''{}''', 'Auswählbare Steuersätze%');
select pg_temp.scheitert('update firma set standard_ust = 190', 'Standard-USt%');
update firma set ust_saetze = '[19, 7, 0]', standard_ust = 19, datev_beraternummer = 84084;
rollback;
