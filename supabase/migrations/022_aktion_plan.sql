-- Planung getrennt von Belegen, pro Aktionstag.
alter table aktionstag add column if not exists plan_anzahl integer check (plan_anzahl >= 0);
alter table aktionstag add column if not exists plan_preis numeric(12,2) check (plan_preis >= 0);
alter table aktionstag add column if not exists plan_material numeric(12,2) check (plan_material >= 0);
alter table aktionstag add column if not exists plan_arbeit integer check (plan_arbeit > 0);
alter table aktionstag add column if not exists plan_fixkosten numeric(12,2) check (plan_fixkosten >= 0);
drop trigger if exists aktionstag_plan_audit on aktionstag;
create trigger aktionstag_plan_audit after insert or update or delete on aktionstag for each row execute function trg_audit();
create or replace function aktion_ist(p_aktion uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
 select jsonb_build_object('netto',coalesce(sum(r.summe_netto),0),'brutto',coalesce(sum(r.summe_brutto),0),'belege',count(r.id))
 from auftrag a join rechnung r on r.auftrag_id=a.id
 where a.aktionstag_id=p_aktion and r.status='festgeschrieben';
$$;
revoke execute on function aktion_ist(uuid) from public;
do $$ begin
 if exists(select 1 from pg_roles where rolname='anon') then revoke execute on function aktion_ist(uuid) from anon; end if;
 if exists(select 1 from pg_roles where rolname='authenticated') then grant execute on function aktion_ist(uuid) to authenticated; end if;
end $$;
