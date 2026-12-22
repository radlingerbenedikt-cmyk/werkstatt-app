-- 077: Durchsicht und Zusatzangebote; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000077a1', 'helfer077@example.org'), ('00000000-0000-0000-0000-0000000077a2', 'fremd077@example.org'), ('00000000-0000-0000-0000-0000000077a3', 'chef077@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000077a1', 'helfer077@example.org', 'mitarbeiter'), ('00000000-0000-0000-0000-0000000077a3', 'chef077@example.org', 'chef');
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0077-000000000001', 'privat', 'Pruef077');
insert into fahrzeug (id, kunde_id, kennzeichen) values ('00000000-0000-0000-0077-000000000002', '00000000-0000-0000-0077-000000000001', 'T-ES 77');
insert into auftrag (id, kunde_id, fahrzeug_id) values ('00000000-0000-0000-0077-000000000003', '00000000-0000-0000-0077-000000000001', '00000000-0000-0000-0077-000000000002');
insert into ticket (titel, beschreibung, kunde_id) values ('Frau Pruef077 ruft an', 'vertraulich077', '00000000-0000-0000-0077-000000000001');
create temp table ang077 as select '[{"id":"00000000-0000-0000-0077-0000000000a1","punkt":"wischer_vorn","stufe":"jetzt","text":"Wischer","netto":33.61,"antwort":"ja"},
  {"id":"00000000-0000-0000-0077-0000000000a2","punkt":"batterie","stufe":"bald","text":"Batterie","netto":100,"antwort":"spaeter"},
  {"id":"00000000-0000-0000-0077-0000000000a3","punkt":"oel","stufe":"bald","text":"Öl","netto":50,"antwort":"nein"}]'::jsonb j;
grant select on ang077 to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000077a2","email":"fremd077@example.org","role":"authenticated"}';
do $$ begin
  begin perform check_speichern('00000000-0000-0000-0077-000000000003', 'annahme', '{}', '[]'); raise exception 'TEST: fremdes Konto speichert'; exception when others then if sqlerrm like 'TEST%' then raise; end if; end;
  begin perform zusatzangebot_setzen('oel', 10); raise exception 'TEST: fremdes Konto setzt Preise'; exception when others then if sqlerrm like 'TEST%' then raise; end if; end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000077a1","email":"helfer077@example.org","role":"authenticated"}';
do $$ declare o uuid := '00000000-0000-0000-0077-000000000003'; j jsonb := (select j from ang077); r jsonb; begin
  r := check_speichern(o, 'annahme', '{"wischer_vorn":{"s":"jetzt","notiz":"Notiz077"}}', j);
  r := check_speichern(o, 'annahme', '{"wischer_vorn":{"s":"jetzt","notiz":"Notiz077"}}', j);   -- zweite Übertragung
  if (select count(*) from auftragsposition where auftrag_id = o) <> 1 or (select einzelpreis_netto from auftragsposition where auftrag_id = o) <> 33.61 then raise exception 'TEST: Zusage nicht genau einmal im Auftrag'; end if;
  if (select count(*) from freigabe where auftrag_id = o and status = 'offen' and betrag_netto = 100) <> 1 then raise exception 'TEST: Freigabe nicht genau einmal'; end if;
  if jsonb_array_length(r -> 'angebote') <> 3 or r ->> 'erstellt_von' <> 'helfer077@example.org' then raise exception 'TEST: Durchsicht unvollständig: %', r; end if;
  -- Zusage umdrehen geht nicht, weglassen auch nicht
  r := check_speichern(o, 'annahme', '{}', jsonb_set(j, '{0,antwort}', '"nein"'));
  if not r -> 'angebote' @> '[{"punkt":"wischer_vorn","antwort":"ja"}]' then raise exception 'TEST: Zusage umgedreht'; end if;
  r := check_speichern(o, 'annahme', '{}', '[]');
  if jsonb_array_length(r -> 'angebote') <> 2 then raise exception 'TEST: Zusage verschwunden: %', r; end if;
  begin perform check_speichern(o, 'werkstatt', '{}', '[{"id":"00000000-0000-0000-0077-0000000000b1","punkt":"oel","text":"Öl","antwort":"ja"}]'); raise exception 'TEST: Ja ohne Preis'; exception when others then if sqlerrm not like '%fehlt der Preis%' then raise; end if; end;
  begin perform check_speichern(o, 'werkstatt', '{}', '[{"id":"00000000-0000-0000-0077-0000000000b1","punkt":"oel","text":"Öl","netto":-5,"antwort":"ja"}]'); raise exception 'TEST: negativer Preis'; exception when others then if sqlerrm not like '%über 0%' then raise; end if; end;
  begin update fahrzeugcheck set punkte = '{}'; raise exception 'TEST: direktes Ändern'; exception when insufficient_privilege then null; end;
  begin insert into fahrzeugcheck (auftrag_id, art) values (o, 'werkstatt'); raise exception 'TEST: direktes Anlegen'; exception when insufficient_privilege then null; end;
  begin delete from fahrzeugcheck; raise exception 'TEST: direktes Löschen'; exception when insufficient_privilege then null; end;
  perform check_speichern(o, 'annahme', '{"wischer_vorn":{"s":"jetzt","notiz":"Notiz077"}}', j);
  update auftrag set unterschrieben_am = now(), unterschrift_name = 'X' where id = o;
  r := check_speichern(o, 'annahme', '{}', '[]');
  if r -> 'punkte' = '{}' then raise exception 'TEST: Durchsicht nach der Unterschrift geändert'; end if;
  perform check_speichern(o, 'werkstatt', '{"bremse_vorn":{"s":"jetzt"}}', '[]');
  perform zusatzangebot_setzen('oel', 10); perform zusatzangebot_setzen('oel', 12);
  if (select netto from zusatzangebot where punkt = 'oel') <> 12 then raise exception 'TEST: Standardpreis'; end if;
  perform zusatzangebot_setzen('oel', null);
  if exists (select 1 from zusatzangebot where punkt = 'oel') then raise exception 'TEST: Standardpreis nicht entfernt'; end if;
end $$;
reset role;
do $$ declare r jsonb; begin
  if has_table_privilege('anon', 'fahrzeugcheck', 'SELECT') or has_function_privilege('anon', 'public.check_speichern(uuid,text,jsonb,jsonb)', 'EXECUTE') then raise exception 'TEST: öffentlich erreichbar'; end if;
  update auftrag set status = 'storniert' where id = '00000000-0000-0000-0077-000000000003';
end $$;
set local role authenticated;
do $$ begin
  perform check_speichern('00000000-0000-0000-0077-000000000003', 'werkstatt', '{}', '[]'); raise exception 'TEST: abgeschlossener Auftrag';
exception when others then if sqlerrm like 'TEST%' then raise; end if; end $$;
reset role;
-- Anonymisieren entfernt Notizen und Ticketinhalte, auch im Protokoll
select werkstatt_intern.trigger_schalten(false);
select werkstatt_intern.kunde_leeren('00000000-0000-0000-0077-000000000001');
select werkstatt_intern.trigger_schalten(true);
do $$ begin
  if exists (select 1 from fahrzeugcheck where punkte::text like '%077%') then raise exception 'TEST: Notiz bleibt nach dem Löschen'; end if;
  if exists (select 1 from ticket where titel like '%077%' or beschreibung is not null) then raise exception 'TEST: Ticket bleibt nach dem Löschen'; end if;
  if exists (select 1 from audit_log where coalesce(alt::text, '') || coalesce(neu::text, '') ~ 'vertraulich077|Notiz077|Frau Pruef077') then raise exception 'TEST: Protokoll enthält gelöschte Texte'; end if;
end $$;
rollback;
