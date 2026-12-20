-- =====================================================================
--  058: Belege aus dem Postfach automatisch einordnen
--  * Wareneingang merkt sich, ob der Beleg ein Lieferschein oder eine
--    Rechnung ist; Positionen merken sich die Fahrgestellnummer (FIN)
--    und die Bezeichnung laut Beleg.
--  * beleg_einlesen(posteingang, daten): legt aus den ausgelesenen Daten
--    einen Wareneingang (Entwurf, noch NICHT gebucht) an, ordnet Artikel
--    zu bzw. legt sie an und hängt jede Position mit eindeutiger FIN
--    direkt an den offenen Auftrag dieses Fahrzeugs.
--    Eine Rechnung zu einem schon erfassten Lieferschein legt KEINEN
--    zweiten Wareneingang an (sonst doppelter Bestand), sondern wird
--    dem vorhandenen zugeordnet.
--  * teile_offen(): Positionen, die noch keinem Auftrag zugeordnet und
--    nicht als Lagerware markiert sind (für die Drag-&-Drop-Zuordnung).
--  * fuer_lager: Position bewusst fürs Lager – darf auch nach dem Buchen
--    noch gesetzt werden (sonst ist die Position unveränderbar).
--  Mehrfach ausführbar.
-- =====================================================================
alter table wareneingang add column if not exists art text not null default 'lieferschein';
alter table wareneingang drop constraint if exists wareneingang_art_check;
alter table wareneingang add constraint wareneingang_art_check check (art in ('lieferschein', 'rechnung'));

alter table wareneingang_position add column if not exists fin text;
alter table wareneingang_position add column if not exists bezeichnung_beleg text;
alter table wareneingang_position add column if not exists fuer_lager boolean not null default false;
alter table wareneingang_position drop constraint if exists wareneingang_position_fin_check;
alter table wareneingang_position add constraint wareneingang_position_fin_check check (fin is null or fin ~ '^[A-HJ-NPR-Z0-9]{17}$');
create index if not exists wareneingang_position_fin_idx on wareneingang_position (fin) where fin is not null;
create index if not exists fahrzeug_fin_idx on fahrzeug (upper(fin)) where fin is not null;

-- Gebuchte Positionen bleiben unveränderbar – nur „fürs Lager“ darf sich noch ändern
create or replace function trg_we_position_schutz() returns trigger
language plpgsql as $$
begin
  if exists (select 1 from wareneingang
              where id in (coalesce(new.wareneingang_id, old.wareneingang_id), old.wareneingang_id)
                and status = 'gebucht') then
    if tg_op = 'UPDATE' and (to_jsonb(new) - 'fuer_lager') = (to_jsonb(old) - 'fuer_lager') then return new; end if;
    raise exception 'Positionen eines gebuchten Wareneingangs sind unveränderbar.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

-- FIN vereinheitlichen: Großbuchstaben, ohne Leer-/Trennzeichen; nur gültige 17 Zeichen (ohne I, O, Q)
create or replace function fin_norm(p text) returns text
language sql immutable set search_path = public as $$
  select case when x ~ '^[A-HJ-NPR-Z0-9]{17}$' then x end
    from (select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) as x) s
$$;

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
    v_art_id := null;
    foreach v_kand in array array[p->>'herstellernr', p->>'ean', p->>'artikelnr'] loop
      v_kand := nullif(left(trim(coalesce(v_kand, '')), 60), '');
      continue when v_kand is null;
      select id into v_art_id from artikel where herstellernr = v_kand or ean = v_kand or artikelnr = v_kand limit 1;
      exit when v_art_id is not null;
    end loop;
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
    end if;
  end loop;

  update posteingang set status = 'importiert', wareneingang_id = v_we,
         notiz = left(case v_art when 'rechnung' then 'Rechnung' else 'Lieferschein' end || ': ' || n_pos || ' Positionen, ' || n_zu || ' per FIN zugeordnet', 500)
   where id = pe.id;
  return jsonb_build_object('wareneingang_id', v_we, 'art', v_art, 'zu_lieferschein', false, 'positionen', n_pos, 'zugeordnet', n_zu, 'neue_artikel', n_neu);
end $$;

-- Noch nicht (ganz) zugeordnete Teile der letzten 90 Tage
create or replace function teile_offen()
returns table (position_id uuid, wareneingang_id uuid, art text, datum date, lieferant text, beleg_nr text,
               artikel_id uuid, artikelnr text, bezeichnung text, fin text, menge numeric, rest numeric, ek_netto numeric,
               passender_auftrag uuid)
language sql stable set search_path = public as $$
  select wp.id, w.id, w.art, w.datum, l.name, coalesce(w.lieferschein_nr, w.rechnung_lieferant_nr),
         a.id, a.artikelnr, coalesce(wp.bezeichnung_beleg, a.bezeichnung), wp.fin, wp.menge,
         wp.menge - coalesce((select sum(ap.menge) from auftragsposition ap where ap.wareneingang_position_id = wp.id), 0),
         wp.ek_netto,
         (select min(x.id::text)::uuid from auftrag x join fahrzeug f on f.id = x.fahrzeug_id
           where wp.fin is not null and upper(f.fin) = wp.fin and x.status in ('angenommen', 'in_arbeit', 'fertig'))
    from wareneingang_position wp
    join wareneingang w on w.id = wp.wareneingang_id
    join artikel a on a.id = wp.artikel_id
    left join lieferant l on l.id = w.lieferant_id
   where not wp.fuer_lager and w.datum >= current_date - 90
     and a.kategorie not in ('gebuehr', 'fremdleistung')
     and wp.menge > coalesce((select sum(ap.menge) from auftragsposition ap where ap.wareneingang_position_id = wp.id), 0)
   order by w.datum desc, w.erstellt_am desc, wp.pos
$$;

revoke execute on function fin_norm(text) from public;
revoke execute on function beleg_einlesen(uuid, jsonb) from public;
revoke execute on function teile_offen() from public;
do $g$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function fin_norm(text) from anon';
    execute 'revoke execute on function beleg_einlesen(uuid, jsonb) from anon';
    execute 'revoke execute on function teile_offen() from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function fin_norm(text) to authenticated, service_role';
    execute 'grant execute on function beleg_einlesen(uuid, jsonb) to authenticated, service_role';
    execute 'grant execute on function teile_offen() to authenticated, service_role';
  end if;
end $g$;
