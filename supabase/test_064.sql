-- 064: Nummern je Händler, Lösen ohne Teileverlust; keine bleibenden Testdaten
begin;
do $$
declare k uuid; a uuid; l1 uuid; l2 uuid; r jsonb; we uuid; wp uuid; p record; n int; pe uuid; ap uuid;
begin
  insert into firma (name) values ('Test') on conflict (id) do nothing;
  insert into kunde (typ, firmenname) values ('gewerbe', 'Test 064') returning id into k;
  insert into auftrag (kunde_id) values (k) returning id into a;
  insert into lieferant (name, email) values ('H1 064', 'x@h1-064.example') returning id into l1;
  insert into lieferant (name, email) values ('H2 064', 'x@h2-064.example') returning id into l2;
  perform warenkorb_uebernehmen(gen_random_uuid(), a, l1, '[{"bestellnr":"T064","bezeichnung":"Bremsscheibe","menge":4,"ek_netto":40},{"bestellnr":"A1","herstellernr":"HN64","hersteller":"BOSCH","bezeichnung":"Filter","menge":1,"ek_netto":5}]', true);

  -- gleiche Bestellnummer, anderer Händler, anderes Teil
  if exists (select 1 from warenkorb_abgleich(l2, '[{"bestellnr":"T064"}]')) then raise exception 'TEST: Nummer des anderen Händlers erkannt'; end if;
  r := warenkorb_uebernehmen(gen_random_uuid(), a, l2, '[{"bestellnr":"T064","bezeichnung":"Wischerblatt","menge":1,"ek_netto":8}]', true);
  if (r ->> 'neue_artikel')::int <> 1 or not exists (select 1 from auftragsposition where auftrag_id = a and bezeichnung = 'Wischerblatt') then raise exception 'TEST: falsches Teil im Auftrag'; end if;
  if (select bezeichnung from warenkorb_abgleich(l2, '[{"bestellnr":"x"},{"bestellnr":"t064"}]') where nr = 2) is distinct from 'Wischerblatt' then raise exception 'TEST: Abgleich falsch'; end if;
  -- auch beim Beleg aus dem Postfach
  insert into posteingang (dateiname, absender, inhalt_base64, sha256) values ('a.pdf', 'x@h2-064.example', 'x', 'sha064') returning id into pe;
  r := beleg_einlesen(pe, '{"art":"lieferschein","nummer":"L64","positionen":[{"artikelnr":"T064","bezeichnung":"Wischerblatt","menge":1,"ek_netto":8}]}');
  if (r ->> 'neue_artikel')::int <> 0 or (r ->> 'zugeordnet')::int <> 1 then raise exception 'TEST: Beleg falsch erkannt: %', r; end if;
  -- Hersteller-Nummer gilt händlerübergreifend, aber nicht bei anderem Hersteller
  if (select count(*) from warenkorb_abgleich(l2, '[{"herstellernr":"HN64","hersteller":"Robert Bosch GmbH"}]')) <> 1 then raise exception 'TEST: Hersteller-Nummer nicht erkannt'; end if;
  if (select count(*) from warenkorb_abgleich(l2, '[{"herstellernr":"HN64","hersteller":"ATE"}]')) <> 0 then raise exception 'TEST: fremder Hersteller erkannt'; end if;

  -- Teillieferung zuordnen und wieder lösen: Teil bleibt im Auftrag, Menge und Summe unverändert
  insert into wareneingang (lieferant_id, datum) values (l1, current_date) returning id into we;
  insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto)
    select we, 1, artikel_id, 1, 40 from auftragsposition where auftrag_id = a and bezeichnung = 'Bremsscheibe' returning id into wp;
  ap := wareneingang_zuordnen(wp, a, 1);
  perform zuordnung_loesen(ap);
  select count(*) c, sum(menge) m, count(wareneingang_position_id) g into p from auftragsposition where auftrag_id = a and bezeichnung = 'Bremsscheibe';
  if p.c <> 1 or p.m <> 4 or p.g <> 0 then raise exception 'TEST: nach dem Lösen % Zeilen, % Stück', p.c, p.m; end if;
  ap := wareneingang_zuordnen(wp, a, 1);   -- danach wieder zuordenbar
  begin perform zuordnung_loesen((select id from auftragsposition where auftrag_id = a and bezeichnung = 'Bremsscheibe' and wareneingang_position_id is null)); raise exception 'TEST: nichts zu lösen';
  exception when raise_exception then if sqlerrm not like 'Zuordnung nicht gefunden%' then raise; end if; end;
  -- ohne Bestellung wird die durch die Lieferung angelegte Position entfernt
  insert into artikel (artikelnr, bezeichnung, ek_netto) values ('T064-LOSE', 'Lose', 1);
  insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto) select we, 2, id, 1, 1 from artikel where artikelnr = 'T064-LOSE' returning id into wp;
  perform zuordnung_loesen(wareneingang_zuordnen(wp, a, 1));
  if exists (select 1 from auftragsposition where auftrag_id = a and bezeichnung = 'Lose') then raise exception 'TEST: lose Position geblieben'; end if;
  update auftrag set status = 'storniert' where id = a;
  begin perform zuordnung_loesen(ap); raise exception 'TEST: stornierter Auftrag geändert';
  exception when raise_exception then if sqlerrm not like '%abgerechnet oder storniert%' then raise; end if; end;
end $$;
rollback;
