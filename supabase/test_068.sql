-- 068: Impressum, Widerruf, Vertragsbestätigung; keine bleibenden Testdaten
begin;
delete from mitarbeiter_zugang;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000068a1', 'chef068@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000068a1', 'chef068@example.org', 'chef');
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
update firma set steuernummer = 'GEHEIM68', iban = 'DE68GEHEIM', ust_id = 'DE068', widerruf_online = false;
insert into kunde (id, typ, nachname, email) values ('00000000-0000-0000-0068-000000000001', 'privat', 'Privat', 'p@example.org'), ('00000000-0000-0000-0068-000000000002', 'gewerbe', 'Firma', 'f@example.org');
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0068-0000000000a1', '00000000-0000-0000-0068-000000000001'), ('00000000-0000-0000-0068-0000000000a2', '00000000-0000-0000-0068-000000000002');
insert into freigabe (token, auftrag_id, text, betrag_netto) values
 ('00000000-0000-0000-0068-0000000000f0', '00000000-0000-0000-0068-0000000000a1', 'Aus', 10), ('00000000-0000-0000-0068-0000000000f1', '00000000-0000-0000-0068-0000000000a1', 'Bremse', 100),
 ('00000000-0000-0000-0068-0000000000f2', '00000000-0000-0000-0068-0000000000a2', 'Gewerbe', 100), ('00000000-0000-0000-0068-0000000000f3', '00000000-0000-0000-0068-0000000000a1', 'Alte App', 100);

select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $$ declare f text; begin
  if impressum_angaben()::text like '%GEHEIM%' or impressum_angaben() ->> 'ust_id' <> 'DE068' then raise exception 'TEST: Impressum falsch'; end if;
  if (freigabe_beauftragen('00000000-0000-0000-0068-0000000000f0', 'P', true) ->> 'aktiv')::boolean then raise exception 'TEST: Widerruf trotz ausgeschaltet'; end if;
  foreach f in array array['select bestaetigung_holen(''widerruf'', gen_random_uuid())', 'select bestaetigung_freigeben(''widerruf'', gen_random_uuid())', 'select count(*) from widerruf', 'select count(*) from freigabe_vertrag'] loop
    begin execute f; raise exception 'TEST: anon darf %', f; exception when insufficient_privilege then null; end;
  end loop;
end $$;
reset role;
update firma set widerruf_online = true;
set local role anon;
do $$ declare j jsonb; w jsonb; w2 jsonb; i int; a text[]; begin
  j := freigabe_vertrag_lesen('00000000-0000-0000-0068-0000000000f1');
  if not (j ->> 'aktiv')::boolean or not (j ->> 'hat_email')::boolean then raise exception 'TEST: Belehrung fehlt'; end if;
  j := freigabe_beauftragen('00000000-0000-0000-0068-0000000000f1', 'Petra P', true);
  if not (j ->> 'sofort_beginn')::boolean or (j ->> 'frist_bis')::date <> (now() at time zone 'Europe/Berlin')::date + 14 then raise exception 'TEST: Vertrag falsch %', j; end if;
  if (freigabe_beauftragen('00000000-0000-0000-0068-0000000000f2', 'F', false) ->> 'aktiv')::boolean then raise exception 'TEST: Gewerbekunde mit Widerruf'; end if;
  perform freigabe_entscheiden('00000000-0000-0000-0068-0000000000f3', true, 'P');
  j := freigabe_vertrag_lesen('00000000-0000-0000-0068-0000000000f3');
  if not (j ->> 'aktiv')::boolean or (j ->> 'sofort_beginn')::boolean then raise exception 'TEST: alte App ohne Vertragssatz'; end if;

  w := widerruf_erklaeren('Petra P', 'Auftrag 1', 'p@example.org', '00000000-0000-0000-0068-0000000000f1');
  w2 := widerruf_erklaeren('Petra P', 'Auftrag 1', 'p@example.org', '00000000-0000-0000-0068-0000000000f1');
  if w ->> 'id' <> w2 ->> 'id' then raise exception 'TEST: doppelter Widerruf'; end if;
  foreach a slice 1 in array array[['', 'x', 'a@b.de'], ['x', '', 'a@b.de'], ['x', 'x', 'kaputt'], ['x', 'siehe www.werbung.de', 'a@b.de'], ['x', 'x', 'a@b.de, c@d.de']] loop
    begin perform widerruf_erklaeren(a[1], a[2], a[3]); raise exception 'TEST: angenommen %', a; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  end loop;
  for i in 1..5 loop perform widerruf_erklaeren('Viel', 'x' || i, 'viel@example.org'); end loop;
  begin perform widerruf_erklaeren('Viel', 'x6', 'VIEL@example.org'); raise exception 'TEST: keine Bremse'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  -- Unbekannter Link: Widerruf zählt trotzdem
  if widerruf_erklaeren('Fremd', 'Auftrag 9', 'fremd@example.org', gen_random_uuid()) ->> 'id' is null then raise exception 'TEST: Widerruf abgelehnt'; end if;
end $$;
reset role;
do $$ declare i uuid; j jsonb; begin
  if (select count(*) from meldung where art = 'widerruf' and text like 'Petra P%') <> 1 then raise exception 'TEST: Meldung'; end if;
  select id into i from widerruf where name = 'Petra P';
  if (select kunde_id from widerruf where id = i) is distinct from '00000000-0000-0000-0068-000000000001' then raise exception 'TEST: Kunde nicht zugeordnet'; end if;
  set local role service_role;
  j := bestaetigung_holen('widerruf', i);
  if j ->> 'an' <> 'p@example.org' or j -> 'firma' ->> 'name' is null then raise exception 'TEST: Bestätigung %', j; end if;
  if bestaetigung_holen('widerruf', i) is not null then raise exception 'TEST: zweite Mail möglich'; end if;
  perform bestaetigung_freigeben('widerruf', i);
  if bestaetigung_holen('widerruf', i) is null then raise exception 'TEST: nach Fehler gesperrt'; end if;
  j := bestaetigung_holen('auftrag', '00000000-0000-0000-0068-0000000000f1');
  if (j ->> 'brutto')::numeric <> 119 or bestaetigung_holen('auftrag', '00000000-0000-0000-0068-0000000000f1') is not null then raise exception 'TEST: Auftragsbestätigung %', j; end if;
  if bestaetigung_holen('auftrag', '00000000-0000-0000-0068-0000000000f2') is not null then raise exception 'TEST: Gewerbe bestätigt'; end if;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000068a1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$ declare i uuid; begin
  select id into i from widerruf where name = 'Petra P';
  if i is null then raise exception 'TEST: Mitarbeiter sieht Widerruf nicht'; end if;
  begin update widerruf set name = 'X' where id = i; raise exception 'TEST: Widerruf fälschbar'; exception when insufficient_privilege then null; end;
  begin update widerruf set status = 'erledigt' where id = i; raise exception 'TEST: ohne Ergebnis erledigt'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  update widerruf set status = 'erledigt', ergebnis = 'Storniert' where id = i;
  begin update widerruf set ergebnis = 'anders' where id = i; raise exception 'TEST: Nachweis änderbar'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  begin delete from widerruf where id = i; raise exception 'TEST: löschbar'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update kunde set anonymisiert_am = now() where id = '00000000-0000-0000-0068-000000000001';
do $$ begin
  if exists (select 1 from widerruf where name = 'Petra P' or email = 'p@example.org') then raise exception 'TEST: Name bleibt nach Löschung'; end if;
end $$;
rollback;
