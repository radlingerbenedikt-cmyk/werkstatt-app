-- 103: Mechaniker und Berater am Auftrag; keine bleibenden Testdaten
begin;
do $$ declare k uuid; a uuid; begin
  insert into kunde (nachname) values ('Test103') returning id into k;
  insert into auftrag (kunde_id) values (k) returning id into a;
  if exists (select 1 from auftrag where id = a and (mechaniker is not null or berater is not null)) then raise exception 'TEST: nicht leer'; end if;
  update auftrag set mechaniker = 'Sepp', berater = null where id = a;
  begin update auftrag set berater = '   ' where id = a; raise exception 'TEST: Leerzeichen erlaubt'; exception when check_violation then null; end;
  begin update auftrag set mechaniker = repeat('x', 201) where id = a; raise exception 'TEST: zu lang erlaubt'; exception when check_violation then null; end;
  if (select mechaniker from auftrag where id = a) <> 'Sepp' then raise exception 'TEST: Wert verloren'; end if;
end $$;
rollback;
