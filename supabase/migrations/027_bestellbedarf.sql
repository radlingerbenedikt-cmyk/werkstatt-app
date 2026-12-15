-- Bestehende Spalten und Rechte erhalten; Auftragsbedarf als zusätzliche Spalte.
create or replace view v_bestellvorschlag as
with v as (
  select l.artikel_id,
         -coalesce(sum(l.menge) filter (where l.art in ('verkauf', 'eigenverbrauch') and l.erstellt_am > now() - interval '90 days'), 0) as verbrauch_90,
         -coalesce(sum(l.menge) filter (where l.art in ('verkauf', 'eigenverbrauch')
                                          and l.erstellt_am >= now() - interval '365 days' and l.erstellt_am < now() - interval '337 days'), 0) as vorjahr_4w
    from lagerbewegung l group by l.artikel_id
), offen as (
  select p.artikel_id, sum(p.menge) as menge from bestellposition p join bestellung b on b.id = p.bestellung_id
   where b.status in ('entwurf', 'bestellt') group by p.artikel_id
), auftragsbedarf as (
  select p.artikel_id, sum(p.menge) as menge
    from auftragsposition p join auftrag a on a.id = p.auftrag_id
   where a.status in ('angenommen','in_arbeit') and p.menge > 0
   group by p.artikel_id
), basis as (
  select b.id as artikel_id, b.artikelnr, b.bezeichnung, b.kategorie, b.einheit, b.ek_netto, b.mindestbestand, b.bestand,
         a.lieferant_id, li.name as lieferant, li.email as lieferant_email,
         coalesce(v.verbrauch_90, 0) as verbrauch_90, coalesce(v.vorjahr_4w, 0) as vorjahr_4w,
         greatest(coalesce(v.verbrauch_90, 0) / 90.0 * 28, coalesce(v.vorjahr_4w, 0)) as bedarf_4w,
         coalesce(o.menge, 0) as offen_bestellt,
         coalesce(ab.menge, 0) as bedarf_auftrag
    from v_lagerbestand b
    join artikel a on a.id = b.id
    left join lieferant li on li.id = a.lieferant_id
    left join v on v.artikel_id = b.id
    left join offen o on o.artikel_id = b.id
    left join auftragsbedarf ab on ab.artikel_id = b.id
)
select artikel_id, artikelnr, bezeichnung, kategorie, einheit, ek_netto, mindestbestand, bestand,
       lieferant_id, lieferant, lieferant_email, verbrauch_90, vorjahr_4w, bedarf_4w, offen_bestellt,
       ceil(greatest(mindestbestand + greatest(bedarf_4w, bedarf_auftrag) - bestand - offen_bestellt, 0))::numeric as vorschlag,
       case when bedarf_auftrag > 0 and bestand + offen_bestellt < mindestbestand + bedarf_auftrag then 'Auftragsbedarf'
            when bestand + offen_bestellt < mindestbestand then 'unter Mindestbestand'
            when vorjahr_4w > verbrauch_90 / 90.0 * 28 and vorjahr_4w > 0 then 'Saison: Vorjahr ' || trim(to_char(vorjahr_4w, 'FM999990.##')) || ' in 4 Wochen'
            else 'reicht keine 2 Wochen' end as grund, bedarf_auftrag
  from basis
 where (bedarf_auftrag > 0 and bestand + offen_bestellt < mindestbestand + bedarf_auftrag)
    or bestand + offen_bestellt < mindestbestand
    or (bedarf_4w > 0 and bestand + offen_bestellt < bedarf_4w / 2);

