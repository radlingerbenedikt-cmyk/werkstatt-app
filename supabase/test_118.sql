-- 118: Kundenportal nur mit zweitem Nachweis; keine bleibenden Testdaten
begin;
insert into firma (id, name, telefon) values (1, 'Test118', '08031 118') on conflict (id) do update set name = 'Test118', telefon = '08031 118';
insert into auth.users (id, email) values ('00000000-0000-0000-0118-0000000000c1', 'mit118@example.org'), ('00000000-0000-0000-0118-0000000000c2', 'fremd118@example.org');
delete from mitarbeiter_zugang where user_id::text like '00000000-0000-0000-0118-%';
insert into mitarbeiter_zugang (user_id, email, rolle, rechte) values ('00000000-0000-0000-0118-0000000000c1', 'mit118@example.org', 'mitarbeiter', '{}');
insert into kunde (id, nachname, strasse, plz, ort, portal_token) values
  ('00000000-0000-0000-0118-0000000000a1', 'Geheimname118', 'Straße des 17. Juni 135 b', '83022', 'Geheimort118', '00000000-0000-0000-0118-0000000000f1'),
  ('00000000-0000-0000-0118-0000000000a2', 'NurFin118', null, null, null, '00000000-0000-0000-0118-0000000000f2'),
  ('00000000-0000-0000-0118-0000000000a3', 'Nichts118', 'Dorfplatz', '83022', null, '00000000-0000-0000-0118-0000000000f3');
insert into fahrzeug (kunde_id, kennzeichen, fin) values ('00000000-0000-0000-0118-0000000000a2', 'RO-X 118', 'WVWZZZ1KZAW118a7K');
do $$ declare x text[]; begin
  foreach x slice 1 in array array[['Hauptstr. 12', '12'], ['Hauptstr. 12 a', '12'], ['Weg 12-14', '12'], ['Straße des 17. Juni 135', '135'], ['C4, 12', '12'], ['Ring 5, Hinterhaus', '5'], ['Gasse 007', '7'], ['Dorfplatz', null], [null, null]] loop
    if werkstatt_intern.hausnummer(x[1]) is distinct from x[2] then raise exception 'TEST: Hausnummer % → %', x[1], werkstatt_intern.hausnummer(x[1]); end if;
  end loop;
end $$;
set local role anon;
do $$ declare t1 uuid := '00000000-0000-0000-0118-0000000000f1'; t2 uuid := '00000000-0000-0000-0118-0000000000f2'; j jsonb; s uuid; s2 uuid; f record; begin
  -- Der Link allein: nichts über den Kunden
  j := portal_tor(t1);
  if j ->> 'firma' <> 'Test118' or j -> 'arten' <> '["adresse"]' or (j ->> 'werkstatt')::boolean or j::text ~ 'Geheim|83022|135' then raise exception 'TEST: Tor %', j; end if;
  if portal_tor(t2) -> 'arten' <> '["fin"]' or portal_tor('00000000-0000-0000-0118-0000000000f3') -> 'arten' <> '[]' or portal_tor(gen_random_uuid()) is not null then raise exception 'TEST: Arten'; end if;
  if portal_lesen(t1) is not null or portal_angebote(t1) is not null or portal_nachrichten(t1) is not null or portal_nachrichten_stand(t1) is not null or portal_einwilligungen(t1) is not null or portal_aussehen(t1) is not null
     or jsonb_array_length(portal_zahlungsdaten(t1)) + jsonb_array_length(portal_fotos(t1)) + jsonb_array_length(portal_servicehistorie(t1)) > 0 then raise exception 'TEST: Link allein öffnet noch etwas'; end if;
  begin perform portal_schreiben(t1, 'x'); raise exception 'TEST: Schreiben nur mit Link'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  -- Leere und falsche Angaben
  if portal_anmelden(t1) ->> 'leer' is null or portal_anmelden(gen_random_uuid(), '83022', '135') is not null then raise exception 'TEST: leer'; end if;
  j := portal_anmelden(t1, '83022', '17', p_name => 'Geheimname118'); if (j ->> 'ok')::boolean or (j ->> 'rest')::int <> 4 or j ? 'sitzung' then raise exception 'TEST: falsche Nummer %', j; end if;
  if (portal_anmelden(t1, null, null, '118A7K') ->> 'ok')::boolean then raise exception 'TEST: FIN ohne Fahrzeug'; end if;
  if portal_anmelden(t1, '83022', '135') ->> 'leer' is null or (portal_anmelden(t1, '83022', '135', p_name => 'Mustermann') ->> 'ok')::boolean then raise exception 'TEST: ohne richtigen Namen (120)'; end if;
  -- Richtig, auch mit Leerzeichen und Zusatz
  j := portal_anmelden(t1, ' 83 022', '135b', null, true, 'Max Geheimname118'); s := (j ->> 'sitzung')::uuid;
  if not (j ->> 'ok')::boolean or (j ->> 'bis')::timestamptz < now() + interval '29 days' then raise exception 'TEST: richtige Angaben %', j; end if;
  if portal_lesen(s) -> 'kunde' ->> 'anzeigename' !~ 'Geheimname118' or not portal_schreiben(s, 'Hallo') then raise exception 'TEST: Sitzung öffnet nicht'; end if;
  j := portal_anmelden(t2, null, null, '..18 a7k'); s2 := (j ->> 'sitzung')::uuid; if s2 is null or (j ->> 'bis')::timestamptz > now() + interval '13 hours' then raise exception 'TEST: FIN %', j; end if;
  if portal_lesen(s2)::text ~ 'Geheim' then raise exception 'TEST: fremde Daten'; end if;
  perform portal_abmelden(s2); if portal_lesen(s2) is not null then raise exception 'TEST: abgemeldet'; end if;
  begin perform 1 from werkstatt_intern.portal_sitzung; raise exception 'TEST: Sitzungen lesbar'; exception when insufficient_privilege then null; end;
  begin perform werkstatt_intern.portal_kunde(s); raise exception 'TEST: intern erreichbar'; exception when insufficient_privilege then null; end;
  perform set_config('test.s', s::text, true);
  -- Fünf falsche: Pause, dann hilft auch die richtige Angabe nicht
  for i in 1..5 loop j := portal_anmelden(t2, null, null, '0000'); end loop;
  if not (j ->> 'gesperrt')::boolean or not (portal_anmelden(t2, null, null, '8a7K') ->> 'gesperrt')::boolean then raise exception 'TEST: keine Pause %', j; end if;
end $$;
reset role;
do $$ declare s uuid := current_setting('test.s')::uuid; j jsonb; begin
  if (select count(*) from sicherheitsereignis where art = 'portal') <> 1 then raise exception 'TEST: Protokoll'; end if;
  if exists (select 1 from werkstatt_intern.portal_sitzung where pruefwert like '%' || s || '%') then raise exception 'TEST: Kennung im Klartext'; end if;
  -- Ablauf der Sitzung, neuer Link, inaktiver Kunde
  update werkstatt_intern.portal_sitzung set gueltig_bis = now() - interval '1 second'; if portal_lesen(s) is not null then raise exception 'TEST: abgelaufen'; end if;
  update werkstatt_intern.portal_sitzung set gueltig_bis = now() + interval '1 day'; if portal_lesen(s) is null then raise exception 'TEST: wieder gültig'; end if;
  update kunde set aktiv = false where id = '00000000-0000-0000-0118-0000000000a1'; if portal_lesen(s) is not null then raise exception 'TEST: inaktiv'; end if;
  update kunde set aktiv = true, portal_token = '00000000-0000-0000-0118-0000000000f9' where id = '00000000-0000-0000-0118-0000000000a1'; if portal_lesen(s) is not null then raise exception 'TEST: alter Link lebt weiter'; end if;
  -- Zehn falsche in 30 Tagen: Link ungültig
  insert into werkstatt_intern.portal_versuch (kunde_id, am) select '00000000-0000-0000-0118-0000000000a1', now() - interval '2 days' from generate_series(1, 9);
  j := portal_anmelden('00000000-0000-0000-0118-0000000000f9', '1', '1', p_name => 'x');
  if j is not null or (select portal_token from kunde where id = '00000000-0000-0000-0118-0000000000a1') is not null then raise exception 'TEST: Link bleibt trotz 10 Fehlern'; end if;
end $$;
-- Mitarbeiter sehen das Portal ohne Nachweis, andere angemeldete Konten nicht
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0118-0000000000c1","role":"authenticated"}';
do $$ declare j jsonb; begin
  j := portal_anmelden('00000000-0000-0000-0118-0000000000f3'); if not (j ->> 'ok')::boolean or portal_lesen((j ->> 'sitzung')::uuid) is null then raise exception 'TEST: Mitarbeiter %', j; end if;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0118-0000000000c2","role":"authenticated"}';
do $$ begin if (portal_anmelden('00000000-0000-0000-0118-0000000000f3') ->> 'ok')::boolean then raise exception 'TEST: fremdes Konto'; end if; end $$;
reset role; reset request.jwt.claims;
-- Freigabe-Link ohne Namen, abgelaufen ohne Foto
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0118-0000000000e1', '00000000-0000-0000-0118-0000000000a1');
insert into freigabe (auftrag_id, token, text, betrag_netto, ust_satz) values ('00000000-0000-0000-0118-0000000000e1', '00000000-0000-0000-0118-0000000000e9', 'Bremse', 100, 19);
do $$ declare j jsonb := freigabe_lesen('00000000-0000-0000-0118-0000000000e9'); begin if j ->> 'text' <> 'Bremse' or j::text ~ 'Geheim' or j ? 'kunde' or j ? 'entschieden_von' then raise exception 'TEST: Freigabe %', j; end if; end $$;
rollback;
