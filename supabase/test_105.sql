-- 105: Chats löschen, Einwilligung im Portal; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0105-0000000000c1', 'chef105@example.org'), ('00000000-0000-0000-0105-0000000000b1', 'mit105@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0105-0000000000c1', 'chef105@example.org', 'chef') on conflict (user_id) do update set rolle = 'chef';
insert into mitarbeiter_zugang (user_id, email) values ('00000000-0000-0000-0105-0000000000b1', 'mit105@example.org') on conflict do nothing;
insert into kunde (id, nachname, portal_token, portal_bis) values ('00000000-0000-0000-0105-00000000000a', 'Test105', '00000000-0000-0000-0105-0000000000aa', now() + interval '1 day'), ('00000000-0000-0000-0105-00000000000b', 'Anderer105', '00000000-0000-0000-0105-0000000000bb', now() - interval '1 day');
update kunde set portal_token = '00000000-0000-0000-0105-0000000000bb', portal_bis = now() - interval '1 day' where id = '00000000-0000-0000-0105-00000000000b';
-- Seit 118 öffnet nur eine Sitzung das Portal: hier steht der Link selbst als Kennung einer Sitzung
insert into werkstatt_intern.portal_sitzung (pruefwert, kunde_id, link, gueltig_bis) select h, id, h, now() + interval '1 day' from (select id, werkstatt_intern.portal_pruefwert(portal_token) h from kunde where portal_token is not null) x on conflict do nothing;
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0105-00000000000d', '00000000-0000-0000-0105-00000000000a');
insert into nachricht (kanal, kunde_id, von, text) values ('kunde', '00000000-0000-0000-0105-00000000000a', 'kunde', 'Geheim105 eins'), ('kunde', '00000000-0000-0000-0105-00000000000a', 'werkstatt', 'zwei'), ('kunde', '00000000-0000-0000-0105-00000000000b', 'kunde', 'bleibt');
insert into nachricht (kanal, auftrag_id, von, text) values ('team', '00000000-0000-0000-0105-00000000000d', 'werkstatt', 'Team105'), ('team', null, 'werkstatt', 'Allgemein105');
create function pg_temp.als(p text) returns void language sql as $$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0105-0000000000%s","role":"authenticated"}', p), true) $$;
grant execute on function pg_temp.als(text) to authenticated;
select pg_temp.als('b1');
set local role authenticated;
do $$ begin
  begin perform chat_loeschen('weil', '00000000-0000-0000-0105-00000000000a'); raise exception 'TEST: ohne Recht gelöscht'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.als('c1');
do $$ begin
  begin perform chat_loeschen('', '00000000-0000-0000-0105-00000000000a'); raise exception 'TEST: ohne Grund'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  begin perform chat_loeschen('Wunsch'); raise exception 'TEST: ohne Auswahl'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  begin perform chat_loeschen('Wunsch', '00000000-0000-0000-0105-00000000000a', null, true); raise exception 'TEST: zwei auf einmal'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  if chat_loeschen('Wunsch des Kunden', '00000000-0000-0000-0105-00000000000a') <> 2 then raise exception 'TEST: Anzahl'; end if;
  if chat_loeschen('Wunsch des Kunden', '00000000-0000-0000-0105-00000000000a') <> 0 then raise exception 'TEST: zweites Mal'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from nachricht where kunde_id = '00000000-0000-0000-0105-00000000000a') then raise exception 'TEST: Chat noch da'; end if;
  if (select count(*) from nachricht where text in ('bleibt', 'Team105', 'Allgemein105')) <> 3 then raise exception 'TEST: zu viel gelöscht'; end if;
  if exists (select 1 from meldung where text like '%Geheim105%') then raise exception 'TEST: Vorschau in Meldungen noch da'; end if;
  if exists (select 1 from audit_log where concat(alt, neu) like '%Geheim105%') then raise exception 'TEST: Text im Protokoll'; end if;
  if (select count(*) from datenschutz_vorgang where kunde_id = '00000000-0000-0000-0105-00000000000a' and ergebnis like '2 Nachrichten%' and erstellt_von is not null) <> 1 then raise exception 'TEST: Vermerk fehlt oder doppelt'; end if;
  begin delete from nachricht where text = 'bleibt'; raise exception 'TEST: Schutz nach dem Löschen aus'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
end $$;
set local role authenticated;
do $$ begin
  if chat_loeschen('aufräumen', null, '00000000-0000-0000-0105-00000000000d') <> 1 then raise exception 'TEST: Team-Chat'; end if;
  perform chat_loeschen('aufräumen', null, null, true);
end $$;
reset role;
do $$ begin if exists (select 1 from nachricht where kanal = 'team' and text like '%105') then raise exception 'TEST: Team-Chat noch da'; end if; end $$;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ declare j jsonb; t text := 'Ja, ich möchte Angebote der Werkstatt per E-Mail bekommen.'; begin
  if portal_einwilligungen('00000000-0000-0000-0105-0000000000aa') ->> 'werbung_email' is not null then raise exception 'TEST: vorangekreuzt'; end if;
  if portal_einwilligungen('00000000-0000-0000-0105-0000000000bb') is not null then raise exception 'TEST: abgelaufener Link'; end if;
  begin perform portal_einwilligung('00000000-0000-0000-0105-0000000000bb', 'werbung_email', true, t); raise exception 'TEST: abgelaufener Link setzt'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  begin perform portal_einwilligung('00000000-0000-0000-0105-0000000000aa', 'werbung_email', true); raise exception 'TEST: ohne Text'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  begin perform portal_einwilligung('00000000-0000-0000-0105-0000000000aa', 'alles', true, t); raise exception 'TEST: falscher Zweck'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  j := portal_einwilligung('00000000-0000-0000-0105-0000000000aa', 'werbung_email', true, t); perform portal_einwilligung('00000000-0000-0000-0105-0000000000aa', 'werbung_email', true, t);
  if j ->> 'werbung_email' is null or j ->> 'werbung_telefon' is not null then raise exception 'TEST: nicht gespeichert: %', j; end if;
  if portal_einwilligung('00000000-0000-0000-0105-0000000000aa', 'werbung_email', false) ->> 'werbung_email' is not null then raise exception 'TEST: Widerruf'; end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from einwilligung where kunde_id = '00000000-0000-0000-0105-00000000000a' and widerrufen_am is not null and quelle like '%per E-Mail bekommen%' and erstellt_von = 'Kunde (Portal)') <> 1 then raise exception 'TEST: Nachweis fehlt'; end if;
  if has_function_privilege('anon', 'public.chat_loeschen(text,uuid,uuid,boolean)', 'execute') then raise exception 'TEST: anon darf löschen'; end if;
end $$;
rollback;
