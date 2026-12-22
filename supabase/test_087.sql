-- 087: ganz oder gar nicht; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000087a1', 'helfer087@example.org'), ('00000000-0000-0000-0000-0000000087a2', 'fremd087@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000087a1', 'helfer087@example.org', 'mitarbeiter') on conflict (user_id) do update set rolle = excluded.rolle;
delete from mitarbeiter_zugang where user_id = '00000000-0000-0000-0000-0000000087a2';
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0087-000000000001', 'privat', 'Hu');
insert into fahrzeug (id, kunde_id, kennzeichen, naechste_hu) values ('00000000-0000-0000-0087-0000000000f1', '00000000-0000-0000-0087-000000000001', 'HU-A 87', '2020-01-01'), ('00000000-0000-0000-0087-0000000000f2', '00000000-0000-0000-0087-000000000001', 'HU-B 87', '2090-01-01');
insert into auftrag (id, kunde_id, fahrzeug_id, interne_notiz) values ('00000000-0000-0000-0087-0000000000a1', '00000000-0000-0000-0087-000000000001', '00000000-0000-0000-0087-0000000000f1', 'alt');
insert into auftragsposition (id, auftrag_id, pos, bezeichnung, menge, einzelpreis_netto) values ('00000000-0000-0000-0087-0000000000b1', '00000000-0000-0000-0087-0000000000a1', 1, 'Öl', 1.5, 10);
create or replace function pg_temp.kopf(nr text) returns jsonb language sql as $$ select jsonb_build_object('pruefstelle', 'DEKRA', 'rechnungsnr', nr, 'datum', current_date, 'buchen', true) $$;
create or replace function pg_temp.zeile(kz text, f text, ziel text, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('an', true, 'ziel', ziel, 'datum', '2026-12-01', 'kennzeichen', kz, 'pruefart', 'HU', 'ek', 100, 'vk', 120, 'naechste_hu', '2028-12-01', 'fahrzeug_id', f, 'bezeichnung', 'HU', 'wunsch', 'HU') || extra $$;

grant execute on function pg_temp.kopf(text), pg_temp.zeile(text, text, text, jsonb) to authenticated;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000087a1","email":"helfer087@example.org","role":"authenticated"}';
do $$ declare j jsonb; f1 text := '00000000-0000-0000-0087-0000000000f1'; f2 text := '00000000-0000-0000-0087-0000000000f2'; a1 jsonb := '{"auftrag_id":"00000000-0000-0000-0087-0000000000a1"}'; begin
  -- Menge
  if menge_plus('auftragsposition', '00000000-0000-0000-0087-0000000000b1') <> 2.5 or menge_plus('auftragsposition', '00000000-0000-0000-0087-0000000000b1') <> 3.5 then raise exception 'TEST: Menge'; end if;
  begin perform menge_plus('kunde', '00000000-0000-0000-0087-000000000001'); raise exception 'TEST: fremde Tabelle'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  begin perform menge_plus('auftragsposition', gen_random_uuid()); raise exception 'TEST: Position fehlt'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  -- Notiz
  if not auftrag_notiz('00000000-0000-0000-0087-0000000000a1', '10:00 Reifen') or auftrag_notiz('00000000-0000-0000-0087-0000000000a1', '10:00 Reifen') or auftrag_notiz('00000000-0000-0000-0087-0000000000a1', ' ') then raise exception 'TEST: Notiz Ergebnis'; end if;
  if (select interne_notiz from auftrag where id = '00000000-0000-0000-0087-0000000000a1') <> E'alt\n10:00 Reifen' then raise exception 'TEST: Notiz'; end if;
  begin perform auftrag_notiz(gen_random_uuid(), 'x'); raise exception 'TEST: Auftrag fehlt'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  -- Positionsnummer schon vergeben: nächste freie; freie Nummern bleiben
  insert into auftragsposition (id, auftrag_id, pos, bezeichnung, menge, einzelpreis_netto) values ('00000000-0000-0000-0087-0000000000b2', '00000000-0000-0000-0087-0000000000a1', 1, 'Zwei', 1, 1), ('00000000-0000-0000-0087-0000000000b3', '00000000-0000-0000-0087-0000000000a1', 7, 'Sieben', 1, 1);
  if (select string_agg(bezeichnung || pos, ',' order by pos) from auftragsposition where auftrag_id = '00000000-0000-0000-0087-0000000000a1') <> 'Öl1,Zwei2,Sieben7' then raise exception 'TEST: Positionsnummer'; end if;
  perform pos_tauschen('auftragsposition', '00000000-0000-0000-0087-0000000000b1', '00000000-0000-0000-0087-0000000000b3');
  if (select string_agg(bezeichnung || pos, ',' order by pos) from auftragsposition where auftrag_id = '00000000-0000-0000-0087-0000000000a1') <> 'Sieben1,Zwei2,Öl7' then raise exception 'TEST: Tausch'; end if;
  insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0087-0000000000a2', '00000000-0000-0000-0087-000000000001');
  insert into auftragsposition (id, auftrag_id, pos, bezeichnung, menge, einzelpreis_netto) values ('00000000-0000-0000-0087-0000000000b4', '00000000-0000-0000-0087-0000000000a2', 1, 'anderer Auftrag', 1, 1);
  if (select pos from auftragsposition where id = '00000000-0000-0000-0087-0000000000b4') <> 1 then raise exception 'TEST: Nummer je Auftrag'; end if;
  begin perform pos_tauschen('auftragsposition', '00000000-0000-0000-0087-0000000000b1', '00000000-0000-0000-0087-0000000000b4'); raise exception 'TEST: Tausch zwischen Aufträgen'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  begin perform pos_tauschen('kunde', '00000000-0000-0000-0087-0000000000b1', '00000000-0000-0000-0087-0000000000b2'); raise exception 'TEST: Tausch fremde Tabelle'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  delete from auftragsposition where id in ('00000000-0000-0000-0087-0000000000b2', '00000000-0000-0000-0087-0000000000b3');
  -- HU: ein Fehler in der zweiten Zeile nimmt alles zurück
  begin perform hu_abrechnen(pg_temp.kopf('S1'), jsonb_build_array(pg_temp.zeile('HU-A 87', f1, 'auftrag', a1), pg_temp.zeile('X', null, 'zuordnen'))); raise exception 'TEST: unvollständig angenommen';
  exception when raise_exception then if sqlerrm not like '%noch keinem Fahrzeug zugeordnet%' then raise; end if; end;
  if exists (select 1 from wareneingang where rechnung_lieferant_nr = 'S1') or exists (select 1 from hu_pruefung where sammelrechnung_nr = 'S1') or (select count(*) from auftragsposition where auftrag_id = '00000000-0000-0000-0087-0000000000a1') <> 1 then raise exception 'TEST: Reste nach Abbruch'; end if;
  j := hu_abrechnen(pg_temp.kopf('S1'), jsonb_build_array(pg_temp.zeile('HU-A 87', f1, 'auftrag', a1), pg_temp.zeile('HU-B 87', f2, 'neu'), pg_temp.zeile('FREMD', null, 'nicht'), pg_temp.zeile('AUS', null, 'nicht', '{"an":false}')));
  if j ->> 'pruefungen' <> '3' or (select count(*) from wareneingang_position where wareneingang_id = (j ->> 'wareneingang_id')::uuid) <> 4 or (select status::text || beleg_netto || beleg_brutto from wareneingang where id = (j ->> 'wareneingang_id')::uuid) <> 'gebucht400.00476.00' then raise exception 'TEST: Ergebnis %', j; end if;
  if (select count(*) from auftragsposition where auftrag_id = '00000000-0000-0000-0087-0000000000a1' and einzelpreis_netto = 120 and ek_netto = 100) <> 1 or (select count(*) from auftrag where fahrzeug_id = f2::uuid and status = 'fertig') <> 1 then raise exception 'TEST: Positionen'; end if;
  if (select naechste_hu from fahrzeug where id = f1::uuid) <> '2028-12-01' or (select naechste_hu from fahrzeug where id = f2::uuid) <> '2090-01-01' then raise exception 'TEST: nächste HU'; end if;
  if (select string_agg(status || coalesce(vk_netto::text, '-'), ',' order by status, kennzeichen) from hu_pruefung where sammelrechnung_nr = 'S1') <> 'berechnet120.00,berechnet120.00,nicht_berechnen-' then raise exception 'TEST: Prüfungen'; end if;
  -- zweiter Versuch: nichts doppelt
  begin perform hu_abrechnen(pg_temp.kopf('S1') || '{"buchen":false}', jsonb_build_array(pg_temp.zeile('HU-A 87', f1, 'auftrag', a1))); raise exception 'TEST: doppelt angenommen';
  exception when raise_exception then if sqlerrm not like '%schon übernommen%' then raise; end if; end;
  if (select count(*) from auftragsposition where auftrag_id = '00000000-0000-0000-0087-0000000000a1') <> 2 then raise exception 'TEST: HU doppelt im Auftrag'; end if;
  -- abgeschlossener Auftrag
  update auftrag set status = 'storniert' where id = '00000000-0000-0000-0087-0000000000a1';
  begin perform hu_abrechnen(pg_temp.kopf('S2'), jsonb_build_array(pg_temp.zeile('HU-A 87', f1, 'auftrag', a1))); raise exception 'TEST: abgeschlossener Auftrag';
  exception when raise_exception then if sqlerrm not like '%inzwischen abgeschlossen%' then raise; end if; end;
end $$;
-- nicht freigeschaltet: sieht und ändert nichts
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000087a2","email":"fremd087@example.org","role":"authenticated"}';
do $$ begin
  begin perform menge_plus('auftragsposition', '00000000-0000-0000-0087-0000000000b1'); raise exception 'TEST: fremdes Konto ändert Menge'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  begin perform hu_abrechnen(pg_temp.kopf('S3'), jsonb_build_array(pg_temp.zeile('Y', null, 'nicht'))); raise exception 'TEST: fremdes Konto rechnet ab'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if to_regrole('anon') is not null and (has_function_privilege('anon', 'public.hu_abrechnen(jsonb,jsonb)', 'execute') or has_function_privilege('anon', 'public.menge_plus(text,uuid)', 'execute') or has_function_privilege('anon', 'public.pos_tauschen(text,uuid,uuid)', 'execute') or has_function_privilege('anon', 'public.auftrag_notiz(uuid,text)', 'execute')) then raise exception 'TEST: anon'; end if;
end $$;
rollback;
