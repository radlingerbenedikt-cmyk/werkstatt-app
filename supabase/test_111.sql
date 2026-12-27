-- 111: eigene Vorlagen für Rechte; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0111-0000000000c1', 'chef111@example.org'), ('00000000-0000-0000-0111-0000000000b1', 'mit111@example.org');
delete from mitarbeiter_zugang where user_id::text like '00000000-0000-0000-0111-%';
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0111-0000000000c1', 'chef111@example.org', 'chef'), ('00000000-0000-0000-0111-0000000000b1', 'mit111@example.org', 'mitarbeiter');
update mitarbeiter_zugang set rechte = '{lager}' where email = 'mit111@example.org';
create function pg_temp.als(p text) returns void language sql as $$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0111-0000000000%s","role":"authenticated"}', p), true) $$;
grant execute on function pg_temp.als(text) to authenticated;
select pg_temp.als('c1'); set local role authenticated;
do $$ declare v jsonb; begin
  v := rechte_vorlage_setzen('  Azubi   3. Jahr ', array['bank', 'lager']);
  if v -> 'Azubi 3. Jahr' <> '["rechnungen", "bank", "lager"]' then raise exception 'TEST: Vorlage %', v; end if;
  if rechte_vorlagen() <> v then raise exception 'TEST: lesen'; end if;
  begin perform rechte_vorlage_setzen('Boss', array['chef']); raise exception 'TEST: unbekanntes Recht'; exception when others then if sqlerrm <> 'Unbekanntes Recht.' then raise; end if; end;
  begin perform rechte_vorlage_setzen('x', '{}'); raise exception 'TEST: Name'; exception when others then if sqlerrm not like 'Der Name%' then raise; end if; end;
  if rechte_vorlage_setzen('Azubi 3. Jahr', null) ? 'Azubi 3. Jahr' then raise exception 'TEST: löschen'; end if;
end $$;
select pg_temp.als('b1');
do $$ begin
  begin perform rechte_vorlagen(); raise exception 'TEST: Mitarbeiter liest'; exception when insufficient_privilege then null; end;
  begin perform rechte_vorlage_setzen('Meins', array['bank']); raise exception 'TEST: Mitarbeiter schreibt'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if (select rechte from mitarbeiter_zugang where email = 'mit111@example.org') <> '{lager}' then raise exception 'TEST: Rechte des Kontos geändert'; end if;
  if has_function_privilege('anon', 'public.rechte_vorlagen()', 'execute') then raise exception 'TEST: anon'; end if;
end $$;
rollback;
