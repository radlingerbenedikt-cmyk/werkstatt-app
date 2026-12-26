-- 106: Aufträge zusammenführen; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0106-0000000000b1', 'mit106@example.org');
insert into mitarbeiter_zugang (user_id, email) values ('00000000-0000-0000-0106-0000000000b1', 'mit106@example.org') on conflict do nothing;
insert into kunde (id, nachname) values ('00000000-0000-0000-0106-00000000000a', 'Test106'), ('00000000-0000-0000-0106-00000000000b', 'Fremd106');
insert into fahrzeug (id, kunde_id, kennzeichen) values ('00000000-0000-0000-0106-0000000000fa', '00000000-0000-0000-0106-00000000000a', 'RO-T 106'), ('00000000-0000-0000-0106-0000000000fb', '00000000-0000-0000-0106-00000000000a', 'RO-T 107');
insert into auftrag (id, kunde_id, fahrzeug_id, status, kundenwunsch, kostengrenze, interne_notiz) values
  ('00000000-0000-0000-0106-0000000000d1', '00000000-0000-0000-0106-00000000000a', '00000000-0000-0000-0106-0000000000fa', 'in_arbeit', 'Inspektion', null, 'alt'),
  ('00000000-0000-0000-0106-0000000000d2', '00000000-0000-0000-0106-00000000000a', '00000000-0000-0000-0106-0000000000fa', 'angenommen', 'Bremse quietscht', 350.5, null),
  ('00000000-0000-0000-0106-0000000000d3', '00000000-0000-0000-0106-00000000000a', '00000000-0000-0000-0106-0000000000fb', 'angenommen', 'anderes Auto', null, null),
  ('00000000-0000-0000-0106-0000000000d4', '00000000-0000-0000-0106-00000000000a', '00000000-0000-0000-0106-0000000000fa', 'angenommen', 'mit Freigabe', null, null);
insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz) values
  ('00000000-0000-0000-0106-0000000000d1', 1, 'Inspektion', 1, 'Stk', 100, 19), ('00000000-0000-0000-0106-0000000000d1', 2, 'Öl', 4, 'l', 10, 19),
  ('00000000-0000-0000-0106-0000000000d2', 1, 'Belag', 1, 'Satz', 60, 19), ('00000000-0000-0000-0106-0000000000d2', 2, 'Einbau', 1.5, 'Std', 90, 19);
insert into auftrag_zeit (auftrag_id, start) values ('00000000-0000-0000-0106-0000000000d2', now() - interval '1 hour');
insert into nachricht (kanal, auftrag_id, von, text) values ('team', '00000000-0000-0000-0106-0000000000d2', 'werkstatt', 'bleibt hier');
insert into freigabe (auftrag_id, text, betrag_netto) values ('00000000-0000-0000-0106-0000000000d4', 'Mehr', 50);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0106-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
do $$ declare j jsonb; t text; begin
  foreach t in array array['d1', 'd3', 'd4'] loop      -- derselbe, anderes Auto, mit Freigabe
    begin perform auftrag_zusammenfuehren('00000000-0000-0000-0106-0000000000d1', ('00000000-0000-0000-0106-0000000000' || t)::uuid); raise exception 'TEST: % angenommen', t; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  end loop;
  j := auftrag_zusammenfuehren('00000000-0000-0000-0106-0000000000d1', '00000000-0000-0000-0106-0000000000d2');
  if (j ->> 'positionen')::int <> 2 then raise exception 'TEST: Anzahl %', j; end if;
  begin perform auftrag_zusammenfuehren('00000000-0000-0000-0106-0000000000d1', '00000000-0000-0000-0106-0000000000d2'); raise exception 'TEST: zweimal'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
end $$;
reset role;
do $$ begin
  if (select string_agg(pos || ' ' || bezeichnung, ', ' order by pos) from auftragsposition where auftrag_id = '00000000-0000-0000-0106-0000000000d1') <> '1 Inspektion, 2 Öl, 3 Belag, 4 Einbau' then raise exception 'TEST: Reihenfolge'; end if;
  if (select sum(menge * einzelpreis_netto) from auftragsposition where auftrag_id = '00000000-0000-0000-0106-0000000000d1') <> 335 then raise exception 'TEST: Summe'; end if;
  if (select count(*) from auftrag_zeit where auftrag_id = '00000000-0000-0000-0106-0000000000d1' and ende is not null) <> 1 then raise exception 'TEST: Zeit'; end if;
  if (select status::text from auftrag where id = '00000000-0000-0000-0106-0000000000d2') <> 'storniert' or (select interne_notiz from auftrag where id = '00000000-0000-0000-0106-0000000000d2') not like '%Zusammengeführt in%' then raise exception 'TEST: Verweis'; end if;
  if (select interne_notiz from auftrag where id = '00000000-0000-0000-0106-0000000000d1') not like 'alt%Bremse quietscht%350,5%' then raise exception 'TEST: Notiz %', (select interne_notiz from auftrag where id = '00000000-0000-0000-0106-0000000000d1'); end if;
  if (select count(*) from nachricht where auftrag_id = '00000000-0000-0000-0106-0000000000d2') <> 1 then raise exception 'TEST: Chat verschoben'; end if;
  if has_function_privilege('anon', 'public.auftrag_zusammenfuehren(uuid,uuid)', 'execute') then raise exception 'TEST: anon darf'; end if;
end $$;
rollback;
