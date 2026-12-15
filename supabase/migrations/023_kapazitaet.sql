-- Individuelle Netto-Anwesenheitsstunden; NULL = nicht geplant.
alter table firma add column if not exists arbeitszeit_mo numeric(5,2) check (arbeitszeit_mo between 0 and 24);
alter table firma add column if not exists arbeitszeit_di numeric(5,2) check (arbeitszeit_di between 0 and 24);
alter table firma add column if not exists arbeitszeit_mi numeric(5,2) check (arbeitszeit_mi between 0 and 24);
alter table firma add column if not exists arbeitszeit_do numeric(5,2) check (arbeitszeit_do between 0 and 24);
alter table firma add column if not exists arbeitszeit_fr numeric(5,2) check (arbeitszeit_fr between 0 and 24);
alter table firma add column if not exists arbeitszeit_sa numeric(5,2) check (arbeitszeit_sa between 0 and 24);
alter table firma add column if not exists arbeitszeit_so numeric(5,2) check (arbeitszeit_so between 0 and 24);
create or replace function kapazitaet_woche(p_montag date) returns jsonb
language sql stable security invoker set search_path = public as $$
select coalesce(jsonb_agg(jsonb_build_object('tag',d.tag,'geschlossen',feiertag_by(d.tag) is not null or exists(select 1 from betriebsruhe b where d.tag between b.von and b.bis),
 'plan_minuten',coalesce((select sum(extract(epoch from (least(a.termin+make_interval(mins=>a.dauer_min),g.bis)-greatest(a.termin,g.von)))/60) from auftrag a where a.status::text in ('angenommen','in_arbeit','fertig','abgerechnet') and a.termin<g.bis and a.termin+make_interval(mins=>a.dauer_min)>g.von),0),
 'zahlen',cockpit_tag(d.tag)) order by d.tag),'[]'::jsonb)
from (select p_montag+i as tag from generate_series(0,6) i) d
cross join lateral (select d.tag::timestamp at time zone 'Europe/Berlin' as von,(d.tag+1)::timestamp at time zone 'Europe/Berlin' as bis) g;
$$;
revoke execute on function kapazitaet_woche(date) from public;
do $$ begin
 if exists(select 1 from pg_roles where rolname='anon') then revoke execute on function kapazitaet_woche(date) from anon; end if;
 if exists(select 1 from pg_roles where rolname='authenticated') then grant execute on function kapazitaet_woche(date) to authenticated; end if;
end $$;
