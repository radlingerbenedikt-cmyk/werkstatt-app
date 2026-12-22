-- 088: in einem Zug; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000088a1', 'helfer088@example.org'), ('00000000-0000-0000-0000-0000000088a2', 'fremd088@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000088a1', 'helfer088@example.org', 'mitarbeiter') on conflict (user_id) do update set rolle = excluded.rolle;
delete from mitarbeiter_zugang where user_id = '00000000-0000-0000-0000-0000000088a2';
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0088-000000000001', 'privat', 'Partner');
insert into artikel (id, artikelnr, bezeichnung) values ('00000000-0000-0000-0088-0000000000c1', 'A88', 'Filter');
insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0088-0000000000a1', '00000000-0000-0000-0088-000000000001'), ('00000000-0000-0000-0088-0000000000a2', '00000000-0000-0000-0088-000000000001');
insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values ('00000000-0000-0000-0088-0000000000a1', 1, 'Teil', 2, 50, 19);
insert into posteingang (id, dateiname, inhalt_base64) values ('00000000-0000-0000-0088-0000000000e1', 'r88.xml', 'eA==');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000088a1","email":"helfer088@example.org","role":"authenticated"}';
do $$ declare w uuid; w2 uuid; b uuid; r uuid; pe uuid := '00000000-0000-0000-0088-0000000000e1';
  kopf jsonb := '{"rechnung_lieferant_nr":"R88","datum":"2026-12-01","beleg_netto":30,"beleg_ust":5.7,"beleg_brutto":35.7,"notiz":"n"}';
  l jsonb := '{"name":"Teile 88","ust_id":"DE888888888","ort":"O"}';
  gut jsonb := '[{"artikel_id":"00000000-0000-0000-0088-0000000000c1","menge":2,"ek_netto":10},{"artikelnr":"A88","bezeichnung":"Neu","kategorie":"oel","einheit":"l","menge":1,"ek_netto":10}]';
begin
  -- Fehler in der zweiten Zeile: auch Lieferant, Artikel und Beleg sind weg, der zweite Versuch klappt
  begin perform wareneingang_anlegen(l, kopf, gut || '[{"bezeichnung":"kaputt","menge":0,"ek_netto":1}]', pe); raise exception 'TEST: Menge 0'; exception when check_violation then null; end;
  if exists (select 1 from lieferant where name = 'Teile 88') or exists (select 1 from wareneingang where rechnung_lieferant_nr = 'R88') or (select wareneingang_id from posteingang where id = pe) is not null then raise exception 'TEST: Reste nach Abbruch'; end if;
  w := wareneingang_anlegen(l, kopf, gut, pe);
  if (select string_agg(p.pos || a.artikelnr || a.kategorie || p.menge, ',' order by p.pos) from wareneingang_position p join artikel a on a.id = p.artikel_id where p.wareneingang_id = w) <> '1A88teil2.000,2A88-TEIoel1.000' then raise exception 'TEST: Positionen'; end if;
  if (select status || (wareneingang_id = w) from posteingang where id = pe) <> 'importierttrue' then raise exception 'TEST: Posteingang'; end if;
  begin perform wareneingang_anlegen(l, kopf || '{"rechnung_lieferant_nr":"R89"}', gut, pe); raise exception 'TEST: Mail doppelt'; exception when raise_exception then if sqlerrm not like '%schon übernommen%' then raise; end if; end;
  begin perform wareneingang_anlegen(l, kopf, gut); raise exception 'TEST: Beleg doppelt'; exception when raise_exception then if sqlerrm not like '%bereits importiert%' then raise; end if; end;
  w2 := wareneingang_anlegen('{"name":"teile 88"}', '{"rechnung_lieferant_nr":"R90"}', gut);
  if (select count(*) from lieferant where lower(name) = 'teile 88') <> 1 or (select count(distinct lieferant_id) from wareneingang where id in (w, w2)) <> 1 then raise exception 'TEST: Lieferant doppelt'; end if;
  begin perform wareneingang_anlegen(l, '{}', '[]'); raise exception 'TEST: leer'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  -- Bestellung
  begin perform bestellung_anlegen((select lieferant_id from wareneingang where id = w), '[{"bezeichnung":"x","menge":1},{"bezeichnung":"y","menge":0}]'); raise exception 'TEST: Bestellung Menge 0'; exception when check_violation then null; end;
  if exists (select 1 from bestellung b2 where b2.lieferant_id = (select lieferant_id from wareneingang where id = w)) then raise exception 'TEST: leere Bestellung'; end if;
  b := bestellung_anlegen((select lieferant_id from wareneingang where id = w), '[{"bezeichnung":"x","menge":1.5,"ek_netto":2}]');
  if (select status || (select sum(menge) from bestellposition where bestellung_id = b) from bestellung where id = b) <> 'entwurf1.500' then raise exception 'TEST: Bestellung'; end if;
  begin perform bestellung_anlegen((select lieferant_id from wareneingang where id = w), '[]'); raise exception 'TEST: Bestellung leer'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  -- Sammelrechnung
  begin perform sammelrechnung_erstellen('00000000-0000-0000-0088-0000000000a2', '2026-11-01', '2026-11-30', 't'); raise exception 'TEST: ohne Positionen'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  begin perform sammelrechnung_erstellen('00000000-0000-0000-0088-0000000000a1', '2026-11-30', '2026-11-01', 't'); raise exception 'TEST: Zeitraum'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  r := sammelrechnung_erstellen('00000000-0000-0000-0088-0000000000a1', '2026-11-01', '2026-11-30', 'Sammel');
  if (select leistungsdatum || ' ' || leistungszeitraum_bis || kopftext || status from rechnung where id = r) <> '2026-11-01 2026-11-30Sammelentwurf' or (select status from auftrag where id = '00000000-0000-0000-0088-0000000000a1') <> 'fertig' then raise exception 'TEST: Sammelrechnung'; end if;
  begin perform sammelrechnung_erstellen('00000000-0000-0000-0088-0000000000a1', '2026-11-01', '2026-11-30', 't'); raise exception 'TEST: zweimal'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  update auftrag set status = 'storniert' where id = '00000000-0000-0000-0088-0000000000a2';
  begin perform sammelrechnung_erstellen('00000000-0000-0000-0088-0000000000a2', '2026-11-01', '2026-11-30', 't'); raise exception 'TEST: storniert'; exception when raise_exception then if sqlerrm not like '%storniert.' then raise; end if; end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000088a2","email":"fremd088@example.org","role":"authenticated"}';
do $$ begin
  begin perform wareneingang_anlegen('{"name":"F"}', '{}', '[{"bezeichnung":"x","menge":1,"ek_netto":1}]'); raise exception 'TEST: fremdes Konto'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if to_regrole('anon') is not null and (has_function_privilege('anon', 'public.wareneingang_anlegen(jsonb,jsonb,jsonb,uuid)', 'execute') or has_function_privilege('anon', 'public.bestellung_anlegen(uuid,jsonb)', 'execute')
     or has_function_privilege('anon', 'public.sammelrechnung_erstellen(uuid,date,date,text)', 'execute')) then raise exception 'TEST: anon'; end if;
end $$;
rollback;
