create or replace view v_lagercontrolling with (security_invoker = true) as
select b.*, m.letzter_verkauf, m.letzter_zugang,
       coalesce(m.absatz_365,0) as absatz_365
from v_lagerbestand b
left join (
 select artikel_id,
 max(erstellt_am) filter (where art='verkauf' and menge<0) as letzter_verkauf,
 max(erstellt_am) filter (where menge>0) as letzter_zugang,
 sum(-menge) filter (where art='verkauf' and menge<0 and erstellt_am >= now()-interval '365 days') as absatz_365
 from lagerbewegung group by artikel_id
) m on m.artikel_id=b.id
where b.bestand>0;
revoke all on v_lagercontrolling from public;
do $$ begin
 if exists(select 1 from pg_roles where rolname='authenticated') then
 grant select on v_lagercontrolling to authenticated;
 end if;
end $$;
