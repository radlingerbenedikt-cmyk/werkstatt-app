-- Voluntary participation; no automatic financial entitlement or invoice mutation.
create table if not exists kundenbonus (
 id uuid primary key default gen_random_uuid(), kunde_id uuid not null unique references kunde(id), aktiv boolean not null default false,
 geaendert_am timestamptz not null default now()
);
create table if not exists kundenbonus_buchung (
 id uuid primary key default gen_random_uuid(), kunde_id uuid not null references kunde(id),
 punkte integer not null check(punkte between -100000 and 100000 and punkte<>0),
 grund text not null check(length(btrim(grund)) between 1 and 200), erstellt_am timestamptz not null default now()
);
alter table kundenbonus enable row level security;
alter table kundenbonus_buchung enable row level security;
create or replace function public.bonus_teilnahme(p_kunde uuid,p_aktiv boolean) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_aktiv is null or not exists(select 1 from kunde where id=p_kunde and aktiv) then raise exception 'Ungültiger Kunde'; end if;
 insert into kundenbonus(kunde_id,aktiv) values(p_kunde,p_aktiv) on conflict(kunde_id) do update set aktiv=excluded.aktiv,geaendert_am=now(); return true;
end $$;
create or replace function public.bonus_buchen(p_kunde uuid,p_punkte integer,p_grund text) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare a boolean; saldo bigint;
begin
 select aktiv into a from kundenbonus where kunde_id=p_kunde for update;
 if a is distinct from true or not exists(select 1 from kunde where id=p_kunde and aktiv) then raise exception 'Keine aktive Teilnahme'; end if;
 select coalesce(sum(punkte),0) into saldo from kundenbonus_buchung where kunde_id=p_kunde;
 if p_punkte is null or saldo+p_punkte<0 then raise exception 'Ungültiger Punktestand'; end if;
 insert into kundenbonus_buchung(kunde_id,punkte,grund) values(p_kunde,p_punkte,btrim(p_grund)); return true;
end $$;
create or replace function public.bonus_stand(p_kunde uuid) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('aktiv',coalesce((select aktiv from kundenbonus where kunde_id=p_kunde),false),'punkte',coalesce((select sum(punkte) from kundenbonus_buchung where kunde_id=p_kunde),0),'verlauf',coalesce((select jsonb_agg(to_jsonb(x) order by erstellt_am desc) from (select id,punkte,grund,erstellt_am from kundenbonus_buchung where kunde_id=p_kunde order by erstellt_am desc limit 100) x),'[]'::jsonb))
$$;
create or replace function public.portal_bonus(p_token uuid) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('aktiv',b.aktiv,'punkte',coalesce((select sum(punkte) from kundenbonus_buchung where kunde_id=k.id),0)) from kunde k join kundenbonus b on b.kunde_id=k.id where k.aktiv and k.portal_token=p_token and b.aktiv
$$;
revoke all on function public.bonus_teilnahme(uuid,boolean),public.bonus_buchen(uuid,integer,text),public.bonus_stand(uuid),public.portal_bonus(uuid) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on kundenbonus,kundenbonus_buchung from anon,authenticated;
 grant execute on function public.bonus_teilnahme(uuid,boolean),public.bonus_buchen(uuid,integer,text),public.bonus_stand(uuid) to authenticated;
 grant execute on function public.portal_bonus(uuid) to anon,authenticated;
end if; end $$;
drop trigger if exists kundenbonus_audit on kundenbonus;
create trigger kundenbonus_audit after insert or update on kundenbonus for each row execute function trg_audit();
drop trigger if exists kundenbonus_buchung_audit on kundenbonus_buchung;
create trigger kundenbonus_buchung_audit after insert on kundenbonus_buchung for each row execute function trg_audit();
drop trigger if exists kundenbonus_buchung_immutable on kundenbonus_buchung;
create trigger kundenbonus_buchung_immutable before update or delete on kundenbonus_buchung for each row execute function trg_nur_anfuegen();
drop trigger if exists kundenbonus_buchung_truncate on kundenbonus_buchung;
create trigger kundenbonus_buchung_truncate before truncate on kundenbonus_buchung for each statement execute function trg_nur_anfuegen();
