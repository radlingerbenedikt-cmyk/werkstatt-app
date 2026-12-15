-- Demo-Beispiele für Paket 1 (nur wenn Beispieldaten geladen sind und noch keine Pakete existieren)
do $$
declare p uuid; w uuid; l uuid;
begin
  if not exists (select 1 from artikel where artikelnr = 'OEL-5W30') or exists (select 1 from paket) then return; end if;

  insert into paket (name, beschreibung, festpreis_netto, sort) values ('Ölwechsel-Paket', 'bis 5 l Markenöl 5W-30, Ölfilter, Altölentsorgung', 79.00, 1) returning id into p;
  insert into paket_position (paket_id, pos, artikel_id, bezeichnung, menge, einheit)
  select p, 1, id, bezeichnung, 5, einheit from artikel where artikelnr = 'OEL-5W30';
  insert into paket_position (paket_id, pos, bezeichnung, menge, einheit) values (p, 2, 'Ölfilter (fahrzeugspezifisch)', 1, 'Stk'), (p, 3, 'Ölwechsel durchführen', 0.5, 'Std');
  insert into paket_position (paket_id, pos, artikel_id, bezeichnung, menge, einheit)
  select p, 4, id, bezeichnung, 1, einheit from artikel where artikelnr = 'GEB-ALTOEL';

  insert into paket (name, beschreibung, festpreis_netto, sort) values ('Räderwechsel + Einlagerung', 'Räder umstecken, Luftdruck prüfen, eine Saison einlagern', 49.00, 2) returning id into p;
  insert into paket_position (paket_id, pos, artikel_id, bezeichnung, menge, einheit)
  select p, 1, id, bezeichnung, 1, einheit from artikel where artikelnr = 'AW-RAEDER';
  insert into paket_position (paket_id, pos, bezeichnung, menge, einheit) values (p, 2, 'Einlagerung 1 Saison', 1, 'Satz');

  insert into paket (name, beschreibung, festpreis_netto, sort) values ('Klimaservice', 'Absaugen, Dichtheitsprüfung, Befüllen inkl. Kältemittel und Kontrastmittel', 99.00, 3) returning id into p;
  insert into paket_position (paket_id, pos, bezeichnung, menge, einheit) values (p, 1, 'Klimaanlage warten', 1, 'Std'), (p, 2, 'Kältemittel R1234yf', 1, 'Füllung');

  insert into paket (name, beschreibung, festpreis_netto, sort) values ('Bremsen vorne BMW 3er', null, null, 4) returning id into p;
  insert into paket_position (paket_id, pos, artikel_id, bezeichnung, menge, einheit)
  select p, 1, id, bezeichnung, 1, einheit from artikel where artikelnr = 'BB-VA-E90';
  insert into paket_position (paket_id, pos, bezeichnung, menge, einheit) values (p, 2, 'Bremsbeläge VA erneuern', 1.2, 'Std');

  -- Skonto beim Teilehändler + offene Lieferantenrechnung
  update lieferant set skonto_prozent = 2, skonto_tage = 10, zahlungsziel_tage = 30 where name like 'Teile%' returning id into l;
  insert into wareneingang (lieferant_id, lieferschein_nr, rechnung_lieferant_nr, datum, beleg_netto, beleg_ust, beleg_brutto)
  values (l, 'LS-104790', 'TH-2026-11884', current_date - 7, 384.00, 72.96, 456.96) returning id into w;
  insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto)
  select w, 1, id, 60, 6.40 from artikel where artikelnr = 'OEL-5W30';
  perform wareneingang_buchen(w);
end $$;
