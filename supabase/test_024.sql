begin;
do $$ begin
 begin
 update firma set plan_fixkosten_monat=-1 where id=1;
 if found then raise exception 'Negativer Planwert akzeptiert'; end if;
 exception when check_violation then null;
 end;
end $$;
rollback;
