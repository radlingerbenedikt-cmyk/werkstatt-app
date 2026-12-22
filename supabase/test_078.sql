-- 078: gültige Werte, Durchsicht von mehreren Geräten; keine bleibenden Testdaten
begin;
do $$ declare s text; begin
  select string_agg(c.relname || '.' || t.attname, ', ') into s from pg_class c join pg_attribute t on t.attrelid = c.oid
   where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and t.attnum > 0 and not t.attisdropped and t.attgenerated = ''
     and t.atttypid in ('numeric'::regtype, 'date'::regtype, 'timestamptz'::regtype, 'timestamp'::regtype)
     and not exists (select 1 from pg_constraint o where o.conrelid = c.oid and o.conname = 'werte_gueltig' and o.convalidated and t.attnum = any(o.conkey));
  if s is not null then raise exception 'TEST: Spalten ohne Regel: %', s; end if;
end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000078a1', 'helfer078@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000078a1', 'helfer078@example.org', 'mitarbeiter') on conflict (user_id) do update set rolle = 'mitarbeiter';
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0078-000000000001', 'privat', 'Pruef078');
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0078-000000000003', '00000000-0000-0000-0078-000000000001'), ('00000000-0000-0000-0078-000000000004', '00000000-0000-0000-0078-000000000001');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000078a1","email":"helfer078@example.org","role":"authenticated"}';
do $$
declare a uuid := '00000000-0000-0000-0078-000000000003'; b uuid := '00000000-0000-0000-0078-000000000004'; r jsonb; s text;
  ja jsonb := '[{"id":"00000000-0000-0000-0078-0000000000a1","punkt":"oel","stufe":"bald","text":"Öl","netto":10,"antwort":"ja"}]';
begin
  foreach s in array array[
    'insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto) values ($1, 1, ''x'', 1, ''NaN'')',
    'insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto) values ($1, 1, ''x'', ''NaN'', 1)',
    'update auftrag set termin = ''infinity'' where id = $1', 'update auftrag set kostengrenze = ''NaN'' where id = $1'] loop
    begin execute s using a; raise exception 'TEST: angenommen: %', s; exception when check_violation then null; end;
  end loop;
  begin perform zusatzangebot_setzen('oel', 'NaN'); raise exception 'TEST: NaN als Standardpreis'; exception when check_violation then null; end;

  perform check_speichern(a, 'annahme', '{"licht_vorn":{"s":"ok"},"klima":{"s":"bald","notiz":"riecht"}}', '[]');
  -- zwei Handys, beide mit dem Stand der Annahme geöffnet
  perform check_speichern(a, 'werkstatt', '{"oel":{"s":"jetzt","x":"weg"}}', '[]');
  r := check_speichern(a, 'werkstatt', '{"batterie":{"s":"bald"},"klima":null}', '[]');
  if r -> 'punkte' <> '{"licht_vorn":{"s":"ok"},"oel":{"s":"jetzt"},"batterie":{"s":"bald"}}' then raise exception 'TEST: Geräte überschreiben sich: %', r -> 'punkte'; end if;
  perform check_speichern(a, 'werkstatt', '{}', '[{"id":"00000000-0000-0000-0078-0000000000a9","punkt":"klima","text":"Klima","antwort":"nein"},{"id":"00000000-0000-0000-0078-0000000000a8","punkt":"oel","text":"Öl","antwort":"offen"}]');
  r := check_speichern(a, 'werkstatt', '{}', ja);
  if jsonb_array_length(r -> 'angebote') <> 2 then raise exception 'TEST: Antwort vom anderen Handy verloren: %', r -> 'angebote'; end if;

  begin perform check_speichern(b, 'werkstatt', '{}', ja); raise exception 'TEST: Zusage ohne Position im Auftrag'; exception when others then if sqlerrm not like '%schon vergeben%' then raise; end if; end;
  begin perform check_speichern(b, 'werkstatt', '{}', (select jsonb_agg(jsonb_build_object('id', '00000000-0000-0000-0078-0000000000b1', 'punkt', 'oel', 'text', 'x', 'antwort', 'nein')) from generate_series(1, 2))); raise exception 'TEST: doppelte ID'; exception when others then if sqlerrm not like '%unvollständig%' then raise; end if; end;
  foreach s in array array['NaN', 'Infinity', '1000001'] loop
    begin perform check_speichern(b, 'werkstatt', '{}', jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'punkt', 'oel', 'text', 'x', 'netto', s, 'antwort', 'nein'))); raise exception 'TEST: Preis %', s; exception when others then if sqlerrm not like '%ist ungültig%' then raise; end if; end;
  end loop;
  foreach s in array array['{"oel":"text"}', '{"OEL":{"s":"ok"}}', '{"oel":{"s":"kaputt"}}', '{"oel":{"mm":"<b>"}}', '{"oel":{"foto":"x"}}'] loop
    begin perform check_speichern(b, 'annahme', s::jsonb, '[]'); raise exception 'TEST: ungültiger Prüfpunkt %', s; exception when others then if sqlerrm not like '%ist ungültig%' then raise; end if; end;
  end loop;
end $$;
reset role;
-- Anonymisieren trotz seltsam gespeicherter Prüfpunkte aus 077
update fahrzeugcheck set punkte = '{"oel":"text","klima":{"s":"ok","notiz":"Frau Pruef078"}}';
select werkstatt_intern.trigger_schalten(false);
select werkstatt_intern.kunde_zusatz_leeren('00000000-0000-0000-0078-000000000001');
select werkstatt_intern.trigger_schalten(true);
do $$ begin if exists (select 1 from fahrzeugcheck where punkte::text like '%078%') then raise exception 'TEST: Notiz bleibt'; end if; end $$;
rollback;
