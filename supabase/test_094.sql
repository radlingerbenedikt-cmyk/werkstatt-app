-- 094: Ein Gerät mit altem Stand überschreibt nichts; keine bleibenden Testdaten
begin;
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
update firma set strasse = 'S 1', plz = '1', ort = 'O', steuernummer = '1';
insert into auth.users (id, email) values ('00000000-0000-0000-0094-0000000000b1', 'ma94@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0094-0000000000b1', 'ma94@example.org', 'mitarbeiter') on conflict do nothing;
insert into kunde (id, nachname) values ('00000000-0000-0000-0094-0000000000a1', 'Stand');
insert into lieferant (id, name) values ('00000000-0000-0000-0094-0000000000d1', 'Teile 94');
insert into auftrag (id, kunde_id, status) values ('00000000-0000-0000-0094-0000000000c1', '00000000-0000-0000-0094-0000000000a1', 'in_arbeit'), ('00000000-0000-0000-0094-0000000000c2', '00000000-0000-0000-0094-0000000000a1', 'in_arbeit'),
  ('00000000-0000-0000-0094-0000000000c3', '00000000-0000-0000-0094-0000000000a1', 'in_arbeit'), ('00000000-0000-0000-0094-0000000000c4', '00000000-0000-0000-0094-0000000000a1', 'in_arbeit');
insert into auftrag_zeit (auftrag_id, start) values ('00000000-0000-0000-0094-0000000000c1', now() - interval '3 hours'), ('00000000-0000-0000-0094-0000000000c2', now() - interval '2 hours');
insert into rechnung (id, kunde_id, leistungsdatum) values ('00000000-0000-0000-0094-0000000000e1', '00000000-0000-0000-0094-0000000000a1', current_date);
insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values ('00000000-0000-0000-0094-0000000000e1', 1, 'Arbeit', 1, 100, 19);
insert into wareneingang (id) values ('00000000-0000-0000-0094-0000000000f1'), ('00000000-0000-0000-0094-0000000000f2');
insert into bankumsatz (buchungsdatum, betrag, import_hash) values (current_date, 119, 't94-a'), (current_date, 119, 't94-b'), (current_date, -50, 't94-c'), (current_date, -50, 't94-d');
insert into posteingang (id, dateiname, inhalt_base64, status, wareneingang_id) values ('00000000-0000-0000-0094-0000000000a7', 't94.pdf', 'eA==', 'importiert', '00000000-0000-0000-0094-0000000000f1');
insert into bestellung (id, nr, lieferant_id, status) values ('00000000-0000-0000-0094-0000000000a8', 'T94', '00000000-0000-0000-0094-0000000000d1', 'geliefert');
insert into termin_anfrage (id, start, dauer_min, leistung, name, telefon, status) values ('00000000-0000-0000-0094-0000000000a9', now() + interval '3 days', 60, 'HU', 'Gast', '1', 'bestaetigt');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0094-0000000000b1","email":"ma94@example.org","role":"authenticated"}', true);
set local role authenticated;
create function pg_temp.scheitert(s text, muster text) returns void language plpgsql as $$ begin
  begin execute s; exception when others then if sqlerrm like muster then return; end if; raise; end;
  raise exception 'TEST: angenommen: %', s;
end $$;
create function pg_temp.bu(h text) returns bigint language sql as $$ select id from bankumsatz where import_hash = h $$;

-- Bank
select rechnung_festschreiben('00000000-0000-0000-0094-0000000000e1');
select bank_zuordnen(pg_temp.bu('t94-a'), '00000000-0000-0000-0094-0000000000e1');
select pg_temp.scheitert('update bankumsatz set status = ''ignoriert'' where import_hash = ''t94-a''', '%inzwischen einer Rechnung zugeordnet%');
select pg_temp.scheitert('update bankumsatz set status = ''offen'' where import_hash = ''t94-a''', '%inzwischen einer Rechnung zugeordnet%');
select pg_temp.scheitert('update bankumsatz set status = ''offen'', rechnung_id = null, zahlung_id = null where import_hash = ''t94-a''', '%inzwischen einer Rechnung zugeordnet%');
-- Zweites Gerät: Seine Zahlung ist schon eingefügt, weil es die erste beim Prüfen noch nicht sah
insert into zahlung (rechnung_id, betrag, art, bemerkung) values ('00000000-0000-0000-0094-0000000000e1', 119, 'ueberweisung', 'gleichzeitig');
select pg_temp.scheitert('update bankumsatz set status = ''zugeordnet'', rechnung_id = ''00000000-0000-0000-0094-0000000000e1'', zahlung_id = (select id from zahlung where bemerkung = ''gleichzeitig'') where import_hash = ''t94-b''', '%gerade schon bezahlt%');
insert into zahlung (rechnung_id, betrag, art, bemerkung) values ('00000000-0000-0000-0094-0000000000e1', -119, 'bar', 'zurück');
select bank_lieferant_bezahlt(pg_temp.bu('t94-c'), '00000000-0000-0000-0094-0000000000f2');
select pg_temp.scheitert('update bankumsatz set status = ''zugeordnet'', wareneingang_id = ''00000000-0000-0000-0094-0000000000f2'' where import_hash = ''t94-d''', '%bereits als bezahlt%');
select bank_zuordnung_aufheben(pg_temp.bu('t94-c'), 'falsch');
update bankumsatz set status = 'ignoriert', notiz = 'Miete' where import_hash = 't94-d';
update bankumsatz set status = 'offen' where import_hash = 't94-d';

-- Erledigtes bleibt erledigt
select pg_temp.scheitert('update termin_anfrage set status = ''abgelehnt'' where id = ''00000000-0000-0000-0094-0000000000a9''', '%schon bestätigt%');
select pg_temp.scheitert('update bestellung set status = ''storniert'' where id = ''00000000-0000-0000-0094-0000000000a8''', '%inzwischen geliefert%');
select pg_temp.scheitert('update posteingang set status = ''ignoriert'' where id = ''00000000-0000-0000-0094-0000000000a7''', '%inzwischen übernommen%');
-- Entwurf gelöscht: Der Beleg ist wieder da
delete from wareneingang where id = '00000000-0000-0000-0094-0000000000f1';

-- Eigene Uhr wechselt mit, die der Kollegen läuft weiter
select zeit_start('00000000-0000-0000-0094-0000000000c3');
select zeit_start('00000000-0000-0000-0094-0000000000c4');
do $$ begin
  if (select ende from auftrag_zeit where auftrag_id = '00000000-0000-0000-0094-0000000000c3') is null then raise exception 'TEST: eigene Uhr läuft doppelt'; end if;
  if (select count(*) from auftrag_zeit where auftrag_id in ('00000000-0000-0000-0094-0000000000c1', '00000000-0000-0000-0094-0000000000c2') and ende is null) <> 2 then raise exception 'TEST: Uhr des Kollegen angehalten'; end if;
end $$;

-- Uhr: gleich fertig, und ohne Netz vor einer Stunde fertig
update auftrag set status = 'storniert' where id = '00000000-0000-0000-0094-0000000000c1';
update auftrag set status = 'fertig', fertig_am = now() - interval '1 hour' where id = '00000000-0000-0000-0094-0000000000c2';
do $$ begin
  if not exists (select 1 from posteingang where id = '00000000-0000-0000-0094-0000000000a7' and status = 'neu' and wareneingang_id is null and notiz = 'Entwurf gelöscht') then raise exception 'TEST: Beleg verschwunden'; end if;
  if (select extract(epoch from ende - start) / 60 from auftrag_zeit where auftrag_id = '00000000-0000-0000-0094-0000000000c1') is distinct from 180 then raise exception 'TEST: Uhr läuft weiter'; end if;
  if (select extract(epoch from ende - start) / 60 from auftrag_zeit where auftrag_id = '00000000-0000-0000-0094-0000000000c2') is distinct from 60 then raise exception 'TEST: Uhr falsch angehalten'; end if;
  perform bank_zuordnung_aufheben(pg_temp.bu('t94-a'), 'Test');
  if (select status from bankumsatz where import_hash = 't94-a') <> 'offen' then raise exception 'TEST: Aufheben geht nicht'; end if;
end $$;
rollback;
