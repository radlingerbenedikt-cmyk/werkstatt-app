-- 116: Endkontrolle und Terminerinnerung; keine bleibenden Testdaten
begin;
insert into firma (name) select 'Test 116' where not exists (select 1 from firma);
update firma set termin_erinnerung = true;
insert into kunde (id, nachname, email) values ('00000000-0000-0000-0116-0000000000d1', 'Morgen 116', 'm116@example.org'), ('00000000-0000-0000-0116-0000000000d2', 'Ohne Mail 116', null);
insert into kunde (id, nachname, email, erinnerung_ok) values ('00000000-0000-0000-0116-0000000000d3', 'Will nicht 116', 'n116@example.org', false);
insert into auftrag (id, kunde_id, kundenwunsch, termin, erstellt_am) select ('00000000-0000-0000-0116-0000000000a' || n)::uuid, ('00000000-0000-0000-0116-0000000000d' || k)::uuid, 'T116',
  (((now() at time zone 'Europe/Berlin')::date + tag) + time '09:00') at time zone 'Europe/Berlin', now() - alt
  from (values (1, 1, 1, interval '3 days'), (2, 2, 1, interval '3 days'), (3, 3, 1, interval '3 days'), (4, 1, 2, interval '3 days'), (5, 1, 1, interval '1 hour')) v (n, k, tag, alt);
do $$ declare e jsonb; s text; begin
  update auftrag set status = 'fertig', endkontrolle = '{"punkte":[{"text":" Probefahrt ","stand":"ok","boese":1},{"text":"Drehmoment","stand":"entfaellt"}],"von":"jemand anderes","am":"2020-01-01"}' where id = '00000000-0000-0000-0116-0000000000a4';
  select endkontrolle into e from auftrag where id = '00000000-0000-0000-0116-0000000000a4';
  if e ->> 'von' = 'jemand anderes' or (e ->> 'am')::timestamptz < now() - interval '1 minute' or e -> 'punkte' <> '[{"text":"Probefahrt","stand":"ok"},{"text":"Drehmoment","stand":"entfaellt"}]' then raise exception 'TEST: Endkontrolle %', e; end if;
  update auftrag set endkontrolle = jsonb_build_object('punkte', e -> 'punkte', 'am', now() - interval '2 hours') where id = '00000000-0000-0000-0116-0000000000a4';
  if (select (endkontrolle ->> 'am')::timestamptz from auftrag where id = '00000000-0000-0000-0116-0000000000a4') > now() - interval '1 hour' then raise exception 'TEST: Zeit vom Handy'; end if;
  foreach s in array array['{"punkte":[]}', '{"punkte":[{"text":"x","stand":""}]}', '{"punkte":[{"text":"","stand":"ok"}]}', '{"punkte":"x"}', '{}', '[]', '{"punkte":["x"]}'] loop
    begin update auftrag set endkontrolle = s::jsonb where id = '00000000-0000-0000-0116-0000000000a1'; raise exception 'TEST: angenommen %', s; exception when check_violation then null; end;
  end loop;
  begin update firma set endkontrolle = array_fill('x'::text, array[21]); raise exception 'TEST: Liste zu lang'; exception when check_violation then null; end;
end $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then return; end if;
  if has_function_privilege('authenticated', 'public.termine_erinnern_holen(int)', 'execute') or has_function_privilege('anon', 'public.termin_erinnert_melden(uuid, timestamptz, text, text, text, text)', 'execute') then raise exception 'TEST: Rechte'; end if;
end $$;
do $$ declare j jsonb; t timestamptz := (select termin from auftrag where id = '00000000-0000-0000-0116-0000000000a1'); begin
  j := termine_erinnern_holen(100);
  if (select count(*) from jsonb_array_elements(j -> 'termine') x where x ->> 'auftrag' like '00000000-0000-0000-0116-%') <> 1 or not (j -> 'termine') @> '[{"auftrag":"00000000-0000-0000-0116-0000000000a1","email":"m116@example.org"}]' then raise exception 'TEST: wer %', j; end if;
  if termine_erinnern_holen(100) -> 'termine' @> '[{"auftrag":"00000000-0000-0000-0116-0000000000a1"}]' then raise exception 'TEST: doppelt'; end if;
  perform termin_erinnert_melden('00000000-0000-0000-0116-0000000000a1', t, 'm116@example.org', 'B', 'T', 'Postfach voll');
  update werkstatt_intern.termin_erinnert set am = now() - interval '11 minutes' where auftrag_id = '00000000-0000-0000-0116-0000000000a1';
  if not termine_erinnern_holen(100) -> 'termine' @> '[{"auftrag":"00000000-0000-0000-0116-0000000000a1"}]' then raise exception 'TEST: zweiter Versuch'; end if;
  perform termin_erinnert_melden('00000000-0000-0000-0116-0000000000a1', t, 'm116@example.org', 'B', 'T'); perform termin_erinnert_melden('00000000-0000-0000-0116-0000000000a1', t, 'm116@example.org', 'B', 'T');
  if (select string_agg(status, ',' order by id) from kunde_nachricht where kunde_id = '00000000-0000-0000-0116-0000000000d1') <> 'fehler,gesendet' then raise exception 'TEST: Verlauf'; end if;
  update werkstatt_intern.termin_erinnert set am = now() - interval '1 day';
  if termine_erinnern_holen(100) -> 'termine' @> '[{"auftrag":"00000000-0000-0000-0116-0000000000a1"}]' then raise exception 'TEST: nach Erfolg noch einmal'; end if;
  update firma set termin_erinnerung = false;
  if termine_erinnern_holen(100) <> '{"an":false,"termine":[]}' then raise exception 'TEST: ausgeschaltet'; end if;
end $$;
rollback;
