-- =====================================================================
--  091: Richtig zugeordnet, sinnvolle Werte
--   1. Online-Termin: Das Kennzeichen allein bestimmt nicht mehr den Kunden. Bucht jemand ein gebraucht gekauftes Auto, landete der
--      Auftrag beim Vorbesitzer, sichtbar in dessen Kundenportal. Jetzt müssen Name, Telefon oder E-Mail dazu passen; sonst neuer Kunde mit Hinweis.
--   2. Auftrag und Rechnung: Das Fahrzeug gehört zum Kunden, die Rechnung zum Kunden und Fahrzeug ihres Auftrags.
--   3. Festschreiben: kein Leistungsdatum weit in Zukunft oder Vergangenheit, kein verdrehter Zeitraum, kein unsinniges Zahlungsziel.
--   4. Grenzen für Tippfehler bei km-Stand, Preisen, Mengen, Freigaben, Leihwagen und Terminen.
--  2 und 4 prüfen nur, was sich ändert; vorhandene Daten bleiben unberührt. Benötigt 090. Mehrfach ausführbar.
-- =====================================================================
-- ---------- 1. Online-Termin ----------
create or replace function werkstatt_intern.telefon_kurz(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''), '\(0\)', '', 'g'), '[^0-9+]', '', 'g'), '^(\+|00)49', '0')
$$;

create or replace function public.termin_uebernehmen(p_anfrage uuid, p_kunde uuid default null) returns uuid
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  t termin_anfrage; k uuid := p_kunde; fz uuid; a uuid; buehne uuid; v_art text;
  vn text; nn text; tel text; halter text;
begin
  perform id from firma where id = 1 for update;
  select * into t from termin_anfrage where id = p_anfrage for update;
  if not found then raise exception 'Anfrage nicht gefunden'; end if;
  if t.status <> 'neu' then raise exception 'Anfrage ist schon bearbeitet'; end if;
  tel := werkstatt_intern.telefon_kurz(t.telefon);
  if k is null then select id into k from kunde where id = t.portal_kunde_id and aktiv; end if;   -- aus dem Kundenportal gebucht

  -- Das Kennzeichen allein sagt nicht, wer bucht: Das Auto kann verkauft sein. Es muss noch etwas passen.
  if k is null and t.kennzeichen is not null then
    select f.kunde_id, f.id into k, fz from fahrzeug f join kunde h on h.id = f.kunde_id
     where upper(regexp_replace(f.kennzeichen, '[\s-]', '', 'g')) = upper(regexp_replace(t.kennzeichen, '[\s-]', '', 'g')) and f.aktiv and h.aktiv
       and (lower(h.email) = lower(t.email) or (tel <> '' and tel in (werkstatt_intern.telefon_kurz(h.mobil), werkstatt_intern.telefon_kurz(h.telefon)))
            or (length(btrim(coalesce(h.nachname, h.firmenname))) >= 2
                and ' ' || regexp_replace(lower(t.name), '[^[:alnum:]]+', ' ', 'g') || ' ' like '% ' || btrim(regexp_replace(lower(coalesce(h.nachname, h.firmenname)), '[^[:alnum:]]+', ' ', 'g')) || ' %'))
     order by f.erstellt_am desc limit 1;
  end if;
  if k is null and t.email is not null then select id into k from kunde where lower(email) = lower(t.email) and aktiv order by erstellt_am limit 1; end if;
  if k is null and tel <> '' then
    select id into k from kunde
     where aktiv and tel in (werkstatt_intern.telefon_kurz(mobil), werkstatt_intern.telefon_kurz(telefon)) order by erstellt_am limit 1;
  end if;
  if k is null then
    vn := nullif(split_part(trim(t.name), ' ', 1), '');
    nn := nullif(trim(substr(trim(t.name), length(split_part(trim(t.name), ' ', 1)) + 1)), '');
    insert into kunde (typ, vorname, nachname, email, mobil)
    values ('privat', case when nn is null then null else vn end, coalesce(nn, vn), t.email, t.telefon) returning id into k;
  end if;
  if fz is null and t.kennzeichen is not null then
    select string_agg(h.kundennr || ' ' || coalesce(h.anzeigename, ''), ', ') into halter from fahrzeug f join kunde h on h.id = f.kunde_id
     where f.kunde_id <> k and f.aktiv and upper(regexp_replace(f.kennzeichen, '[\s-]', '', 'g')) = upper(regexp_replace(t.kennzeichen, '[\s-]', '', 'g'));
    select id into fz from fahrzeug where kunde_id = k and upper(regexp_replace(kennzeichen, '[\s-]', '', 'g')) = upper(regexp_replace(t.kennzeichen, '[\s-]', '', 'g')) limit 1;
    if fz is null then
      insert into fahrzeug (kunde_id, kennzeichen, marke) values (k, t.kennzeichen, nullif(split_part(coalesce(t.fahrzeug, ''), ' ', 1), '')) returning id into fz;
    end if;
  end if;

  -- freien Platz suchen (passende Art zuerst)
  select coalesce(l.platz_art, 'egal') into v_art from termin_leistung l where l.id = t.leistung_id;
  select h.id into buehne from hebebuehne h
   where h.aktiv and (coalesce(v_art, 'egal') = 'egal' or h.art = v_art)
     and not exists (select 1 from auftrag x where x.buehne_id = h.id and x.status in ('angenommen', 'in_arbeit') and x.termin is not null
                       and x.termin < t.start + make_interval(mins => t.dauer_min) and x.termin + make_interval(mins => x.dauer_min) > t.start)
   order by (h.art = coalesce(v_art, 'buehne')) desc, h.sort limit 1;

  if buehne is null then raise exception 'Kein freier Arbeitsplatz – bitte Termin verschieben.'; end if;

  insert into auftrag (kunde_id, fahrzeug_id, termin, dauer_min, buehne_id, kundenwunsch, interne_notiz, quelle, aktionstag_id)
  values (k, fz, t.start, t.dauer_min, buehne, t.leistung || coalesce(E'\n' || t.notiz, ''),
          'Online gebucht' || coalesce(' · ' || t.fahrzeug, '') || coalesce(E'\nBitte klären: Das Kennzeichen ' || t.kennzeichen || ' ist auch hinterlegt bei ' || halter || '.', ''), case when t.aktionstag_id is null then 'online' else 'aktion' end, t.aktionstag_id)
  returning id into a;
  update termin_anfrage set status = 'bestaetigt', auftrag_id = a, bearbeitet_am = now(), bearbeitet_von = app_benutzer() where id = t.id;
  return a;
end $$;

-- ---------- 2. Kunde, Fahrzeug, Auftrag ----------
create or replace function werkstatt_intern.trg_zuordnung() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare a record; n jsonb := to_jsonb(new); auf uuid := (n ->> 'auftrag_id')::uuid;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'UPDATE' and new.kunde_id is not distinct from old.kunde_id and new.fahrzeug_id is not distinct from old.fahrzeug_id
     and auf is not distinct from (to_jsonb(old) ->> 'auftrag_id')::uuid then return new; end if;
  if tg_table_name = 'rechnung' and n ->> 'typ' = 'storno' then return new; end if;            -- übernimmt die Originalrechnung
  if tg_table_name = 'rechnung' and auf is not null then                                       -- das Auto kann inzwischen verkauft sein
    select kunde_id, fahrzeug_id into a from auftrag where id = auf;
    if found and (new.kunde_id <> a.kunde_id or (new.fahrzeug_id is not null and new.fahrzeug_id is distinct from a.fahrzeug_id)) then
      raise exception 'Kunde und Fahrzeug der Rechnung passen nicht zum Auftrag.';
    end if;
  elsif new.fahrzeug_id is not null and exists (select 1 from fahrzeug where id = new.fahrzeug_id and kunde_id <> new.kunde_id) then
    raise exception 'Dieses Fahrzeug gehört einem anderen Kunden. Bitte Kunde und Fahrzeug prüfen.';
  end if;
  return new;
end $$;
do $$ declare t text;
begin
  foreach t in array array['auftrag', 'rechnung'] loop
    execute format('drop trigger if exists ac_zuordnung on %I', t);
    execute format('create trigger ac_zuordnung before insert or update on %I for each row execute function werkstatt_intern.trg_zuordnung()', t);
  end loop;
end $$;

-- ---------- 3. Festschreiben ----------
create or replace function werkstatt_intern.trg_rechnung_fristen() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.typ = 'storno' then return new; end if;
  if new.leistungsdatum > new.rechnungsdatum + 60 then raise exception 'Das Leistungsdatum (%) liegt weit in der Zukunft. Bitte prüfen.', to_char(new.leistungsdatum, 'DD.MM.YYYY'); end if;
  if new.leistungsdatum < new.rechnungsdatum - 1465 then raise exception 'Das Leistungsdatum (%) liegt mehr als vier Jahre zurück. Bitte prüfen.', to_char(new.leistungsdatum, 'DD.MM.YYYY'); end if;
  if new.leistungszeitraum_bis < new.leistungsdatum then raise exception 'Der Leistungszeitraum endet vor seinem Beginn. Bitte prüfen.'; end if;
  if new.leistungszeitraum_bis > new.rechnungsdatum + 400 then raise exception 'Der Leistungszeitraum endet weit in der Zukunft. Bitte prüfen.'; end if;
  if new.zahlungsziel not between new.rechnungsdatum and new.rechnungsdatum + 400 then raise exception 'Das Zahlungsziel (%) passt nicht zum Rechnungsdatum. Bitte prüfen.', to_char(new.zahlungsziel, 'DD.MM.YYYY'); end if;
  return new;
end $$;
drop trigger if exists ad_fristen on rechnung;
create trigger ad_fristen before update on rechnung for each row
  when (old.status = 'entwurf' and new.status = 'festgeschrieben')
  execute function werkstatt_intern.trg_rechnung_fristen();

-- ---------- 4. Grenzen ----------
create or replace function werkstatt_intern.trg_grenzen() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  n jsonb := to_jsonb(new); a jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  heute date := (now() at time zone 'Europe/Berlin')::date; g record;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  for g in select * from (values
      ('fahrzeug', 'km_stand', 0, 3000000, 'km-Stand'), ('auftrag', 'km_stand', 0, 3000000, 'km-Stand'), ('rechnung', 'km_stand', 0, 3000000, 'km-Stand'), ('leihwagen', 'km_stand', 0, 3000000, 'km-Stand'),
      ('leihvertrag', 'ausgabe_km', 0, 3000000, 'km-Stand'), ('leihvertrag', 'rueckgabe_km', 0, 3000000, 'km-Stand'),
      ('artikel', 'ek_netto', 0, 1000000, 'Einkaufspreis'), ('artikel', 'vk_netto', 0, 1000000, 'Verkaufspreis'), ('artikel', 'mindestbestand', 0, 100000, 'Mindestbestand'),
      ('lagerbewegung', 'menge', -100000, 100000, 'Menge'), ('lagerbewegung', 'ek_netto', 0, 1000000, 'Einkaufspreis'),
      ('freigabe', 'betrag_netto', 0, 1000000, 'Betrag'), ('freigabe', 'ust_satz', 0, 30, 'Steuersatz (%)'),
      ('leihvertrag', 'tagessatz_brutto', 0, 5000, 'Tagessatz'), ('leihvertrag', 'mehrkm_brutto', 0, 100, 'Preis je Mehrkilometer'), ('leihvertrag', 'kaution', 0, 100000, 'Kaution'),
      ('leihwagen', 'tagessatz_brutto', 0, 5000, 'Tagessatz'), ('leihwagen', 'mehrkm_brutto', 0, 100, 'Preis je Mehrkilometer'), ('leihwagen', 'kaution', 0, 100000, 'Kaution')) v(tabelle, feld, von, bis, name)
    where tabelle = tg_table_name loop
    if n -> g.feld is distinct from a -> g.feld and jsonb_typeof(n -> g.feld) = 'number' and (n ->> g.feld)::numeric not between g.von and g.bis then
      raise exception '% muss zwischen % und % liegen. Bitte die Eingabe prüfen.', g.name, replace(to_char(g.von, 'FM999,999,990'), ',', '.'), replace(to_char(g.bis, 'FM999,999,990'), ',', '.');
    end if;
  end loop;
  for g in select * from (values                                            -- höchstens so viele Tage in der Zukunft
      ('fahrzeug', 'erstzulassung', 60, 'Die Erstzulassung'), ('fahrzeug', 'naechste_hu', 1900, 'Die nächste HU'), ('fahrzeug', 'km_datum', 1, 'Das Datum des km-Stands'),
      ('auftrag', 'termin', 1100, 'Der Termin'), ('auftrag', 'abholung', 1100, 'Die Abholung'), ('wareneingang', 'datum', 31, 'Das Datum des Wareneingangs'),
      ('freigabe', 'gueltig_bis', 400, 'Die Gültigkeit der Freigabe'), ('leihvertrag', 'bis', 1100, 'Das Ende des Leihvertrags'), ('leihvertrag', 'verlaengert_bis', 1100, 'Das Ende des Leihvertrags')) v(tabelle, feld, tage, name)
    where tabelle = tg_table_name loop
    if n -> g.feld is distinct from a -> g.feld and n ->> g.feld is not null and isfinite((n ->> g.feld)::timestamptz) and (n ->> g.feld)::timestamptz > heute + g.tage + 1 then
      raise exception '% liegt zu weit in der Zukunft. Bitte das Datum prüfen.', g.name;
    end if;
  end loop;
  return new;
end $$;
do $$ declare t text;
begin
  foreach t in array array['fahrzeug', 'auftrag', 'rechnung', 'leihwagen', 'leihvertrag', 'artikel', 'lagerbewegung', 'freigabe', 'wareneingang'] loop
    execute format('drop trigger if exists ad_grenzen on %I', t);
    execute format('create trigger ad_grenzen before insert or update on %I for each row execute function werkstatt_intern.trg_grenzen()', t);
  end loop;
end $$;

revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  -- termin_uebernehmen läuft mit den Rechten des angemeldeten Mitarbeiters
  grant execute on function werkstatt_intern.telefon_kurz(text) to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
