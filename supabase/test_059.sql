-- 059: Vorschlag nur bei genau einem offenen Auftrag; keine bleibenden Testdaten
begin;
do $$
declare k uuid; f uuid; a1 uuid; a2 uuid; art uuid; we uuid; v uuid;
begin
  if not exists (select 1 from firma) then insert into firma (name) values ('Test'); end if;
  insert into kunde (typ, firmenname) values ('gewerbe', 'Test 059') returning id into k;
  insert into fahrzeug (kunde_id, kennzeichen, fin) values (k, 'T-FF 59', 'WBA59595959595959') returning id into f;
  insert into auftrag (kunde_id, fahrzeug_id, kundenwunsch) values (k, f, 'A') returning id into a1;
  insert into artikel (artikelnr, bezeichnung, ek_netto) values ('T059-1', 'Filter', 5) returning id into art;
  insert into wareneingang (datum) values (current_date) returning id into we;
  insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto, fin) values (we, 1, art, 1, 5, 'WBA59595959595959');
  select passender_auftrag into strict v from teile_offen() where wareneingang_id = we;
  if v is distinct from a1 then raise exception 'TEST: eindeutiger Auftrag nicht vorgeschlagen'; end if;
  insert into auftrag (kunde_id, fahrzeug_id, kundenwunsch) values (k, f, 'B') returning id into a2;
  select passender_auftrag into strict v from teile_offen() where wareneingang_id = we;
  if v is not null then raise exception 'TEST: bei zwei offenen Aufträgen einer vorgeschlagen'; end if;
  update auftrag set status = 'storniert' where id = a1;
  select passender_auftrag into strict v from teile_offen() where wareneingang_id = we;
  if v is distinct from a2 then raise exception 'TEST: verbliebener Auftrag nicht vorgeschlagen'; end if;
end $$;
rollback;
