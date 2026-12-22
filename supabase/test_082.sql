-- 082: echte Zeiten und Namen; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000082a1', 'helfer082@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000082a1', 'helfer082@example.org', 'mitarbeiter') on conflict (user_id) do update set rolle = 'mitarbeiter';
insert into firma (id, name, strasse, plz, ort, steuernummer) values (1, 'Test', 'Weg 1', '83022', 'Rosenheim', '1') on conflict (id) do nothing;
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0082-000000000001', 'privat', 'Pruef082');
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0082-000000000003', '00000000-0000-0000-0082-000000000001');
insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values ('00000000-0000-0000-0082-000000000003', 1, 'Arbeit', 1, 100, 19);
insert into lieferant (id, name) values ('00000000-0000-0000-0082-000000000005', 'Pruef082');
insert into artikel (id, artikelnr, bezeichnung, vk_netto, ek_netto, bestandsgefuehrt) values ('00000000-0000-0000-0082-000000000006', 'PRUEF082', 'Teil', 10, 5, true);
insert into push_abo (id, endpoint, p256dh, auth, benutzer) values ('00000000-0000-0000-0082-000000000008', 'https://fcm.googleapis.com/pruef082', 'x', 'y', 'chef082@example.org');
insert into termin_anfrage (id, start, dauer_min, leistung, name, telefon) values ('00000000-0000-0000-0082-000000000009', now() + interval '3 days', 30, 'X', 'Kunde', '0170');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000082a1","email":"helfer082@example.org","role":"authenticated"}';
create or replace function pg_temp.scheitert(s text, muster text) returns void language plpgsql as $$ begin
  begin execute s; exception when others then if sqlerrm like muster then return; end if; raise; end;
  raise exception 'TEST: angenommen: %', s;
end $$;
create or replace function pg_temp.wahr(b boolean, was text) returns void language plpgsql as $$ begin if b is not true then raise exception 'TEST: %', was; end if; end $$;
-- Wareneingang
select pg_temp.scheitert('insert into wareneingang (lieferant_id, status) values (''00000000-0000-0000-0082-000000000005'', ''gebucht'')', '%beginnt als Entwurf%');
insert into wareneingang (id, lieferant_id) values ('00000000-0000-0000-0082-000000000007', '00000000-0000-0000-0082-000000000005');
insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto) values ('00000000-0000-0000-0082-000000000007', 1, '00000000-0000-0000-0082-000000000006', 3, 5), ('00000000-0000-0000-0082-000000000007', 2, '00000000-0000-0000-0082-000000000006', 1, 5);
select pg_temp.scheitert('update wareneingang set status = ''gebucht'' where id = ''00000000-0000-0000-0082-000000000007''', '%Bestand passt nicht%');
select pg_temp.scheitert('update wareneingang set gebucht_von = ''chef'' where id = ''00000000-0000-0000-0082-000000000007''', 'Zeit und Name%');
select wareneingang_buchen('00000000-0000-0000-0082-000000000007');
select pg_temp.wahr((select gebucht_von = 'helfer082@example.org' and gebucht_am = now() from wareneingang where id = '00000000-0000-0000-0082-000000000007'), 'Wareneingang');
-- Lager
select pg_temp.scheitert('insert into lagerbewegung (artikel_id, menge, art) values (''00000000-0000-0000-0082-000000000006'', -1, ''verkauf'')', 'Verkäufe%');
select pg_temp.scheitert('insert into lagerbewegung (artikel_id, menge, art) values (''00000000-0000-0000-0082-000000000006'', 1, ''wareneingang'')', 'Zugänge%');
select pg_temp.scheitert('insert into lagerbewegung (artikel_id, menge, art, wareneingang_id) values (''00000000-0000-0000-0082-000000000006'', 1, ''wareneingang'', ''00000000-0000-0000-0082-000000000007'')', 'Zugänge%');
insert into lagerbewegung (artikel_id, menge, art) values ('00000000-0000-0000-0082-000000000006', 1, 'korrektur');
-- Inventur
select pg_temp.scheitert('insert into inventur (bezeichnung, status) values (''P'', ''gebucht'')', 'Eine Inventur wird erst%');
insert into inventur (id, bezeichnung) values ('00000000-0000-0000-0082-00000000000a', 'Pruef082');
insert into inventur_position (inventur_id, artikel_id, soll, ist) values ('00000000-0000-0000-0082-00000000000a', '00000000-0000-0000-0082-000000000006', 5, 4);
select pg_temp.scheitert('update inventur set status = ''gebucht'' where id = ''00000000-0000-0000-0082-00000000000a''', '%Bestand passt nicht%');
select inventur_buchen('00000000-0000-0000-0082-00000000000a');
-- Bank: erfunden scheitert, regulär geht
select rechnung_festschreiben(rechnung_aus_auftrag('00000000-0000-0000-0082-000000000003'));
insert into bankumsatz (buchungsdatum, betrag, import_hash, verwendungszweck) values (current_date, 119, 'pruef082', 'x'), (current_date, -20, 'pruef082b', 'x');
select pg_temp.scheitert('update bankumsatz set status = ''zugeordnet'' where import_hash = ''pruef082''', 'Zugeordnet ist%');
select pg_temp.scheitert('update bankumsatz set status = ''zugeordnet'' where import_hash = ''pruef082b''', 'Zugeordnet ist%');
select bank_zuordnen((select id from bankumsatz where import_hash = 'pruef082'), (select id from rechnung where auftrag_id = '00000000-0000-0000-0082-000000000003'));
select bank_lieferant_bezahlt((select id from bankumsatz where import_hash = 'pruef082b'), '00000000-0000-0000-0082-000000000007');
select bank_zuordnung_aufheben((select id from bankumsatz where import_hash = 'pruef082'), 'Test');
-- Zeiten
insert into dokument (id, auftrag_id, titel, text, unterschrift, unterschrift_name, unterschrieben_am, erstellt_am) values ('00000000-0000-0000-0082-00000000000b', '00000000-0000-0000-0082-000000000003', 'A', 'T', 'data:image/png;base64,AAAA', 'M', now() + interval '90 days', '2020-01-01');
select pg_temp.wahr((select widerrufen_am is null from dokument where id = '00000000-0000-0000-0082-00000000000b'), 'Dokument gilt sofort als widerrufen');
insert into einwilligung (kunde_id, zweck, quelle, erteilt_am) select '00000000-0000-0000-0082-000000000001', 'werbung_email', 'mündlich', now() + interval '5 days';
select pg_temp.wahr((select erteilt_am = now() and widerrufen_am is null from einwilligung where kunde_id = '00000000-0000-0000-0082-000000000001'), 'Einwilligung');
insert into leihwagen (id, kennzeichen, km_stand) values ('00000000-0000-0000-0082-00000000000c', 'RO-P 82', 100);
insert into leihvertrag (id, leihwagen_id, kunde_id, von, bis, fahrer_name, fuehrerschein_geprueft_am) values ('00000000-0000-0000-0082-00000000000d', '00000000-0000-0000-0082-00000000000c', '00000000-0000-0000-0082-000000000001', now(), now() + interval '2 days', 'M', now());
select pg_temp.wahr((select ausgabe_am is null and rueckgabe_am is null from leihvertrag where id = '00000000-0000-0000-0082-00000000000d'), 'Reservierung gilt als ausgegeben');
update leihvertrag set status = 'ausgegeben', ausgabe_km = 100, unterschrift = 'data:image/png;base64,AAAA', unterschrift_name = 'M', ausgabe_am = now() + interval '9 days' where id = '00000000-0000-0000-0082-00000000000d';
select pg_temp.wahr((select ausgabe_am = now() and rueckgabe_am is null from leihvertrag where id = '00000000-0000-0000-0082-00000000000d'), 'Ausgabe in der Zukunft');
update dokument set widerrufen_am = now() + interval '9 days' where id = '00000000-0000-0000-0082-00000000000b';
select pg_temp.wahr((select unterschrieben_am = now() and widerrufen_am = now() and erstellt_am = now() from dokument where id = '00000000-0000-0000-0082-00000000000b'), 'Dokument');
insert into rechnung_versand (art, empfaenger, betreff, text, status, gesendet_am) values ('test', 'pruef082@example.org', 'x', 'x', 'gesendet', '2020-01-01');
select pg_temp.wahr((select gesendet_am = now() from rechnung_versand where empfaenger = 'pruef082@example.org'), 'Versand');
insert into nachricht (kanal, kunde_id, von, text, erstellt_am) values ('kunde', '00000000-0000-0000-0082-000000000001', 'werkstatt', 'Hallo', '2020-01-01');
select pg_temp.wahr((select erstellt_am = now() from nachricht where kunde_id = '00000000-0000-0000-0082-000000000001'), 'Chat');
insert into freigabe (auftrag_id, text, betrag_netto, gueltig_bis) values ('00000000-0000-0000-0082-000000000003', 'x', 1, '2199-01-01');
select pg_temp.wahr((select gueltig_bis = now() + interval '60 days' from freigabe where auftrag_id = '00000000-0000-0000-0082-000000000003'), 'Freigabe-Ablauf');
-- Terminanfrage, Kunde, Push
select pg_temp.scheitert('update termin_anfrage set name = ''Z'' where id = ''00000000-0000-0000-0082-000000000009''', 'Die Angaben des Kunden%');
update termin_anfrage set status = 'abgelehnt', bearbeitet_von = 'chef', bearbeitet_am = '2020-01-01' where id = '00000000-0000-0000-0082-000000000009';
select pg_temp.wahr((select bearbeitet_von = 'helfer082@example.org' and bearbeitet_am = now() from termin_anfrage where id = '00000000-0000-0000-0082-000000000009'), 'Terminanfrage');
select pg_temp.scheitert('update kunde set anonymisiert_am = now() where id = ''00000000-0000-0000-0082-000000000001''', 'Anonymisiert wird%');
select pg_temp.scheitert('update kunde set kundennr = ''X'' where id = ''00000000-0000-0000-0082-000000000001''', 'Die Kundennummer%');
update kunde set nachname = 'Neu082' where id = '00000000-0000-0000-0082-000000000001';
select pg_temp.scheitert('update push_abo set endpoint = ''https://fcm.googleapis.com/anders'' where id = ''00000000-0000-0000-0082-000000000008''', 'Die Adresse eines Geräts%');
update push_abo set aktiv = false where id = '00000000-0000-0000-0082-000000000008';
select pg_temp.wahr((select benutzer = 'chef082@example.org' from push_abo where id = '00000000-0000-0000-0082-000000000008'), 'Abmelden ändert Benutzer');
update push_abo set aktiv = true where id = '00000000-0000-0000-0082-000000000008';
select pg_temp.wahr((select benutzer = 'helfer082@example.org' from push_abo where id = '00000000-0000-0000-0082-000000000008'), 'Push-Übernahme unsichtbar');
rollback;
