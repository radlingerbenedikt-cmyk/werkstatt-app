-- 085: Kundendaten vollständig löschen; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000085a1', 'chef085@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000085a1', 'chef085@example.org', 'chef');
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, typ, vorname, nachname, email) values
 ('00000000-0000-0000-0085-000000000001', 'privat', 'Qelma', 'Restlos', 'qelma@example.org'), ('00000000-0000-0000-0085-000000000002', 'privat', 'Otto', 'Bleibt', 'otto085@example.org'),
 ('00000000-0000-0000-0085-000000000004', 'privat', 'Fam', 'Geteilt', 'familie085@example.org'), ('00000000-0000-0000-0085-000000000005', 'privat', 'Fam', 'Zweite', 'familie085@example.org');
insert into fahrzeug (id, kunde_id, kennzeichen, fin) values ('00000000-0000-0000-0085-0000000000f1', '00000000-0000-0000-0085-000000000001', 'QE-L 850', 'WVWZZZ1KZ6W085085');
insert into auftrag (id, kunde_id, fahrzeug_id, kundenwunsch) values ('00000000-0000-0000-0085-0000000000a1', '00000000-0000-0000-0085-000000000001', '00000000-0000-0000-0085-0000000000f1', 'Qelma hört Klappern'),
 ('00000000-0000-0000-0085-0000000000a2', '00000000-0000-0000-0085-000000000002', null, 'Ottos Wunsch');
insert into widerruf (name, vertrag, email, kunde_id) values ('Qelma Restlos', 'Bremse', 'qelma@example.org', '00000000-0000-0000-0085-000000000001'), ('Qelma', 'Öl', ' QELMA@example.org', null), ('Otto', 'Öl', 'otto085@example.org', null), ('Fam', 'Öl', 'familie085@example.org', null);
insert into rechnung (id, kunde_id, leistungsdatum) values ('00000000-0000-0000-0085-0000000000e1', '00000000-0000-0000-0085-000000000002', current_date);
insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values ('00000000-0000-0000-0085-0000000000e1', 1, 'Arbeit', 1, 100, 19);
insert into rechnung_versand (art, empfaenger, betreff, text, status, auftrag_id, rechnung_id, gesendet_am) values
 ('annahme', 'qelma@example.org', 'Annahme', 'Hallo Qelma', 'gesendet', '00000000-0000-0000-0085-0000000000a1', null, now()), ('chat', 'Qelma@example.org', 'Nachricht', 'Hallo Qelma', 'gesendet', null, null, now()),
 ('chat', 'otto085@example.org', 'Nachricht', 'Hallo Otto', 'gesendet', null, null, now()), ('chat', 'familie085@example.org', 'Nachricht', 'Hallo Fam', 'gesendet', null, null, now()),
 ('rechnung', 'qelma@example.org', 'Rechnung', 'Mail zur Rechnung', 'gesendet', null, '00000000-0000-0000-0085-0000000000e1', now()), ('test', 'uralt085@example.org', 'Uralt', 'Uralt', 'gesendet', null, null, now() - interval '12 years');
insert into nachricht (kanal, auftrag_id, von, text) values ('team', '00000000-0000-0000-0085-0000000000a1', 'werkstatt', 'Qelma hat angerufen'), ('team', '00000000-0000-0000-0085-0000000000a2', 'werkstatt', 'Otto hat angerufen');
insert into meldung (art, titel, text) values ('termin', 'Neue Terminanfrage: QE-L 850', 'ohne Verweis');
insert into hu_pruefung (pruefstelle, pruefdatum, kennzeichen, fin, fahrzeug_id, notiz, pruefart, ek_netto) values ('DEKRA', current_date, 'QE-L 850', 'WVWZZZ1KZ6W085085', '00000000-0000-0000-0085-0000000000f1', 'Qelma', 'HU', 50);
insert into reifeneinlagerung (kunde_id, lagerplatz, zustand_notiz, status) values ('00000000-0000-0000-0085-000000000001', 'A1', 'Qelma', 'ausgelagert');
insert into auftrag_zeit (auftrag_id, start, ende, notiz) values ('00000000-0000-0000-0085-0000000000a1', now() - interval '2 hours', now() - interval '1 hour', 'Qelma wartet');
insert into leihwagen (id, kennzeichen, km_stand) values ('00000000-0000-0000-0085-0000000000c1', 'TS-L 85', 1);
insert into leihvertrag (leihwagen_id, kunde_id, von, bis, fahrer_name, notiz) values ('00000000-0000-0000-0085-0000000000c1', '00000000-0000-0000-0085-000000000001', now() - interval '12 years', now() - interval '12 years' + interval '1 day', 'Qelma Restlos', 'Qelma');
update leihvertrag set status = 'storniert' where kunde_id = '00000000-0000-0000-0085-000000000001';
update auftrag set status = 'storniert', annahme_am = now() - interval '12 years' where id = '00000000-0000-0000-0085-0000000000a1';

select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-0000-0000-0000000085a1', 'role', 'authenticated', 'iat', extract(epoch from now())::bigint, 'amr', jsonb_build_array(jsonb_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text, true);
set local role authenticated;
do $$ begin
  if jsonb_array_length(kunde_auskunft('00000000-0000-0000-0085-000000000001') -> 'widerrufe') is distinct from 1 then raise exception 'TEST: Widerruf fehlt in der Auskunft'; end if;
  perform kunde_anonymisieren('00000000-0000-0000-0085-000000000001', 'Wunsch');
  perform kunde_anonymisieren('00000000-0000-0000-0085-000000000004', 'Wunsch');
end $$;
reset role;
do $$ declare s text; begin
  if exists (select 1 from widerruf where name like 'Qelma%' or email ilike '%qelma%') then raise exception 'TEST: Widerruf bleibt'; end if;
  if (select count(*) from widerruf where name in ('Otto', 'Fam')) <> 2 then raise exception 'TEST: fremder Widerruf geleert'; end if;
  if (select count(*) from rechnung_versand where empfaenger ilike 'qelma%') <> 1 then raise exception 'TEST: E-Mail-Verlauf: nur die Mail zur Rechnung bleibt'; end if;
  if exists (select 1 from rechnung_versand where text like 'Hallo Qelma%') then raise exception 'TEST: Mailtext bleibt'; end if;
  if (select count(*) from rechnung_versand where text in ('Hallo Otto', 'Hallo Fam')) <> 2 then raise exception 'TEST: fremde Mail geleert'; end if;
  if (select string_agg(text, ',') from nachricht where kanal = 'team' and text like '%angerufen') <> 'Otto hat angerufen' then raise exception 'TEST: Teamnachricht'; end if;
  if exists (select 1 from meldung where text like '%Qelma%' or titel like '%QE-L 850%') then raise exception 'TEST: Hinweis bleibt'; end if;
  if exists (select 1 from hu_pruefung where kennzeichen = 'QE-L 850' or fin = 'WVWZZZ1KZ6W085085' or notiz = 'Qelma') then raise exception 'TEST: HU-Liste'; end if;
  if exists (select 1 from reifeneinlagerung where zustand_notiz = 'Qelma') or exists (select 1 from leihvertrag where notiz = 'Qelma') or exists (select 1 from auftrag_zeit where notiz like 'Qelma%') then raise exception 'TEST: Notiz bleibt'; end if;
  select string_agg(tabelle, ',') into s from audit_log where tabelle in ('hu_pruefung', 'reifeneinlagerung', 'auftrag_zeit') and (coalesce(alt, '{}')::text || coalesce(neu, '{}')::text) ~ 'Qelma|QE-L 850|W085085';
  if s is not null then raise exception 'TEST: Rest im Protokoll: %', s; end if;
  if exists (select 1 from pg_trigger where tgenabled = 'D') then raise exception 'TEST: Schutztrigger noch aus'; end if;
end $$;

-- Löschfristen: Wunsch ohne Foto und Unterschrift, alter Schriftverkehr
set local role authenticated;
do $$ begin
  begin perform loeschfrist_setzen('schriftverkehr', 12); raise exception 'TEST: unter Mindestfrist'; exception when raise_exception then if sqlerrm not like 'Bitte 72%' then raise; end if; end;
  if loeschfrist_ausfuehren('auftragsbeweise') < 1 then raise exception 'TEST: Auftragsbeweise Zahl'; end if;
  if (select kundenwunsch from auftrag where id = '00000000-0000-0000-0085-0000000000a1') is not null then raise exception 'TEST: Kundenwunsch bleibt'; end if;
  if (select kundenwunsch from auftrag where id = '00000000-0000-0000-0085-0000000000a2') is null then raise exception 'TEST: fremder Kundenwunsch geleert'; end if;
  if loeschfrist_ausfuehren('schriftverkehr') <> 2 then raise exception 'TEST: Schriftverkehr Zahl: %', loeschfristen_stand(); end if;
  if loeschfrist_ausfuehren('schriftverkehr') <> 0 then raise exception 'TEST: Schriftverkehr zählt doppelt'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from rechnung_versand where empfaenger like 'uralt085%' or text = 'Uralt') or exists (select 1 from leihvertrag where fahrer_name like 'Qelma%')
     or exists (select 1 from audit_log where tabelle = 'leihvertrag' and (coalesce(alt, '{}')::text || coalesce(neu, '{}')::text) like '%Qelma%') then raise exception 'TEST: alter Schriftverkehr bleibt'; end if;
  if not exists (select 1 from rechnung_versand where text = 'Hallo Otto') then raise exception 'TEST: neue Mail gelöscht'; end if;
  if exists (select 1 from pg_trigger where tgenabled = 'D') then raise exception 'TEST: Schutztrigger noch aus'; end if;
end $$;
rollback;
