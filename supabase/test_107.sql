-- 107: Inhaber-Schutz und Notzugang; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0107-0000000000c1', 'inhaber107@example.org'), ('00000000-0000-0000-0107-0000000000c2', 'chef107@example.org'),
  ('00000000-0000-0000-0107-0000000000b1', 'mit107@example.org'), ('00000000-0000-0000-0107-0000000000f1', 'fremd107@example.org');
delete from mitarbeiter_zugang where user_id = '00000000-0000-0000-0107-0000000000c1';
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0107-0000000000c1', 'inhaber107@example.org', 'chef'), ('00000000-0000-0000-0107-0000000000c2', 'chef107@example.org', 'chef'), ('00000000-0000-0000-0107-0000000000b1', 'mit107@example.org', 'mitarbeiter');
create function pg_temp.als(p text, p_aal text default 'aal1', p_alt int default 0) returns void language sql as $$ select set_config('request.jwt.claims',
  format('{"sub":"00000000-0000-0000-0107-0000000000%s","role":"authenticated","aal":"%s","amr":[{"method":"password","timestamp":%s}]}', p, p_aal, extract(epoch from now())::bigint - p_alt), true) $$;
create function pg_temp.muss_scheitern(p text, p_was text) returns void language plpgsql as $$ begin
  begin execute p; exception when insufficient_privilege or raise_exception then return; end; raise exception 'TEST: %', p_was; end $$;
grant execute on function pg_temp.als(text, text, int), pg_temp.muss_scheitern(text, text) to authenticated;

-- Inhaber: nur sich selbst, nur Chefs
select pg_temp.als('b1'); set local role authenticated;
select pg_temp.muss_scheitern($$select inhaber_setzen('00000000-0000-0000-0107-0000000000b1')$$, 'Mitarbeiter wird Inhaber');
select pg_temp.muss_scheitern($$select * from werkstatt_intern.notfall_code$$, 'Prüfwerte lesbar');
select pg_temp.muss_scheitern($$update mitarbeiter_zugang set inhaber = true$$, 'Tabelle beschreibbar');
do $$ begin if schutz_stand() ->> 'inhaber' is not null then raise exception 'TEST: Mitarbeiter sieht Inhaber'; end if; end $$;
select pg_temp.als('c1');
select pg_temp.muss_scheitern($$select inhaber_setzen('00000000-0000-0000-0107-0000000000c2')$$, 'fremdes Konto zuerst als Inhaber');
select pg_temp.als('c1', 'aal1', 4000);
select pg_temp.muss_scheitern($$select inhaber_setzen('00000000-0000-0000-0107-0000000000c1')$$, 'alte Anmeldung reicht');
select pg_temp.als('c1');
do $$ begin if inhaber_setzen('00000000-0000-0000-0107-0000000000c1') ->> 'inhaber' <> '00000000-0000-0000-0107-0000000000c1' then raise exception 'TEST: Inhaber nicht gesetzt'; end if; end $$;

-- Anderer Chef kommt nicht dagegen an
select pg_temp.als('c2');
select pg_temp.muss_scheitern($$select zugang_setzen('00000000-0000-0000-0107-0000000000c1', false)$$, 'Inhaber gesperrt');
select pg_temp.muss_scheitern($$select zugang_rolle('00000000-0000-0000-0107-0000000000c1', false)$$, 'Inhaber herabgestuft');
select pg_temp.muss_scheitern($$select inhaber_setzen('00000000-0000-0000-0107-0000000000c2')$$, 'Inhaber übernommen');
select zugang_abmelden('00000000-0000-0000-0107-0000000000c1');   -- abmelden bleibt möglich, neu anmelden auch
reset role;
select pg_temp.muss_scheitern($$delete from auth.users where id = '00000000-0000-0000-0107-0000000000c1'$$, 'Inhaber in Supabase gelöscht');
select pg_temp.muss_scheitern($$update mitarbeiter_zugang set inhaber = false$$, 'Schutz ohne Freigabe entfernt');
delete from auth.users where id = '00000000-0000-0000-0107-0000000000f1';   -- andere Konten bleiben löschbar
update mitarbeiter_zugang set sitzung_ab = null where user_id = '00000000-0000-0000-0107-0000000000c1';

-- Weitergeben, nur an Chefs; danach ist das alte Konto normal
select pg_temp.als('c1'); set local role authenticated;
select pg_temp.muss_scheitern($$select inhaber_setzen('00000000-0000-0000-0107-0000000000b1')$$, 'Weitergabe an Mitarbeiter');
select inhaber_setzen('00000000-0000-0000-0107-0000000000c2');
select pg_temp.als('c2');
select zugang_rolle('00000000-0000-0000-0107-0000000000c1', false), zugang_rolle('00000000-0000-0000-0107-0000000000c1', true);
reset role;
select pg_temp.muss_scheitern($$delete from mitarbeiter_zugang where inhaber$$, 'Schutz nach Weitergabe weg');
do $$ begin if (select count(*) from mitarbeiter_zugang where inhaber) <> 1 then raise exception 'TEST: nicht genau ein Inhaber'; end if; end $$;

-- Notfall-Codes
create temp table c107 (n int, code text); grant all on c107 to authenticated;
select pg_temp.als('b1'); set local role authenticated;
insert into c107 select o, x from jsonb_array_elements_text(notfall_codes_neu() -> 'codes') with ordinality a(x, o);
insert into c107 select o + 8, x from jsonb_array_elements_text(notfall_codes_neu() -> 'codes') with ordinality a(x, o);
do $$ begin
  if (select count(distinct code) from c107 where code ~ '^([A-HJ-NP-Z2-9]{4}-){3}[A-HJ-NP-Z2-9]{4}$') <> 16 then raise exception 'TEST: Codes %', (select string_agg(code, ' ') from c107); end if;
  if schutz_stand() ->> 'codes' <> '8' then raise exception 'TEST: Anzahl'; end if;
  if notfall_code_nutzen((select code from c107 where n = 9)) ->> 'grund' <> 'unnoetig' then raise exception 'TEST: Code ohne zweiten Faktor verbraucht'; end if;
end $$;
reset role;
do $$ begin if exists (select 1 from werkstatt_intern.notfall_code k, c107 where position(convert_to(replace(code, '-', ''), 'UTF8') in k.pruefwert) > 0)
  or exists (select 1 from sicherheitsereignis e, c107 where position(code in e.text) > 0) then raise exception 'TEST: Code im Klartext gespeichert'; end if; end $$;
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0107-0000000000b1', 'verified'), ('00000000-0000-0000-0107-0000000000c2', 'verified');
set local role authenticated;
select set_config('request.path', '/rpc/notfall_code_nutzen', true);
do $$ begin perform werkstatt_intern.zugang_pruefen(); end $$;
select set_config('request.path', '/rpc/notfall_codes_neu', true);
select pg_temp.muss_scheitern('select werkstatt_intern.zugang_pruefen()', 'Vorprüfung lässt mehr durch als nötig');
select pg_temp.muss_scheitern('select notfall_codes_neu()', 'neue Codes ohne zweiten Faktor');
select pg_temp.als('b1', 'aal1', 4000);
do $$ begin if notfall_code_nutzen((select code from c107 where n = 9)) ->> 'grund' <> 'anmelden' then raise exception 'TEST: altes Passwort reicht'; end if; end $$;
select pg_temp.als('b1');
do $$ begin
  if notfall_code_nutzen((select code from c107 where n = 1)) ->> 'grund' <> 'falsch' then raise exception 'TEST: ersetzter Code gilt noch'; end if;
  if notfall_code_nutzen(null) ->> 'uebrig' <> '3' then raise exception 'TEST: Zählung'; end if;
  if ist_mitarbeiter() then raise exception 'TEST: schon drin'; end if;
  if notfall_code_nutzen(lower(replace((select code from c107 where n = 9), '-', ' '))) ->> 'uebrig' <> '7' then raise exception 'TEST: Code gilt nicht'; end if;
  if not ist_mitarbeiter() then raise exception 'TEST: kommt nicht hinein'; end if;
end $$;
reset role;
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0107-0000000000b1', 'verified');
do $$ begin if (select count(*) from auth.mfa_factors where user_id = '00000000-0000-0000-0107-0000000000c2') <> 1 then raise exception 'TEST: fremder Faktor entfernt'; end if; end $$;
-- Codes gelten nur einmal und nur für das eigene Konto; nach fünf Fehlern ist Pause, auch für richtige
select pg_temp.als('c2'); set local role authenticated;
do $$ begin if notfall_code_nutzen((select code from c107 where n = 10)) ->> 'grund' <> 'falsch' then raise exception 'TEST: fremder Code gilt'; end if; end $$;
select pg_temp.als('b1');
do $$ begin
  for i in 1..5 loop if notfall_code_nutzen((select code from c107 where n = 9)) ->> 'grund' <> 'falsch' then raise exception 'TEST: Code gilt zweimal'; end if; end loop;
  if notfall_code_nutzen((select code from c107 where n = 10)) ->> 'grund' <> 'pause' then raise exception 'TEST: keine Pause'; end if;
end $$;
select pg_temp.als('f1');
select pg_temp.muss_scheitern($$select notfall_code_nutzen('x')$$, 'gesperrtes Konto');
reset role;
delete from mitarbeiter_zugang where user_id = '00000000-0000-0000-0107-0000000000b1';
do $$ begin
  if exists (select 1 from werkstatt_intern.notfall_code where user_id = '00000000-0000-0000-0107-0000000000b1') then raise exception 'TEST: Codes gesperrter Konten bleiben'; end if;
  if has_function_privilege('anon', 'public.notfall_code_nutzen(text)', 'execute') or has_function_privilege('anon', 'public.schutz_stand()', 'execute') then raise exception 'TEST: anon'; end if;
  if (select count(*) from sicherheitsereignis where art = 'notfall' and wichtig) < 4 then raise exception 'TEST: Protokoll fehlt'; end if;
end $$;
rollback;
