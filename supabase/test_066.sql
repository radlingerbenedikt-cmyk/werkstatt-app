-- 066: Altteile zur Rückgabe, einzeln zuordnen; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000066a1', 'test066@example.org');
insert into mitarbeiter_zugang (user_id, email) values ('00000000-0000-0000-0000-0000000066a1', 'test066@example.org') on conflict do nothing;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000066a1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$
declare l uuid; k uuid; f uuid; au uuid; w uuid; w2 uuid; lima uuid; filter uuid; anl uuid; pl uuid; pf uuid; pa uuid; r record; x uuid; y uuid; n int; b uuid; m numeric; apid uuid; bp uuid;
begin
  if not ist_austauschteil(true, 'x') or not ist_austauschteil(false, 'Austausch-Anlasser 12V') or not ist_austauschteil(false, 'Bremssattel im Austausch')
     or ist_austauschteil(false, 'Luftfilter Austausch Sport') or ist_austauschteil(false, 'Pfand Austauschteil') or ist_austauschteil(null, null) then raise exception 'TEST: Erkennung'; end if;
  insert into lieferant (name) values ('Teile 066') returning id into l;
  insert into kunde (typ, nachname) values ('privat', 'Test 066') returning id into k;
  insert into fahrzeug (kunde_id, kennzeichen) values (k, 'TS-T 66') returning id into f;
  insert into auftrag (kunde_id, fahrzeug_id) values (k, f) returning id into au;
  insert into artikel (artikelnr, bezeichnung, kategorie, ek_netto, vk_netto, austauschteil) values ('T066-L', 'Lichtmaschine', 'teil', 145, 220, true) returning id into lima;
  insert into artikel (artikelnr, bezeichnung, kategorie, ek_netto, vk_netto) values ('T066-F', 'Ölfilter', 'teil', 8, 15) returning id into filter;
  insert into artikel (artikelnr, bezeichnung, kategorie, ek_netto, vk_netto) values ('T066-A', 'Austausch-Anlasser', 'teil', 90, 150) returning id into anl;
  insert into wareneingang (lieferant_id, lieferschein_nr) values (l, 'LS-066') returning id into w;
  insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto) values (w, 1, lima, 1, 145) returning id into pl;
  insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto) values (w, 2, filter, 5, 8) returning id into pf;
  insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto) values (w, 3, anl, 1, 90) returning id into pa;

  -- 1) Rückgabe entsteht von selbst, nur für Austauschteile
  select count(*) into n from v_retouren where wareneingang_id = w;
  if n <> 2 then raise exception 'TEST: % statt 2 Rückgaben', n; end if;
  select * into r from v_retouren where artikel_id = lima;
  if r.lieferant <> 'Teile 066' or r.referenz <> 'Lichtmaschine · LS-066' or r.betrag is not null or r.art <> 'altteilpfand' or r.status <> 'offen' or r.frist <> current_date + 90 then raise exception 'TEST: Inhalt %', r; end if;
  -- Menge am Entwurf geändert, Beleg geändert, Position entfernt
  update wareneingang_position set menge = 2 where id = pl;
  update wareneingang set lieferschein_nr = 'LS-066b' where id = w;
  delete from wareneingang_position where id = pa;
  select * into r from v_retouren where artikel_id = lima;
  if r.menge <> 2 or r.referenz not like '%LS-066b' then raise exception 'TEST: folgt dem Beleg nicht %', r; end if;
  if exists (select 1 from retourenfall where artikel_id = anl) then raise exception 'TEST: gelöschte Position bleibt'; end if;
  -- Pfand eintragen und merken
  begin perform altteil_pfand(r.id, 0); raise exception 'TEST: Pfand 0'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  perform altteil_pfand(r.id, 90);
  if (select pfand_netto from artikel where id = lima) <> 45 then raise exception 'TEST: Pfand nicht gemerkt'; end if;
  insert into wareneingang (lieferant_id, lieferschein_nr) values (l, 'LS-066c') returning id into w2;
  insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto) values (w2, 1, lima, 3, 145);
  if (select betrag from v_retouren where wareneingang_id = w2) <> 135 then raise exception 'TEST: Pfand nicht übernommen'; end if;
  perform wareneingang_buchen(w);
  -- 2) erledigt bleibt erledigt
  update retourenfall set status = 'versandt' where id = r.id;
  begin update retourenfall set status = 'offen' where id = r.id; raise exception 'TEST: wieder geöffnet'; exception when raise_exception or insufficient_privilege then if sqlerrm like 'TEST%' then raise; end if; end;
  update wareneingang set lieferschein_nr = lieferschein_nr where id = w;
  if (select status from retourenfall where id = r.id) <> 'versandt' then raise exception 'TEST: Status verloren'; end if;
  begin perform altteil_pfand(r.id, 5); raise exception 'TEST: Pfand nach Versand'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  -- Haken später gesetzt / entfernt
  update artikel set austauschteil = true, pfand_netto = 2 where id = filter;
  if (select betrag from retourenfall where wareneingang_position_id = pf) <> 10 then raise exception 'TEST: Haken nachträglich'; end if;
  update artikel set austauschteil = false where id = filter;
  if exists (select 1 from retourenfall where wareneingang_position_id = pf) then raise exception 'TEST: Haken entfernt'; end if;

  -- 3) dreimal einzeln ziehen = eine Zeile mit 3
  x := wareneingang_zuordnen(pf, au, 1); y := wareneingang_zuordnen(pf, au, 1); y := wareneingang_zuordnen(pf, au, 1);
  if x <> y or (select menge from auftragsposition where id = x) <> 3 or (select count(*) from auftragsposition where auftrag_id = au) <> 1 then raise exception 'TEST: nicht hochgezählt'; end if;
  if (select rest from teile_offen() where position_id = pf) <> 2 then raise exception 'TEST: Rest'; end if;
  begin perform wareneingang_zuordnen(pf, au, 3); raise exception 'TEST: zu viel'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  perform zuordnung_verringern(x, 1);
  if (select menge from auftragsposition where id = x) <> 2 then raise exception 'TEST: verringern'; end if;
  perform zuordnung_verringern(x, 2);
  if exists (select 1 from auftragsposition where id = x) then raise exception 'TEST: ganz lösen'; end if;
  -- Altteil liegt beim Auto mit dem Neuteil
  y := wareneingang_zuordnen(pl, au, 1);
  if (select fahrzeuge from v_retouren where id = r.id) <> 'TS-T 66' or (select auftrag_id from v_retouren where id = r.id) <> au then raise exception 'TEST: Fahrzeug fehlt'; end if;
  y := wareneingang_zuordnen(pl, au, 1);
  if (select altteil_netto from auftragsposition where id = y) <> 44 then raise exception 'TEST: Altteilwert nicht mitgezählt'; end if;

  -- 4) bestellte Teile: 3 bestellt, einzeln geliefert, eines zurückgenommen
  insert into bestellung (lieferant_id, auftrag_id, status) values (l, au, 'entwurf') returning id into b;
  insert into bestellposition (bestellung_id, artikel_id, bezeichnung, menge, einheit, ek_netto) values (b, filter, 'Ölfilter', 3, 'Stk', 8) returning id into bp;
  insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einzelpreis_netto, ek_netto, bestellposition_id) values (au, 50, filter, 'Ölfilter', 3, 15, 8, bp);
  update bestellung set status = 'bestellt' where id = b;
  x := wareneingang_zuordnen(pf, au, 1); y := wareneingang_zuordnen(pf, au, 1);
  if x <> y then raise exception 'TEST: Bestellung nicht hochgezählt'; end if;
  if (select status from bestellung where id = b) <> 'bestellt' then raise exception 'TEST: zu früh geliefert'; end if;
  y := wareneingang_zuordnen(pf, au, 1);
  if (select count(*) from auftragsposition where bestellposition_id = bp) <> 1 or (select menge from auftragsposition where id = y) <> 3 then raise exception 'TEST: Bestellzeile geteilt'; end if;
  if (select status from bestellung where id = b) <> 'geliefert' then raise exception 'TEST: nicht geliefert'; end if;
  perform zuordnung_verringern(y, 1);
  select sum(menge), count(*) into m, n from auftragsposition where bestellposition_id = bp;
  if m <> 3 or n <> 2 or (select menge from auftragsposition where bestellposition_id = bp and wareneingang_position_id is null) <> 1 then raise exception 'TEST: bestelltes Teil verloren (% / %)', m, n; end if;
end $$;
-- Löschen des Entwurfs räumt offene Rückgaben ab
delete from wareneingang where lieferschein_nr = 'LS-066c';
do $$ begin
  if exists (select 1 from retourenfall where lieferant = 'Teile 066' and status = 'offen') then raise exception 'TEST: verwaiste Rückgabe'; end if;
end $$;
reset role;
rollback;
