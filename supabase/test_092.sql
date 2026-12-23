-- 092: Halterwechsel, Zuordnung von HU-Prüfung, Nachricht und Reifen; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0092-0000000000b1', 'ma92@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0092-0000000000b1', 'ma92@example.org', 'mitarbeiter') on conflict do nothing;
insert into kunde (id, nachname) values ('00000000-0000-0000-0092-0000000000a1', 'Vorbesitzer'), ('00000000-0000-0000-0092-0000000000a2', 'Käufer');
insert into fahrzeug (id, kunde_id, kennzeichen, fin) values ('00000000-0000-0000-0092-0000000000f1', '00000000-0000-0000-0092-0000000000a1', 'RO-HW 92', 'WVWZZZ1KZAW092092'), ('00000000-0000-0000-0092-0000000000f2', '00000000-0000-0000-0092-0000000000a2', 'RO-HW 93', null);
insert into auftrag (id, kunde_id, fahrzeug_id) values ('00000000-0000-0000-0092-0000000000c1', '00000000-0000-0000-0092-0000000000a1', '00000000-0000-0000-0092-0000000000f1');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0092-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
do $$ declare s text; k text := '00000000-0000-0000-0092-0000000000'; neu uuid; zeile jsonb;
begin
  foreach s in array array[
    'ist schon bei|insert into fahrzeug (kunde_id, fin) values (''K a2'', ''WVWZZZ1KZAW092092'')',
    'ist schon bei|update fahrzeug set fin = ''WVWZZZ1KZAW092092'' where id = ''K f2''',
    'anderen Kunden|insert into reifeneinlagerung (kunde_id, fahrzeug_id, lagerplatz) values (''K a2'', ''K f1'', ''HW-1'')',
    'passt nicht zum Auftrag|insert into nachricht (kanal, kunde_id, auftrag_id, von, text) values (''kunde'', ''K a2'', ''K c1'', ''werkstatt'', ''x'')',
    'passt nicht zum Auftrag|insert into hu_pruefung (pruefdatum, pruefart, ek_netto, fahrzeug_id, kunde_id, auftrag_id) values (current_date, ''HU'', 1, ''K f2'', ''K a2'', ''K c1'')'] loop
    begin execute replace(split_part(s, '|', 2), 'K ', k); raise exception 'TEST: angenommen: %', s;
    exception when others then if sqlerrm like 'TEST:%' or strpos(sqlerrm, split_part(s, '|', 1)) = 0 then raise; end if; end;
  end loop;

  -- HU-Sammelrechnung: Auto des einen an den Auftrag des anderen geht nicht, richtig zugeordnet schon
  zeile := jsonb_build_object('an', true, 'ziel', 'auftrag', 'datum', current_date, 'kennzeichen', 'RO-HW 92', 'pruefart', 'HU', 'ek', 100, 'vk', 120, 'bezeichnung', 'HU', 'auftrag_id', k || 'c1');
  begin perform hu_abrechnen('{}', jsonb_build_array(zeile || jsonb_build_object('fahrzeug_id', k || 'f2'))); raise exception 'TEST: HU am falschen Auftrag';
  exception when others then if sqlerrm not like '%passt nicht zum Auftrag%' then raise; end if; end;
  perform hu_abrechnen('{}', jsonb_build_array(zeile || jsonb_build_object('fahrzeug_id', k || 'f1')));

  -- Halterwechsel: alten Eintrag stilllegen, dann geht die FIN beim Käufer; zurück geht es nicht mehr nebenher
  update fahrzeug set aktiv = false where id = (k || 'f1')::uuid;
  insert into fahrzeug (kunde_id, kennzeichen, fin) values ((k || 'a2')::uuid, 'RO-HW 92', 'WVWZZZ1KZAW092092') returning id into neu;
  begin update fahrzeug set aktiv = true where id = (k || 'f1')::uuid; raise exception 'TEST: FIN zweimal aktiv';
  exception when others then if sqlerrm not like '%ist schon bei%' then raise; end if; end;
  if (select kunde_id from auftrag where id = (k || 'c1')::uuid) <> (k || 'a1')::uuid then raise exception 'TEST: Historie gewandert'; end if;
  insert into nachricht (kanal, kunde_id, auftrag_id, von, text) values ('kunde', (k || 'a1')::uuid, (k || 'c1')::uuid, 'werkstatt', 'fertig');
end $$;
reset role;
-- Auch gleichzeitig oder an der Prüfung vorbei: der Index hält
do $$ begin
  update fahrzeug set aktiv = true where id = '00000000-0000-0000-0092-0000000000f1'; raise exception 'TEST: Index fehlt';
exception when unique_violation then null; end $$;
rollback;
