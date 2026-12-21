-- =====================================================================
--  064: Teilebestellung gehärtet
--  * Zwei Händler mit derselben Bestellnummer: bisher landete das Teil des
--    anderen Händlers im Auftrag. Eine Bestellnummer gilt jetzt nur bei
--    ihrem Händler; Hersteller-Nummer und EAN gelten weiter überall.
--  * Belegte Artikelnummer bricht das Einlesen nicht mehr ab.
--  * zuordnung_loesen(): Lieferung lösen löscht ein bestelltes Teil nicht
--    mehr aus dem Auftrag.
--  * warenkorb_abgleich(): zeigt vor dem Übernehmen, welcher Artikel erkannt wird.
--  * Bestellnummern auch bei gleichzeitigem Anlegen eindeutig.
--  Mehrfach ausführbar.
-- =====================================================================
create or replace function artikel_finden(p_lieferant uuid, p_bestellnr text, p_herstellernr text, p_ean text, p_hersteller text)
returns uuid language plpgsql stable set search_path = public as $$
declare
  r uuid;
  b text := nullif(left(trim(coalesce(p_bestellnr, '')), 60), '');
  h text := nullif(left(trim(coalesce(p_herstellernr, '')), 60), '');
  e text := nullif(left(trim(coalesce(p_ean, '')), 60), '');
  m text := nullif(lower(regexp_replace(coalesce(p_hersteller, ''), '[^[:alnum:]]', '', 'g')), '');
begin
  -- 1. gemerkte Bestellnummer dieses Händlers
  select artikel_id into r from lieferant_artikel where lieferant_id = p_lieferant and bestellnr = bestellnr_norm(b);
  if r is not null then return r; end if;
  -- 2. Hersteller-Nummer (nicht bei erkennbar anderem Hersteller) oder EAN
  select a.id into r
    from artikel a
    cross join lateral (select nullif(lower(regexp_replace(coalesce(a.hersteller, ''), '[^[:alnum:]]', '', 'g')), '') as am) x
   where (a.ean = e or a.herstellernr = h)
     and (a.ean = e or m is null or x.am is null or strpos(x.am, m) > 0 or strpos(m, x.am) > 0)
   order by (a.ean is not distinct from e and e is not null) desc, a.aktiv desc, a.erstellt_am limit 1;
  if r is not null then return r; end if;
  -- 3. eigene Artikelnummer: nur wenn der Artikel zu diesem Händler gehört oder keinem.
  --    Lange Nummern sind praktisch immer Hersteller-Nummern und gelten überall.
  select a.id into r from artikel a
   where (a.artikelnr in (b, h) or a.herstellernr = b or a.ean = b)
     and (p_lieferant is null or a.lieferant_id = p_lieferant
          or (a.lieferant_id is null and not exists (select 1 from lieferant_artikel l where l.artikel_id = a.id and l.lieferant_id <> p_lieferant))
          or (length(b) >= 8 and (a.herstellernr = b or a.ean = b)) or (length(h) >= 8 and a.artikelnr = h))
   order by (a.lieferant_id is not distinct from p_lieferant) desc, a.aktiv desc, a.erstellt_am limit 1;
  return r;
end $$;

-- Freie Artikelnummer: Wunsch, sonst Wunsch-2, -3 …
create or replace function artikelnr_frei(p_wunsch text) returns text
language plpgsql stable set search_path = public as $$
declare w text := nullif(left(trim(coalesce(p_wunsch, '')), 60), ''); n int := 1; k text;
begin
  if w is null then return 'NEU-' || left(replace(gen_random_uuid()::text, '-', ''), 10); end if;
  k := w;
  while exists (select 1 from artikel where artikelnr = k) loop n := n + 1; k := left(w, 54) || '-' || n; end loop;
  return k;
end $$;

create or replace function warenkorb_abgleich(p_lieferant uuid, p_positionen jsonb)
returns table (nr int, artikelnr text, bezeichnung text)
language sql stable set search_path = public as $$
  select z.nr::int, a.artikelnr, a.bezeichnung
    from jsonb_array_elements(case when jsonb_typeof(p_positionen) = 'array' then p_positionen else '[]'::jsonb end) with ordinality z(p, nr)
    join artikel a on a.id = artikel_finden(p_lieferant, z.p ->> 'bestellnr', z.p ->> 'herstellernr', z.p ->> 'ean', z.p ->> 'hersteller')
   where z.nr <= 200
$$;

-- Lieferung von einem Auftrag lösen. Bestellte Teile bleiben als „noch nicht geliefert“ stehen.
create or replace function zuordnung_loesen(p_auftragsposition uuid) returns void
language plpgsql volatile set search_path = public as $$
declare ap auftragsposition; a auftrag; z uuid;
begin
  select * into ap from auftragsposition where id = p_auftragsposition for update;
  if not found or ap.wareneingang_position_id is null then raise exception 'Zuordnung nicht gefunden.'; end if;
  select * into a from auftrag where id = ap.auftrag_id for update;
  if a.status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Auftrag % ist schon abgerechnet oder storniert.', a.auftragsnr; end if;
  if ap.bestellposition_id is null then delete from auftragsposition where id = ap.id; return; end if;
  -- Bei einer Teillieferung geteilte Zeile wieder zusammenführen (nur wenn Preis usw. unverändert)
  select x.id into z from auftragsposition x
   where x.bestellposition_id = ap.bestellposition_id and x.auftrag_id = ap.auftrag_id and x.id <> ap.id and x.wareneingang_position_id is null
     and (x.bezeichnung, x.einzelpreis_netto, x.rabatt_prozent, x.ust_satz, x.ust_art, x.einheit) is not distinct from (ap.bezeichnung, ap.einzelpreis_netto, ap.rabatt_prozent, ap.ust_satz, ap.ust_art, ap.einheit)
   limit 1;
  if z is null then update auftragsposition set wareneingang_position_id = null where id = ap.id; return; end if;
  delete from auftragsposition where id = ap.id;
  update auftragsposition set menge = menge + ap.menge, altteil_netto = nullif(coalesce(altteil_netto, 0) + coalesce(ap.altteil_netto, 0), 0) where id = z;
end $$;

create or replace function trg_bestellung_nr() returns trigger
language plpgsql set search_path = public as $$
declare pfx text := 'B-' || to_char(current_date, 'YYYY') || '-';
begin
  if new.nr is null then
    perform pg_advisory_xact_lock(hashtext('bestellung_nr'));
    select pfx || lpad((coalesce(max(substring(nr from length(pfx) + 1)::int), 0) + 1)::text, 4, '0')
      into new.nr from bestellung where nr ~ ('^' || pfx || '[0-9]{1,9}$');
  end if;
  return new;
end $$;

create or replace function warenkorb_uebernehmen(p_ref uuid, p_auftrag uuid, p_lieferant uuid, p_positionen jsonb, p_bestellt boolean)
returns jsonb language plpgsql volatile set search_path = public as $$
declare
  a auftrag; k kunde; f firma; art artikel; b uuid; bp uuid; p jsonb; nr text;
  v_menge numeric; v_ek numeric; v_vk numeric; v_bez text; v_id uuid; v_pos int; n int := 0; n_neu int := 0;
begin
  if p_ref is null then raise exception 'Kennung des Warenkorbs fehlt.'; end if;
  select * into a from auftrag where id = p_auftrag for update;
  if not found then raise exception 'Auftrag nicht gefunden.'; end if;
  if a.status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Auftrag % ist schon abgerechnet oder storniert.', a.auftragsnr; end if;
  if exists (select 1 from bestellung where import_ref = p_ref) then raise exception 'Dieser Warenkorb wurde schon übernommen.'; end if;
  if not exists (select 1 from lieferant where id = p_lieferant and aktiv) then raise exception 'Lieferant nicht gefunden.'; end if;
  if jsonb_typeof(p_positionen) is distinct from 'array' or jsonb_array_length(p_positionen) not between 1 and 200 then raise exception 'Der Warenkorb braucht 1 bis 200 Positionen.'; end if;
  select * into k from kunde where id = a.kunde_id;
  select * into f from firma limit 1;
  select coalesce(max(pos), 0) into v_pos from auftragsposition where auftrag_id = a.id;
  insert into bestellung (lieferant_id, auftrag_id, import_ref, notiz) values (p_lieferant, a.id, p_ref, 'Aus Warenkorb zu Auftrag ' || a.auftragsnr) returning id into b;

  for p in select value from jsonb_array_elements(p_positionen) loop
    n := n + 1;
    v_menge := (p ->> 'menge')::numeric; v_ek := (p ->> 'ek_netto')::numeric; v_vk := (p ->> 'vk_netto')::numeric;
    v_bez := nullif(left(trim(coalesce(p ->> 'bezeichnung', '')), 200), '');
    nr := bestellnr_norm(p ->> 'bestellnr');
    if v_menge is null or v_menge <= 0 or v_menge > 10000 then raise exception 'Position %: Menge ungültig.', n; end if;
    if v_ek is null or v_ek < 0 or v_ek > 1000000 or v_vk < 0 then raise exception 'Position %: Preis ungültig.', n; end if;
    v_id := artikel_finden(p_lieferant, p ->> 'bestellnr', p ->> 'herstellernr', p ->> 'ean', p ->> 'hersteller');
    if v_id is null then
      if v_bez is null then raise exception 'Position %: Bezeichnung fehlt.', n; end if;
      insert into artikel (artikelnr, bezeichnung, hersteller, herstellernr, ean, einheit, kategorie, ek_netto, lieferant_id, ust_satz)
      values (artikelnr_frei(coalesce(nullif(trim(p ->> 'herstellernr'), ''), nr)), v_bez,
              nullif(left(trim(p ->> 'hersteller'), 80), ''), nullif(left(trim(p ->> 'herstellernr'), 60), ''), nullif(left(trim(p ->> 'ean'), 60), ''),
              left(coalesce(nullif(trim(p ->> 'einheit'), ''), 'Stk'), 10), 'teil', v_ek, p_lieferant, coalesce(f.standard_ust, 19))
      returning id into v_id;
      n_neu := n_neu + 1;
    end if;
    select * into art from artikel where id = v_id;
    if nr is not null then insert into lieferant_artikel (lieferant_id, bestellnr, artikel_id) values (p_lieferant, nr, v_id) on conflict do nothing; end if;
    insert into bestellposition (bestellung_id, artikel_id, bezeichnung, artikelnr, menge, einheit, ek_netto)
    values (b, v_id, coalesce(v_bez, art.bezeichnung), coalesce(nullif(trim(p ->> 'bestellnr'), ''), art.artikelnr), v_menge, art.einheit, v_ek) returning id into bp;
    -- VK wie vk_preis(), aber mit dem aktuellen EK aus dem Warenkorb
    insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz, bestellposition_id)
    values (a.id, v_pos + n, v_id, art.bezeichnung, v_menge, art.einheit,
            coalesce(round(case when k.ist_kooperationspartner then v_ek * (1 + coalesce(k.aufschlag_prozent, f.aufschlag_kooperation_prozent) / 100)
                                else coalesce(v_vk, art.vk_netto, v_ek * (1 + coalesce(k.aufschlag_prozent, f.aufschlag_teile_prozent) / 100)) end, 2), v_ek),
            v_ek, art.ust_satz, bp);
  end loop;
  if p_bestellt then update bestellung set status = 'bestellt', bestellt_am = now() where id = b; end if;
  return jsonb_build_object('bestellung_id', b, 'positionen', n, 'neue_artikel', n_neu);
end $$;

create or replace function beleg_einlesen(p_posteingang uuid, p_daten jsonb)
returns jsonb language plpgsql volatile set search_path = public as $$
declare
  pe posteingang; v_art text; v_lief uuid; v_we uuid; v_vorh wareneingang;
  v_nr text; v_ls text; v_datum date; v_fin_beleg text;
  p jsonb; v_pos int := 0; v_art_id uuid; v_menge numeric; v_ek numeric; v_fin text;
  v_kand text; v_auftrag uuid; v_treffer int; v_wp uuid;
  n_pos int := 0; n_zu int := 0; n_neu int := 0; domain text;
begin
  if p_daten is null or jsonb_typeof(p_daten) <> 'object' then raise exception 'Keine ausgelesenen Daten.'; end if;
  select * into pe from posteingang where id = p_posteingang for update;
  if not found then raise exception 'Beleg nicht gefunden.'; end if;
  if pe.status <> 'neu' then raise exception 'Beleg ist schon eingeordnet.'; end if;

  v_art := case when lower(coalesce(p_daten->>'art', '')) = 'rechnung' then 'rechnung' else 'lieferschein' end;
  v_nr := nullif(left(trim(coalesce(p_daten->>'nummer', '')), 60), '');
  v_ls := nullif(left(trim(coalesce(p_daten->>'lieferschein_nr', case when v_art = 'lieferschein' then v_nr end, '')), 60), '');
  begin v_datum := (p_daten->>'datum')::date; exception when others then v_datum := null; end;
  if v_datum is not null and (v_datum > current_date + 7 or v_datum < current_date - 3650) then v_datum := null; end if;
  v_fin_beleg := fin_norm(p_daten->>'fin');

  -- Lieferant: Absender-Domain der E-Mail, sonst gleicher Name
  domain := lower(substring(coalesce(pe.absender, '') from '@([A-Za-z0-9.-]+)'));
  if domain is not null then
    select id into v_lief from lieferant where lower(split_part(coalesce(email, ''), '@', 2)) = domain limit 1;
  end if;
  if v_lief is null and nullif(trim(p_daten->>'lieferant'), '') is not null then
    select id into v_lief from lieferant where lower(name) = lower(trim(p_daten->>'lieferant')) limit 1;
  end if;

  -- Rechnung zu einem schon erfassten Lieferschein → kein zweiter Wareneingang
  if v_art = 'rechnung' and v_ls is not null then
    select * into v_vorh from wareneingang
     where lieferschein_nr = v_ls and (v_lief is null or lieferant_id is null or lieferant_id = v_lief)
     order by erstellt_am desc limit 1;
    if found then
      if v_vorh.status = 'entwurf' and v_nr is not null then
        update wareneingang set rechnung_lieferant_nr = v_nr where id = v_vorh.id;
      end if;
      update posteingang set status = 'importiert', wareneingang_id = v_vorh.id,
             notiz = left('Rechnung ' || coalesce(v_nr, '') || ' zu Lieferschein ' || v_ls || ' – keine neuen Positionen', 500)
       where id = pe.id;
      return jsonb_build_object('wareneingang_id', v_vorh.id, 'art', v_art, 'zu_lieferschein', true, 'positionen', 0, 'zugeordnet', 0);
    end if;
  end if;

  insert into wareneingang (art, lieferant_id, lieferschein_nr, rechnung_lieferant_nr, datum, beleg_sha256, notiz)
  values (v_art, v_lief, v_ls, case when v_art = 'rechnung' then v_nr end, coalesce(v_datum, current_date), pe.sha256,
          left('Automatisch aus E-Mail: ' || pe.dateiname || coalesce(' (' || pe.absender || ')', ''), 500))
  returning id into v_we;

  for p in select value from jsonb_array_elements(case when jsonb_typeof(p_daten->'positionen') = 'array' then p_daten->'positionen' else '[]'::jsonb end) limit 200 loop
    if jsonb_typeof(p) <> 'object' then continue; end if;
    begin v_menge := (p->>'menge')::numeric; exception when others then v_menge := null; end;
    begin v_ek := (p->>'ek_netto')::numeric; exception when others then v_ek := null; end;
    if v_menge is null or v_menge <= 0 or v_menge > 100000 then continue; end if;
    if v_ek is null or v_ek < 0 then v_ek := 0; end if;

    -- Artikel über Hersteller-, EAN- oder Artikelnummer finden, sonst neu anlegen
    v_art_id := artikel_finden(v_lief, p->>'artikelnr', p->>'herstellernr', p->>'ean', null);
    if v_art_id is null then
      v_kand := coalesce(nullif(left(trim(coalesce(p->>'herstellernr', '')), 60), ''), nullif(left(trim(coalesce(p->>'artikelnr', '')), 60), ''),
                         nullif(left(trim(coalesce(p->>'ean', '')), 60), ''), 'NEU-' || left(replace(gen_random_uuid()::text, '-', ''), 10));
      insert into artikel (artikelnr, bezeichnung, herstellernr, ean, einheit, kategorie, ek_netto)
      values (artikelnr_frei(v_kand), left(coalesce(nullif(trim(p->>'bezeichnung'), ''), v_kand), 200),
              nullif(left(trim(coalesce(p->>'herstellernr', '')), 60), ''), nullif(left(trim(coalesce(p->>'ean', '')), 60), ''),
              left(coalesce(nullif(trim(p->>'einheit'), ''), 'Stk'), 10),
              case when lower(coalesce(p->>'einheit', '')) in ('l', 'liter') then 'oel'::artikelkategorie else 'teil'::artikelkategorie end, v_ek)
      returning id into v_art_id;
      n_neu := n_neu + 1;
    end if;

    v_pos := v_pos + 1;
    v_fin := coalesce(fin_norm(p->>'fin'), v_fin_beleg);
    insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto, fin, bezeichnung_beleg)
    values (v_we, v_pos, v_art_id, v_menge, v_ek, v_fin, nullif(left(trim(coalesce(p->>'bezeichnung', '')), 200), ''))
    returning id into v_wp;
    n_pos := n_pos + 1;

    -- FIN eindeutig einem offenen Auftrag zuzuordnen? → direkt anhängen
    if v_fin is not null then
      select count(*), min(a.id::text)::uuid into v_treffer, v_auftrag
        from auftrag a join fahrzeug f on f.id = a.fahrzeug_id
       where upper(f.fin) = v_fin and a.status in ('angenommen', 'in_arbeit', 'fertig');
      if v_treffer = 1 then
        perform wareneingang_zuordnen(v_wp, v_auftrag, v_menge);
        n_zu := n_zu + 1;
      end if;
    elsif v_lief is not null then
      -- Keine FIN auf dem Beleg: über die Bestellung zuordnen, höchstens die bestellte Menge
      select bf.auftrag_id, least(bf.menge, v_menge) into v_auftrag, v_menge from bestellt_fuer(v_lief, v_art_id) bf;
      if found then
        perform wareneingang_zuordnen(v_wp, v_auftrag, v_menge);
        n_zu := n_zu + 1;
      end if;
    end if;
  end loop;

  update posteingang set status = 'importiert', wareneingang_id = v_we,
         notiz = left(case v_art when 'rechnung' then 'Rechnung' else 'Lieferschein' end || ': ' || n_pos || ' Positionen, ' || n_zu || ' einem Auftrag zugeordnet', 500)
   where id = pe.id;
  return jsonb_build_object('wareneingang_id', v_we, 'art', v_art, 'zu_lieferschein', false, 'positionen', n_pos, 'zugeordnet', n_zu, 'neue_artikel', n_neu);
end $$;

drop function if exists artikel_finden(uuid, text[]);

-- ---------- Rechte ----------
revoke execute on function artikel_finden(uuid, text, text, text, text), artikelnr_frei(text), warenkorb_abgleich(uuid, jsonb), zuordnung_loesen(uuid) from public;
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  revoke execute on function artikel_finden(uuid, text, text, text, text), artikelnr_frei(text), warenkorb_abgleich(uuid, jsonb), zuordnung_loesen(uuid) from anon;
  grant execute on function artikel_finden(uuid, text, text, text, text), artikelnr_frei(text), warenkorb_abgleich(uuid, jsonb), zuordnung_loesen(uuid) to authenticated, service_role;
end $$;
