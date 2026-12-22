-- 076: Nachtsicherung in Schritten, Protokoll ohne Doppel; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000076a1', 'chef076@example.org'), ('00000000-0000-0000-0000-0000000076a2', 'helfer076@example.org'),
  ('00000000-0000-0000-0000-0000000076a3', 'fremd076@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000076a1', 'chef076@example.org', 'chef'), ('00000000-0000-0000-0000-0000000076a2', 'helfer076@example.org', 'mitarbeiter');
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0076-000000000001', 'privat', 'Test076');
insert into auftrag (id, kunde_id, unterschrift) values ('00000000-0000-0000-0076-000000000002', '00000000-0000-0000-0076-000000000001', 'data:image/png;base64,' || repeat('a', 5000));
insert into auftrag_foto (id, auftrag_id, bild) values ('00000000-0000-0000-0076-000000000003', '00000000-0000-0000-0076-000000000002', 'data:image/png;base64,' || repeat('f', 5000));

-- 1) Protokoll: Prüfsumme, solange der Inhalt noch in der Tabelle steht; voller Inhalt, wenn er sonst weg wäre
update auftrag set km_stand = 1 where id = '00000000-0000-0000-0076-000000000002';
update auftrag set unterschrift = 'data:image/png;base64,' || repeat('b', 5000) where id = '00000000-0000-0000-0076-000000000002';
delete from auftrag_foto where id = '00000000-0000-0000-0076-000000000003';
do $$
declare summe text := 'sha256:' || encode(sha256(convert_to('data:image/png;base64,' || repeat('a', 5000), 'UTF8')), 'hex'); a record;
begin
  select array_agg(neu ->> 'unterschrift' order by id) neu, array_agg(alt ->> 'unterschrift' order by id) alt into a from audit_log where tabelle = 'auftrag' and datensatz_id = '00000000-0000-0000-0076-000000000002';
  if a.neu[1] is distinct from summe or a.neu[2] is distinct from summe or a.alt[2] is distinct from summe then raise exception 'TEST: Unterschrift doppelt im Protokoll'; end if;
  if a.alt[3] is distinct from ('data:image/png;base64,' || repeat('a', 5000)) then raise exception 'TEST: überschriebene Unterschrift ist verloren'; end if;
  if a.neu[3] !~ '^sha256:' then raise exception 'TEST: neue Unterschrift doppelt im Protokoll'; end if;
  if (select alt ->> 'bild' from audit_log where tabelle = 'auftrag_foto' and aktion = 'DELETE') is distinct from ('data:image/png;base64,' || repeat('f', 5000)) then raise exception 'TEST: gelöschtes Foto ist verloren'; end if;
  if (select neu ->> 'bild' from audit_log where tabelle = 'auftrag_foto' and aktion = 'INSERT') !~ '^sha256:' then raise exception 'TEST: Foto doppelt im Protokoll'; end if;
end $$;

-- 2) Wer darf was? Öffentlich: nichts
set local role anon;
do $$
declare f text;
begin
  foreach f in array array['sicherung_seite()', 'sicherung_nacht(''holen'')', 'sicherung_stand()'] loop
    begin execute 'select ' || f; raise exception 'TEST: % öffentlich', f; exception when insufficient_privilege then null; end;
  end loop;
end $$;
reset role;

-- Mitarbeiter: Stand sehen, sonst nichts. Fremdes Konto: gar nichts
select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0000-0000000076a2","role":"authenticated","aal":"aal1","amr":[{"method":"password","timestamp":%s}]}', extract(epoch from now())::bigint), true);
set local role authenticated;
do $$
declare f text;
begin
  if sicherung_stand() ->> 'seit' is not null then raise exception 'TEST: Stand ohne Lauf'; end if;
  foreach f in array array['public.sicherung_seite()', 'public.sicherung_nacht(''holen'')', 'werkstatt_intern.sicherung_seite(null, 1000, false)', 'count(*) from werkstatt_intern.sicherung_lauf', 'count(*) from werkstatt_intern.sicherung_da'] loop
    begin execute 'select ' || f; raise exception 'TEST: Mitarbeiter darf %', f; exception when insufficient_privilege then null; end;
  end loop;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000076a3","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$ begin
  begin perform sicherung_stand(); raise exception 'TEST: fremdes Konto sieht den Stand'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Chef: nur mit frischer Anmeldung; bekommt alle Tabellen, auch die gesperrten, seitenweise
select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0000-0000000076a1","role":"authenticated","aal":"aal1","amr":[{"method":"password","timestamp":%s}]}', extract(epoch from now() - interval '2 hours')::bigint), true);
set local role authenticated;
do $$ begin
  begin perform sicherung_seite(); raise exception 'TEST: Sicherung ohne frische Anmeldung'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0000-0000000076a1","role":"authenticated","aal":"aal1","amr":[{"method":"password","timestamp":%s}]}', extract(epoch from now())::bigint), true);
set local role authenticated;
do $$
declare j json; ab json; alles text := ''; seiten int := 0;
begin
  loop
    j := sicherung_seite(ab::jsonb, 500);
    alles := alles || (j ->> 'text') || E'\n'; ab := j -> 'weiter'; seiten := seiten + 1;
    exit when json_typeof(ab) = 'null' or seiten > 500;
  end loop;
  if seiten < 5 or seiten > 500 then raise exception 'TEST: % Seiten', seiten; end if;
  if alles not like '%"nachname":"Test076"%' or alles !~ E'\n=mitarbeiter_zugang\n\\{' or alles !~ E'\n=sicherheit\n' or alles like '%=~belege%' then raise exception 'TEST: Sicherung unvollständig'; end if;
  if (select count(*) from regexp_matches(alles, '"nachname": ?"Test076"', 'g')) <> 2 then raise exception 'TEST: Zeile doppelt oder verloren (Kunde und Protokoll)'; end if;
  begin perform sicherung_nacht('holen'); raise exception 'TEST: Chef steuert den Nachtlauf'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 3) Nachtlauf: nur mit Service-Schlüssel, immer nur einer, Fehlversuche melden sich
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
do $$
declare l json;
begin
  l := sicherung_nacht('holen', '{"extern":true}');
  if l ->> 'id' is null or length(l ->> 'salz') <> 32 then raise exception 'TEST: kein Lauf'; end if;
  if not (sicherung_nacht('holen') ->> 'laeuft')::boolean then raise exception 'TEST: zwei Läufe zugleich'; end if;
  perform sicherung_nacht('fehler', jsonb_build_object('id', l -> 'id', 'text', 'Speicher weg', 'sofort', true));
  perform sicherung_nacht('fehler', jsonb_build_object('id', l -> 'id', 'text', 'Speicher weg', 'sofort', true));
  if sicherung_nacht('holen') ->> 'id' is distinct from l ->> 'id' then raise exception 'TEST: Lauf geht nicht weiter'; end if;
  perform sicherung_nacht('speichern', jsonb_build_object('id', l -> 'id', 'stand', '{}'::jsonb, 'frei', true, 'fertig', true));
  if not (sicherung_nacht('holen') ->> 'fertig')::boolean then raise exception 'TEST: zweiter Lauf am selben Tag'; end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from meldung where art = 'sicherung') <> 1 then raise exception 'TEST: nicht genau eine Meldung'; end if;
  if (select count(*) from werkstatt_intern.sicherung_lauf) <> 1 then raise exception 'TEST: Zahl der Läufe'; end if;
end $$;
rollback;
