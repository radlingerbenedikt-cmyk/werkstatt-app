-- =====================================================================
--  088: In einem Zug
--   1. wareneingang_anlegen: Lieferant, neue Artikel, Beleg, Positionen und der Vermerk im Posteingang entstehen zusammen. Vorher blieb nach einem
--      Netzabbruch ein leerer Wareneingang stehen, und der zweite Versuch meldete „bereits importiert“.
--   2. bestellung_anlegen: Bestellung und Positionen zusammen, keine leeren Bestellungen mehr.
--   3. sammelrechnung_erstellen: Auftrag fertig, Rechnungsentwurf und Leistungszeitraum zusammen.
--  Alles läuft mit den Rechten des angemeldeten Kontos. Benötigt 087. Mehrfach ausführbar.
-- =====================================================================
create or replace function public.wareneingang_anlegen(p_lieferant jsonb, p_kopf jsonb, p_positionen jsonb, p_posteingang uuid default null) returns uuid
language plpgsql volatile set search_path = public, pg_temp as $$
declare l lieferant; w uuid; z jsonb; a uuid; nr text; i int := 0; beleg text := nullif(btrim(p_kopf ->> 'rechnung_lieferant_nr'), ''); da record;
begin
  if jsonb_typeof(p_positionen) is distinct from 'array' or jsonb_array_length(p_positionen) not between 1 and 2000 then raise exception 'Der Beleg hat keine Positionen.'; end if;
  perform pg_advisory_xact_lock(hashtext('wareneingang_anlegen'));
  if p_posteingang is not null then
    select status, wareneingang_id into da from posteingang where id = p_posteingang for update;
    if not found then raise exception 'Diese Mail gibt es nicht mehr. Bitte neu laden.'; end if;
    if da.wareneingang_id is not null then raise exception 'Dieser Beleg wurde schon übernommen. Bitte den Posteingang neu laden.'; end if;
  end if;

  if p_lieferant ->> 'id' is not null then
    select * into l from lieferant where id = (p_lieferant ->> 'id')::uuid;
    if not found then raise exception 'Lieferant nicht gefunden.'; end if;
  else
    -- Hat ihn inzwischen jemand anderes angelegt?
    select * into l from lieferant where ust_id = nullif(p_lieferant ->> 'ust_id', '') order by erstellt_am limit 1;
    if l.id is null then select * into l from lieferant where lower(name) = lower(coalesce(nullif(btrim(p_lieferant ->> 'name'), ''), 'Unbekannter Lieferant')) order by erstellt_am limit 1; end if;
    if l.id is null then
      insert into lieferant (name, ust_id, steuernummer, strasse, plz, ort, email, telefon, notiz)
      values (coalesce(nullif(btrim(p_lieferant ->> 'name'), ''), 'Unbekannter Lieferant'), p_lieferant ->> 'ust_id', p_lieferant ->> 'steuernummer', p_lieferant ->> 'strasse', p_lieferant ->> 'plz',
              p_lieferant ->> 'ort', p_lieferant ->> 'email', p_lieferant ->> 'telefon', 'Automatisch aus E-Rechnung angelegt') returning * into l;
    end if;
  end if;
  if beleg is not null and exists (select 1 from wareneingang x where x.lieferant_id = l.id and x.rechnung_lieferant_nr = beleg) then
    raise exception 'Rechnung % von % wurde bereits importiert.', beleg, l.name;
  end if;

  insert into wareneingang (lieferant_id, rechnung_lieferant_nr, datum, beleg_xml, beleg_format, beleg_netto, beleg_ust, beleg_brutto, faellig_am, skonto_prozent, skonto_bis, notiz)
  values (l.id, beleg, coalesce((p_kopf ->> 'datum')::date, current_date), p_kopf ->> 'beleg_xml', p_kopf ->> 'beleg_format', (p_kopf ->> 'beleg_netto')::numeric, (p_kopf ->> 'beleg_ust')::numeric,
          (p_kopf ->> 'beleg_brutto')::numeric, (p_kopf ->> 'faellig_am')::date, (p_kopf ->> 'skonto_prozent')::numeric, (p_kopf ->> 'skonto_bis')::date, p_kopf ->> 'notiz') returning id into w;

  for z in select * from jsonb_array_elements(p_positionen) loop
    i := i + 1; a := (z ->> 'artikel_id')::uuid;
    if a is null then
      nr := coalesce(nullif(btrim(z ->> 'artikelnr'), ''), nullif(btrim(z ->> 'ean'), ''), upper(left(l.name, 3)) || '-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 10)));
      if exists (select 1 from artikel where artikelnr = nr) then nr := nr || '-' || upper(left(l.name, 3)); end if;
      if exists (select 1 from artikel where artikelnr = nr) then nr := nr || '-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 6)); end if;
      insert into artikel (artikelnr, bezeichnung, kategorie, einheit, ean, herstellernr, lieferant_id, ek_netto, ust_satz)
      select nr, coalesce(nullif(btrim(z ->> 'bezeichnung'), ''), nr), x.kategorie, coalesce(z ->> 'einheit', 'Stk'), z ->> 'ean', z ->> 'herstellernr', l.id, (z ->> 'ek_netto')::numeric, coalesce((z ->> 'ust_satz')::numeric, 19)
        from jsonb_populate_record(null::artikel, jsonb_build_object('kategorie', coalesce(z ->> 'kategorie', 'teil'))) x returning id into a;
    end if;
    insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto, bemerkung) values (w, i, a, (z ->> 'menge')::numeric, (z ->> 'ek_netto')::numeric, z ->> 'bemerkung');
  end loop;
  if p_posteingang is not null then update posteingang set status = 'importiert', wareneingang_id = w where id = p_posteingang; end if;
  return w;
end $$;

create or replace function public.bestellung_anlegen(p_lieferant uuid, p_positionen jsonb) returns uuid
language plpgsql volatile set search_path = public, pg_temp as $$
declare b uuid;
begin
  if jsonb_typeof(p_positionen) is distinct from 'array' or jsonb_array_length(p_positionen) not between 1 and 500 then raise exception 'Keine Position ausgewählt'; end if;
  insert into bestellung (lieferant_id) values (p_lieferant) returning id into b;
  insert into bestellposition (bestellung_id, artikel_id, bezeichnung, artikelnr, menge, einheit, ek_netto)
  select b, (x ->> 'artikel_id')::uuid, x ->> 'bezeichnung', x ->> 'artikelnr', (x ->> 'menge')::numeric, coalesce(x ->> 'einheit', 'Stk'), (x ->> 'ek_netto')::numeric from jsonb_array_elements(p_positionen) x;
  return b;
end $$;

create or replace function public.sammelrechnung_erstellen(p_auftrag uuid, p_von date, p_bis date, p_text text) returns uuid
language plpgsql volatile set search_path = public, pg_temp as $$
declare r uuid; a auftrag;
begin
  if p_von is null or p_bis is null or p_bis < p_von then raise exception 'Der Leistungszeitraum ist ungültig.'; end if;
  select * into a from auftrag where id = p_auftrag for update;
  if not found then raise exception 'Auftrag nicht gefunden.'; end if;
  if a.status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Der Auftrag ist schon abgerechnet oder storniert.'; end if;
  if not exists (select 1 from auftragsposition where auftrag_id = p_auftrag) then raise exception 'Der Auftrag hat keine Positionen.'; end if;
  update auftrag set status = 'fertig', fertig_am = coalesce(fertig_am, now()) where id = p_auftrag;
  r := rechnung_aus_auftrag(p_auftrag);
  update rechnung set leistungsdatum = p_von, leistungszeitraum_bis = p_bis, kopftext = p_text where id = r;
  return r;
end $$;

revoke all on function public.wareneingang_anlegen(jsonb, jsonb, jsonb, uuid), public.bestellung_anlegen(uuid, jsonb), public.sammelrechnung_erstellen(uuid, date, date, text) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  revoke all on function public.wareneingang_anlegen(jsonb, jsonb, jsonb, uuid), public.bestellung_anlegen(uuid, jsonb), public.sammelrechnung_erstellen(uuid, date, date, text) from anon;
  grant execute on function public.wareneingang_anlegen(jsonb, jsonb, jsonb, uuid), public.bestellung_anlegen(uuid, jsonb), public.sammelrechnung_erstellen(uuid, date, date, text) to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
