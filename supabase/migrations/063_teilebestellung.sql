-- =====================================================================
--  063: Teile beim Großhändler – vom Shop-Warenkorb in den Auftrag
--  * lieferant.shop_url; lieferant_artikel merkt sich die Bestellnummer des Händlers
--  * warenkorb_uebernehmen(): Warenkorb → Artikel, Auftragspositionen, Bestellung
--    (alles oder nichts; derselbe Warenkorb kann nicht zweimal übernommen werden)
--  * auftrag_teile_bestellen(): vorhandene Positionen bestellen
--  * Bestellte Teile werden beim Lieferschein mit der vorhandenen Position verbunden.
--    Vorher entstand eine zweite Position = Teil doppelt auf der Rechnung.
--  Mehrfach ausführbar.
-- =====================================================================
alter table lieferant add column if not exists shop_url text;
alter table lieferant drop constraint if exists lieferant_shop_url_check;
alter table lieferant add constraint lieferant_shop_url_check check (shop_url is null or shop_url ~* '^https://[^\s]+$');

create table if not exists lieferant_artikel (
  lieferant_id uuid not null references lieferant(id) on delete cascade,
  bestellnr    text not null check (length(bestellnr) between 1 and 60),
  artikel_id   uuid not null references artikel(id) on delete cascade,
  erstellt_am  timestamptz not null default now(),
  primary key (lieferant_id, bestellnr)
);
create index if not exists lieferant_artikel_artikel_idx on lieferant_artikel (artikel_id);

alter table bestellung add column if not exists auftrag_id uuid references auftrag(id) on delete set null;
alter table bestellung add column if not exists import_ref uuid;
create unique index if not exists bestellung_import_ref_idx on bestellung (import_ref) where import_ref is not null;
create index if not exists bestellung_auftrag_idx on bestellung (auftrag_id) where auftrag_id is not null;
alter table auftragsposition add column if not exists bestellposition_id uuid references bestellposition(id) on delete set null;
create index if not exists auftragsposition_bestellpos_idx on auftragsposition (bestellposition_id) where bestellposition_id is not null;

create or replace function bestellnr_norm(p text) returns text
language sql immutable set search_path = public as $$
  select nullif(left(upper(regexp_replace(coalesce(p, ''), '\s', '', 'g')), 60), '')
$$;

-- Artikel zu den Nummern eines Belegs/Warenkorbs: erst Bestellnummer des Händlers, dann Hersteller-/EAN-/Artikelnummer
create or replace function artikel_finden(p_lieferant uuid, p_nummern text[]) returns uuid
language plpgsql stable set search_path = public as $$
declare n text; r uuid;
begin
  foreach n in array p_nummern loop
    continue when bestellnr_norm(n) is null;
    select artikel_id into r from lieferant_artikel where lieferant_id = p_lieferant and bestellnr = bestellnr_norm(n);
    if r is not null then return r; end if;
  end loop;
  foreach n in array p_nummern loop
    n := nullif(left(trim(coalesce(n, '')), 60), '');
    continue when n is null;
    select id into r from artikel where herstellernr = n or ean = n or artikelnr = n order by aktiv desc, erstellt_am limit 1;
    if r is not null then return r; end if;
  end loop;
  return null;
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
    v_id := artikel_finden(p_lieferant, array[p ->> 'bestellnr', p ->> 'herstellernr', p ->> 'ean']);
    if v_id is null then
      if v_bez is null then raise exception 'Position %: Bezeichnung fehlt.', n; end if;
      insert into artikel (artikelnr, bezeichnung, hersteller, herstellernr, ean, einheit, kategorie, ek_netto, lieferant_id, ust_satz)
      values (coalesce(nullif(left(trim(p ->> 'herstellernr'), 60), ''), nr, 'NEU-' || left(replace(gen_random_uuid()::text, '-', ''), 10)), v_bez,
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

create or replace function auftrag_teile_bestellen(p_auftrag uuid, p_lieferant uuid, p_positionen uuid[])
returns uuid language plpgsql volatile set search_path = public as $$
declare a auftrag; ap record; b uuid; bp uuid; n int := 0;
begin
  select * into a from auftrag where id = p_auftrag for update;
  if not found or a.status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Auftrag ist nicht mehr offen.'; end if;
  insert into bestellung (lieferant_id, auftrag_id, notiz) values (p_lieferant, a.id, 'Zu Auftrag ' || a.auftragsnr) returning id into b;
  for ap in select x.*, ar.artikelnr, ar.herstellernr, ar.ek_netto as ar_ek from auftragsposition x left join artikel ar on ar.id = x.artikel_id
             where x.auftrag_id = a.id and x.id = any(p_positionen) order by x.pos loop
    if ap.wareneingang_position_id is not null then raise exception '„%“ ist schon geliefert.', ap.bezeichnung; end if;
    if exists (select 1 from bestellposition q join bestellung w on w.id = q.bestellung_id where q.id = ap.bestellposition_id and w.status <> 'storniert') then
      raise exception '„%“ ist schon bestellt.', ap.bezeichnung;
    end if;
    insert into bestellposition (bestellung_id, artikel_id, bezeichnung, artikelnr, menge, einheit, ek_netto)
    values (b, ap.artikel_id, ap.bezeichnung,
            coalesce((select bestellnr from lieferant_artikel where lieferant_id = p_lieferant and artikel_id = ap.artikel_id order by erstellt_am desc limit 1), ap.herstellernr, ap.artikelnr),
            ap.menge, ap.einheit, coalesce(ap.ek_netto, ap.ar_ek)) returning id into bp;
    update auftragsposition set bestellposition_id = bp where id = ap.id;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Keine Position ausgewählt.'; end if;
  return b;
end $$;

-- Lieferung zuordnen: bestellte Position verbinden statt eine zweite anzulegen
create or replace function wareneingang_zuordnen(p_position uuid, p_auftrag uuid, p_menge numeric)
returns uuid language plpgsql volatile set search_path = public as $$
declare
  wp record; a record; art record; schon numeric; neu_id uuid; ust numeric; rest numeric := p_menge; ap auftragsposition; v_best uuid;
begin
  if p_menge is null or p_menge <= 0 then raise exception 'Menge muss größer als 0 sein.'; end if;
  select * into wp from wareneingang_position where id = p_position for update;
  if not found then raise exception 'Lieferschein-Position nicht gefunden.'; end if;
  select * into a from auftrag where id = p_auftrag for update;
  if not found then raise exception 'Auftrag nicht gefunden.'; end if;
  if a.status not in ('angenommen', 'in_arbeit', 'fertig') then
    raise exception 'Auftrag % ist schon abgerechnet oder storniert.', a.auftragsnr;
  end if;
  select coalesce(sum(menge), 0) into schon from auftragsposition where wareneingang_position_id = p_position;
  if schon + p_menge > wp.menge then
    raise exception 'Nur noch % übrig (Lieferschein: %, schon zugeordnet: %).',
      replace(trim_scale(wp.menge - schon)::text, '.', ','), replace(trim_scale(wp.menge)::text, '.', ','), replace(trim_scale(schon)::text, '.', ',');
  end if;

  for ap in select x.* from auftragsposition x join bestellposition q on q.id = x.bestellposition_id join bestellung b on b.id = q.bestellung_id
             where x.auftrag_id = p_auftrag and x.artikel_id = wp.artikel_id and x.wareneingang_position_id is null and x.menge > 0 and b.status <> 'storniert'
             order by x.pos loop
    exit when rest <= 0;
    select bestellung_id into v_best from bestellposition where id = ap.bestellposition_id;
    if ap.menge <= rest then
      update auftragsposition set wareneingang_position_id = p_position, ek_netto = coalesce(nullif(wp.ek_netto, 0), ek_netto) where id = ap.id;
      neu_id := ap.id; rest := rest - ap.menge;
    else   -- Teillieferung: Position aufteilen, Preis bleibt gleich
      update auftragsposition set menge = ap.menge - rest,
             altteil_netto = case when ap.altteil_netto is null then null else nullif(ap.altteil_netto - round(ap.altteil_netto * rest / ap.menge, 2), 0) end where id = ap.id;
      insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, rabatt_prozent, ek_netto, ust_satz, ust_art, altteil_netto, wareneingang_position_id, bestellposition_id)
      values (p_auftrag, (select max(pos) from auftragsposition where auftrag_id = p_auftrag) + 1, ap.artikel_id, ap.bezeichnung, rest, ap.einheit, ap.einzelpreis_netto, ap.rabatt_prozent,
              coalesce(nullif(wp.ek_netto, 0), ap.ek_netto), ap.ust_satz, ap.ust_art, nullif(round(ap.altteil_netto * rest / ap.menge, 2), 0), p_position, ap.bestellposition_id)
      returning id into neu_id;
      rest := 0;
    end if;
    -- alles da? Dann ist die Bestellung geliefert
    update bestellung b set status = 'geliefert', geliefert_am = now() where b.id = v_best and b.status = 'bestellt'
       and not exists (select 1 from bestellposition q where q.bestellung_id = b.id
                         and (not exists (select 1 from auftragsposition x where x.bestellposition_id = q.id)
                              or exists (select 1 from auftragsposition x where x.bestellposition_id = q.id and x.wareneingang_position_id is null)));
  end loop;
  if rest <= 0 then return neu_id; end if;

  select * into art from artikel where id = wp.artikel_id;
  select coalesce(art.ust_satz, (select standard_ust from firma limit 1), 19) into ust;
  insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz, wareneingang_position_id)
  values (p_auftrag,
          coalesce((select max(pos) from auftragsposition where auftrag_id = p_auftrag), 0) + 1,
          wp.artikel_id, art.bezeichnung, rest, coalesce(art.einheit, 'Stk'),
          coalesce(vk_preis(wp.artikel_id, a.kunde_id), 0), wp.ek_netto, ust, p_position)
  returning id into neu_id;
  return neu_id;
end $$;

-- Genau ein offener Auftrag wartet auf dieses bestellte Teil? → Auftrag und noch offene Menge
create or replace function bestellt_fuer(p_lieferant uuid, p_artikel uuid)
returns table (auftrag_id uuid, menge numeric)
language sql stable set search_path = public as $$
  select min(x.auftrag_id::text)::uuid, sum(x.menge)
    from auftragsposition x
    join bestellposition q on q.id = x.bestellposition_id
    join bestellung b on b.id = q.bestellung_id
    join auftrag a on a.id = x.auftrag_id
   where x.artikel_id = p_artikel and x.wareneingang_position_id is null and x.menge > 0
     and b.status in ('bestellt', 'geliefert') and b.lieferant_id = p_lieferant
     and a.status in ('angenommen', 'in_arbeit', 'fertig')
  having count(distinct x.auftrag_id) = 1
$$;

-- Belege aus dem Postfach erkennen auch die Bestellnummern des Händlers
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
    v_art_id := artikel_finden(v_lief, array[p->>'herstellernr', p->>'ean', p->>'artikelnr']);
    if v_art_id is null then
      v_kand := coalesce(nullif(left(trim(coalesce(p->>'herstellernr', '')), 60), ''), nullif(left(trim(coalesce(p->>'artikelnr', '')), 60), ''),
                         nullif(left(trim(coalesce(p->>'ean', '')), 60), ''), 'NEU-' || left(replace(gen_random_uuid()::text, '-', ''), 10));
      insert into artikel (artikelnr, bezeichnung, herstellernr, ean, einheit, kategorie, ek_netto)
      values (v_kand, left(coalesce(nullif(trim(p->>'bezeichnung'), ''), v_kand), 200),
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
-- Vorschlag „passt zu Auftrag“ auch über die Bestellung
create or replace function teile_offen()
returns table (position_id uuid, wareneingang_id uuid, art text, datum date, lieferant text, beleg_nr text,
               artikel_id uuid, artikelnr text, bezeichnung text, fin text, menge numeric, rest numeric, ek_netto numeric,
               passender_auftrag uuid)
language sql stable set search_path = public as $$
  select wp.id, w.id, w.art, w.datum, l.name, coalesce(w.lieferschein_nr, w.rechnung_lieferant_nr),
         a.id, a.artikelnr, coalesce(wp.bezeichnung_beleg, a.bezeichnung), wp.fin, wp.menge,
         wp.menge - coalesce((select sum(ap.menge) from auftragsposition ap where ap.wareneingang_position_id = wp.id), 0),
         wp.ek_netto,
         coalesce((select case when count(*) = 1 then min(x.id::text)::uuid end from auftrag x join fahrzeug f on f.id = x.fahrzeug_id
           where wp.fin is not null and upper(f.fin) = wp.fin and x.status in ('angenommen', 'in_arbeit', 'fertig')),
                  case when wp.fin is null then (select bf.auftrag_id from bestellt_fuer(w.lieferant_id, wp.artikel_id) bf) end)
    from wareneingang_position wp
    join wareneingang w on w.id = wp.wareneingang_id
    join artikel a on a.id = wp.artikel_id
    left join lieferant l on l.id = w.lieferant_id
   where not wp.fuer_lager and w.datum >= current_date - 90
     and a.kategorie not in ('gebuehr', 'fremdleistung')
     and wp.menge > coalesce((select sum(ap.menge) from auftragsposition ap where ap.wareneingang_position_id = wp.id), 0)
   order by w.datum desc, w.erstellt_am desc, wp.pos
$$;

-- ---------- Rechte ----------
revoke execute on function bestellnr_norm(text), artikel_finden(uuid, text[]), bestellt_fuer(uuid, uuid), warenkorb_uebernehmen(uuid, uuid, uuid, jsonb, boolean), auftrag_teile_bestellen(uuid, uuid, uuid[]) from public;
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  alter table lieferant_artikel enable row level security;
  drop policy if exists lieferant_artikel_angemeldet on lieferant_artikel;
  create policy lieferant_artikel_angemeldet on lieferant_artikel for all to authenticated using (true) with check (true);
  revoke all on lieferant_artikel from anon;
  grant select, insert, update, delete on lieferant_artikel to authenticated;
  grant all on lieferant_artikel to service_role;
  revoke execute on function bestellnr_norm(text), artikel_finden(uuid, text[]), bestellt_fuer(uuid, uuid), warenkorb_uebernehmen(uuid, uuid, uuid, jsonb, boolean), auftrag_teile_bestellen(uuid, uuid, uuid[]) from anon;
  grant execute on function bestellnr_norm(text), artikel_finden(uuid, text[]), bestellt_fuer(uuid, uuid), warenkorb_uebernehmen(uuid, uuid, uuid, jsonb, boolean), auftrag_teile_bestellen(uuid, uuid, uuid[]) to authenticated, service_role;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
end $$;
