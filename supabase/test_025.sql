begin;
do $$ begin
 if jsonb_array_length(cockpit_monate(2024)) <> 12 then raise exception 'Schaltjahr unvollständig'; end if;
 if jsonb_array_length(cockpit_monate(2025)) <> 12 then raise exception 'Jahr unvollständig'; end if;
 if jsonb_array_length(cockpit_monate(2201)) <> 0 then raise exception 'Ungültiges Jahr akzeptiert'; end if;
end $$;
rollback;
