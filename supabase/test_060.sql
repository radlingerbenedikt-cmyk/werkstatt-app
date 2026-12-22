-- 060: Leihwagen, Verträge, Unfallakte, Dokumente; keine bleibenden Testdaten
begin;
do $$
declare k uuid; a uuid; w uuid; v uuid; v2 uuid; d uuid; r jsonb; n int; p record; t0 timestamptz := now() - interval '50 hours';
begin
  if not exists (select 1 from firma) then insert into firma (name) values ('Test'); end if;
  insert into kunde (typ, firmenname) values ('gewerbe', 'Test 060') returning id into k;
  insert into auftrag (kunde_id, kundenwunsch) values (k, 'Unfall') returning id into a;
  insert into leihwagen (kennzeichen, km_stand) values ('T-LW 60', 1000) returning id into w;
  insert into leihvertrag (leihwagen_id, kunde_id, auftrag_id, art, von, bis, tagessatz_brutto, km_frei_tag, mehrkm_brutto)
  values (w, k, a, 'miete', t0, now() + interval '1 day', 39, 100, 0.25) returning id into v;
  if (select nummer from leihvertrag where id = v) not like 'LV-%' then raise exception 'TEST: Vertragsnummer'; end if;

  begin insert into leihvertrag (leihwagen_id, kunde_id, von, bis) values (w, k, now(), now() + interval '2 days');
    raise exception 'TEST: Doppelbelegung möglich';
  exception when raise_exception then if sqlerrm not like '%schon vergeben%' then raise; end if; end;
  insert into leihvertrag (leihwagen_id, kunde_id, von, bis) values (w, k, now() + interval '1 day', now() + interval '2 days') returning id into v2;   -- direkt danach geht

  begin update leihvertrag set status = 'ausgegeben', ausgabe_km = 1000, fahrer_name = 'X' where id = v;
    raise exception 'TEST: Ausgabe ohne Unterschrift';
  exception when raise_exception then if sqlerrm not like 'Unterschrift%' then raise; end if; end;
  begin update leihvertrag set status = 'ausgegeben', ausgabe_km = 1000, fahrer_name = 'X', unterschrift = 'data:image/png;base64,AAAA', unterschrift_name = 'X' where id = v;
    raise exception 'TEST: Ausgabe ohne Führerschein';
  exception when raise_exception then if sqlerrm not like 'Führerschein%' then raise; end if; end;
  begin update leihvertrag set status = 'zurueck', rueckgabe_km = 2000 where id = v;
    raise exception 'TEST: Reservierung direkt zurück';
  exception when raise_exception then if sqlerrm not like '%nicht möglich%' then raise; end if; end;
  insert into leihvertrag_foto (leihvertrag_id, phase, bild) values (v, 'ausgabe', 'data:image/png;base64,AAAA');
  update leihvertrag set status = 'ausgegeben', ausgabe_am = t0, ausgabe_km = 1000, ausgabe_tank = 8, fahrer_name = 'X', fuehrerschein_geprueft_am = now(),
         unterschrift = 'data:image/png;base64,AAAA', unterschrift_name = 'X' where id = v;
  begin update leihvertrag set tagessatz_brutto = 99 where id = v; raise exception 'TEST: unterschriebener Vertrag änderbar';
  exception when raise_exception then if sqlerrm not like '%unterschrieben%' then raise; end if; end;
  begin insert into leihvertrag_foto (leihvertrag_id, phase, bild) values (v, 'ausgabe', 'data:image/png;base64,BBBB'); raise exception 'TEST: Ausgabefoto nachgereicht';
  exception when raise_exception then if sqlerrm not like 'Fotos nur%' then raise; end if; end;
  begin delete from leihvertrag_foto where leihvertrag_id = v; raise exception 'TEST: Foto löschbar';
  exception when raise_exception then if sqlerrm not like '%bleiben erhalten%' then raise; end if; end;
  begin update leihvertrag set verlaengert_bis = now() + interval '30 hours' where id = v; raise exception 'TEST: Verlängerung in nächste Reservierung';
  exception when raise_exception then if sqlerrm not like '%schon vergeben%' then raise; end if; end;
  begin update leihvertrag set status = 'ausgegeben', ausgabe_km = 1000, fahrer_name = 'Y', fuehrerschein_geprueft_am = now(), unterschrift = 'data:image/png;base64,AAAA', unterschrift_name = 'Y' where id = v2;
    raise exception 'TEST: Wagen zweimal unterwegs';
  exception when raise_exception then if sqlerrm not like '%noch unterwegs%' then raise; end if; end;
  begin delete from leihvertrag where id = v; raise exception 'TEST: Vertrag löschbar';
  exception when raise_exception then if sqlerrm not like '%nicht gelöscht%' then raise; end if; end;

  begin update leihvertrag set status = 'zurueck', rueckgabe_km = 900 where id = v; raise exception 'TEST: km rückwärts';
  exception when raise_exception then if sqlerrm not like 'km-Stand%' then raise; end if; end;
  -- 50 Stunden = 3 Tage, 420 km bei 3 × 100 frei → 120 Mehrkilometer
  update leihvertrag set status = 'zurueck', rueckgabe_am = now(), rueckgabe_km = 1420, rueckgabe_tank = 6, rueckgabe_schaeden = 'Kratzer hinten' where id = v;
  r := leihvertrag_kosten(v);
  if (r->>'tage')::int <> 3 or (r->>'mehr_km')::int <> 120 or (r->>'gesamt_brutto')::numeric <> 147 then raise exception 'TEST: Kosten falsch: %', r; end if;
  if (select km_stand || schaeden from leihwagen where id = w) <> '1420Kratzer hinten' then raise exception 'TEST: Wagen nicht nachgeführt'; end if;
  perform leihvertrag_berechnen(v);
  select count(*) c, round(sum(menge * einzelpreis_netto * (1 + ust_satz / 100)), 2) s into p from auftragsposition where auftrag_id = a;
  if p.c <> 2 or p.s <> 147 then raise exception 'TEST: Auftragspositionen % / %', p.c, p.s; end if;
  begin perform leihvertrag_berechnen(v); raise exception 'TEST: doppelt berechnet';
  exception when raise_exception then if sqlerrm not like '%schon berechnet%' then raise; end if; end;
  update leihvertrag set status = 'storniert' where id = v2;

  insert into unfall (auftrag_id, unfall_am) values (a, current_date);
  insert into dokument (auftrag_id, vorlage_id, titel, text) values (a, 'abtretung', 'A', 'Text') returning id into d;
  update dokument set text = 'Text 2' where id = d;
  update dokument set unterschrift = 'data:image/png;base64,AAAA', unterschrift_name = 'X', unterschrieben_am = now() where id = d;
  begin update dokument set text = 'anders' where id = d; raise exception 'TEST: unterschriebenes Dokument änderbar';
  exception when raise_exception then if sqlerrm not like '%nicht geändert%' then raise; end if; end;
  begin delete from dokument where id = d; raise exception 'TEST: unterschriebenes Dokument löschbar';
  exception when raise_exception then if sqlerrm not like '%nicht gelöscht%' then raise; end if; end;
  update dokument set widerrufen_am = now() where id = d;
  if exists (select 1 from dokument_vorlage where geprueft_am is not null) then raise exception 'TEST: Vorlage gilt ungeprüft als geprüft'; end if;

  -- nur freigeschaltete Mitarbeiter, öffentlicher Schlüssel gar nicht
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    select count(*) into n from pg_policies where policyname = 'nur_mitarbeiter' and tablename in ('leihwagen', 'leihvertrag', 'leihvertrag_foto', 'unfall', 'dokument', 'dokument_vorlage');
    if n <> 6 then raise exception 'TEST: Mitarbeiter-Schutz fehlt (%)', n; end if;
    if has_table_privilege('anon', 'leihvertrag', 'select') or has_function_privilege('anon', 'leihvertrag_berechnen(uuid)', 'execute') then raise exception 'TEST: anon hat Zugriff'; end if;
  end if;
end $$;
rollback;
