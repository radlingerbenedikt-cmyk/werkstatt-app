-- 058: Belege automatisch einordnen; keine bleibenden Testdaten
begin;
do $$
declare k uuid; f1 uuid; f2 uuid; f3 uuid; a1 uuid; a2 uuid; a3 uuid; a3b uuid; pe1 uuid; pe2 uuid; pe3 uuid; pe4 uuid;
        r jsonb; we uuid; n int; v record;
begin
  if not exists (select 1 from firma) then insert into firma (name) values ('Test'); end if;
  insert into lieferant (name, email) values ('Teilehandel Test', 'rechnung@teile-test.example');
  insert into kunde (typ, firmenname) values ('gewerbe', 'Test 058') returning id into k;
  insert into fahrzeug (kunde_id, kennzeichen, fin) values (k, 'T-AA 1', 'WBA11111111111111') returning id into f1;
  insert into fahrzeug (kunde_id, kennzeichen, fin) values (k, 'T-AA 2', 'WVW22222222222222') returning id into f2;
  insert into fahrzeug (kunde_id, kennzeichen, fin) values (k, 'T-AA 3', 'VF133333333333333') returning id into f3;
  insert into auftrag (kunde_id, fahrzeug_id, kundenwunsch) values (k, f1, 'Bremsen') returning id into a1;
  insert into auftrag (kunde_id, fahrzeug_id, kundenwunsch) values (k, f2, 'Inspektion') returning id into a2;
  -- zwei offene Aufträge für dasselbe Fahrzeug → FIN nicht eindeutig
  insert into auftrag (kunde_id, fahrzeug_id, kundenwunsch) values (k, f3, 'A') returning id into a3;
  insert into auftrag (kunde_id, fahrzeug_id, kundenwunsch) values (k, f3, 'B') returning id into a3b;

  insert into posteingang (nachricht_id, absender, dateiname, mime_typ, inhalt_base64, sha256)
  values ('m1', 'Teilehandel <rechnung@teile-test.example>', 'LS-1.pdf', 'application/pdf', 'eA==', 's1') returning id into pe1;
  r := beleg_einlesen(pe1, jsonb_build_object('art', 'lieferschein', 'nummer', 'LS-1', 'datum', current_date::text, 'positionen', jsonb_build_array(
    jsonb_build_object('herstellernr', 'T058-BS', 'bezeichnung', 'Bremsscheibe', 'menge', 2, 'ek_netto', 30.5, 'fin', 'wba-1111 1111 1111 11'),
    jsonb_build_object('herstellernr', 'T058-OEL', 'bezeichnung', 'Motoröl', 'menge', 5, 'einheit', 'L', 'ek_netto', 6, 'fin', 'WVW22222222222222'),
    jsonb_build_object('artikelnr', 'T058-X', 'bezeichnung', 'Filter', 'menge', 1, 'ek_netto', 9, 'fin', 'VF133333333333333'),
    jsonb_build_object('artikelnr', 'T058-Y', 'bezeichnung', 'Ohne FIN', 'menge', 3, 'ek_netto', 1),
    jsonb_build_object('bezeichnung', 'kaputt', 'menge', 'viele'))));
  we := (r->>'wareneingang_id')::uuid;
  if (r->>'positionen')::int <> 4 then raise exception 'TEST: 4 Positionen erwartet: %', r; end if;
  if (r->>'zugeordnet')::int <> 2 then raise exception 'TEST: 2 FIN-Zuordnungen erwartet: %', r; end if;
  select * into v from wareneingang where id = we;
  if v.status <> 'entwurf' or v.art <> 'lieferschein' or v.lieferschein_nr <> 'LS-1' or v.lieferant_id is null then
    raise exception 'TEST: Kopf falsch: %', to_jsonb(v);
  end if;
  if (select count(*) from auftragsposition where auftrag_id = a1 and menge = 2 and ek_netto = 30.5 and bezeichnung = 'Bremsscheibe') <> 1 then
    raise exception 'TEST: Bremsscheibe nicht am Auftrag des Fahrzeugs';
  end if;
  if (select kategorie from artikel where herstellernr = 'T058-OEL') <> 'oel' then raise exception 'TEST: Öl nicht als Öl angelegt'; end if;
  if exists (select 1 from auftragsposition where auftrag_id in (a3, a3b)) then raise exception 'TEST: mehrdeutige FIN zugeordnet'; end if;
  if (select status from posteingang where id = pe1) <> 'importiert' then raise exception 'TEST: Posteingang nicht erledigt'; end if;
  begin
    perform beleg_einlesen(pe1, '{}'::jsonb);
    raise exception 'TEST: doppelt eingelesen';
  exception when raise_exception then if sqlerrm not like '%schon eingeordnet%' then raise; end if;
  end;

  -- offene Teile: Filter (mehrdeutig) und „Ohne FIN“
  select count(*) into n from teile_offen() t where t.wareneingang_id = we;
  if n <> 2 then raise exception 'TEST: 2 offene Teile erwartet, % gefunden', n; end if;

  -- Rechnung zum selben Lieferschein → kein zweiter Wareneingang
  insert into posteingang (nachricht_id, absender, dateiname, inhalt_base64, sha256)
  values ('m2', 'rechnung@teile-test.example', 'RE-9.pdf', 'eA==', 's2') returning id into pe2;
  r := beleg_einlesen(pe2, jsonb_build_object('art', 'rechnung', 'nummer', 'RE-9', 'lieferschein_nr', 'LS-1',
        'positionen', jsonb_build_array(jsonb_build_object('herstellernr', 'T058-BS', 'menge', 2, 'ek_netto', 30.5))));
  if (r->>'wareneingang_id')::uuid <> we or not (r->>'zu_lieferschein')::boolean then raise exception 'TEST: Rechnung nicht zum Lieferschein: %', r; end if;
  if (select rechnung_lieferant_nr from wareneingang where id = we) <> 'RE-9' then raise exception 'TEST: Rechnungsnummer fehlt'; end if;
  if (select count(*) from wareneingang_position where wareneingang_id = we) <> 4 then raise exception 'TEST: Positionen verdoppelt'; end if;

  -- Rechnung ohne passenden Lieferschein → eigener Wareneingang als Rechnung
  insert into posteingang (nachricht_id, dateiname, inhalt_base64, sha256) values ('m3', 'RE-10.pdf', 'eA==', 's3') returning id into pe3;
  r := beleg_einlesen(pe3, jsonb_build_object('art', 'Rechnung', 'nummer', 'RE-10', 'fin', 'WBA11111111111111',
        'positionen', jsonb_build_array(jsonb_build_object('artikelnr', 'T058-Z', 'bezeichnung', 'Wischer', 'menge', 1, 'ek_netto', 12))));
  if (select art from wareneingang where id = (r->>'wareneingang_id')::uuid) <> 'rechnung' then raise exception 'TEST: Art Rechnung fehlt'; end if;
  if (r->>'zugeordnet')::int <> 1 then raise exception 'TEST: Beleg-FIN nicht genutzt: %', r; end if;

  -- ungültige FIN wird nicht gespeichert
  insert into posteingang (nachricht_id, dateiname, inhalt_base64, sha256) values ('m4', 'LS-2.pdf', 'eA==', 's4') returning id into pe4;
  r := beleg_einlesen(pe4, jsonb_build_object('positionen', jsonb_build_array(jsonb_build_object('artikelnr', 'T058-Y', 'menge', 1, 'fin', 'WBAIIII'))));
  if exists (select 1 from wareneingang_position where wareneingang_id = (r->>'wareneingang_id')::uuid and fin is not null) then raise exception 'TEST: ungültige FIN gespeichert'; end if;

  -- Lagerware: auch nach dem Buchen markierbar, sonst bleibt alles gesperrt
  perform wareneingang_buchen(we);
  update wareneingang_position set fuer_lager = true where wareneingang_id = we and bezeichnung_beleg = 'Ohne FIN';
  select count(*) into n from teile_offen() t where t.wareneingang_id = we;
  if n <> 1 then raise exception 'TEST: Lagerware noch offen (% offen)', n; end if;
  begin
    update wareneingang_position set menge = 99 where wareneingang_id = we and pos = 1;
    raise exception 'TEST: gebuchte Position änderbar';
  exception when raise_exception then if sqlerrm not like '%unveränderbar%' then raise; end if;
  end;
end $$;
rollback;
