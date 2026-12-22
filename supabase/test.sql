-- =====================================================================
--  Testlauf: kompletter Ablauf + Manipulationsversuche
--  Ausführen auf einer frischen Datenbank NACH schema.sql
-- =====================================================================
\set ON_ERROR_STOP 1
\pset footer off

-- Hilfsfunktion: erwartet, dass ein Befehl mit Fehler abbricht
create or replace function muss_scheitern(p_sql text, p_beschreibung text) returns text
language plpgsql as $$
begin
  execute p_sql;
  raise exception 'TEST FEHLGESCHLAGEN – lief durch: %', p_beschreibung;
exception
  when raise_exception then
    if sqlerrm like 'TEST FEHLGESCHLAGEN%' then raise; end if;
    return '✔ blockiert: ' || p_beschreibung || '  →  ' || sqlerrm;
  when others then
    return '✔ blockiert: ' || p_beschreibung || '  →  ' || sqlerrm;
end $$;

-- ---------- Stammdaten ----------
insert into firma (name, inhaber, strasse, plz, ort, steuernummer, ust_id, iban, stundensatz_netto)
values ('Kfz-Service Muster GmbH', 'Max Muster', 'Musterweg 1', '12345', 'Musterstadt',
        '156/123/45678', 'DE123456789', 'DE00 0000 0000 0000 0000 00', 85);

insert into lieferant (name) values ('Teilehändler Test');

insert into kunde (typ, vorname, nachname, strasse, plz, ort)
values ('privat', 'Max', 'Mustermann', 'Hauptstr. 1', '83209', 'Prien');
insert into kunde (typ, firmenname, ist_kooperationspartner, strasse, plz, ort, ust_id)
values ('gewerbe', 'Partner Fahrzeugtechnik', true, 'Musterweg 1', '12345', 'Musterstadt', 'DE987654321');

insert into fahrzeug (kunde_id, kennzeichen, fin, hsn, tsn, marke, modell, km_stand)
select id, 'RO-MM 123', 'WBA1234567890ABCD', '0005', 'BLH', 'BMW', '320d', 145000
  from kunde where nachname = 'Mustermann';

insert into artikel (artikelnr, bezeichnung, kategorie, einheit, ek_netto, oel_spezifikation) values
  ('OEL-5W30', 'Motoröl 5W-30 LL-04', 'oel', 'L', 6.50, '5W-30 LL-04');
insert into artikel (artikelnr, bezeichnung, kategorie, einheit, ek_netto) values
  ('OF-BMW-N47', 'Ölfilter N47', 'teil', 'Stk', 8.20),
  ('REI-2254517', 'Reifen 225/45 R17 Sommer', 'reifen', 'Stk', 72.00),
  ('AW-STD', 'Arbeitszeit', 'arbeit', 'Std', 0);

select '--- Wareneingang buchen ---' as schritt;
insert into wareneingang (lieferant_id, lieferschein_nr)
select id, 'LS-4711' from lieferant limit 1;
insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto)
select w.id, x.pos, a.id, x.menge, x.ek
  from wareneingang w,
       (values (1, 'OEL-5W30', 60.0, 6.40), (2, 'OF-BMW-N47', 10.0, 8.20), (3, 'REI-2254517', 8.0, 71.50)) x(pos, nr, menge, ek)
  join artikel a on a.artikelnr = x.nr;
select (wareneingang_buchen(id)).nummer from wareneingang;
select artikelnr, bestand, lagerwert_ek from v_lagerbestand order by artikelnr;

select '--- Preise: Endkunde vs. Kooperationspartner ---' as schritt;
select a.artikelnr,
       vk_preis(a.id, (select id from kunde where nachname = 'Mustermann'))     as vk_endkunde,
       vk_preis(a.id, (select id from kunde where ist_kooperationspartner))     as vk_partner
  from artikel a where a.bestandsgefuehrt order by 1;

select '--- Auftrag Ölwechsel → Rechnung ---' as schritt;
insert into auftrag (kunde_id, fahrzeug_id, km_stand, kundenwunsch)
select k.id, f.id, 145230, 'Ölwechsel' from kunde k join fahrzeug f on f.kunde_id = k.id;
insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto)
select au.id, x.pos, a.id, a.bezeichnung, x.menge, a.einheit, coalesce(x.preis, vk_preis(a.id, au.kunde_id))
  from auftrag au,
       (values (1, 'OEL-5W30', 5.5, null::numeric), (2, 'OF-BMW-N47', 1.0, null), (3, 'AW-STD', 0.5, 85.0)) x(pos, nr, menge, preis)
  join artikel a on a.artikelnr = x.nr;
update auftrag set status = 'fertig', fertig_am = now();

select rechnung_aus_auftrag(id) as entwurf_id from auftrag \gset
select rechnungsnr, typ, status, summe_netto, summe_ust, summe_brutto, left(hash, 16) as hash
  from rechnung_festschreiben(:'entwurf_id');

select '--- Monats-Sammelrechnung an Partner (Öl + Reifen) ---' as schritt;
insert into rechnung (kunde_id, leistungsdatum, leistungszeitraum_bis)
select id, date_trunc('month', current_date)::date, current_date from kunde where ist_kooperationspartner
returning id as partner_re \gset
insert into rechnungsposition (rechnung_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz, ek_netto)
select :'partner_re', x.pos, a.id, a.bezeichnung, x.menge, a.einheit,
       vk_preis(a.id, (select id from kunde where ist_kooperationspartner)), 19, a.ek_netto
  from (values (1, 'OEL-5W30', 20.0), (2, 'REI-2254517', 4.0)) x(pos, nr, menge)
  join artikel a on a.artikelnr = x.nr;
select rechnungsnr, summe_netto, summe_brutto from rechnung_festschreiben(:'partner_re');

select '--- Zahlung + offene Posten ---' as schritt;
insert into zahlung (rechnung_id, betrag, art) values (:'entwurf_id', 50.00, 'karte');
select rechnungsnr, kunde, summe_brutto, bezahlt, offen from v_offene_posten order by 1;

select '=== MANIPULATIONSVERSUCHE (müssen alle scheitern) ===' as schritt;
select muss_scheitern(format('update rechnung set summe_brutto = 1 where id = %L', :'entwurf_id'),
                      'Betrag einer festgeschriebenen Rechnung ändern');
select muss_scheitern(format('delete from rechnung where id = %L', :'entwurf_id'),
                      'Festgeschriebene Rechnung löschen');
select muss_scheitern(format('update rechnungsposition set menge = 1 where rechnung_id = %L', :'entwurf_id'),
                      'Position einer festgeschriebenen Rechnung ändern');
select muss_scheitern(format('insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values (%L, 99, %L, 1, 1, 19)', :'entwurf_id', 'Nachtrag'),
                      'Position nachträglich hinzufügen');
select muss_scheitern('truncate rechnung cascade', 'Rechnungstabelle leeren');
select muss_scheitern('delete from lagerbewegung', 'Lagerbewegungen löschen');
select muss_scheitern('update zahlung set betrag = 999', 'Zahlung ändern');
select muss_scheitern('delete from audit_log', 'Audit-Log löschen');
insert into rechnung (kunde_id, leistungsdatum) select id, current_date from kunde limit 1 returning id as hack_id \gset
select muss_scheitern(format('update rechnung set status = %L, rechnungsnr = %L where id = %L', 'festgeschrieben', 'RE-FAKE', :'hack_id'),
                      'Festschreiben am System vorbei');
delete from rechnung where id = :'hack_id';
select muss_scheitern(format('insert into rechnung (kunde_id, status, rechnungsnr) select id, %L, %L from kunde limit 1', 'festgeschrieben', 'RE-FAKE'),
                      'Fertige Rechnung mit eigener Nummer einschleusen');
select muss_scheitern(format('select rechnung_festschreiben(%L)', :'entwurf_id'), 'Doppelt festschreiben');
select muss_scheitern('update wareneingang set datum = current_date - 30', 'Gebuchten Wareneingang ändern');

select '--- PDF einmalig ablegen erlaubt, zweites Mal nicht ---' as schritt;
update rechnung set pdf_pfad = 'rechnungen/2026/x.pdf', pdf_sha256 = 'abc' where id = :'entwurf_id';
select muss_scheitern(format('update rechnung set pdf_sha256 = %L where id = %L', 'def', :'entwurf_id'),
                      'PDF austauschen');

select '--- Storno ---' as schritt;
select rechnungsnr, typ, summe_netto, summe_brutto, kopftext
  from rechnung_stornieren(:'entwurf_id', 'Falscher Ölpreis');
select muss_scheitern(format('select rechnung_stornieren(%L, %L)', :'entwurf_id', 'nochmal'), 'Doppelt stornieren');
select auftragsnr, status from auftrag;

select '--- Neue Rechnung nach Storno ---' as schritt;
update auftragsposition set einzelpreis_netto = 8.90 where pos = 1;
select rechnung_aus_auftrag(id) as neu_id from auftrag \gset
select rechnungsnr from rechnung_festschreiben(:'neu_id');

select '--- Entwurf darf gelöscht werden (keine Nummer verbraucht) ---' as schritt;
insert into rechnung (kunde_id, leistungsdatum) select id, current_date from kunde limit 1 returning id as tmp_id \gset
delete from rechnung where id = :'tmp_id';

select '--- Rollback verbraucht keine Nummer ---' as schritt;
begin;
insert into rechnung (kunde_id, leistungsdatum) select id, current_date from kunde limit 1 returning id as rb_id \gset
insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values (:'rb_id', 1, 'Test', 1, 10, 19);
select rechnungsnr as nummer_in_abgebrochener_transaktion from rechnung_festschreiben(:'rb_id');
rollback;

select '--- Alle Rechnungsnummern (müssen lückenlos sein) ---' as schritt;
select kette_nr, rechnungsnr, typ, summe_brutto, left(hash_vorher, 10) as vorher, left(hash, 10) as hash
  from rechnung where status = 'festgeschrieben' order by kette_nr;

select '--- Hash-Kette prüfen (leer = OK) ---' as schritt;
select * from pruefe_hashkette();
do $$
declare n int; lueckenlos boolean;
begin
  if exists (select 1 from pruefe_hashkette()) then
    raise exception 'TEST FEHLGESCHLAGEN – Hash-Kette meldet Probleme ohne Manipulation';
  end if;
  select count(*), bool_and(kette_nr = rn) into n, lueckenlos
    from (select kette_nr, row_number() over (order by kette_nr) as rn
            from rechnung where status = 'festgeschrieben') x;
  -- Ölwechsel, Partner-Sammelrechnung, Storno, Neuausstellung; die zurückgerollte zählt nicht
  if n <> 4 then raise exception 'TEST FEHLGESCHLAGEN – % festgeschriebene Rechnungen statt 4', n; end if;
  if not lueckenlos then raise exception 'TEST FEHLGESCHLAGEN – Kettennummern nicht lückenlos ab 1'; end if;
  if (select count(distinct rechnungsnr) from rechnung where status = 'festgeschrieben') <> 4 then
    raise exception 'TEST FEHLGESCHLAGEN – Rechnungsnummer doppelt vergeben';
  end if;
end $$;

select '--- Admin manipuliert an den Triggern vorbei ---' as schritt;
alter table rechnung disable trigger user;
update rechnung set summe_brutto = 1.00 where kette_nr = 2;
alter table rechnung enable trigger user;
select * from pruefe_hashkette();
do $$ begin
  if not exists (select 1 from pruefe_hashkette() where kette_nr = 2 and problem like 'Inhalt verändert%') then
    raise exception 'TEST FEHLGESCHLAGEN – Manipulation an Rechnung 2 wurde nicht erkannt';
  end if;
end $$;

select '--- Dashboard ---' as schritt;
select * from v_umsatz_monat;
select monat, partner, kategorie, umsatz_netto, wareneinsatz, verdienst from v_kooperation_monat order by kategorie;
select artikelnr, bestand, nachbestellen from v_lagerbestand order by 1;
select count(*) as audit_eintraege from audit_log;
