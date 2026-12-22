-- =====================================================================
--  084: Steuereinstellungen nur für Chefs, keine unsinnigen Beträge
--   1. Steuersätze und DATEV-Einstellungen ändert nur ein Chef-Konto (wie bisher schon Steuernummer und Bankverbindung).
--   2. Grenzen für Gebühren, Zinsen, Zahlungsziele, Aufschläge, Steuersätze und Positionsbeträge: Tippfehler landen nicht auf Rechnungen.
--   3. Firmen-Einstellungen bleiben klein. Sie werden auf jeder Kundenseite mitgeladen.
--  Geprüft wird nur, was sich ändert; vorhandene Daten bleiben unberührt. Benötigt 083. Mehrfach ausführbar.
-- =====================================================================
create or replace function werkstatt_intern.trg_plausibel() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  n jsonb := to_jsonb(new); a jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  g record; k text;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  for g in select * from (values
      ('firma', 'standard_ust', 0, 30, 'Standard-USt (%)'), ('firma', 'standard_zahlungsziel_tage', 0, 365, 'Zahlungsziel (Tage)'),
      ('firma', 'stundensatz_netto', 0, 1000, 'Stundensatz'), ('firma', 'kostensatz_stunde', 0, 1000, 'Kostensatz je Stunde'),
      ('firma', 'aufschlag_teile_prozent', -100, 1000, 'Aufschlag Teile (%)'), ('firma', 'aufschlag_kooperation_prozent', -100, 1000, 'Aufschlag Kooperation (%)'),
      ('firma', 'hu_aufschlag_prozent', -100, 1000, 'Aufschlag HU (%)'), ('firma', 'mahn_frist_tage', 1, 365, 'Mahnfrist (Tage)'),
      ('firma', 'mahn_gebuehr_2', 0, 100, 'Mahngebühr'), ('firma', 'mahn_gebuehr_3', 0, 100, 'Mahngebühr'), ('firma', 'basiszinssatz', -5, 20, 'Basiszinssatz (%)'),
      ('kunde', 'zahlungsziel_tage', 0, 365, 'Zahlungsziel (Tage)'), ('kunde', 'aufschlag_prozent', -100, 1000, 'Aufschlag (%)'),
      ('auftragsposition', 'ust_satz', 0, 30, 'Steuersatz (%)'), ('rechnungsposition', 'ust_satz', 0, 30, 'Steuersatz (%)'), ('paket_position', 'einzelpreis_netto', -1000000, 1000000, 'Einzelpreis'),
      ('artikel', 'ust_satz', 0, 30, 'Steuersatz (%)')) v(tabelle, feld, von, bis, name)
    where tabelle = tg_table_name loop
    if n -> g.feld is distinct from a -> g.feld and jsonb_typeof(n -> g.feld) = 'number' and (n ->> g.feld)::numeric not between g.von and g.bis then
      raise exception '% muss zwischen % und % liegen. Bitte die Eingabe prüfen.', g.name, g.von, g.bis;
    end if;
  end loop;
  if tg_table_name in ('auftragsposition', 'rechnungsposition') then
    if (n -> 'menge', n -> 'einzelpreis_netto') is distinct from (a -> 'menge', a -> 'einzelpreis_netto')
       and jsonb_typeof(n -> 'menge') = 'number' and jsonb_typeof(n -> 'einzelpreis_netto') = 'number'   -- NaN und unendlich weist 078 ab
       and abs((n ->> 'menge')::numeric * (n ->> 'einzelpreis_netto')::numeric) > 1000000 then
      raise exception 'Eine Position über 1.000.000 € ist nicht möglich. Bitte Menge und Preis prüfen.';
    end if;
  elsif tg_table_name = 'firma' then
    foreach k in array array['standard_ust', 'ust_saetze', 'datev_beraternummer', 'datev_mandantennummer', 'datev_kontenrahmen', 'datev_sachkontenlaenge', 'datev_wj_beginn_monat', 'datev_debitoren', 'datev_konten'] loop
      if n -> k is distinct from a -> k and not public.ist_chef() then
        raise exception using errcode = '42501', message = 'Steuersätze und DATEV-Einstellungen darf nur ein Chef-Konto ändern.';
      end if;
    end loop;
    if n -> 'ust_saetze' is distinct from a -> 'ust_saetze' and (jsonb_typeof(n -> 'ust_saetze') is distinct from 'array' or jsonb_array_length(n -> 'ust_saetze') not between 1 and 10
       or exists (select 1 from jsonb_array_elements(n -> 'ust_saetze') s where case when jsonb_typeof(s) = 'number' then (s #>> '{}')::numeric not between 0 and 30 else true end)) then
      raise exception 'Auswählbare Steuersätze: ein bis zehn Zahlen zwischen 0 und 30.';
    end if;
    for k in select key from jsonb_each_text(n) e where length(e.value) > 20000 and n -> e.key is distinct from a -> e.key loop
      raise exception 'Diese Einstellung ist zu lang (%).', k;
    end loop;
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['firma', 'kunde', 'auftragsposition', 'rechnungsposition', 'paket_position', 'artikel'] loop
    execute format('drop trigger if exists ad_plausibel on %I', t);
    execute format('create trigger ad_plausibel before insert or update on %I for each row execute function werkstatt_intern.trg_plausibel()', t);
  end loop;
end $$;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then perform werkstatt_intern.nur_mitarbeiter_absichern(); end if;
end $$;
