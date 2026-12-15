-- Ziele je Firma; NULL bedeutet nicht festgelegt. Bestehender Firma-Audit bleibt aktiv.
alter table firma add column if not exists ziel_umsatz_tag numeric(12,2) check (ziel_umsatz_tag > 0);
alter table firma add column if not exists ziel_rohertrag_monat numeric(12,2) check (ziel_rohertrag_monat > 0);
alter table firma add column if not exists ziel_stunden_tag numeric(5,2) check (ziel_stunden_tag > 0 and ziel_stunden_tag <= 24);

-- Aggregation serverseitig: keine abgeschnittenen PostgREST-Listen, keine Entwürfe.
create or replace function cockpit_tag(p_tag date) returns jsonb
language sql stable security invoker set search_path = public as $$
with grenzen as (
 select p_tag::timestamp at time zone 'Europe/Berlin' as von,
        (p_tag+1)::timestamp at time zone 'Europe/Berlin' as bis
), belege as (
 select r.id,r.summe_netto from rechnung r where r.status='festgeschrieben' and r.rechnungsdatum=p_tag
), pos as (
 select coalesce(sum(round(p.menge*coalesce(p.ek_netto,0),2)),0) as material,
 coalesce(sum(p.menge * case when p.einheit ilike 'std%' then 60 when p.einheit ilike 'aw%' then 6 else 0 end),0) as minuten,
 count(*) filter (where p.ek_netto is null and a.kategorie::text in ('teil','oel','reifen')) as ohne_ek
 from rechnungsposition p join belege b on b.id=p.rechnung_id left join artikel a on a.id=p.artikel_id
), zeit as (
 select coalesce(sum(extract(epoch from (least(z.ende,g.bis)-greatest(z.start,g.von)))/60),0) as minuten
 from auftrag_zeit z cross join grenzen g where z.ende is not null and z.start<g.bis and z.ende>g.von
)
select jsonb_build_object('umsatz',coalesce((select sum(summe_netto) from belege),0),
 'rohertrag',coalesce((select sum(summe_netto) from belege),0)-pos.material,
 'verkaufte_minuten',pos.minuten,'ist_minuten',zeit.minuten,'ohne_ek',pos.ohne_ek)
from pos cross join zeit;
$$;
revoke execute on function cockpit_tag(date) from public;
do $$ begin
 if exists(select 1 from pg_roles where rolname='anon') then revoke execute on function cockpit_tag(date) from anon; end if;
 if exists(select 1 from pg_roles where rolname='authenticated') then grant execute on function cockpit_tag(date) to authenticated; end if;
end $$;
