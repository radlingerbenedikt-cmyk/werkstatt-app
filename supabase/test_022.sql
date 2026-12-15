-- Nach Migration 022 in Testdatenbank ausführen.
begin;
do $$ declare a uuid; j jsonb; begin
 insert into aktionstag(titel,datum,leistung,plan_anzahl,plan_preis) values ('Test',current_date,'Test',14,120) returning id into a;
 j := aktion_ist(a);
 if (j->>'netto')::numeric <> 0 or (j->>'belege')::int <> 0 then raise exception 'Leerer Aktionstag nicht null'; end if;
 begin
  update aktionstag set plan_material=-1 where id=a;
  raise exception 'Negativer Planwert akzeptiert';
 exception when check_violation then null; end;
 if exists(select 1 from pg_roles where rolname='anon') then
  if has_function_privilege('anon','aktion_ist(uuid)','EXECUTE') then raise exception 'Anonymer Zugriff'; end if;
 end if;
end $$;
rollback;
