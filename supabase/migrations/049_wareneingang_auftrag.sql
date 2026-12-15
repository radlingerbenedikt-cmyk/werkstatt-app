-- =====================================================================
--  049: Lieferschein-Positionen direkt Aufträgen zuordnen
--  Eine Wareneingangs-Position (z. B. 4 Bremsscheiben) kann auf einen oder
--  mehrere offene Aufträge verteilt werden (2 + 2). Jede Zuordnung ist eine
--  normale Auftragsposition mit Verweis auf die Lieferschein-Position.
--  Preis = vk_preis (wie beim normalen Hinzufügen), EK = EK laut Lieferschein.
--  Der Lagerabgang passiert wie immer erst mit der Rechnung.
--  Kann mehrfach ausgeführt werden.
-- =====================================================================
alter table auftragsposition add column if not exists wareneingang_position_id uuid
  references wareneingang_position(id) on delete set null;
create index if not exists auftragsposition_we_idx on auftragsposition (wareneingang_position_id);

create or replace function wareneingang_zuordnen(p_position uuid, p_auftrag uuid, p_menge numeric)
returns uuid language plpgsql volatile set search_path = public as $$
declare
  wp record; a record; art record; schon numeric; neu_id uuid; ust numeric;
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
  select * into art from artikel where id = wp.artikel_id;
  select coalesce(art.ust_satz, (select standard_ust from firma limit 1), 19) into ust;
  insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz, wareneingang_position_id)
  values (p_auftrag,
          coalesce((select max(pos) from auftragsposition where auftrag_id = p_auftrag), 0) + 1,
          wp.artikel_id, art.bezeichnung, p_menge, coalesce(art.einheit, 'Stk'),
          coalesce(vk_preis(wp.artikel_id, a.kunde_id), 0), wp.ek_netto, ust, p_position)
  returning id into neu_id;
  return neu_id;
end $$;
revoke execute on function wareneingang_zuordnen(uuid, uuid, numeric) from public;
do $g$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function wareneingang_zuordnen(uuid, uuid, numeric) to authenticated';
  end if;
end $g$;
