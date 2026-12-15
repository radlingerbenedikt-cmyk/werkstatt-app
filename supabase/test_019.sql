-- Separat nach Migration 019 ausführen; keine bleibenden Testdaten.
begin;
do $$
declare a uuid;
begin
  insert into artikel (artikelnr, bezeichnung, kategorie, einheit, ek_netto)
  values ('TEST-019-' || gen_random_uuid(), 'Test Ölfilter', 'teil', 'Stk', 8) returning id into a;
  insert into lagerbewegung (artikel_id, menge, art) values (a, 2, 'inventur');
  insert into lagerbewegung (artikel_id, menge, art) values (a, -2, 'verkauf');
  begin
    insert into lagerbewegung (artikel_id, menge, art) values (a, -1, 'verkauf');
    raise exception 'TEST: negativer Bestand zugelassen';
  exception when raise_exception then
    if sqlerrm not like 'Nicht genug Lagerbestand.%' then raise; end if;
  end;
  if (select sum(menge) from lagerbewegung where artikel_id = a) <> 0 then raise exception 'Bestand falsch'; end if;
  insert into lagerbewegung (artikel_id, menge, art) values (a, 1, 'inventur');
end $$;
rollback;
