-- Bestehende View erweitern, Rechte und Spaltenreihenfolge erhalten.
-- Wird in 030 erweitert; erneutes Einspielen darf die View nicht zurückbauen.
do $v$ begin
  execute $q$create or replace view v_nachkalkulation as
with pos as (
  select p.rechnung_id,
         sum(p.betrag_netto) filter (where coalesce(ar.kategorie::text, '') in ('arbeit')
                                        or p.einheit ilike 'std%' or p.einheit ilike 'aw%')          as erloes_arbeit,
         sum(round(p.menge * coalesce(p.ek_netto, 0), 2))                                            as material_ek,
         sum(p.menge * case when p.einheit ilike 'std%' then 60 when p.einheit ilike 'aw%' then 6 else 0 end) as soll_minuten,
         count(*) filter (where p.ek_netto is null and ar.kategorie::text in ('teil', 'oel', 'reifen')) as ohne_ek
    from rechnungsposition p
    left join artikel ar on ar.id = p.artikel_id
   group by p.rechnung_id
), zeit as (
  select auftrag_id, sum(extract(epoch from (z.ende - z.start)) / 60)::int as ist_minuten
    from auftrag_zeit z where z.ende is not null group by auftrag_id
)
select r.id as rechnung_id, r.rechnungsnr, r.rechnungsdatum, r.auftrag_id,
       r.kunde_id, coalesce(r.kunde_snapshot ->> 'anzeigename', '') as kunde,
       coalesce(r.fahrzeug_snapshot ->> 'kennzeichen', '') as kennzeichen,
       r.summe_netto as erloes_netto,
       coalesce(pos.erloes_arbeit, 0) as erloes_arbeit,
       coalesce(pos.material_ek, 0) as material_ek,
       r.summe_netto - coalesce(pos.material_ek, 0) as rohertrag,
       coalesce(pos.soll_minuten, 0)::int as soll_minuten,
       zeit.ist_minuten,
       round(coalesce(zeit.ist_minuten, 0) / 60.0 * f.kostensatz_stunde, 2) as lohnkosten,
       r.summe_netto - coalesce(pos.material_ek, 0) - round(coalesce(zeit.ist_minuten, 0) / 60.0 * f.kostensatz_stunde, 2) as ergebnis,
       case when zeit.ist_minuten > 0 then round((r.summe_netto - coalesce(pos.material_ek, 0)) / (zeit.ist_minuten / 60.0), 2) end as stundenertrag,
       coalesce(pos.ohne_ek, 0)::int as positionen_ohne_ek,
       r.fahrzeug_id, concat_ws(' ', r.fahrzeug_snapshot ->> 'marke', r.fahrzeug_snapshot ->> 'modell') as fahrzeug_modell
  from rechnung r
  cross join firma f
  left join pos on pos.rechnung_id = r.id
  left join zeit on zeit.auftrag_id = r.auftrag_id
 where r.status = 'festgeschrieben' and r.typ = 'rechnung'
   and not exists (select 1 from rechnung s where s.storno_von_id = r.id)$q$;
exception when invalid_table_definition then
  null; -- eine spätere Migration hat die View bereits erweitert
end $v$;
