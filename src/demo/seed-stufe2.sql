-- Beispieldaten Stufe 2: Terminplan, Online-Anfragen, Aktionstag, Bestellung, Betriebsruhe
do $$
declare
  b1 uuid := (select id from hebebuehne where name = 'Bühne 1');
  b2 uuid := (select id from hebebuehne where name = 'Bühne 2');
  rp uuid := (select id from hebebuehne where name = 'Reifenplatz');
  tage date[]; d date; i int := 0; ak uuid; fz record;
  plan text[][] := array[
    -- Uhrzeit, Platz, Dauer, Kundenwunsch
    ['08:00', 'b1', '150', 'Inspektion nach Herstellervorgabe'],
    ['08:00', 'rp', '30',  'Räderwechsel auf Winterräder'],
    ['08:30', 'rp', '30',  'Räderwechsel, Luftdruck prüfen'],
    ['09:00', 'b2', '60',  'Bremsbeläge vorne erneuern'],
    ['10:00', 'rp', '60',  'Neue Winterreifen montieren + wuchten'],
    ['11:00', 'b1', '45',  'Ölwechsel'],
    ['13:00', 'b2', '90',  'HU/AU-Vorbereitung, HU durch Prüfer'],
    ['13:30', 'rp', '30',  'Räderwechsel'],
    ['14:00', 'b1', '120', 'Zahnriemen prüfen, Angebot'],
    ['15:00', 'rp', '30',  'Räderwechsel'],
    ['08:30', 'b2', '60',  'Klimaservice'],
    ['10:30', 'b1', '45',  'Geräusch vorne links prüfen']
  ];
begin
  if exists (select 1 from auftrag where quelle in ('online', 'aktion') or buehne_id is not null) then return; end if;

  -- heutige Beispielfälle einplanen
  update auftrag a set buehne_id = b1, dauer_min = 150, termin = (current_date + time '08:00') at time zone 'Europe/Berlin'
   where a.fahrzeug_id = (select id from fahrzeug where kennzeichen = 'RO-MM 123') and a.status in ('angenommen', 'in_arbeit');
  update auftrag a set buehne_id = rp, dauer_min = 60
   where a.fahrzeug_id = (select id from fahrzeug where kennzeichen = 'RO-BM 789') and a.status in ('angenommen', 'in_arbeit');

  -- die nächsten 6 Werktage (ab morgen)
  select array_agg(x order by x) into tage from (
    select g::date x from generate_series(current_date + 1, current_date + 14, interval '1 day') g
     where extract(isodow from g) < 6 and feiertag_by(g::date) is null limit 6) s;

  for fz in
    select f.id, f.kunde_id from fahrzeug f join kunde k on k.id = f.kunde_id
     where f.aktiv and k.aktiv and not k.ist_kooperationspartner and f.kennzeichen not in ('RO-MM 123', 'RO-AB 456', 'RO-BM 789')
     order by md5(f.id::text) limit 6
  loop
    d := tage[case when i < 4 then (i / 2) + 1 else 6 end];   -- kleiner Betrieb: rund 15 Autos je Woche, zwei Termine liegen später
    exit when d is null;
    insert into auftrag (kunde_id, fahrzeug_id, termin, dauer_min, buehne_id, kundenwunsch, quelle)
    values (fz.kunde_id, fz.id, (d + plan[(i % 12) + 1][1]::time + make_interval(mins => (i / 12) * 15)) at time zone 'Europe/Berlin',
            plan[(i % 12) + 1][3]::int,
            case plan[(i % 12) + 1][2] when 'b1' then b1 when 'b2' then b2 else rp end,
            plan[(i % 12) + 1][4], case when i % 7 = 3 then 'online' else 'buero' end);
    i := i + 1;
  end loop;

  -- ein Auftrag ohne Platz (wartet auf Einplanung)
  insert into auftrag (kunde_id, fahrzeug_id, kundenwunsch)
  select f.kunde_id, f.id, 'Rost an Schweller hinten rechts ansehen, Kostenvoranschlag'
    from fahrzeug f where f.kennzeichen = 'RO-AB 456';

  -- Online-Anfragen (noch nicht bestätigt)
  insert into termin_anfrage (start, dauer_min, leistung_id, leistung, name, telefon, email, kennzeichen, fahrzeug, notiz)
  select (tage[1] + time '11:30') at time zone 'Europe/Berlin', l.dauer_min, l.id, l.name, 'Lisa Hofer', '0170 0009911', null, 'RO-LH 77', 'Skoda Octavia', 'Winterreifen sind bei Ihnen eingelagert'
    from termin_leistung l where l.name like 'Räderwechsel%';
  insert into termin_anfrage (start, dauer_min, leistung_id, leistung, name, telefon, email, kennzeichen, fahrzeug)
  select (tage[2] + time '15:00') at time zone 'Europe/Berlin', l.dauer_min, l.id, l.name, 'Thomas Brunner', null, 'thomas.brunner@example.org', 'TS-TB 5', 'Audi A4 Avant'
    from termin_leistung l where l.name = 'Ölwechsel';

  -- Aktionstag: Ölwechsel-Freitag (nächster Freitag)
  d := current_date + ((5 - extract(isodow from current_date)::int + 7) % 7);
  if d = current_date then d := d + 7; end if;
  while feiertag_by(d) is not null loop d := d + 7; end loop;
  insert into aktionstag (titel, datum, von, bis, raster_min, plaetze_je_slot, leistung, festpreis_brutto, beschreibung)
  values ('Ölwechsel-Freitag', d, '08:00', '14:00', 30, 1, 'Ölwechsel inkl. bis 5 l Markenöl, Ölfilter und Entsorgung', 79,
          'Kurz vorbeikommen, Kaffee trinken, nach 30 Minuten wieder fahren.')
  returning id into ak;
  insert into termin_anfrage (start, dauer_min, aktionstag_id, leistung, name, telefon, kennzeichen, fahrzeug)
  values ((d + time '08:00') at time zone 'Europe/Berlin', 30, ak, 'Ölwechsel-Freitag: Ölwechsel', 'Georg Huber', '0170 0007788', 'RO-GH 12', 'Opel Astra'),
         ((d + time '09:30') at time zone 'Europe/Berlin', 30, ak, 'Ölwechsel-Freitag: Ölwechsel', 'Maria Stadler', '0170 0004455', 'RO-MS 3', 'Ford Focus');
  insert into auftrag (kunde_id, fahrzeug_id, termin, dauer_min, buehne_id, kundenwunsch, quelle, aktionstag_id)
  select f.kunde_id, f.id, (d + (time '08:30' + make_interval(mins => 30 * (row_number() over ())::int))) at time zone 'Europe/Berlin', 30, b2,
         'Ölwechsel-Freitag: Ölwechsel', 'aktion', ak
    from (select f.* from fahrzeug f join kunde k on k.id = f.kunde_id where f.aktiv and not k.ist_kooperationspartner
            and f.kennzeichen not in ('RO-MM 123', 'RO-AB 456', 'RO-BM 789')   -- Beispielfälle behalten genau ihren einen Auftrag
           order by md5(f.id::text) desc limit 2) f;

  -- Betriebsruhe zwischen den Jahren
  insert into betriebsruhe (von, bis, grund)
  values (make_date(extract(year from current_date)::int, 12, 24), make_date(extract(year from current_date)::int + 1, 1, 6), 'Betriebsurlaub zwischen den Jahren');

  -- eine laufende Bestellung beim Reifenhändler (erst Entwurf mit Positionen, dann verschickt)
  insert into bestellung (lieferant_id, erstellt_am)
  select id, now() - interval '2 days' from lieferant where name like 'Reifen%' limit 1
  returning id into ak;
  if ak is not null then
    insert into bestellposition (bestellung_id, artikel_id, bezeichnung, artikelnr, menge, einheit, ek_netto)
    select ak, a.id, a.bezeichnung, a.artikelnr, 4, a.einheit, a.ek_netto
      from artikel a where a.lieferant_id = (select lieferant_id from bestellung where id = ak) and a.kategorie = 'reifen' and a.aktiv
     order by a.artikelnr limit 2;
    update bestellung set status = 'bestellt', bestellt_am = now() - interval '2 days',
           gesendet_an = (select email from lieferant l where l.id = bestellung.lieferant_id) where id = ak;
  end if;
end $$;

-- Google Kalender (nur Beispiel, in der Demo wird nichts abgerufen)
do $$
declare k uuid; heute timestamptz := date_trunc('day', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin';
begin
  insert into werkstatt_intern.kalender_quelle (name, adresse, sperrt, versucht_am, geholt_am) values ('Büro (Google)', 'https://calendar.google.com/calendar/ical/demo%40example.org/private-demodemodemo/basic.ics', true, now(), now())
    on conflict (adresse) do nothing returning id into k;
  if k is null then return; end if;
  perform kalender_ablegen(k, jsonb_build_array(
    jsonb_build_object('schluessel', 'd1', 'start', heute + interval '12 hours', 'ende', heute + interval '13 hours', 'titel', 'Steuerberater anrufen', 'belegt', false),
    jsonb_build_object('schluessel', 'd2', 'start', heute + interval '1 day 15 hours', 'ende', heute + interval '1 day 16 hours 30 minutes', 'titel', 'Prüfer Hebebühnen', 'ort', 'Halle', 'belegt', true),
    jsonb_build_object('schluessel', 'd3', 'start', heute + interval '3 days', 'ende', heute + interval '5 days', 'ganztags', true, 'titel', 'Schulung Hochvolt', 'ort', 'München', 'belegt', false)));
end $$;
