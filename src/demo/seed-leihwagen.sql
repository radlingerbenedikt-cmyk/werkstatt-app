-- Demo: drei Leihwagen, laufende Verträge, ein Unfallschaden (alle Angaben erfunden)
do $$
declare w1 uuid; w2 uuid; w3 uuid; a record; b record; v uuid; heute timestamptz := (current_date + time '08:00') at time zone 'Europe/Berlin';
begin
  if exists (select 1 from leihwagen) then return; end if;
  insert into leihwagen (kennzeichen, marke, modell, kraftstoff, km_stand, tank, naechste_hu, versicherung, vermietfahrzeug, tagessatz_brutto, km_frei_tag, mehrkm_brutto, kaution, selbstbeteiligung)
  values ('RO-LW 1', 'VW', 'Polo', 'Benzin', 48210, 8, current_date + 210, 'Musterversicherung', false, 0, null, 0, 0, 500) returning id into w1;
  insert into leihwagen (kennzeichen, marke, modell, kraftstoff, km_stand, tank, naechste_hu, versicherung, vermietfahrzeug, tagessatz_brutto, km_frei_tag, mehrkm_brutto, kaution, selbstbeteiligung, schaeden)
  values ('RO-LW 2', 'Skoda', 'Fabia', 'Benzin', 71890, 6, current_date + 18, 'Musterversicherung', true, 39, 150, 0.20, 200, 500, 'Kratzer Stoßstange hinten rechts') returning id into w2;
  insert into leihwagen (kennzeichen, marke, modell, kraftstoff, km_stand, tank, naechste_hu, versicherung, vermietfahrzeug, tagessatz_brutto, km_frei_tag, mehrkm_brutto, kaution, selbstbeteiligung)
  values ('RO-LW 3', 'Opel', 'Combo', 'Diesel', 102400, 8, current_date + 400, 'Musterversicherung', true, 55, 150, 0.25, 300, 750) returning id into w3;
  select x.id, x.kunde_id, k.anzeigename into a from auftrag x join kunde k on k.id = x.kunde_id join fahrzeug f on f.id = x.fahrzeug_id where f.kennzeichen = 'RO-MM 123' and x.status = 'in_arbeit' limit 1;
  if a.id is not null then
    insert into unfall (auftrag_id, art, unfall_am, unfall_ort, hergang, versicherung, schadennummer, gegner_name, gegner_kennzeichen, gutachter)
    values (a.id, 'haftpflicht', current_date - 4, 'Rosenheim, Musterstraße', 'Auffahrunfall an der Ampel, Schaden vorne links', 'Beispiel Versicherung AG', 'S-2024-0815', 'Erika Beispiel', 'RO-XX 99', 'SV-Büro Muster');
  end if;
  select x.id, x.kunde_id, k.anzeigename into b from auftrag x join kunde k on k.id = x.kunde_id where x.status = 'angenommen' and x.termin > now() and not k.ist_kooperationspartner order by x.termin limit 1;
  if b.id is not null then
    insert into leihvertrag (leihwagen_id, kunde_id, auftrag_id, art, von, bis, selbstbeteiligung) values (w1, b.kunde_id, b.id, 'leihe', heute + interval '1 day', heute + interval '2 days', 500);
  end if;
end $$;
-- Ein Austauschteil zum Ausprobieren der Altteilsteuer
insert into artikel (artikelnr, bezeichnung, kategorie, einheit, ek_netto, vk_netto, ust_satz, austauschteil)
values ('AT-LIMA', 'Austausch-Lichtmaschine 14V 140A', 'teil', 'Stk', 145, 220, 19, true) on conflict do nothing;

-- Frische Lieferung: ein Austauschteil (steht dadurch unter Rückgabe) und 5 Ölfilter zum Verteilen
do $$
declare w uuid;
begin
  update artikel set pfand_netto = 45 where artikelnr = 'AT-LIMA';
  insert into wareneingang (lieferant_id, lieferschein_nr, datum) select id, 'LS-104812', current_date from lieferant where name like 'Teile%' limit 1 returning id into w;
  insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto)
  select w, case artikelnr when 'OF-N47' then 1 else 2 end, id, case artikelnr when 'OF-N47' then 5 else 1 end, ek_netto from artikel where artikelnr in ('OF-N47', 'AT-LIMA');
  perform wareneingang_buchen(w);
end $$;

-- Datenschutz: Einwilligungen einiger Kunden und eine offene Anfrage
insert into einwilligung (kunde_id, zweck, quelle, erteilt_am) select id, 'werbung_email', 'Formular bei der Annahme', now() - interval '80 days' from kunde where email is not null and aktiv and erinnerung_ok and not ist_kooperationspartner order by kundennr limit 12;
insert into einwilligung (kunde_id, zweck, quelle, erteilt_am) select id, 'werbung_telefon', 'Formular bei der Annahme', now() - interval '80 days' from kunde where id in (select kunde_id from v_erinnerungen where telefon is not null and kunde not like '%Mustermann%' order by kunde, bezug limit 8);
insert into datenschutz_vorgang (art, kunde_id, betreff, notiz, eingang_am) select 'auskunft', id, anzeigename || ' möchte wissen, was gespeichert ist', 'Anfrage per E-Mail', now() - interval '20 days' from kunde where nachname = 'Mustermann' limit 1;

-- Impressum und Widerruf sind in der Demo eingeschaltet
update firma set widerruf_online = true, schlichtung = 'nein' where id = 1;
insert into widerruf (name, vertrag, email, eingang_am) values ('Erika Beispiel', 'Freigabe Klimaservice vom Vortag', 'erika@beispiel.example', now() - interval '3 hours');
insert into einwilligung (kunde_id, zweck, quelle) select kunde_id, 'werbung_email', 'Formular bei der Abholung' from (select kunde_id from v_bewertung_offen where email is not null order by rechnungsnr limit 2) x on conflict do nothing;
