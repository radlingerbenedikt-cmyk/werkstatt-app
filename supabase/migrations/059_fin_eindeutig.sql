-- =====================================================================
--  059: „FIN passt“ nur bei genau einem offenen Auftrag
--  Hat ein Fahrzeug mehrere offene Aufträge, schlug teile_offen() bisher
--  einen beliebigen davon vor. Jetzt gibt es dann keinen Vorschlag; der
--  Auftrag wird von Hand gewählt (wie schon beim automatischen Zuordnen).
--  Mehrfach ausführbar.
-- =====================================================================
create or replace function teile_offen()
returns table (position_id uuid, wareneingang_id uuid, art text, datum date, lieferant text, beleg_nr text,
               artikel_id uuid, artikelnr text, bezeichnung text, fin text, menge numeric, rest numeric, ek_netto numeric,
               passender_auftrag uuid)
language sql stable set search_path = public as $$
  select wp.id, w.id, w.art, w.datum, l.name, coalesce(w.lieferschein_nr, w.rechnung_lieferant_nr),
         a.id, a.artikelnr, coalesce(wp.bezeichnung_beleg, a.bezeichnung), wp.fin, wp.menge,
         wp.menge - coalesce((select sum(ap.menge) from auftragsposition ap where ap.wareneingang_position_id = wp.id), 0),
         wp.ek_netto,
         (select case when count(*) = 1 then min(x.id::text)::uuid end from auftrag x join fahrzeug f on f.id = x.fahrzeug_id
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
