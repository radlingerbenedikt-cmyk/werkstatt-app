create table if not exists wartungsintervall (
 id uuid primary key default gen_random_uuid(), fahrzeug_id uuid not null references fahrzeug(id),
 arbeit text not null check(length(btrim(arbeit)) between 1 and 100),
 quelle text not null check(length(btrim(quelle)) between 1 and 500),
 faellig_am date, faellig_km integer check(faellig_km between 0 and 10000000),
 erstellt_am timestamptz not null default now(), check(faellig_am is not null or faellig_km is not null)
);
create index if not exists wartungsintervall_fz_idx on wartungsintervall(fahrzeug_id,erstellt_am desc);
alter table wartungsintervall enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on wartungsintervall from anon,authenticated;
 grant select on wartungsintervall to authenticated;
 drop policy if exists wartung_lesen on wartungsintervall;
 create policy wartung_lesen on wartungsintervall for select to authenticated using(true);
end if; end $$;
drop trigger if exists wartung_audit on wartungsintervall;
create trigger wartung_audit after insert on wartungsintervall for each row execute function trg_audit();
create or replace function public.wartung_erfassen(p_fahrzeug uuid,p_arbeit text,p_quelle text,p_faellig_am date,p_faellig_km integer) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid;
begin
 insert into wartungsintervall(fahrzeug_id,arbeit,quelle,faellig_am,faellig_km) values(p_fahrzeug,btrim(p_arbeit),btrim(p_quelle),p_faellig_am,p_faellig_km) returning id into v_id;
 return v_id;
end $$;
revoke all on function public.wartung_erfassen(uuid,text,text,date,integer) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on function public.wartung_erfassen(uuid,text,text,date,integer) from anon;
 grant execute on function public.wartung_erfassen(uuid,text,text,date,integer) to authenticated;
end if; end $$;
