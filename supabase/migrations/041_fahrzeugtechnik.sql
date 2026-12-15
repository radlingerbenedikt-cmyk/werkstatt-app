-- Separate technical observations; never included in invoice snapshots.
create table if not exists fahrzeugtechnik (
 id uuid primary key default gen_random_uuid(),
 fahrzeug_id uuid not null references fahrzeug(id),
 merkmal text not null check(merkmal in ('motor','getriebe','antrieb','leistung','hubraum','abgasnorm','variante')),
 wert text not null check(length(btrim(wert)) between 1 and 200),
 quelle text not null check(length(btrim(quelle)) between 1 and 500),
 erstellt_am timestamptz not null default now()
);
create index if not exists fahrzeugtechnik_fz_idx on fahrzeugtechnik(fahrzeug_id,erstellt_am desc);
alter table fahrzeugtechnik enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on fahrzeugtechnik from anon,authenticated;
 grant select on fahrzeugtechnik to authenticated;
 drop policy if exists technik_lesen on fahrzeugtechnik;
 create policy technik_lesen on fahrzeugtechnik for select to authenticated using(true);
end if; end $$;
drop trigger if exists technik_audit on fahrzeugtechnik;
create trigger technik_audit after insert on fahrzeugtechnik for each row execute function trg_audit();
create or replace function public.technik_erfassen(p_fahrzeug uuid,p_merkmal text,p_wert text,p_quelle text) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid;
begin
 insert into fahrzeugtechnik(fahrzeug_id,merkmal,wert,quelle) values(p_fahrzeug,p_merkmal,btrim(p_wert),btrim(p_quelle)) returning id into v_id;
 return v_id;
end $$;
revoke all on function public.technik_erfassen(uuid,text,text,text) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on function public.technik_erfassen(uuid,text,text,text) from anon;
 grant execute on function public.technik_erfassen(uuid,text,text,text) to authenticated;
end if; end $$;
