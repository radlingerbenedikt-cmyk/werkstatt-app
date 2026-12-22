-- 079: Eingaben begrenzen; keine bleibenden Testdaten
begin;
do $$ declare s text; begin
  select string_agg(c.relname || '.' || t.attname, ', ') into s from pg_class c join pg_attribute t on t.attrelid = c.oid
   where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname <> 'audit_log' and t.attnum > 0 and not t.attisdropped and t.attgenerated = ''
     and t.atttypid in ('text'::regtype, 'varchar'::regtype, 'date'::regtype, 'timestamptz'::regtype, 'timestamp'::regtype)
     and not exists (select 1 from pg_constraint o where o.conrelid = c.oid and o.conname = 'eingaben_gueltig' and o.convalidated and t.attnum = any(o.conkey));
  if s is not null then raise exception 'TEST: Spalten ohne Regel: %', s; end if;
end $$;
insert into kunde (id, typ, nachname, email) values ('00000000-0000-0000-0079-000000000001', 'privat', 'Pruef079', 'a+b@example.org');
insert into auftrag (id, kunde_id, kundenwunsch) values ('00000000-0000-0000-0079-000000000003', '00000000-0000-0000-0079-000000000001', E'Zeile 1\nZeile 2\t– „ok“ 🚗');
insert into auftrag_foto (auftrag_id, art, bild) values ('00000000-0000-0000-0079-000000000003', 'annahme', 'data:image/jpeg;base64,/9j/4AAQ+w==');
update auftrag set interne_notiz = repeat('ä', 100000), unterschrift = 'data:image/png;base64,iVBORw0KGgo=', termin = '2027-01-01' where id = '00000000-0000-0000-0079-000000000003';
do $$ declare s text; begin
  foreach s in array array[
    'update auftrag set interne_notiz = repeat(''x'', 100001)',
    'update auftrag set unterschrift = ''https://example.org/x.png''',
    'update auftrag set termin = ''20262-01-01''', 'update auftrag set termin = ''0202-01-01''',
    'insert into auftrag_foto (auftrag_id, art, bild) values (''00000000-0000-0000-0079-000000000003'', ''annahme'', ''https://example.org/x.png'')',
    'insert into auftrag_foto (auftrag_id, art, bild) values (''00000000-0000-0000-0079-000000000003'', ''annahme'', ''data:image/svg+xml;base64,PHN2Zz4='')',
    'insert into auftrag_foto (auftrag_id, art, bild) values (''00000000-0000-0000-0079-000000000003'', ''annahme'', ''data:image/png;base64,AA" onerror="x'')',
    'insert into auftrag_foto (auftrag_id, art, bild) values (''00000000-0000-0000-0079-000000000003'', ''annahme'', E''https://example.org\ndata:image/png;base64,AA=='')',
    'insert into auftrag_foto (auftrag_id, art, bild) values (''00000000-0000-0000-0079-000000000003'', ''annahme'', ''data:image/jpeg;base64,'' || repeat(''A'', 8000000))',
    'update kunde set email = E''a@example.org\r\nBcc: b@example.org'' where id = ''00000000-0000-0000-0079-000000000001'''] loop
    begin execute s; raise exception 'TEST: angenommen: %', s; exception when check_violation then null; end;
  end loop;
end $$;
rollback;
