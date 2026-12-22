-- 083: Index je Verknüpfung, Zeiten nicht in der Zukunft; keine bleibenden Testdaten
begin;
do $$ declare t text; begin
  select string_agg(c.conrelid::regclass || '.' || c.conname, ', ') into t from pg_constraint c join pg_class cl on cl.oid = c.conrelid
   where c.contype = 'f' and cl.relkind = 'r' and cl.relnamespace in ('public'::regnamespace, 'werkstatt_intern'::regnamespace)
     and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1] and i.indpred is null);
  if t is not null then raise exception 'TEST: ohne Index: %', t; end if;
end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000083a1', 'helfer083@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000083a1', 'helfer083@example.org', 'mitarbeiter') on conflict (user_id) do update set rolle = 'mitarbeiter';
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0083-000000000001', 'privat', 'Pruef083');
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0083-000000000003', '00000000-0000-0000-0083-000000000001');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000083a1","email":"helfer083@example.org","role":"authenticated"}';
insert into auftrag_zeit (auftrag_id, start, ende) values ('00000000-0000-0000-0083-000000000003', now() - interval '2 hours', now() + interval '9 days');
do $$ begin if (select ende from auftrag_zeit where auftrag_id = '00000000-0000-0000-0083-000000000003') <> now() then raise exception 'TEST: Ende in der Zukunft'; end if; end $$;
select zeit_start('00000000-0000-0000-0083-000000000003', now() + interval '3 hours');
do $$ begin if (select start from auftrag_zeit where auftrag_id = '00000000-0000-0000-0083-000000000003' and ende is null) <> now() then raise exception 'TEST: Beginn in der Zukunft'; end if; end $$;
select zeit_stopp('00000000-0000-0000-0083-000000000003');   -- sofort gestoppt: zählt eine Minute
do $$ begin if (select count(*) from auftrag_zeit where auftrag_id = '00000000-0000-0000-0083-000000000003' and ende = now() + interval '1 minute') <> 1 then raise exception 'TEST: sofortiges Stoppen'; end if; end $$;
insert into auftrag_foto (auftrag_id, art, bild, erstellt_am) values ('00000000-0000-0000-0083-000000000003', 'annahme', 'data:image/png;base64,AAAA', now() + interval '9 days');
do $$ begin if (select erstellt_am from auftrag_foto where auftrag_id = '00000000-0000-0000-0083-000000000003') <> now() then raise exception 'TEST: Foto in der Zukunft'; end if; end $$;
rollback;
