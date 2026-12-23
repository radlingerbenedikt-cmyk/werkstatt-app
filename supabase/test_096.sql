-- 096: Rechte je Mitarbeiter; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0096-0000000000c1', 'chef96@example.org'), ('00000000-0000-0000-0096-0000000000b1', 'mit96@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0096-0000000000c1', 'chef96@example.org', 'chef') on conflict (user_id) do update set rolle = 'chef';
insert into mitarbeiter_zugang (user_id, email) values ('00000000-0000-0000-0096-0000000000b1', 'mit96@example.org');
insert into firma (id, name, strasse, plz, ort, steuernummer) values (1, 'T', 'S', '1', 'O', '1') on conflict (id) do nothing;
insert into kunde (id, nachname) values ('00000000-0000-0000-0096-00000000000a', 'Recht');
insert into artikel (id, artikelnr, bezeichnung, kategorie, vk_netto, ek_netto) values ('00000000-0000-0000-0096-00000000000b', 'T96', 'Teil', 'teil', 10, 5);
insert into auftrag (id, kunde_id, status) values ('00000000-0000-0000-0096-00000000000d', '00000000-0000-0000-0096-00000000000a', 'fertig'), ('00000000-0000-0000-0096-00000000001d', '00000000-0000-0000-0096-00000000000a', 'fertig');
insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz) values ('00000000-0000-0000-0096-00000000000d', 1, 'Arbeit', 1, 'Std', 100, 19), ('00000000-0000-0000-0096-00000000001d', 1, 'Arbeit', 1, 'Std', 50, 19);
insert into bankumsatz (buchungsdatum, betrag, gegenpartei, verwendungszweck, import_hash) values (current_date, 5, 'X', 'Y', 't96');
create temp table t96 (id uuid, entwurf uuid) on commit drop;
grant all on t96 to authenticated;

create function pg_temp.als(p text) returns void language sql as $$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0096-0000000000%s","role":"authenticated"}', p), true) $$;
-- Erwartet, dass der Befehl am fehlenden Recht scheitert
create function pg_temp.verboten(p_sql text, p_recht text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when insufficient_privilege then
    if sqlerrm not like '%Recht „' || p_recht || '“%' then raise exception 'TEST: falsche Meldung bei %: %', p_sql, sqlerrm; end if; return; end;
  raise exception 'TEST: ohne Recht % möglich: %', p_recht, p_sql;
end $$;

grant execute on function pg_temp.als(text), pg_temp.verboten(text, text) to authenticated;

select pg_temp.als('c1');
set local role authenticated;
do $$ declare r uuid; e uuid; begin
  select id into r from rechnung_aus_auftrag('00000000-0000-0000-0096-00000000000d') x(id);
  update rechnung set leistungsdatum = current_date where id = r; perform rechnung_festschreiben(r);
  select id into e from rechnung_aus_auftrag('00000000-0000-0000-0096-00000000001d') x(id);
  update rechnung set leistungsdatum = current_date where id = e;
  insert into t96 values (r, e);
  begin perform zugang_rechte('00000000-0000-0000-0096-0000000000b1', array['alles']); raise exception 'TEST: unbekanntes Recht angenommen'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
end $$;

select pg_temp.als('b1');
do $$ declare t text; begin
  if zugang_ich() -> 'rechte' <> '[]' then raise exception 'TEST: neues Konto hat Rechte: %', zugang_ich(); end if;
  foreach t in array array['rechnung', 'rechnungsposition', 'zahlung', 'mahnung', 'datev_export', 'bankumsatz', 'v_offene_posten', 'v_umsatz_monat', 'v_nachkalkulation', 'v_export_rechnungen', 'v_mahnwesen', 'v_kooperation_monat'] loop
    execute format('select count(*)::text from public.%I', t) into t; if t <> '0' then raise exception 'TEST: Geld ohne Recht lesbar'; end if;
  end loop;
  if (cockpit_tag(current_date) ->> 'umsatz')::numeric <> 0 then raise exception 'TEST: Umsatz sichtbar'; end if;
  perform pg_temp.verboten(format('select rechnung_festschreiben(%L)', (select entwurf from t96)), 'Rechnungen');
  perform pg_temp.verboten('select rechnung_aus_auftrag(''00000000-0000-0000-0096-00000000001d'')', 'Rechnungen');
  perform pg_temp.verboten('select assistent_abfrage(''umsatz'', current_date, null)', 'Rechnungen');
  perform pg_temp.verboten('delete from rechnung', 'Rechnungen');
  perform pg_temp.verboten('update bankumsatz set notiz = ''x''', 'Bank');
  perform pg_temp.verboten('insert into lieferant (name) values (''L96'')', 'Einkauf');
  perform pg_temp.verboten('insert into bestellung (lieferant_id) values (null)', 'Einkauf');
  perform pg_temp.verboten('insert into lagerbewegung (artikel_id, menge, art) values (''00000000-0000-0000-0096-00000000000b'', 5, ''korrektur'')', 'Lager');
  perform pg_temp.verboten('insert into inventur default values', 'Lager');
  perform pg_temp.verboten('update artikel set vk_netto = 1 where artikelnr = ''T96''', 'Preise');
  perform pg_temp.verboten('update artikel set ek_netto = 1 where artikelnr = ''T96''', 'Preise');
  perform pg_temp.verboten('update kunde set aufschlag_prozent = 1 where id = ''00000000-0000-0000-0096-00000000000a''', 'Preise');
  perform pg_temp.verboten('delete from auftrag_foto', 'Löschen');
  perform pg_temp.verboten('update firma set telefon = ''1''', 'Einstellungen');
  begin perform zugang_rechte('00000000-0000-0000-0096-0000000000b1', array['bank']); raise exception 'TEST: gibt sich selbst Rechte'; exception when insufficient_privilege then null; end;
  begin update mitarbeiter_zugang set rechte = array['bank']; raise exception 'TEST: Rechte direkt geändert'; exception when insufficient_privilege then null; end;
  -- Der Schutz abgerechneter Aufträge wirkt auch, wenn das Konto die Rechnung nicht sieht
  begin update auftrag set status = 'in_arbeit' where id = '00000000-0000-0000-0096-00000000000d'; raise exception 'TEST: abgerechneter Auftrag wieder offen';
  exception when raise_exception then if sqlerrm not like 'Der Auftrag ist abgerechnet%' then raise; end if; end;
  -- Die tägliche Arbeit geht ohne besondere Rechte
  insert into kunde (nachname) values ('Laufkunde');
  update artikel set lagerplatz = 'A1' where artikelnr = 'T96'; if not found then raise exception 'TEST: Lagerplatz'; end if;
  insert into auftrag (kunde_id) values ('00000000-0000-0000-0096-00000000000a');
  update auftrag set kundenwunsch = 'x' where id = '00000000-0000-0000-0096-00000000001d'; if not found then raise exception 'TEST: Auftrag'; end if;
end $$;

-- Einzeln vergeben: Einkauf darf buchen, aber keinen Verkaufspreis ändern; Bank schließt Rechnungen ein
select pg_temp.als('c1');
do $$ begin perform zugang_rechte('00000000-0000-0000-0096-0000000000b1', array['einkauf']); end $$;
select pg_temp.als('b1');
do $$ begin
  insert into lieferant (name) values ('L96');
  update artikel set ek_netto = 6 where artikelnr = 'T96'; if not found then raise exception 'TEST: Einkaufspreis'; end if;
  perform pg_temp.verboten('update artikel set vk_netto = 1 where artikelnr = ''T96''', 'Preise');
  if exists (select 1 from rechnung) then raise exception 'TEST: Einkauf sieht Rechnungen'; end if;
end $$;
select pg_temp.als('c1');
do $$ begin perform zugang_rechte('00000000-0000-0000-0096-0000000000b1', array['bank']); end $$;
select pg_temp.als('b1');
do $$ begin
  if zugang_ich() -> 'rechte' <> '["rechnungen", "bank"]' then raise exception 'TEST: Bank ohne Rechnungen: %', zugang_ich() -> 'rechte'; end if;
  if not exists (select 1 from bankumsatz where import_hash = 't96') or not exists (select 1 from rechnung) then raise exception 'TEST: Recht vergeben, aber nichts zu sehen'; end if;
  perform rechnung_festschreiben((select entwurf from t96));
  perform pg_temp.verboten('delete from auftrag_zeit', 'Löschen');
end $$;
reset role;
-- Server-Zugang (Belegannahme, Webhooks) bleibt von den Rechten unberührt
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
do $$ begin insert into lieferant (name) values ('Server96'); insert into kunde (nachname) values ('Server96'); update artikel set vk_netto = 11 where artikelnr = 'T96'; end $$;
reset role;
do $$ begin
  if (select count(*) from sicherheitsereignis where art = 'rechte' and text like '%mit96@%') <> 2 then raise exception 'TEST: Rechteänderung nicht protokolliert'; end if;
end $$;
rollback;
