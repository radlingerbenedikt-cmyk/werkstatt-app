-- 086: nichts doppelt buchen; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000086a1', 'helfer086@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000086a1', 'helfer086@example.org', 'mitarbeiter') on conflict (user_id) do update set rolle = excluded.rolle;
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
update firma set strasse = 'S 1', plz = '1', ort = 'O', steuernummer = '1';
insert into kunde (id, typ, nachname, strasse, plz, ort) values ('00000000-0000-0000-0086-000000000001', 'privat', 'Doppel', 'S', '1', 'O');
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0086-0000000000a1', '00000000-0000-0000-0086-000000000001'), ('00000000-0000-0000-0086-0000000000a2', '00000000-0000-0000-0086-000000000001');
insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values ('00000000-0000-0000-0086-0000000000a1', 1, 'Arbeit', 1, 100, 19);
insert into artikel (id, artikelnr, bezeichnung, ek_netto, bestandsgefuehrt) values ('00000000-0000-0000-0086-0000000000b1', 'T086', 'Teil', 5, true);
insert into kundenbonus (kunde_id, aktiv) values ('00000000-0000-0000-0086-000000000001', true);
-- zwei alte Entwürfe zum selben Auftrag, von vor 086
alter table rechnung disable trigger ab_einmalig;
insert into rechnung (id, kunde_id, auftrag_id, leistungsdatum) values ('00000000-0000-0000-0086-0000000000e1', '00000000-0000-0000-0086-000000000001', '00000000-0000-0000-0086-0000000000a1', current_date),
 ('00000000-0000-0000-0086-0000000000e2', '00000000-0000-0000-0086-000000000001', '00000000-0000-0000-0086-0000000000a1', current_date);
alter table rechnung enable trigger ab_einmalig;
insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values ('00000000-0000-0000-0086-0000000000e1', 1, 'Arbeit', 1, 100, 19), ('00000000-0000-0000-0086-0000000000e2', 1, 'Arbeit', 1, 100, 19);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000086a1","email":"helfer086@example.org","role":"authenticated"}';
create or replace function pg_temp.scheitert(s text, muster text) returns void language plpgsql as $$ begin
  begin execute s; exception when others then if sqlerrm like muster then return; end if; raise; end;
  raise exception 'TEST: angenommen: %', s;
end $$;
-- Rechnung: nur einmal je Auftrag
select pg_temp.scheitert('insert into rechnung (kunde_id, auftrag_id, leistungsdatum) values (''00000000-0000-0000-0086-000000000001'', ''00000000-0000-0000-0086-0000000000a1'', current_date)', 'Für diesen Auftrag gibt es bereits%Entwurf.');
select rechnung_festschreiben('00000000-0000-0000-0086-0000000000e1');
select pg_temp.scheitert('select rechnung_festschreiben(''00000000-0000-0000-0086-0000000000e2'')', 'Für diesen Auftrag gibt es bereits%');
update rechnung set kopftext = 'alter Entwurf bleibt bearbeitbar' where id = '00000000-0000-0000-0086-0000000000e2';
insert into rechnung (id, kunde_id, leistungsdatum) values ('00000000-0000-0000-0086-0000000000e3', '00000000-0000-0000-0086-000000000001', current_date), ('00000000-0000-0000-0086-0000000000e4', '00000000-0000-0000-0086-000000000001', current_date);
select pg_temp.scheitert('update rechnung set auftrag_id = ''00000000-0000-0000-0086-0000000000a1'' where id = ''00000000-0000-0000-0086-0000000000e3''', 'Für diesen Auftrag gibt es bereits%');
-- Zahlung
insert into zahlung (rechnung_id, betrag, art) values ('00000000-0000-0000-0086-0000000000e1', 50, 'bar');
select pg_temp.scheitert('insert into zahlung (rechnung_id, betrag, art) values (''00000000-0000-0000-0086-0000000000e1'', 50, ''bar'')', 'Genau diese Buchung%');
insert into zahlung (rechnung_id, betrag, art, bemerkung) values ('00000000-0000-0000-0086-0000000000e1', 50, 'bar', 'zweite Rate');
insert into zahlung (rechnung_id, betrag, art) values ('00000000-0000-0000-0086-0000000000e1', 10, 'bar'), ('00000000-0000-0000-0086-0000000000e1', 50, 'karte');
-- Lager
insert into lagerbewegung (artikel_id, menge, art) values ('00000000-0000-0000-0086-0000000000b1', 4, 'korrektur');
select pg_temp.scheitert('insert into lagerbewegung (artikel_id, menge, art) values (''00000000-0000-0000-0086-0000000000b1'', 4, ''korrektur'')', 'Genau diese Buchung%');
insert into lagerbewegung (artikel_id, menge, art) values ('00000000-0000-0000-0086-0000000000b1', -1, 'korrektur');
-- Bonus und Mahnung
select bonus_buchen('00000000-0000-0000-0086-000000000001', 10, 'Inspektion');
select pg_temp.scheitert('select bonus_buchen(''00000000-0000-0000-0086-000000000001'', 10, ''Inspektion'')', 'Genau diese Punkte%');
select bonus_buchen('00000000-0000-0000-0086-000000000001', 5, 'Inspektion');
insert into mahnung (rechnung_id, stufe, offen, gebuehr, zinsen, pauschale, frist_bis) values ('00000000-0000-0000-0086-0000000000e1', 1, 9, 0, 0, 0, current_date + 10);
select pg_temp.scheitert('insert into mahnung (rechnung_id, stufe, offen, gebuehr, zinsen, pauschale, frist_bis) values (''00000000-0000-0000-0086-0000000000e1'', 1, 9, 0, 0, 0, current_date + 10)', 'Diese Mahnstufe%');
insert into mahnung (rechnung_id, stufe, offen, gebuehr, zinsen, pauschale, frist_bis) values ('00000000-0000-0000-0086-0000000000e1', 2, 9, 0, 0, 0, current_date + 10);
-- Nach dem Storno darf neu abgerechnet werden
select rechnung_stornieren('00000000-0000-0000-0086-0000000000e1', 'Test');
select rechnung_festschreiben('00000000-0000-0000-0086-0000000000e2');
rollback;
