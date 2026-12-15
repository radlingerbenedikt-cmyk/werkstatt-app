-- Ausschließlich auf einer isolierten Supabase-Testdatenbank ausführen.
begin;
do $$ begin
 if not (select relrowsecurity from pg_class where oid='public.planungsarchiv'::regclass) then raise exception 'RLS fehlt'; end if;
 if has_table_privilege('anon','public.planungsarchiv','SELECT') or has_function_privilege('anon','public.planung_speichern(text,text,text)','EXECUTE') then raise exception 'Anonymer Planungszugriff'; end if;
 if not has_table_privilege('authenticated','public.planungsarchiv','SELECT') or not has_function_privilege('authenticated','public.planung_speichern(text,text,text)','EXECUTE') then raise exception 'Planungszugriff fehlt'; end if;
 if has_table_privilege('authenticated','public.planungsarchiv','INSERT') or has_table_privilege('authenticated','public.planungsarchiv','UPDATE') or has_table_privilege('authenticated','public.planungsarchiv','DELETE') or has_table_privilege('authenticated','public.planungsarchiv','TRUNCATE') then raise exception 'Direkter Schreibzugriff'; end if;
end $$;
set local role authenticated;
do $$ declare v uuid; begin
 v:=public.planung_speichern('energie','SQL-Test','{"wert":42}');
 if not exists(select 1 from public.planungsarchiv where id=v and daten->>'wert'='42') then raise exception 'Speicherung fehlgeschlagen'; end if;
 begin
  perform public.planung_speichern('ungueltig','SQL-Test','{}');
  raise exception 'Ungültige Art akzeptiert';
 exception when check_violation then null; end;
 begin
  perform public.planung_speichern('energie','SQL-Test','[]');
  raise exception 'Array akzeptiert';
 exception when check_violation then null; end;
end $$;
rollback;
