-- Die Demo zeigt eine überfällige Rechnung mit heutigem Datum. Das lehnt 091 sonst ab.
alter table rechnung disable trigger ad_fristen;
-- Beispieldaten für die Demo (alle Namen, Nummern und Kontodaten erfunden)

-- Firma, Lieferanten und Artikel legt der Historien-Generator an (src/demo/historie.js).
-- Hier nur die Beispielfälle von heute.

do $$
declare
  w uuid; k1 uuid; k2 uuid; k3 uuid; p uuid; f1 uuid; f2 uuid; f3 uuid; a uuid; r uuid;
begin
  -- Wareneingänge buchen
  insert into wareneingang (lieferant_id, lieferschein_nr, datum)
  select id, 'LS-104711', current_date - 6 from lieferant where name like 'Teile%' returning id into w;
  insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto)
  select w, row_number() over (order by artikelnr), id,
         case artikelnr when 'OEL-5W30' then 60 when 'OEL-0W20' then 30 when 'BS-VA-SPR' then 1 when 'BB-VA-E90' then 2 else 6 end,
         ek_netto
    from artikel where bestandsgefuehrt and kategorie <> 'reifen';
  perform wareneingang_buchen(w);

  insert into wareneingang (lieferant_id, lieferschein_nr, datum)
  select id, 'RG-55821', current_date - 3 from lieferant where name like 'Reifen%' returning id into w;
  insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto)
  select w, row_number() over (order by artikelnr), id, 8, ek_netto from artikel where kategorie = 'reifen';
  perform wareneingang_buchen(w);

  -- Kunden & Fahrzeuge
  insert into kunde (vorname, nachname, strasse, plz, ort, mobil, email)
  values ('Max', 'Mustermann', 'Seestraße 5', '83209', 'Prien am Chiemsee', '0170 0000001', 'max@beispiel.de') returning id into k1;
  insert into kunde (anrede, vorname, nachname, strasse, plz, ort, telefon)
  values ('Frau', 'Anna', 'Beispiel', 'Bahnhofstraße 12', '83093', 'Bad Endorf', '08053 000002') returning id into k2;
  insert into kunde (typ, firmenname, vorname, nachname, strasse, plz, ort, telefon, email, ust_id)
  values ('gewerbe', 'Bäckerei Musterhof', 'Josef', 'Musterhof', 'Dorfplatz 3', '83104', 'Tuntenhausen', '08065 000003', 'buchhaltung@musterhof-beispiel.de', 'DE111111111') returning id into k3;
  insert into kunde (typ, firmenname, vorname, nachname, strasse, plz, ort, email, ust_id, ist_kooperationspartner)
  values ('gewerbe', 'Partner Fahrzeugtechnik', 'Paul', 'Partner', 'Musterweg 1', '12345', 'Musterstadt', 'info@partner-beispiel.de', 'DE222222222', true) returning id into p;

  insert into fahrzeug (kunde_id, kennzeichen, marke, modell, fin, hsn, tsn, motorcode, erstzulassung, naechste_hu, km_stand, km_datum)
  values (k1, 'RO-MM 123', 'BMW', '320d Touring', 'WBAUX51000A000001', '0005', 'BLH', 'N47D20', '2011-04-12', current_date + 12, 145230, current_date)
  returning id into f1;
  insert into fahrzeug (kunde_id, kennzeichen, marke, modell, fin, motorcode, erstzulassung, naechste_hu, km_stand, km_datum)
  values (k2, 'RO-AB 456', 'VW', 'Golf VII 1.4 TSI', 'WVWZZZAUZFW000002', 'CZCA', '2015-09-01', current_date + 200, 98000, current_date - 6)
  returning id into f2;
  insert into fahrzeug (kunde_id, kennzeichen, marke, modell, fin, erstzulassung, naechste_hu, km_stand, km_datum)
  values (k3, 'RO-BM 789', 'Mercedes-Benz', 'Sprinter 316 CDI', 'WDB9066331S000003', '2017-02-20', current_date + 25, 210400, current_date - 2)
  returning id into f3;

  -- 1) Erledigt + bezahlt: Ölwechsel & Räderwechsel Golf
  insert into auftrag (kunde_id, fahrzeug_id, km_stand, kundenwunsch, status, fertig_am, annahme_am)
  values (k2, f2, 98000, 'Ölwechsel, Winterräder montieren', 'fertig', now() - interval '5 days', now() - interval '6 days') returning id into a;
  insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz)
  select a, x.pos, ar.id, ar.bezeichnung, x.menge, ar.einheit, vk_preis(ar.id, k2), ar.ek_netto, 19
    from (values (1, 'OEL-0W20', 4.0), (2, 'OF-EA888', 1.0), (3, 'GEB-ALTOEL', 1.0), (4, 'AW-RAEDER', 1.0)) x(pos, nr, menge)
    join artikel ar on ar.artikelnr = x.nr;
  insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz)
  values (a, 5, 'Arbeitszeit Ölwechsel', 0.5, 'Std', 85, 19);
  r := rechnung_aus_auftrag(a);
  update rechnung set fusstext = 'Vielen Dank für Ihren Auftrag!' where id = r;
  perform rechnung_festschreiben(r);
  insert into zahlung (rechnung_id, betrag, art) select r, summe_brutto, 'karte' from rechnung where id = r;

  -- 2) Erledigt, Rechnung offen (Gewerbekunde): Bremsen Sprinter
  insert into auftrag (kunde_id, fahrzeug_id, km_stand, kundenwunsch, status, fertig_am, annahme_am)
  values (k3, f3, 210400, 'Bremsen vorne quietschen', 'fertig', now() - interval '2 days', now() - interval '3 days') returning id into a;
  insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz)
  select a, 1, ar.id, ar.bezeichnung, 1, ar.einheit, vk_preis(ar.id, k3), ar.ek_netto, 19 from artikel ar where artikelnr = 'BS-VA-SPR';
  insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz)
  values (a, 2, 'Bremsbeläge VA Sprinter', 1, 'Satz', 64.90, 44.00, 19),
         (a, 3, 'Bremsscheiben und -beläge VA erneuern, Bremsflüssigkeit geprüft', 1.8, 'Std', 85, null, 19);
  r := rechnung_aus_auftrag(a);
  update rechnung set zahlungsziel = current_date - 9 where id = r;   -- Demo: schon überfällig (Mahnwesen)
  perform rechnung_festschreiben(r);

  -- 3) In Arbeit: BMW Inspektion
  insert into auftrag (kunde_id, fahrzeug_id, km_stand, kundenwunsch, status, termin)
  values (k1, f1, 145230, 'Ölwechsel + Bremsbeläge vorne, HU-Vorbereitung', 'in_arbeit', now()) returning id into a;
  insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz)
  select a, x.pos, ar.id, ar.bezeichnung, x.menge, ar.einheit, vk_preis(ar.id, k1), ar.ek_netto, 19
    from (values (1, 'OEL-5W30', 5.5), (2, 'OF-N47', 1.0), (3, 'BB-VA-E90', 1.0), (4, 'GEB-ALTOEL', 1.0)) x(pos, nr, menge)
    join artikel ar on ar.artikelnr = x.nr;
  insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz)
  values (a, 5, 'Arbeitszeit', 1.2, 'Std', 85, 19);

  -- 4) Angenommen: Reifen
  insert into auftrag (kunde_id, fahrzeug_id, km_stand, kundenwunsch, termin)
  values (k3, f3, 210400, 'Winterreifen montieren, Luftdruck prüfen', now() + interval '1 day');

  -- 5) Kooperation: laufender Sammelauftrag für den Partnerbetrieb im aktuellen Monat
  insert into auftrag (kunde_id, kundenwunsch, status)
  values (p, 'Lieferungen ' || to_char(current_date, 'MM/YYYY'), 'in_arbeit') returning id into a;
  insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz)
  select a, x.pos, ar.id, ar.bezeichnung, x.menge, ar.einheit, vk_preis(ar.id, p), ar.ek_netto, 19
    from (values (1, 'OEL-5W30', 15.0), (2, 'REI-2254517S', 4.0), (3, 'OF-N47', 2.0)) x(pos, nr, menge)
    join artikel ar on ar.artikelnr = x.nr;
  insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz)
  values (a, 4, 'Mitarbeit Motorinstandsetzung (Auftrag PS)', 3, 'Std', 85, 19);

  -- Reifenhotel
  insert into reifeneinlagerung (kunde_id, fahrzeug_id, lagerplatz, saison, hersteller, profil, dimension, li_si, dot,
                                 profil_vl, profil_vr, profil_hl, profil_hr, mit_felge, felgen_info, rdks, eingelagert_am, preis_saison_netto)
  values (k1, f1, 'R1-01', 'sommer', 'Continental', 'PremiumContact 6', '225/45 R17', '94W', '2422', 5.5, 5.4, 3.6, 2.8, true, 'Alu 8x17 ET34', true, current_date - 40, 25),
         (k2, f2, 'R1-02', 'sommer', 'Michelin', 'Primacy 4', '205/55 R16', '91V', '1923', 4.2, 4.0, 4.8, 4.9, false, null, false, current_date - 6, 20),
         (k3, f3, 'R2-01', 'sommer', 'Hankook', 'Vantra LT', '235/65 R16C', '115R', '0821', 3.5, 3.4, 2.9, 3.0, true, 'Stahl 6.5x16', false, current_date - 30, 30);
end $$;
alter table rechnung enable trigger ad_fristen;
