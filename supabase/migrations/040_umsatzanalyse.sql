-- Interne Monatsanalyse; Stornos werden mit ihren negativen Positionen berücksichtigt.
create or replace function bi_umsatz_monat(p_jahr integer,p_monat integer) returns jsonb
language sql stable security invoker set search_path=public as $$
with grenze as (select make_date(case when p_jahr between 1900 and 2200 then p_jahr else 2000 end,case when p_monat between 1 and 12 then p_monat else 1 end,1) as von),
belege as (select r.id,r.summe_netto from rechnung r cross join grenze g where p_jahr between 1900 and 2200 and p_monat between 1 and 12 and r.status='festgeschrieben' and r.rechnungsdatum>=g.von and r.rechnungsdatum<g.von+interval '1 month'),
pos as (select p.*,case when a.kategorie::text='arbeit' or p.einheit ilike 'std%' or p.einheit ilike 'aw%' then 'arbeit' when a.kategorie::text in ('teil','oel','reifen') then 'teile' else 'sonstige' end as gruppe from rechnungsposition p join belege b on b.id=p.rechnung_id left join artikel a on a.id=p.artikel_id),
s as (select coalesce(sum(betrag_netto) filter(where gruppe='arbeit'),0) arbeit,coalesce(sum(betrag_netto) filter(where gruppe='teile'),0) teile,coalesce(sum(betrag_netto) filter(where gruppe='sonstige'),0) sonstige,coalesce(sum(round(menge*ek_netto,2)),0) material,count(*) filter(where gruppe<>'arbeit' and ek_netto is null) fehlend from pos)
select case when p_jahr between 1900 and 2200 and p_monat between 1 and 12 then jsonb_build_object('umsatz',coalesce((select sum(summe_netto) from belege),0),'arbeit',arbeit,'teile',teile,'sonstige',sonstige,'material',material,'fehlend',fehlend) else null end from s;
$$;
revoke execute on function bi_umsatz_monat(integer,integer) from public;
do $$ begin
 if exists(select 1 from pg_roles where rolname='anon') then revoke execute on function bi_umsatz_monat(integer,integer) from anon; end if;
 if exists(select 1 from pg_roles where rolname='authenticated') then grant execute on function bi_umsatz_monat(integer,integer) to authenticated; end if;
end $$;
