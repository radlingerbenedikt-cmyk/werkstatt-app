-- 090: Festschreiben nur mit Pflichtangaben, Datum und Nummer in deutscher Zeit; keine bleibenden Testdaten
begin;
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0090-0000000000a1', 'privat', 'Zeit');

create function pg_temp.entwurf() returns uuid language plpgsql as $$
declare i uuid;
begin
  insert into rechnung (kunde_id, leistungsdatum) values ('00000000-0000-0000-0090-0000000000a1', '2026-01-02') returning id into i;
  insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values (i, 1, 'Arbeit', 1, 10, 19);
  return i;
end $$;

do $$ declare i uuid; r rechnung; feld text; z text; n0 int; heute date := (now() at time zone 'Europe/Berlin')::date;
begin
  i := pg_temp.entwurf();
  select naechste_nr into n0 from nummernkreis where typ = 'rechnung';
  foreach feld in array array['strasse = null', 'strasse = ''  ''', 'plz = null', 'ort = ''''', 'steuernummer = null, ust_id = '' '''] loop
    update firma set strasse = 'Weg 1', plz = '83022', ort = 'Rosenheim', steuernummer = '1', ust_id = null;
    execute 'update firma set ' || feld;
    begin perform rechnung_festschreiben(i); raise exception 'TEST: festgeschrieben trotz %', feld;
    exception when others then if sqlerrm not like 'Noch nicht möglich. In den Einstellungen fehlt:%' then raise; end if; end;
  end loop;
  if (select status from rechnung where id = i) <> 'entwurf' then raise exception 'TEST: Entwurf verändert'; end if;
  if (select naechste_nr from nummernkreis where typ = 'rechnung') <> n0 then raise exception 'TEST: Nummer verbraucht'; end if;

  -- USt-IdNr. allein genügt
  update firma set strasse = 'Weg 1', plz = '83022', ort = 'Rosenheim', steuernummer = null, ust_id = 'DE1';
  r := rechnung_festschreiben(i);

  -- eine der beiden Zonen hat zu jeder Uhrzeit ein anderes Datum als Deutschland
  foreach z in array array['Pacific/Kiritimati', 'Etc/GMT+12'] loop
    perform set_config('timezone', z, true);
    r := rechnung_festschreiben(pg_temp.entwurf());
    if r.rechnungsdatum <> heute then raise exception 'TEST: Rechnungsdatum % statt % (%)', r.rechnungsdatum, heute, z; end if;
    if current_setting('timezone') <> z then raise exception 'TEST: Zeitzone der Sitzung verändert'; end if;
  end loop;
end $$;

-- Prüfsummen hängen nicht an der Zeitzone der Sitzung
do $$ declare z text;
begin
  foreach z in array array['UTC', 'Europe/Berlin', 'Pacific/Kiritimati'] loop
    perform set_config('timezone', z, true);
    if exists (select 1 from pruefe_hashkette()) then raise exception 'TEST: Hash-Kette in %', z; end if;
  end loop;
end $$;

-- Storno geht auch, wenn die Angaben später fehlen
do $$ declare i uuid := (select id from rechnung where kunde_id = '00000000-0000-0000-0090-0000000000a1' and status = 'festgeschrieben' order by kette_nr limit 1);
begin
  update firma set strasse = null;
  perform rechnung_stornieren(i, 'Test');
  if not exists (select 1 from rechnung where storno_von_id = i and status = 'festgeschrieben') then raise exception 'TEST: Storno'; end if;
end $$;
-- Dateinamen der Nachtsicherung hängen nicht an der Zeitzone, auch ohne Kennung des Speichers
do $$ declare a text; b text;
begin
  insert into storage.objects (bucket_id, name, updated_at) values ('belege', '090.pdf', now());
  set local timezone = 'UTC';                select objekt into a from werkstatt_intern.sicherung_belege() where name = '090.pdf';
  set local timezone = 'Pacific/Kiritimati'; select objekt into b from werkstatt_intern.sicherung_belege() where name = '090.pdf';
  if a is null or a <> b then raise exception 'TEST: Sicherung % / %', a, b; end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_db_role_setting s, unnest(setconfig) c where setdatabase = (select oid from pg_database where datname = current_database()) and setrole = 0 and lower(c) = 'timezone=europe/berlin') then
    raise exception 'TEST: Zeitzone der Datenbank'; end if;
end $$;
rollback;
