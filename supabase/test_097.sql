-- 097: Angebot und „auf dem Hof“; keine bleibenden Testdaten
begin;
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0097-000000000001', 'privat', 'Test 097');
insert into auftrag (id, kunde_id, angebot, da_seit) values ('00000000-0000-0000-0097-0000000000a1', '00000000-0000-0000-0097-000000000001', 'offen', now());
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0097-0000000000a2', '00000000-0000-0000-0097-000000000001');
do $$ begin
  if (select angebot is not null or da_seit is not null from auftrag where id = '00000000-0000-0000-0097-0000000000a2') then raise exception 'TEST: ohne Angabe ist nichts vorgemerkt'; end if;
  begin update auftrag set angebot = 'vielleicht' where id = '00000000-0000-0000-0097-0000000000a1'; raise exception 'TEST: falscher Stand möglich'; exception when check_violation then null; end;
  update auftrag set angebot = 'verschickt', angebot_am = now() where id = '00000000-0000-0000-0097-0000000000a1';
  insert into rechnung_versand (auftrag_id, art, empfaenger, betreff, text, anhaenge, status) values ('00000000-0000-0000-0097-0000000000a1', 'angebot', 'test@example.org', 'KV', 'KV', '{}', 'gesendet');
end $$;
rollback;
