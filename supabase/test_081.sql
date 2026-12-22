-- 081: Abrechnung und Zahlungen; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000081a1', 'helfer081@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000081a1', 'helfer081@example.org', 'mitarbeiter') on conflict (user_id) do update set rolle = 'mitarbeiter';
insert into firma (id, name, strasse, plz, ort, steuernummer) values (1, 'Test', 'Weg 1', '83022', 'Rosenheim', '1') on conflict (id) do nothing;
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0081-000000000001', 'privat', 'Pruef081'), ('00000000-0000-0000-0081-000000000002', 'privat', 'Anders081');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000081a1","email":"helfer081@example.org","role":"authenticated"}';
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0081-000000000003', '00000000-0000-0000-0081-000000000001'), ('00000000-0000-0000-0081-000000000004', '00000000-0000-0000-0081-000000000001');
insert into auftragsposition (id, auftrag_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values ('00000000-0000-0000-0081-0000000000b1', '00000000-0000-0000-0081-000000000003', 1, 'Arbeit', 1, 100, 19);
create temp table t81 (id uuid, storno uuid);
create or replace function pg_temp.scheitert(s text, muster text) returns void language plpgsql as $$ begin
  begin execute s; exception when others then if sqlerrm like muster then return; end if; raise; end;
  raise exception 'TEST: angenommen: %', s;
end $$;
-- Uhr geht vor: Unterschrift wird auf jetzt gesetzt; danach stehen Kunde und Fahrzeug fest
update auftrag set unterschrift = 'data:image/png;base64,AAAA', unterschrift_name = 'P', unterschrieben_am = now() + interval '9 days' where id = '00000000-0000-0000-0081-000000000004';
do $$ begin if (select unterschrieben_am from auftrag where id = '00000000-0000-0000-0081-000000000004') > now() then raise exception 'TEST: Unterschrift in der Zukunft'; end if; end $$;
select pg_temp.scheitert('update auftrag set kunde_id = ''00000000-0000-0000-0081-000000000002'' where id = ''00000000-0000-0000-0081-000000000004''', 'Kunde und Fahrzeug%');
update auftrag set kunde_id = '00000000-0000-0000-0081-000000000002' where id = '00000000-0000-0000-0081-000000000003';
update auftrag set kunde_id = '00000000-0000-0000-0081-000000000001', status = 'fertig' where id = '00000000-0000-0000-0081-000000000003';
select pg_temp.scheitert('update auftrag set auftragsnr = ''X'' where id = ''00000000-0000-0000-0081-000000000003''', 'Die Auftragsnummer%');
select pg_temp.scheitert('update auftrag set status = ''abgerechnet'' where id = ''00000000-0000-0000-0081-000000000003''', 'Abgerechnet wird%');
select pg_temp.scheitert('insert into auftrag (kunde_id, status) values (''00000000-0000-0000-0081-000000000001'', ''abgerechnet'')', 'Abgerechnet wird%');
-- regulär abrechnen
insert into t81 (id) select rechnung_aus_auftrag('00000000-0000-0000-0081-000000000003');
select rechnung_festschreiben(id) from t81;
do $$ begin if (select status from auftrag where id = '00000000-0000-0000-0081-000000000003') <> 'abgerechnet' then raise exception 'TEST: Abrechnung gestört'; end if; end $$;
select pg_temp.scheitert('update auftrag set status = ''fertig'' where id = ''00000000-0000-0000-0081-000000000003''', '%zuerst die Rechnung stornieren%');
select pg_temp.scheitert('update auftrag set kunde_id = ''00000000-0000-0000-0081-000000000002'' where id = ''00000000-0000-0000-0081-000000000003''', 'Kunde und Fahrzeug%');
select pg_temp.scheitert('delete from auftragsposition where auftrag_id = ''00000000-0000-0000-0081-000000000003''', 'Der Auftrag ist abgerechnet%');
select pg_temp.scheitert('update auftragsposition set einzelpreis_netto = 1 where auftrag_id = ''00000000-0000-0000-0081-000000000003''', 'Der Auftrag ist abgerechnet%');
select pg_temp.scheitert('insert into auftragsposition (auftrag_id, pos, bezeichnung, einzelpreis_netto) values (''00000000-0000-0000-0081-000000000003'', 9, ''x'', 1)', 'Der Auftrag ist abgerechnet%');
select pg_temp.scheitert('update auftragsposition set altteil_netto = 7 where auftrag_id = ''00000000-0000-0000-0081-000000000003''', 'Der Auftrag ist abgerechnet%');
update auftragsposition set ek_netto = 5 where auftrag_id = '00000000-0000-0000-0081-000000000003';
update auftrag set interne_notiz = 'geht weiter' where id = '00000000-0000-0000-0081-000000000003';
-- Zahlungen (Rechnung: 119,00 €)
select pg_temp.scheitert('insert into zahlung (rechnung_id, betrag, art, datum) select id, 1, ''bar'', current_date + 5 from t81', '%in der Zukunft%');
select pg_temp.scheitert('insert into zahlung (rechnung_id, betrag, art, datum) select id, 1, ''bar'', current_date - 800 from t81', '%mehr als ein Jahr%');
select pg_temp.scheitert('insert into zahlung (rechnung_id, betrag, art) select id, 11900, ''bar'' from t81', '%viel höher%');
select pg_temp.scheitert('insert into zahlung (rechnung_id, betrag, art) select id, -5, ''bar'' from t81', '%zurückgezahlt%');
insert into zahlung (rechnung_id, betrag, art, datum) select id, 120, 'bar', current_date - 20 from t81;
insert into zahlung (rechnung_id, betrag, art) select id, -120, 'bar' from t81;
-- Altfall: ohne Rechnung als abgerechnet abgelegt, lässt sich wieder öffnen
reset role;
update auftrag set status = 'abgerechnet' where id = '00000000-0000-0000-0081-000000000004';
set local role authenticated;
update auftrag set status = 'fertig' where id = '00000000-0000-0000-0081-000000000004';
-- Storno öffnet den Auftrag wieder; die Auszahlung auf den Storno ist negativ
update t81 set storno = (rechnung_stornieren(id, 'Test')).id;
do $$ begin if (select status from auftrag where id = '00000000-0000-0000-0081-000000000003') <> 'fertig' then raise exception 'TEST: Storno öffnet Auftrag nicht'; end if; end $$;
insert into zahlung (rechnung_id, betrag, art) select storno, -119, 'bar' from t81;
update auftragsposition set einzelpreis_netto = 90 where auftrag_id = '00000000-0000-0000-0081-000000000003';
rollback;
