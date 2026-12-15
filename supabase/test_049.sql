-- Nach Migration 049 ausführen; keine bleibenden Testdaten.
begin;
do $$
declare k uuid; a1 uuid; a2 uuid; art uuid; we uuid; wp uuid; n int;
begin
  if not exists (select 1 from firma) then insert into firma (name) values ('Test'); end if;
  insert into kunde (typ, firmenname) values ('gewerbe', 'Test 049') returning id into k;
  insert into auftrag (kunde_id, kundenwunsch) values (k, 'A1') returning id into a1;
  insert into auftrag (kunde_id, kundenwunsch) values (k, 'A2') returning id into a2;
  insert into artikel (artikelnr, bezeichnung, kategorie, einheit, ek_netto) values ('T049-' || gen_random_uuid(), 'Bremsscheibe', 'teil', 'Stk', 20) returning id into art;
  insert into wareneingang (datum) values (current_date) returning id into we;
  insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto) values (we, 1, art, 4, 20) returning id into wp;
  perform wareneingang_zuordnen(wp, a1, 2);
  perform wareneingang_zuordnen(wp, a2, 2);
  select count(*) into n from auftragsposition where wareneingang_position_id = wp;
  if n <> 2 then raise exception 'TEST: zwei Zuordnungen erwartet, % gefunden', n; end if;
  if (select ek_netto from auftragsposition where auftrag_id = a1) <> 20 then raise exception 'TEST: EK nicht übernommen'; end if;
  begin
    perform wareneingang_zuordnen(wp, a1, 1);
    raise exception 'TEST: Überzuordnung möglich';
  exception when raise_exception then
    if sqlerrm not like 'Nur noch 0 übrig%' then raise; end if;
  end;
  update auftrag set status = 'storniert' where id = a2;
  delete from auftragsposition where auftrag_id = a1;
  begin
    perform wareneingang_zuordnen(wp, a2, 1);
    raise exception 'TEST: stornierter Auftrag angenommen';
  exception when raise_exception then
    if sqlerrm not like '%abgerechnet oder storniert%' then raise; end if;
  end;
end $$;
rollback;
