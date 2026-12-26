-- 109: Positionen ordnen: alles oder nichts; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0109-0000000000c1', 'chef109@example.org'), ('00000000-0000-0000-0109-0000000000f1', 'fremd109@example.org');
delete from mitarbeiter_zugang where user_id::text like '00000000-0000-0000-0109-%';
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0109-0000000000c1', 'chef109@example.org', 'chef');
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, nachname) values ('00000000-0000-0000-0109-0000000000a0', 'Test109');
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0109-0000000000a1', '00000000-0000-0000-0109-0000000000a0'), ('00000000-0000-0000-0109-0000000000a2', '00000000-0000-0000-0109-0000000000a0');
insert into auftragsposition (id, auftrag_id, pos, bezeichnung, einzelpreis_netto) select ('00000000-0000-0000-0109-00000000001' || i)::uuid, '00000000-0000-0000-0109-0000000000a1', i * 2, 'P' || i, i from generate_series(1, 4) i;
insert into auftragsposition (id, auftrag_id, pos, bezeichnung, einzelpreis_netto) values ('00000000-0000-0000-0109-000000000021', '00000000-0000-0000-0109-0000000000a2', 1, 'fremd', 1);
create function pg_temp.als(p text) returns void language sql as $$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0109-0000000000%s","role":"authenticated"}', p), true) $$;
create function pg_temp.reihe() returns text language sql as $$ select string_agg(bezeichnung || ':' || pos, ' ' order by pos) from auftragsposition where auftrag_id = '00000000-0000-0000-0109-0000000000a1' $$;
create function pg_temp.ids(variadic n int[]) returns uuid[] language sql as $$ select array_agg(('00000000-0000-0000-0109-0000000000' || x)::uuid order by o) from unnest(n) with ordinality t(x, o) $$;
grant execute on all functions in schema pg_temp to authenticated;
select pg_temp.als('c1'); set local role authenticated;
do $$ declare a constant uuid := '00000000-0000-0000-0109-0000000000a1'; l uuid[]; begin
  perform positionen_ordnen('auftragsposition', a, pg_temp.ids(14, 11, 12, 13));
  if pg_temp.reihe() <> 'P4:1 P1:2 P2:3 P3:4' then raise exception 'TEST: Reihenfolge %', pg_temp.reihe(); end if;
  perform positionen_ordnen('auftragsposition', a, pg_temp.ids(13, 12, 11, 14));
  if pg_temp.reihe() <> 'P3:1 P2:2 P1:3 P4:4' then raise exception 'TEST: Reihenfolge %', pg_temp.reihe(); end if;
  -- fehlt eine, doppelt, aus einem anderen Auftrag, leer: nichts wird geändert
  foreach l slice 1 in array array[pg_temp.ids(11, 12, 13, 13), pg_temp.ids(11, 12, 13, 21)] loop
    begin perform positionen_ordnen('auftragsposition', a, l); raise exception using errcode = 'P0099', message = 'TEST: falsche Liste angenommen'; exception when raise_exception then null; end;
  end loop;
  begin perform positionen_ordnen('auftragsposition', a, pg_temp.ids(11, 12, 13)); raise exception using errcode = 'P0099', message = 'TEST: unvollständig angenommen'; exception when raise_exception then null; end;
  begin perform positionen_ordnen('auftragsposition', a, '{}'); raise exception using errcode = 'P0099', message = 'TEST: leer angenommen'; exception when raise_exception then null; end;
  begin perform positionen_ordnen('kunde', a, pg_temp.ids(11)); raise exception using errcode = 'P0099', message = 'TEST: fremde Tabelle'; exception when raise_exception then null; end;
  if pg_temp.reihe() <> 'P3:1 P2:2 P1:3 P4:4' then raise exception 'TEST: trotz Fehler geändert %', pg_temp.reihe(); end if;
end $$;
reset role;
-- Festgeschriebene Rechnung bleibt, wie sie ist
do $$ declare r uuid; l uuid[]; begin
  r := rechnung_aus_auftrag('00000000-0000-0000-0109-0000000000a1');
  select array_agg(id order by pos desc) into l from rechnungsposition where rechnung_id = r;
  perform positionen_ordnen('rechnungsposition', r, l);
  if (select array_agg(id order by pos) from rechnungsposition where rechnung_id = r) <> l then raise exception 'TEST: Entwurf nicht geordnet'; end if;
  update firma set name = coalesce(nullif(name, ''), 'T'), strasse = 'A 1', plz = '83000', ort = 'O', steuernummer = '1/1';
  perform rechnung_festschreiben(r);
  begin
    perform positionen_ordnen('rechnungsposition', r, (select array_agg(id order by pos desc) from rechnungsposition where rechnung_id = r));
  exception when others then null; end;
  if (select array_agg(id order by pos) from rechnungsposition where rechnung_id = r) <> l then raise exception 'TEST: festgeschriebene Rechnung umsortiert'; end if;
end $$;
-- Nicht freigeschaltet: sieht nichts und ändert nichts
select pg_temp.als('f1'); set local role authenticated;
do $$ begin
  perform positionen_ordnen('auftragsposition', '00000000-0000-0000-0109-0000000000a1', pg_temp.ids(11, 12, 13, 14));
  raise exception using errcode = 'P0099', message = 'TEST: Fremdes Konto ordnet';
exception when raise_exception or insufficient_privilege then null; end $$;
reset role;
do $$ begin
  if to_regrole('anon') is not null and has_function_privilege('anon', 'public.positionen_ordnen(text,uuid,uuid[])', 'execute') then raise exception 'TEST: ohne Anmeldung aufrufbar'; end if;
end $$;
rollback;
