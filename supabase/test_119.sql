-- 119: Datenschutz ohne Lücken; keine bleibenden Testdaten
begin;
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into auth.users (id, email) values ('00000000-0000-0000-0119-0000000000c1', 'chef119@example.org'), ('00000000-0000-0000-0119-0000000000c2', 'mit119@example.org'), ('00000000-0000-0000-0119-0000000000c3', 'buero119@example.org');
delete from mitarbeiter_zugang;
insert into mitarbeiter_zugang (user_id, email, rolle, rechte) values ('00000000-0000-0000-0119-0000000000c1', 'chef119@example.org', 'chef', '{}'), ('00000000-0000-0000-0119-0000000000c2', 'mit119@example.org', 'mitarbeiter', '{}'),
  ('00000000-0000-0000-0119-0000000000c3', 'buero119@example.org', 'mitarbeiter', '{einstellungen}');
insert into werkstatt_mitarbeiter (id, name, email) values ('00000000-0000-0000-0119-0000000000a1', 'Anna 119', 'mit119@example.org'), ('00000000-0000-0000-0119-0000000000a2', 'Bert 119', null);
insert into mitarbeiter_nachweis (mitarbeiter_id, art, nummer, notiz) values ('00000000-0000-0000-0119-0000000000a1', 'Hochvolt-Qualifikation', 'NR-A119', null), ('00000000-0000-0000-0119-0000000000a2', 'Hochvolt-Qualifikation', 'NR-B119', 'geheim');

-- Vier Jahre Stundenkonto mit Planwechsel; der Stand muss das Aufräumen auf die Minute überstehen
insert into mitarbeiter_soll (mitarbeiter_id, ab, stunden, startsaldo) values
  ('00000000-0000-0000-0119-0000000000a1', (current_date - interval '4 years')::date, '{8,8,8,8,6,0,0}', 12.5), ('00000000-0000-0000-0119-0000000000a1', (current_date - interval '40 months')::date, '{7.7,7.7,7.7,7.7,7.7,0,0}', 0),
  ('00000000-0000-0000-0119-0000000000a1', (current_date - interval '10 months')::date, '{6,6,6,6,6,0,0}', 0), ('00000000-0000-0000-0119-0000000000a2', (current_date - interval '2 months')::date, '{8,8,8,8,8,0,0}', 3);
insert into arbeitszeit (mitarbeiter_id, kommen, gehen, pause_min, notiz) select '00000000-0000-0000-0119-0000000000a1', (d::date + time '07:03') at time zone 'Europe/Berlin', (d::date + time '15:50') at time zone 'Europe/Berlin', 37, 'N119'
  from generate_series(current_date - interval '4 years', current_date - interval '1 day', interval '1 day') d where extract(isodow from d) < 6;
insert into abwesenheit (mitarbeiter_id, von, bis) values ('00000000-0000-0000-0119-0000000000a1', (current_date - interval '45 months')::date, (current_date - interval '45 months')::date + 13), ('00000000-0000-0000-0119-0000000000a1', current_date - 40, current_date - 35);
insert into posteingang (nachricht_id, absender, betreff, empfangen_am, dateiname, mime_typ, inhalt_base64, sha256, groesse, status)
  select 'n119-' || i, 'absender119', 'b', now() - alter_, 'x.pdf', 'application/pdf', 'eA==', md5(i::text) || md5(i::text), 1, st from (values (1, interval '13 months', 'ignoriert'), (2, interval '11 months', 'ignoriert'), (3, interval '13 months', 'neu'), (4, interval '5 years', 'importiert'), (5, interval '10 years', 'importiert')) v(i, alter_, st);
create temp table vorher119 on commit drop as select 0 as saldo; grant all on vorher119 to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0119-0000000000c2","role":"authenticated"}', true);
do $$ begin
  if (select string_agg(nummer, ',') from mitarbeiter_nachweis) <> 'NR-A119' then raise exception 'TEST: fremder Nachweis lesbar'; end if;
  if (select count(*) from nachweise_liste()) <> 2 then raise exception 'TEST: Liste für den Hochvolt-Hinweis'; end if;
  begin perform loeschfrist_ausfuehren('arbeitszeiten'); raise exception 'TEST: Mitarbeiter löscht'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0119-0000000000c3","role":"authenticated"}', true);
do $$ begin if (select count(*) from mitarbeiter_nachweis) <> 2 then raise exception 'TEST: Büro sieht Nachweise'; end if; end $$;
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-0000-0119-0000000000c1', 'role', 'authenticated', 'iat', extract(epoch from now())::bigint, 'amr', jsonb_build_array(jsonb_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text, true);
do $$ declare v int; n int; b int; begin
  begin perform loeschfrist_setzen('arbeitszeiten', 12); raise exception 'TEST: unter zwei Jahren'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  select saldo_min into v from arbeitszeit_konto() where name = 'Anna 119'; select saldo_min into b from arbeitszeit_konto() where name = 'Bert 119';
  n := loeschfrist_ausfuehren('arbeitszeiten');
  if n < 200 then raise exception 'TEST: Arbeitszeiten gelöscht: %', n; end if;
  if (select saldo_min from arbeitszeit_konto() where name = 'Anna 119') <> v then raise exception 'TEST: Stundenkonto % statt %', (select saldo_min from arbeitszeit_konto() where name = 'Anna 119'), v; end if;
  if (select saldo_min from arbeitszeit_konto() where name = 'Bert 119') <> b then raise exception 'TEST: Konto des Kollegen verändert'; end if;
  n := loeschfrist_ausfuehren('arbeitszeiten');
  if n <> 0 or (select saldo_min from arbeitszeit_konto() where name = 'Anna 119') <> v then raise exception 'TEST: zweites Aufräumen ändert etwas'; end if;
  n := loeschfrist_ausfuehren('posteingang');
  if n <> 2 or (select string_agg(right(nachricht_id, 1), '' order by nachricht_id) from posteingang where absender = 'absender119') <> '234' then raise exception 'TEST: Posteingang'; end if;
end $$;
reset role;
do $$ declare ab date := date_trunc('month', now() at time zone 'Europe/Berlin' - interval '36 months')::date; begin
  if exists (select 1 from arbeitszeit where kommen < ab - 1) or (select min(kommen)::date from arbeitszeit where notiz = 'N119') > ab + 5 then raise exception 'TEST: falsche Grenze'; end if;
  if (select count(*) from abwesenheit where mitarbeiter_id = '00000000-0000-0000-0119-0000000000a1') <> 1 then raise exception 'TEST: Abwesenheit'; end if;
  if (select count(*) from mitarbeiter_soll where mitarbeiter_id = '00000000-0000-0000-0119-0000000000a1') <> 2 then raise exception 'TEST: Wochenpläne'; end if;
  if exists (select 1 from audit_log where tabelle = 'arbeitszeit' and (coalesce(neu, alt) ->> 'kommen')::timestamptz < ab - 1) or exists (select 1 from audit_log where tabelle = 'posteingang' and coalesce(neu, alt) ->> 'nachricht_id' = 'n119-1') then raise exception 'TEST: Protokoll behält Gelöschtes'; end if;
  if exists (select 1 from pg_trigger where tgenabled = 'D') then raise exception 'TEST: Schutztrigger noch aus'; end if;
end $$;
rollback;
