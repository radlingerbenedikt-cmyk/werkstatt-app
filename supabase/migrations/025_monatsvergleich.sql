-- Monatswerte auf Basis der bestehenden Tagesaggregation, keine neuen Belege.
create or replace function cockpit_monate(p_jahr integer) returns jsonb
language sql stable security invoker set search_path = public as $$
select coalesce(jsonb_agg(jsonb_build_object('monat',m.monat,'umsatz',m.umsatz,'rohertrag',m.rohertrag,'ohne_ek',m.ohne_ek,'verkaufte_minuten',m.verkaufte_minuten,'ist_minuten',m.ist_minuten) order by m.monat),'[]'::jsonb)
from (
 select extract(month from d.tag)::integer as monat,
 sum((z.w->>'umsatz')::numeric) as umsatz,
 sum((z.w->>'rohertrag')::numeric) as rohertrag,
 sum((z.w->>'ohne_ek')::integer) as ohne_ek,
 sum((z.w->>'verkaufte_minuten')::numeric) as verkaufte_minuten,
 sum((z.w->>'ist_minuten')::numeric) as ist_minuten
 from generate_series(0,365) i
 cross join lateral (select make_date(case when p_jahr between 1900 and 2200 then p_jahr else 2000 end,1,1)+i as tag) d
 cross join lateral (select cockpit_tag(d.tag) as w) z
 where p_jahr between 1900 and 2200 and extract(year from d.tag)=p_jahr
 group by 1
) m;
$$;
revoke execute on function cockpit_monate(integer) from public;
do $$ begin
 if exists(select 1 from pg_roles where rolname='anon') then revoke execute on function cockpit_monate(integer) from anon; end if;
 if exists(select 1 from pg_roles where rolname='authenticated') then grant execute on function cockpit_monate(integer) to authenticated; end if;
end $$;
