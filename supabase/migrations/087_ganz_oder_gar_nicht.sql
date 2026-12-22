-- =====================================================================
--  087: Ganz oder gar nicht
--   1. hu_abrechnen: Die HU-Sammelrechnung wird in einem Zug übernommen. Vorher blieb bei einem Netzabbruch die Hälfte stehen,
--      und beim zweiten Versuch stand die HU doppelt im Auftrag des Kunden.
--   2. menge_plus: Beim Scannen zählt die Datenbank selbst hoch. Zwei schnelle Scans oder zwei Handys verlieren kein Teil mehr.
--   3. auftrag_notiz: Notizen werden angehängt statt überschrieben; eine wiederholte Übertragung ändert nichts.
--   4. pos_frei: Greifen zwei Geräte nach derselben Positionsnummer, bekommt die zweite Position die nächste freie statt einer Fehlermeldung.
--   5. pos_tauschen: Zwei Positionen tauschen in einem Schritt den Platz.
--  Alles läuft mit den Rechten des angemeldeten Kontos. Benötigt 086. Mehrfach ausführbar.
-- =====================================================================
create or replace function public.menge_plus(p_tabelle text, p_id uuid) returns numeric
language plpgsql volatile set search_path = public, pg_temp as $$
declare m numeric;
begin
  if p_tabelle is null or p_tabelle not in ('auftragsposition', 'rechnungsposition', 'wareneingang_position') then raise exception 'Tabelle nicht vorgesehen'; end if;
  execute format('update public.%I set menge = menge + 1 where id = $1 returning menge', p_tabelle) into m using p_id;
  if m is null then raise exception 'Diese Position gibt es nicht mehr. Bitte neu laden.'; end if;
  return m;
end $$;

create or replace function public.auftrag_notiz(p_auftrag uuid, p_zeile text) returns boolean
language plpgsql volatile set search_path = public, pg_temp as $$
begin
  if nullif(btrim(p_zeile), '') is null then return false; end if;
  -- Die Bedingung wird nach dem Warten auf eine gleichzeitige Änderung neu geprüft
  update auftrag set interne_notiz = concat_ws(E'\n', nullif(interne_notiz, ''), p_zeile)
   where id = p_auftrag and strpos(coalesce(interne_notiz, ''), p_zeile) = 0;
  if found then return true; end if;
  if not exists (select 1 from auftrag where id = p_auftrag) then raise exception 'Auftrag nicht gefunden.'; end if;
  return false;
end $$;

create or replace function werkstatt_intern.trg_pos_frei() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare eltern text := tg_argv[0]; spalte text := tg_argv[0] || '_id'; e uuid := (to_jsonb(new) ->> spalte)::uuid; belegt boolean;
begin
  -- Zeile des Belegs sperren: Gleichzeitige Eingaben stellen sich an
  execute format('select 1 from public.%I where id = $1 for no key update', eltern) using e;
  execute format('select exists (select 1 from public.%I where %I = $1 and pos = $2)', tg_table_name, spalte) into belegt using e, new.pos;
  if belegt then execute format('select max(pos) + 1 from public.%I where %I = $1', tg_table_name, spalte) into new.pos using e; end if;
  return new;
end $$;
drop trigger if exists aa_pos_frei on auftragsposition;
create trigger aa_pos_frei before insert on auftragsposition for each row execute function werkstatt_intern.trg_pos_frei('auftrag');
drop trigger if exists aa_pos_frei on rechnungsposition;
create trigger aa_pos_frei before insert on rechnungsposition for each row execute function werkstatt_intern.trg_pos_frei('rechnung');
drop trigger if exists aa_pos_frei on wareneingang_position;
create trigger aa_pos_frei before insert on wareneingang_position for each row execute function werkstatt_intern.trg_pos_frei('wareneingang');

create or replace function public.pos_tauschen(p_tabelle text, p_a uuid, p_b uuid) returns void
language plpgsql volatile set search_path = public, pg_temp as $$
declare eltern text := case p_tabelle when 'auftragsposition' then 'auftrag_id' when 'rechnungsposition' then 'rechnung_id' end; a jsonb; b jsonb; frei int;
begin
  if eltern is null then raise exception 'Tabelle nicht vorgesehen'; end if;
  execute format('select to_jsonb(x) from public.%I x where id = $1', p_tabelle) into a using p_a;
  execute format('select 1 from public.%I where id = $1 for no key update', left(eltern, -3)) using (a ->> eltern)::uuid;
  execute format('select to_jsonb(x) from public.%I x where id = $1', p_tabelle) into a using p_a;
  execute format('select to_jsonb(x) from public.%I x where id = $1', p_tabelle) into b using p_b;
  if a is null or b is null or p_a = p_b or a ->> eltern is distinct from b ->> eltern then raise exception 'Die Positionen haben sich geändert. Bitte neu laden.'; end if;
  execute format('select max(pos) + 1 from public.%I where %I = $1', p_tabelle, eltern) into frei using (a ->> eltern)::uuid;
  execute format('update public.%I set pos = $1 where id = $2', p_tabelle) using frei, p_a;
  execute format('update public.%I set pos = $1 where id = $2', p_tabelle) using (a ->> 'pos')::int, p_b;
  execute format('update public.%I set pos = $1 where id = $2', p_tabelle) using (b ->> 'pos')::int, p_a;
end $$;

create or replace function public.hu_abrechnen(p_kopf jsonb, p_zeilen jsonb) returns jsonb
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  z jsonb; hu artikel; stelle text := nullif(btrim(p_kopf ->> 'pruefstelle'), ''); nr text := nullif(btrim(p_kopf ->> 'rechnungsnr'), '');
  lief uuid; we uuid; a uuid; n int := 0; ek numeric; vk numeric; netto numeric; ziel text; wagen fahrzeug;
begin
  if jsonb_typeof(p_zeilen) is distinct from 'array' or jsonb_array_length(p_zeilen) not between 1 and 500 then raise exception 'Die Sammelrechnung ist leer oder zu groß.'; end if;
  perform pg_advisory_xact_lock(hashtext('hu_abrechnen'));
  select * into hu from artikel where artikelnr = 'HU';
  if not found then
    insert into artikel (artikelnr, bezeichnung, kategorie, einheit, ek_netto, ust_satz) values ('HU', 'HU/AU (Prüforganisation)', 'fremdleistung', 'pausch.', 0, 19) returning * into hu;
  end if;

  if coalesce((p_kopf ->> 'buchen')::boolean, false) then
    select id into lief from lieferant where lower(name) = lower(coalesce(stelle, 'Prüforganisation')) order by erstellt_am limit 1;
    if lief is null then insert into lieferant (name, notiz) values (coalesce(stelle, 'Prüforganisation'), 'Automatisch aus HU-Abrechnung') returning id into lief; end if;
    netto := coalesce((p_kopf ->> 'netto')::numeric, (select round(sum((x ->> 'ek')::numeric), 2) from jsonb_array_elements(p_zeilen) x));
    insert into wareneingang (lieferant_id, rechnung_lieferant_nr, datum, beleg_netto, beleg_ust, beleg_brutto, notiz)
    values (lief, nr, coalesce((p_kopf ->> 'datum')::date, current_date), netto, coalesce((p_kopf ->> 'ust')::numeric, round(netto * 0.19, 2)), coalesce((p_kopf ->> 'brutto')::numeric, round(netto * 1.19, 2)),
            'HU-Sammelrechnung ' || coalesce(stelle, 'Prüforganisation') || ' (' || jsonb_array_length(p_zeilen) || ' Prüfungen)') returning id into we;
    insert into wareneingang_position (wareneingang_id, pos, artikel_id, menge, ek_netto, bemerkung)
    select we, x.i, hu.id, 1, (x.j ->> 'ek')::numeric, x.j ->> 'bemerkung' from jsonb_array_elements(p_zeilen) with ordinality x(j, i);
    perform wareneingang_buchen(we);
  end if;

  for z in select * from jsonb_array_elements(p_zeilen) loop
    if not coalesce((z ->> 'an')::boolean, false) then continue; end if;
    ziel := z ->> 'ziel'; ek := (z ->> 'ek')::numeric; vk := (z ->> 'vk')::numeric; a := null; wagen := null;
    if ziel is null or ziel not in ('auftrag', 'neu', 'nicht') then raise exception 'Prüfung % ist noch keinem Fahrzeug zugeordnet.', coalesce(z ->> 'kennzeichen', '?'); end if;
    if z ->> 'fahrzeug_id' is not null then
      select * into wagen from fahrzeug where id = (z ->> 'fahrzeug_id')::uuid;
      if not found then raise exception 'Das Fahrzeug % gibt es nicht mehr.', coalesce(z ->> 'kennzeichen', '?'); end if;
    end if;
    if ziel <> 'nicht' then
      if vk is null then raise exception 'Für % fehlt der Preis.', coalesce(z ->> 'kennzeichen', '?'); end if;
      if ziel = 'auftrag' then
        select id into a from auftrag where id = (z ->> 'auftrag_id')::uuid and status in ('angenommen', 'in_arbeit', 'fertig') for update;
        if a is null then raise exception 'Der Auftrag zu % ist inzwischen abgeschlossen. Bitte „neuer Auftrag“ wählen.', coalesce(z ->> 'kennzeichen', '?'); end if;
      else
        if wagen.id is null then raise exception 'Für % fehlt das Fahrzeug.', coalesce(z ->> 'kennzeichen', '?'); end if;
        insert into auftrag (kunde_id, fahrzeug_id, status, fertig_am, kundenwunsch) values (wagen.kunde_id, wagen.id, 'fertig', now(), z ->> 'wunsch') returning id into a;
      end if;
      insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz)
      values (a, (select coalesce(max(pos), 0) + 1 from auftragsposition where auftrag_id = a), hu.id, z ->> 'bezeichnung', 1, 'pausch.', vk, ek, 19);
    end if;
    update fahrzeug set naechste_hu = (z ->> 'naechste_hu')::date where id = wagen.id and (z ->> 'naechste_hu')::date > coalesce(naechste_hu, '-infinity');
    begin
      insert into hu_pruefung (pruefstelle, sammelrechnung_nr, pruefdatum, kennzeichen, fin, pruefart, bericht_nr, ek_netto, vk_netto, fahrzeug_id, kunde_id, auftrag_id, wareneingang_id, status)
      values (stelle, nr, (z ->> 'datum')::date, nullif(z ->> 'kennzeichen', ''), nullif(z ->> 'fin', ''), z ->> 'pruefart', nullif(z ->> 'bericht_nr', ''), ek, case when ziel <> 'nicht' then vk end,
              wagen.id, wagen.kunde_id, a, we, case when ziel = 'nicht' then 'nicht_berechnen' else 'berechnet' end);
    exception when unique_violation then
      raise exception 'Die Prüfung % vom % wurde schon übernommen. Es wurde nichts gespeichert.', coalesce(z ->> 'kennzeichen', '?'), to_char((z ->> 'datum')::date, 'DD.MM.YYYY');
    end;
    n := n + 1;
  end loop;
  return jsonb_build_object('pruefungen', n, 'wareneingang_id', we);
end $$;

revoke all on function public.menge_plus(text, uuid), public.pos_tauschen(text, uuid, uuid), public.auftrag_notiz(uuid, text), public.hu_abrechnen(jsonb, jsonb) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  revoke all on function public.menge_plus(text, uuid), public.pos_tauschen(text, uuid, uuid), public.auftrag_notiz(uuid, text), public.hu_abrechnen(jsonb, jsonb) from anon;
  grant execute on function public.menge_plus(text, uuid), public.pos_tauschen(text, uuid, uuid), public.auftrag_notiz(uuid, text), public.hu_abrechnen(jsonb, jsonb) to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
