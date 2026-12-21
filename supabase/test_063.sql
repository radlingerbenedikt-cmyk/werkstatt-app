-- 063: Warenkorb → Auftrag → Lieferschein, ohne doppelte Positionen; keine bleibenden Testdaten
begin;
do $$
declare k uuid; fz uuid; a uuid; l uuid; r jsonb; ref uuid := gen_random_uuid(); pe uuid; b uuid; w uuid; wp uuid; p record; n int;
  korb jsonb := '[{"bestellnr":"GH 4711","herstellernr":"T063-BS","hersteller":"Muster","bezeichnung":"Bremsscheibe","menge":2,"ek_netto":40},
                  {"bestellnr":"GH 4712","bezeichnung":"Bremsbelag","menge":1,"ek_netto":30,"vk_netto":55}]';
begin
  insert into firma (name, aufschlag_teile_prozent) values ('Test', 50) on conflict (id) do update set aufschlag_teile_prozent = 50;
  insert into kunde (typ, firmenname) values ('gewerbe', 'Test 063') returning id into k;
  insert into fahrzeug (kunde_id, kennzeichen, fin) values (k, 'T-GH 63', 'WBATEST0630000001') returning id into fz;
  insert into auftrag (kunde_id, fahrzeug_id) values (k, fz) returning id into a;
  insert into lieferant (name, email) values ('Großhandel 063', 'post@gh063.example') returning id into l;

  r := warenkorb_uebernehmen(ref, a, l, korb, true); b := (r ->> 'bestellung_id')::uuid;
  if (r ->> 'positionen')::int <> 2 or (r ->> 'neue_artikel')::int <> 2 then raise exception 'TEST: Ergebnis %', r; end if;
  select sum(menge * einzelpreis_netto) s, count(*) c into p from auftragsposition where auftrag_id = a;
  if p.c <> 2 or p.s <> 175 then raise exception 'TEST: Verkaufspreise falsch: % / %', p.c, p.s; end if;   -- 2 × 60 + 55
  if (select status from bestellung where id = b) <> 'bestellt' then raise exception 'TEST: Bestellung nicht bestellt'; end if;
  begin perform warenkorb_uebernehmen(ref, a, l, korb, true); raise exception 'TEST: Warenkorb doppelt übernommen';
  exception when raise_exception then if sqlerrm not like '%schon übernommen%' then raise; end if; end;
  -- alles oder nichts
  begin perform warenkorb_uebernehmen(gen_random_uuid(), a, l, korb || '[{"bezeichnung":"X","menge":0,"ek_netto":1}]', true); raise exception 'TEST: Menge 0 angenommen';
  exception when raise_exception then if sqlerrm not like 'Position 3%' then raise; end if; end;
  if (select count(*) from auftragsposition where auftrag_id = a) <> 2 then raise exception 'TEST: halb übernommener Warenkorb'; end if;

  -- Lieferschein nur mit Händlernummern, erst Teillieferung: keine zusätzliche Menge auf dem Auftrag
  insert into posteingang (dateiname, absender, inhalt_base64, sha256) values ('a.pdf', 'post@gh063.example', 'x', 'sha063a') returning id into pe;
  r := beleg_einlesen(pe, '{"art":"lieferschein","nummer":"LS1","fin":"WBATEST0630000001","positionen":[{"artikelnr":"gh4711","bezeichnung":"Bremsscheibe","menge":1,"ek_netto":41}]}');
  if (r ->> 'neue_artikel')::int <> 0 then raise exception 'TEST: Händlernummer nicht erkannt'; end if;
  select sum(menge) m, count(*) c, count(wareneingang_position_id) g into p from auftragsposition x join artikel ar on ar.id = x.artikel_id where auftrag_id = a and ar.herstellernr = 'T063-BS';
  if p.m <> 2 or p.c <> 2 or p.g <> 1 then raise exception 'TEST: Teillieferung doppelt oder falsch: % Stück, % Positionen', p.m, p.c; end if;
  if (select status from bestellung where id = b) <> 'bestellt' then raise exception 'TEST: zu früh geliefert'; end if;
  insert into posteingang (dateiname, absender, inhalt_base64, sha256) values ('b.pdf', 'post@gh063.example', 'x', 'sha063b') returning id into pe;
  r := beleg_einlesen(pe, '{"art":"lieferschein","nummer":"LS2","fin":"WBATEST0630000001","positionen":[{"artikelnr":"GH 4711","bezeichnung":"Bremsscheibe","menge":1,"ek_netto":40},{"artikelnr":"GH 4712","bezeichnung":"Belag","menge":1,"ek_netto":30}]}');
  select sum(menge * einzelpreis_netto) s, count(*) filter (where wareneingang_position_id is null) offen into p from auftragsposition where auftrag_id = a;
  if p.s <> 175 or p.offen <> 0 then raise exception 'TEST: nach Lieferung % netto, % offen', p.s, p.offen; end if;
  if (select status from bestellung where id = b) <> 'geliefert' then raise exception 'TEST: Bestellung nicht abgeschlossen'; end if;

  -- Lieferschein ohne FIN: Zuordnung über die Bestellung; Übermenge bleibt offen
  r := warenkorb_uebernehmen(gen_random_uuid(), a, l, '[{"bestellnr":"GH 4713","bezeichnung":"Filter","menge":1,"ek_netto":10}]', true);
  insert into posteingang (dateiname, absender, inhalt_base64, sha256) values ('c.pdf', 'post@gh063.example', 'x', 'sha063c') returning id into pe;
  r := beleg_einlesen(pe, '{"art":"lieferschein","nummer":"LS3","positionen":[{"artikelnr":"GH 4713","bezeichnung":"Filter","menge":3,"ek_netto":10}]}');
  if (r ->> 'zugeordnet')::int <> 1 then raise exception 'TEST: ohne FIN nicht über Bestellung zugeordnet: %', r; end if;
  select sum(x.menge) into n from auftragsposition x join artikel ar on ar.id = x.artikel_id where auftrag_id = a and ar.bezeichnung = 'Filter';
  if n <> 1 then raise exception 'TEST: mehr zugeordnet als bestellt: %', n; end if;
  if (select rest from teile_offen() where wareneingang_id = (r ->> 'wareneingang_id')::uuid) <> 2 then raise exception 'TEST: Rest nicht offen'; end if;
  -- zwei Aufträge warten auf dasselbe Teil: nicht raten
  insert into auftrag (kunde_id, fahrzeug_id) values (k, fz) returning id into w;
  perform warenkorb_uebernehmen(gen_random_uuid(), a, l, '[{"bestellnr":"GH 4713","menge":1,"ek_netto":10}]', true);
  perform warenkorb_uebernehmen(gen_random_uuid(), w, l, '[{"bestellnr":"GH 4713","menge":1,"ek_netto":10}]', true);
  if exists (select 1 from bestellt_fuer(l, (select artikel_id from lieferant_artikel where lieferant_id = l and bestellnr = 'GH4713'))) then raise exception 'TEST: Auftrag geraten'; end if;

  -- vorhandene Position bestellen, nicht zweimal
  insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto) values (a, 50, 'Dichtung', 1, 5) returning id into wp;
  b := auftrag_teile_bestellen(a, l, array[wp]);
  begin perform auftrag_teile_bestellen(a, l, array[wp]); raise exception 'TEST: doppelt bestellt';
  exception when raise_exception then if sqlerrm not like '%schon bestellt%' then raise; end if; end;
  update bestellung set status = 'storniert' where id = b;
  perform auftrag_teile_bestellen(a, l, array[wp]);   -- nach Storno wieder möglich
  begin update lieferant set shop_url = 'javascript:alert(1)' where id = l; raise exception 'TEST: unsichere Shop-Adresse';
  exception when check_violation then null; end;
end $$;
rollback;
