-- Demo-Beispiele für Paket 2 (einmalig, nur mit Beispieldaten)
do $$
declare k uuid; f uuid;
begin
  if not exists (select 1 from artikel where artikelnr = 'OEL-5W30') or exists (select 1 from firma where bewertung_link is not null) then return; end if;
  update firma set bewertung_link = 'https://g.page/r/beispiel-werkstatt/review', oeffnungszeiten = 'Mo–Fr 7:30–17:00, Sa 8:00–12:00', bewertung_nach_tage = 0;
  -- Kundin mit eingelagerten Winterreifen → Reifenwechsel-Erinnerung (Okt–Dez)
  insert into kunde (typ, anrede, vorname, nachname, strasse, plz, ort, mobil, email)
  values ('privat', 'Frau', 'Anna', 'Berger', 'Seestraße 4', '83209', 'Prien am Chiemsee', '0171 2223334', 'anna.berger@example.com') returning id into k;
  insert into fahrzeug (kunde_id, kennzeichen, marke, modell, erstzulassung, naechste_hu, km_stand, km_datum)
  values (k, 'RO-AB 202', 'VW', 'Polo', '2019-05-01', '2027-05-31', 61200, current_date - 200) returning id into f;
  insert into reifeneinlagerung (kunde_id, fahrzeug_id, lagerplatz, saison, hersteller, profil, dimension, li_si, dot, profil_vl, profil_vr, profil_hl, profil_hr, mit_felge, eingelagert_am, preis_saison_netto)
  values (k, f, 'R3-04', 'winter', 'Michelin', 'Alpin 6', '185/65 R15', '88T', '3823', 6.1, 6.0, 5.8, 5.9, true, current_date - 200, 20);
  -- Portal-Link für einen Kunden mit Rechnung
  update kunde set portal_token = gen_random_uuid()
   where id = coalesce((select id from kunde where vorname = 'Anna' and nachname = 'Beispiel' limit 1),
                       (select kunde_id from rechnung where status = 'festgeschrieben' and kunde_id in (select id from kunde where typ = 'privat') order by rechnungsnr limit 1));
end $$;
