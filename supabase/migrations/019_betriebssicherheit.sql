-- Öffentliche Buchungen und Übernahmen serialisieren; keine historischen Daten ändern.
create or replace function termin_buchen(
  p_start timestamptz, p_name text, p_telefon text, p_email text, p_kennzeichen text,
  p_fahrzeug text default null, p_notiz text default null, p_leistung uuid default null, p_aktion uuid default null, p_website text default null)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  l termin_leistung; ak aktionstag; v termin_anfrage; dauer int; titel text;
  tel text := nullif(regexp_replace(coalesce(p_telefon, ''), '[^0-9+]', '', 'g'), '');
begin
  -- Einheitliche Sperre vor Kapazitäts- und Rate-Limit-Prüfung.
  perform id from firma where id = 1 for update;
  if coalesce(p_website, '') <> '' then raise exception 'Anfrage abgelehnt'; end if;  -- Spam-Falle
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Bitte Ihren Namen angeben.'; end if;
  if tel is null and coalesce(trim(p_email), '') = '' then raise exception 'Bitte Telefon oder E-Mail angeben, damit wir den Termin bestätigen können.'; end if;
  if p_email is not null and trim(p_email) <> '' and trim(p_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Die E-Mail-Adresse sieht nicht richtig aus.'; end if;
  if (select count(*) from termin_anfrage where erstellt_am > now() - interval '1 hour') >= 30 then
    raise exception 'Gerade sind sehr viele Anfragen eingegangen – bitte rufen Sie uns kurz an.';
  end if;
  if tel is not null and (select count(*) from termin_anfrage where regexp_replace(coalesce(telefon, ''), '[^0-9+]', '', 'g') = tel and erstellt_am > now() - interval '1 day') >= 3 then
    raise exception 'Sie haben heute schon mehrere Termine angefragt – wir melden uns.';
  end if;

  if nullif(trim(p_email), '') is not null and (select count(*) from termin_anfrage where lower(email) = lower(trim(p_email)) and erstellt_am > now() - interval '1 day') >= 3 then
    raise exception 'Sie haben heute schon mehrere Termine angefragt – wir melden uns.';
  end if;
  if p_aktion is not null then
    select * into ak from aktionstag where id = p_aktion and oeffentlich;
    if not found then raise exception 'Diese Aktion gibt es nicht mehr.'; end if;
    if not exists (select 1 from aktion_slots(p_aktion) s where s.start = p_start) then raise exception 'Diese Uhrzeit ist leider gerade vergeben – bitte eine andere wählen.'; end if;
    dauer := ak.raster_min; titel := ak.titel || ': ' || ak.leistung;
  else
    select * into l from termin_leistung where id = p_leistung and aktiv;
    if not found then raise exception 'Bitte eine Leistung wählen.'; end if;
    if not exists (select 1 from termin_slots(p_leistung, (p_start at time zone 'Europe/Berlin')::date, 0) s where s.start = p_start) then
      raise exception 'Diese Uhrzeit ist leider gerade vergeben – bitte eine andere wählen.';
    end if;
    dauer := l.dauer_min; titel := l.name;
  end if;

  insert into termin_anfrage (start, dauer_min, leistung_id, aktionstag_id, leistung, name, telefon, email, kennzeichen, fahrzeug, notiz)
  values (p_start, dauer, l.id, ak.id, titel, left(trim(p_name), 120), left(nullif(trim(p_telefon), ''), 40), left(nullif(lower(trim(p_email)), ''), 160),
          left(upper(nullif(trim(p_kennzeichen), '')), 15), left(nullif(trim(p_fahrzeug), ''), 120), left(nullif(trim(p_notiz), ''), 1000))
  returning * into v;
  return jsonb_build_object('id', v.id, 'start', v.start, 'leistung', v.leistung, 'dauer_min', v.dauer_min);
end $$;

create or replace function termin_uebernehmen(p_anfrage uuid, p_kunde uuid default null) returns uuid
language plpgsql volatile as $$
declare
  t termin_anfrage; k uuid := p_kunde; fz uuid; a uuid; buehne uuid; v_art text;
  vn text; nn text; tel text;
begin
  perform id from firma where id = 1 for update;
  select * into t from termin_anfrage where id = p_anfrage for update;
  if not found then raise exception 'Anfrage nicht gefunden'; end if;
  if t.status <> 'neu' then raise exception 'Anfrage ist schon bearbeitet'; end if;
  tel := regexp_replace(coalesce(t.telefon, ''), '[^0-9+]', '', 'g');

  if k is null and t.kennzeichen is not null then
    select f.kunde_id, f.id into k, fz from fahrzeug f
     where upper(regexp_replace(f.kennzeichen, '[\s-]', '', 'g')) = upper(regexp_replace(t.kennzeichen, '[\s-]', '', 'g')) and f.aktiv limit 1;
  end if;
  if k is null and t.email is not null then select id into k from kunde where lower(email) = t.email and aktiv limit 1; end if;
  if k is null and tel <> '' then
    select id into k from kunde
     where aktiv and (regexp_replace(coalesce(mobil, ''), '[^0-9+]', '', 'g') = tel or regexp_replace(coalesce(telefon, ''), '[^0-9+]', '', 'g') = tel) limit 1;
  end if;
  if k is null then
    vn := nullif(split_part(trim(t.name), ' ', 1), '');
    nn := nullif(trim(substr(trim(t.name), length(split_part(trim(t.name), ' ', 1)) + 1)), '');
    insert into kunde (typ, vorname, nachname, email, mobil)
    values ('privat', case when nn is null then null else vn end, coalesce(nn, vn), t.email, t.telefon) returning id into k;
  end if;
  if fz is null and t.kennzeichen is not null then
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
          'Online gebucht' || coalesce(' · ' || t.fahrzeug, ''), case when t.aktionstag_id is null then 'online' else 'aktion' end, t.aktionstag_id)
  returning id into a;
  update termin_anfrage set status = 'bestaetigt', auftrag_id = a, bearbeitet_am = now(), bearbeitet_von = app_benutzer() where id = t.id;
  return a;
end $$;

-- Lagerabgänge je Artikel serialisieren. Bestehende Fehlbestände bleiben sichtbar;
-- Zugänge zur Korrektur bleiben möglich.
create or replace function trg_lager_abgang_pruefen() returns trigger
language plpgsql volatile set search_path = public as $$
declare bestand numeric;
begin
  perform id from artikel where id = new.artikel_id for update;
  if new.menge < 0 then
    select coalesce(sum(menge), 0) into bestand from lagerbewegung where artikel_id = new.artikel_id;
    if bestand + new.menge < 0 then
      raise exception 'Nicht genug Lagerbestand. Bitte zuerst Wareneingang oder Inventur buchen.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists lager_abgang_pruefen on lagerbewegung;
create trigger lager_abgang_pruefen before insert on lagerbewegung
for each row execute function trg_lager_abgang_pruefen();
revoke execute on function trg_lager_abgang_pruefen() from public;
