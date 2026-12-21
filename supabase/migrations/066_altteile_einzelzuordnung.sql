-- =====================================================================
--  066: Altteile automatisch zur Rückgabe, Teile einzeln zuordnen
--  * Austauschteil im Wareneingang → Eintrag „Altteilpfand“ unter Retouren.
--    Der Eintrag folgt dem Beleg, solange er offen ist.
--  * artikel.pfand_netto: Pfand je Stück, einmal eingetragen, danach automatisch.
--  * Mehrfaches Zuordnen derselben Lieferung zählt die Zeile im Auftrag hoch.
--  * zuordnung_verringern(): eine Teilmenge zurücknehmen.
--  Mehrfach ausführbar.
-- =====================================================================
alter table artikel add column if not exists pfand_netto numeric(12,2);
alter table artikel drop constraint if exists artikel_pfand_check;
alter table artikel add constraint artikel_pfand_check check (pfand_netto is null or pfand_netto between 0.01 and 100000);

alter table retourenfall add column if not exists wareneingang_position_id uuid references wareneingang_position(id) on delete set null;
alter table retourenfall add column if not exists artikel_id uuid references artikel(id) on delete set null;
alter table retourenfall add column if not exists menge numeric(12,3);
create unique index if not exists retourenfall_we_position_idx on retourenfall (wareneingang_position_id);
alter table retourenfall alter column betrag drop not null;   -- automatisch angelegt, Pfand noch unbekannt

drop trigger if exists retourenfall_audit on retourenfall;
create trigger retourenfall_audit after insert or update or delete on retourenfall for each row execute function trg_audit();

-- Ein bearbeiteter Fall wird nicht wieder geöffnet
create or replace function trg_retourenfall_status() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.status <> 'offen' and new.status = 'offen' then raise exception 'Eine bearbeitete Rückgabe kann nicht wieder geöffnet werden.'; end if;
  if new.status = 'gutgeschrieben' and new.betrag is null then raise exception 'Bitte zuerst den Pfandbetrag eintragen.'; end if;
  return new;
end $$;
drop trigger if exists retourenfall_status on retourenfall;
create trigger retourenfall_status before update on retourenfall for each row execute function trg_retourenfall_status();

-- Austauschteil am Haken im Artikel oder eindeutig am Namen erkennen (reine Pfandzeilen nicht)
create or replace function ist_austauschteil(p_haken boolean, p_text text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p_haken, false) or (
    coalesce(p_text, '') !~* 'pfand|altteilsteuer|altteilwert'
    and coalesce(p_text, '') ~* '\m(aus)?tausch[- ]?(teil|anlasser|starter|lichtmaschine|generator|getriebe|motor|turbolader|bremss[aä]ttel|bremssattel|lenkgetriebe|servopumpe|antriebswelle|klimakompressor|injektor|einspritz|hochdruckpumpe|partikelfilter)|\mim (aus)?tausch\M')
$$;

create or replace function werkstatt_intern.altteil_abgleich(p_position uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare x record;
begin
  select wp.menge, a.id as artikel_id, a.pfand_netto, w.datum + 90 as frist, coalesce(nullif(trim(left(l.name, 200)), ''), 'Lieferant offen') as lieferant,
         left(coalesce(nullif(trim(wp.bezeichnung_beleg), ''), a.bezeichnung) || coalesce(' · ' || coalesce(w.lieferschein_nr, w.rechnung_lieferant_nr), ''), 300) as referenz,
         ist_austauschteil(a.austauschteil, concat_ws(' ', wp.bezeichnung_beleg, a.bezeichnung)) as soll
    into x
    from wareneingang_position wp join wareneingang w on w.id = wp.wareneingang_id join artikel a on a.id = wp.artikel_id left join lieferant l on l.id = w.lieferant_id
   where wp.id = p_position;
  if not found or not x.soll then
    delete from retourenfall where wareneingang_position_id = p_position and status = 'offen';
    return;
  end if;
  insert into retourenfall as r (lieferant, referenz, art, betrag, frist, wareneingang_position_id, artikel_id, menge)
  values (x.lieferant, x.referenz, 'altteilpfand', nullif(round(x.pfand_netto * x.menge, 2), 0), x.frist, p_position, x.artikel_id, x.menge)
  on conflict (wareneingang_position_id) do update
     set lieferant = excluded.lieferant, referenz = excluded.referenz, frist = excluded.frist, artikel_id = excluded.artikel_id, menge = excluded.menge,
         betrag = case when (r.menge, r.artikel_id) is not distinct from (excluded.menge, excluded.artikel_id) then coalesce(r.betrag, excluded.betrag) else excluded.betrag end
   where r.status = 'offen'
     and (r.lieferant, r.referenz, r.frist, r.artikel_id, r.menge) is distinct from (excluded.lieferant, excluded.referenz, excluded.frist, excluded.artikel_id, excluded.menge);
end $$;

create or replace function werkstatt_intern.trg_altteil_position() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    delete from retourenfall where wareneingang_position_id = old.id and status = 'offen';
    return old;
  end if;
  perform werkstatt_intern.altteil_abgleich(new.id);
  return null;
end $$;
drop trigger if exists altteil_rueckgabe on wareneingang_position;
create trigger altteil_rueckgabe after insert or update of menge, artikel_id, bezeichnung_beleg on wareneingang_position
  for each row execute function werkstatt_intern.trg_altteil_position();
drop trigger if exists altteil_rueckgabe_weg on wareneingang_position;
create trigger altteil_rueckgabe_weg before delete on wareneingang_position for each row execute function werkstatt_intern.trg_altteil_position();

create or replace function werkstatt_intern.trg_altteil_beleg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.altteil_abgleich(p.id) from wareneingang_position p where p.wareneingang_id = new.id;
  return null;
end $$;
drop trigger if exists altteil_beleg on wareneingang;
create trigger altteil_beleg after update of lieferant_id, datum, lieferschein_nr, rechnung_lieferant_nr on wareneingang
  for each row execute function werkstatt_intern.trg_altteil_beleg();

-- Haken oder Pfand erst später gesetzt? Käufe der letzten 90 Tage nachziehen
create or replace function werkstatt_intern.trg_altteil_artikel() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.austauschteil is distinct from old.austauschteil then
    perform werkstatt_intern.altteil_abgleich(p.id) from wareneingang_position p join wareneingang w on w.id = p.wareneingang_id
      where p.artikel_id = new.id and w.datum >= current_date - 90;
  end if;
  if new.pfand_netto is distinct from old.pfand_netto and new.pfand_netto is not null then
    update retourenfall set betrag = nullif(round(new.pfand_netto * menge, 2), 0) where artikel_id = new.id and status = 'offen' and betrag is null and menge is not null;
  end if;
  return null;
end $$;
drop trigger if exists altteil_artikel on artikel;
create trigger altteil_artikel after update of austauschteil, pfand_netto on artikel for each row execute function werkstatt_intern.trg_altteil_artikel();

-- Pfandbetrag eintragen, auf Wunsch am Artikel merken
create or replace function altteil_pfand(p_fall uuid, p_betrag numeric, p_merken boolean default true) returns void
language plpgsql set search_path = public as $$
declare r retourenfall;
begin
  if p_betrag is null or p_betrag <= 0 or p_betrag <> round(p_betrag, 2) then raise exception 'Bitte einen Betrag größer als 0 eintragen.'; end if;
  update retourenfall set betrag = p_betrag where id = p_fall and status = 'offen' returning * into r;
  if not found then raise exception 'Rückgabe ist nicht mehr offen.'; end if;
  if p_merken and r.artikel_id is not null and r.menge > 0 and round(p_betrag / r.menge, 2) between 0.01 and 100000 then
    update artikel set pfand_netto = round(p_betrag / r.menge, 2) where id = r.artikel_id;
  end if;
end $$;

-- Retouren mit Auftrag/Kennzeichen, in dem das Neuteil steckt (dort liegt das Altteil)
create or replace view v_retouren with (security_invoker = true) as
  select r.id, r.lieferant, r.referenz, r.art, r.betrag, r.frist, r.status, r.erstellt_am, r.artikel_id, r.menge, wp.wareneingang_id,
         x.auftrag_id, x.fahrzeuge
    from retourenfall r
    left join wareneingang_position wp on wp.id = r.wareneingang_position_id
    left join lateral (select case when count(distinct a.id) = 1 then min(a.id::text)::uuid end as auftrag_id,
                              string_agg(distinct coalesce(f.kennzeichen, a.auftragsnr), ', ') as fahrzeuge
                         from auftragsposition ap join auftrag a on a.id = ap.auftrag_id left join fahrzeug f on f.id = a.fahrzeug_id
                        where ap.wareneingang_position_id = r.wareneingang_position_id) x on true;

-- ---------- Einzeln zuordnen: gleiche Lieferung im selben Auftrag zählt hoch ----------
create or replace function wareneingang_zuordnen(p_position uuid, p_auftrag uuid, p_menge numeric)
returns uuid language plpgsql volatile set search_path = public as $$
declare
  wp record; a record; art record; schon numeric; neu_id uuid; ust numeric; rest numeric := p_menge; ap auftragsposition; v_best uuid; z uuid; teil numeric; alt numeric;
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
    teil := least(ap.menge, rest);
    alt := round(ap.altteil_netto * teil / ap.menge, 2);
    -- schon ein Teil dieser Lieferung für dieselbe Bestellzeile da? Dann dort hochzählen
    select x.id into z from auftragsposition x
     where x.auftrag_id = p_auftrag and x.wareneingang_position_id = p_position and x.bestellposition_id = ap.bestellposition_id
       and (x.bezeichnung, x.einzelpreis_netto, x.rabatt_prozent, x.ust_satz, x.ust_art, x.einheit) is not distinct from (ap.bezeichnung, ap.einzelpreis_netto, ap.rabatt_prozent, ap.ust_satz, ap.ust_art, ap.einheit)
     limit 1;
    if z is null and ap.menge <= rest then
      update auftragsposition set wareneingang_position_id = p_position, ek_netto = coalesce(nullif(wp.ek_netto, 0), ek_netto) where id = ap.id;
      neu_id := ap.id;
    else
      if ap.menge <= rest then delete from auftragsposition where id = ap.id;
      else update auftragsposition set menge = ap.menge - teil, altteil_netto = nullif(ap.altteil_netto - alt, 0) where id = ap.id; end if;
      if z is not null then
        update auftragsposition set menge = menge + teil, altteil_netto = nullif(coalesce(altteil_netto, 0) + coalesce(alt, 0), 0) where id = z;
        neu_id := z;
      else   -- Teillieferung: Position aufteilen, Preis bleibt gleich
        insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, rabatt_prozent, ek_netto, ust_satz, ust_art, altteil_netto, wareneingang_position_id, bestellposition_id)
        values (p_auftrag, (select max(pos) from auftragsposition where auftrag_id = p_auftrag) + 1, ap.artikel_id, ap.bezeichnung, teil, ap.einheit, ap.einzelpreis_netto, ap.rabatt_prozent,
                coalesce(nullif(wp.ek_netto, 0), ap.ek_netto), ap.ust_satz, ap.ust_art, nullif(alt, 0), p_position, ap.bestellposition_id)
        returning id into neu_id;
      end if;
    end if;
    rest := rest - teil;
    -- alles da? Dann ist die Bestellung geliefert
    update bestellung b set status = 'geliefert', geliefert_am = now() where b.id = v_best and b.status = 'bestellt'
       and not exists (select 1 from bestellposition q where q.bestellung_id = b.id
                         and (not exists (select 1 from auftragsposition x where x.bestellposition_id = q.id)
                              or exists (select 1 from auftragsposition x where x.bestellposition_id = q.id and x.wareneingang_position_id is null)));
  end loop;
  if rest <= 0 then return neu_id; end if;

  select x.id into z from auftragsposition x
   where x.auftrag_id = p_auftrag and x.wareneingang_position_id = p_position and x.bestellposition_id is null and x.menge > 0 order by x.pos limit 1;
  if z is not null then update auftragsposition set menge = menge + rest where id = z; return z; end if;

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

-- Nur einen Teil einer Zuordnung zurücknehmen (z. B. „Rückgängig“ nach einem Ziehen)
create or replace function zuordnung_verringern(p_auftragsposition uuid, p_menge numeric) returns void
language plpgsql volatile set search_path = public as $$
declare ap auftragsposition; a auftrag; neu uuid; alt numeric;
begin
  if p_menge is null or p_menge <= 0 then raise exception 'Menge muss größer als 0 sein.'; end if;
  select * into ap from auftragsposition where id = p_auftragsposition for update;
  if not found or ap.wareneingang_position_id is null then raise exception 'Zuordnung nicht gefunden.'; end if;
  if p_menge >= ap.menge then perform zuordnung_loesen(ap.id); return; end if;
  select * into a from auftrag where id = ap.auftrag_id for update;
  if a.status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Auftrag % ist schon abgerechnet oder storniert.', a.auftragsnr; end if;
  if ap.bestellposition_id is null then update auftragsposition set menge = menge - p_menge where id = ap.id; return; end if;
  -- bestellte Teile: abspalten und wie gewohnt lösen, damit sie als „noch nicht geliefert“ stehen bleiben
  alt := round(ap.altteil_netto * p_menge / ap.menge, 2);
  update auftragsposition set menge = ap.menge - p_menge, altteil_netto = nullif(ap.altteil_netto - alt, 0) where id = ap.id;
  insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, rabatt_prozent, ek_netto, ust_satz, ust_art, altteil_netto, wareneingang_position_id, bestellposition_id)
  values (ap.auftrag_id, (select max(pos) from auftragsposition where auftrag_id = ap.auftrag_id) + 1, ap.artikel_id, ap.bezeichnung, p_menge, ap.einheit, ap.einzelpreis_netto, ap.rabatt_prozent,
          ap.ek_netto, ap.ust_satz, ap.ust_art, nullif(alt, 0), ap.wareneingang_position_id, ap.bestellposition_id) returning id into neu;
  perform zuordnung_loesen(neu);
end $$;

-- ---------- Rechte ----------
revoke all on function werkstatt_intern.altteil_abgleich(uuid), werkstatt_intern.trg_altteil_position(), werkstatt_intern.trg_altteil_beleg(), werkstatt_intern.trg_altteil_artikel() from public;
revoke execute on function ist_austauschteil(boolean, text), altteil_pfand(uuid, numeric, boolean), zuordnung_verringern(uuid, numeric), trg_retourenfall_status() from public;
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  revoke execute on function ist_austauschteil(boolean, text), altteil_pfand(uuid, numeric, boolean), zuordnung_verringern(uuid, numeric), trg_retourenfall_status() from anon;
  grant execute on function ist_austauschteil(boolean, text), altteil_pfand(uuid, numeric, boolean), zuordnung_verringern(uuid, numeric), trg_retourenfall_status() to authenticated, service_role;
  revoke all on v_retouren from anon;
  grant select on v_retouren to authenticated, service_role;
  grant update (betrag) on retourenfall to authenticated;
  drop policy if exists retourenfall_betrag on retourenfall;
  create policy retourenfall_betrag on retourenfall for update to authenticated using (status = 'offen') with check (status = 'offen');
  perform werkstatt_intern.nur_mitarbeiter_absichern();
end $$;

-- Austauschteile der letzten 90 Tage nachtragen
select count(werkstatt_intern.altteil_abgleich(p.id)::text) as geprueft
  from wareneingang_position p join wareneingang w on w.id = p.wareneingang_id join artikel a on a.id = p.artikel_id
 where w.datum >= current_date - 90 and ist_austauschteil(a.austauschteil, concat_ws(' ', p.bezeichnung_beleg, a.bezeichnung))
   and not exists (select 1 from retourenfall r where r.wareneingang_position_id = p.id);
