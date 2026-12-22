-- 091: Zuordnung von Kunde, Fahrzeug und Auftrag, Fristen beim Festschreiben, Grenzen; keine bleibenden Testdaten
begin;
insert into firma (id, name, strasse, plz, ort, steuernummer) values (1, 'Test', 'Weg 1', '83022', 'Rosenheim', '1') on conflict (id) do update set strasse = 'Weg 1', plz = '83022', ort = 'Rosenheim', steuernummer = '1';
insert into auth.users (id, email) values ('00000000-0000-0000-0091-0000000000b1', 'ma91@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0091-0000000000b1', 'ma91@example.org', 'mitarbeiter') on conflict do nothing;
insert into kunde (id, typ, nachname, firmenname, mobil, email, portal_token) values
  ('00000000-0000-0000-0091-0000000000a1', 'privat', 'Vorbesitzer', null, '+49 (0)171 / 91 91', 'alt91@example.org', gen_random_uuid()),
  ('00000000-0000-0000-0091-0000000000a2', 'gewerbe', null, 'Bau & Söhne GmbH', null, null, null);
insert into fahrzeug (id, kunde_id, kennzeichen) values ('00000000-0000-0000-0091-0000000000f1', '00000000-0000-0000-0091-0000000000a1', 'RO-ZU 91'), ('00000000-0000-0000-0091-0000000000f2', '00000000-0000-0000-0091-0000000000a2', 'RO-ZU 92');
insert into hebebuehne (name) select '091-' || i from generate_series(1, 12) i;

create function pg_temp.buchen(p_name text, p_tel text, p_mail text, p_kz text, p_portal uuid default null) returns auftrag language plpgsql as $$
declare i uuid; r auftrag; x uuid;
begin
  insert into termin_anfrage (start, dauer_min, leistung, name, telefon, email, kennzeichen, portal_kunde_id) values (now() + interval '9 days', 30, 'Test', p_name, p_tel, p_mail, p_kz, p_portal) returning id into i;
  x := termin_uebernehmen(i);
  select * into strict r from auftrag where id = x;
  return r;
end $$;

do $$ declare a auftrag; alt uuid := '00000000-0000-0000-0091-0000000000a1'; bau uuid := '00000000-0000-0000-0091-0000000000a2';
begin
  -- Fremder mit dem Kennzeichen: eigener neuer Kunde, eigenes Fahrzeug, Hinweis
  a := pg_temp.buchen('Nina Neubesitz', '0160 1', 'neu91@example.org', 'ro-zu 91');
  if a.kunde_id = alt or a.fahrzeug_id = '00000000-0000-0000-0091-0000000000f1' then raise exception 'TEST: Auftrag beim Vorbesitzer'; end if;
  if coalesce(a.interne_notiz, '') not ilike '%Bitte klären: Das Kennzeichen RO-ZU 91 ist auch hinterlegt bei%Vorbesitzer%' then raise exception 'TEST: Hinweis fehlt: %', a.interne_notiz; end if;
  -- Name nur als Wortteil reicht nicht
  a := pg_temp.buchen('Max Vorbesitzerin', '0160 2', null, 'RO-ZU 91');
  if a.kunde_id = alt then raise exception 'TEST: Wortteil'; end if;
  -- Der Kunde selbst wird weiter erkannt: Name, Telefon in anderer Schreibweise, E-Mail, Firma, Portal
  a := pg_temp.buchen('Hans VORBESITZER', '0160 3', null, 'RO ZU91');
  if a.fahrzeug_id is distinct from '00000000-0000-0000-0091-0000000000f1' or a.interne_notiz like '%Bitte klären%' then raise exception 'TEST: Name'; end if;
  a := pg_temp.buchen('H. V.', '0171 9191', null, 'RO-ZU 91'); if a.kunde_id is distinct from alt then raise exception 'TEST: Telefon'; end if;
  a := pg_temp.buchen('H. V.', '0049 171 9191', null, null); if a.kunde_id is distinct from alt then raise exception 'TEST: Telefon ohne Kennzeichen'; end if;
  a := pg_temp.buchen('H. V.', null, 'alt91@example.org', 'RO-ZU 91'); if a.kunde_id is distinct from alt then raise exception 'TEST: E-Mail'; end if;
  a := pg_temp.buchen('Fa. Bau & Söhne GmbH, Herr X', '0160 4', null, 'RO-ZU 92'); if a.kunde_id is distinct from bau then raise exception 'TEST: Firma'; end if;
  a := pg_temp.buchen('Irgendwer', '0160 5', null, 'RO-ZU 92', bau); if a.kunde_id is distinct from bau then raise exception 'TEST: Portal'; end if;
end $$;

-- Als Mitarbeiter
insert into auftrag (id, kunde_id, fahrzeug_id) values ('00000000-0000-0000-0091-0000000000c1', '00000000-0000-0000-0091-0000000000a1', '00000000-0000-0000-0091-0000000000f1');
insert into artikel (id, artikelnr, bezeichnung, kategorie) values ('00000000-0000-0000-0091-0000000000d1', '091', 'Teil', 'teil');
insert into termin_anfrage (id, start, dauer_min, leistung, name, telefon, kennzeichen) values ('00000000-0000-0000-0091-0000000000e1', now() + interval '12 days', 30, 'Test', 'H. V.', '01719191', 'RO-ZU 91');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0091-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
do $$ declare s text; art text; r rechnung; i uuid; k text := '00000000-0000-0000-0091-0000000000';
begin
  foreach s in array array[
    'Zuordnung|insert into auftrag (kunde_id, fahrzeug_id) values (''K a1'', ''K f2'')',
    'Zuordnung|update auftrag set fahrzeug_id = ''K f2'' where id = ''K c1''',
    'Zuordnung|update auftrag set kunde_id = ''K a2'' where id = ''K c1''',
    'Zuordnung|insert into rechnung (kunde_id, fahrzeug_id) values (''K a1'', ''K f2'')',
    'Zuordnung|insert into rechnung (kunde_id, auftrag_id) values (''K a2'', ''K c1'')',
    'Zuordnung|insert into rechnung (kunde_id, auftrag_id, fahrzeug_id) values (''K a1'', ''K c1'', ''K f2'')',
    'Grenze|update fahrzeug set km_stand = -1 where id = ''K f1''', 'Grenze|update auftrag set km_stand = 3000001 where id = ''K c1''',
    'Grenze|update artikel set vk_netto = -1 where id = ''K d1''', 'Grenze|update artikel set ek_netto = 1000001 where id = ''K d1''',
    'Grenze|insert into lagerbewegung (artikel_id, menge, art) values (''K d1'', 100001, ''korrektur'')',
    'Grenze|insert into freigabe (auftrag_id, text, betrag_netto, ust_satz) values (''K c1'', ''x'', 1, 99)',
    'Datum|update fahrzeug set erstzulassung = current_date + 90 where id = ''K f1''', 'Datum|update fahrzeug set naechste_hu = ''2150-01-01'' where id = ''K f1''',
    'Datum|update auftrag set termin = ''2150-01-01'' where id = ''K c1''', 'Datum|insert into wareneingang (datum) values (current_date + 60)'] loop
    art := split_part(s, '|', 1);
    begin execute replace(split_part(s, '|', 2), 'K ', k); raise exception 'TEST: angenommen: %', s;
    exception when others then
      if sqlerrm !~ (('{"Zuordnung":"passen nicht zum Auftrag|gehört einem anderen Kunden","Grenze":"muss zwischen","Datum":"zu weit in der Zukunft"}'::jsonb) ->> art) then raise; end if;
    end;
  end loop;

  i := termin_uebernehmen((k || 'e1')::uuid);
  if not exists (select 1 from auftrag where id = i and kunde_id = (k || 'a1')::uuid and fahrzeug_id = (k || 'f1')::uuid) then raise exception 'TEST: Übernahme als Mitarbeiter'; end if;

  -- Übliches geht: Werte, Nullen, Rechnung aus Auftrag, auch wenn das Auto inzwischen verkauft ist
  update fahrzeug set km_stand = 250000, erstzulassung = current_date, naechste_hu = current_date + 1095 where id = (k || 'f1')::uuid;
  update auftrag set km_stand = null, termin = now() + interval '300 days' where id = (k || 'c1')::uuid;
  insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values ((k || 'c1')::uuid, 1, 'Arbeit', 1, 10, 19);
  update fahrzeug set kunde_id = (k || 'a2')::uuid where id = (k || 'f1')::uuid;
  update auftrag set status = 'fertig' where id = (k || 'c1')::uuid;
  i := rechnung_aus_auftrag((k || 'c1')::uuid);

  foreach s in array array['leistungsdatum = current_date + 90', 'leistungsdatum = ''1999-01-01''', 'leistungszeitraum_bis = leistungsdatum - 1', 'leistungszeitraum_bis = current_date + 500', 'zahlungsziel = current_date - 3', 'zahlungsziel = ''2150-01-01'''] loop
    begin
      execute format('update rechnung set %s where id = %L', s, i);
      perform rechnung_festschreiben(i);
      raise exception 'TEST: festgeschrieben: %', s;
    exception when others then if sqlerrm not like '%Bitte prüfen.' then raise; end if; end;
  end loop;
  update rechnung set leistungsdatum = current_date - 30, leistungszeitraum_bis = current_date where id = i;
  r := rechnung_festschreiben(i);
  if r.status <> 'festgeschrieben' then raise exception 'TEST: übliche Rechnung'; end if;
  perform rechnung_stornieren(i, 'Test');
end $$;
reset role;
rollback;
