create table if not exists office_vorgang (
 id uuid primary key default gen_random_uuid(),
 art text not null check(art in ('frist','vertrag','ausgabe','zahlung','abgleich','klassifizierung')),
 titel text not null check(length(btrim(titel)) between 1 and 200),
 notiz text not null default '' check(length(notiz)<=4000),
 posteingang_id uuid references posteingang(id),
 frist date, betrag_cent bigint check(betrag_cent>=0 and betrag_cent<=99999999999),
 intervall text check(intervall in ('monatlich','quartalsweise','jaehrlich')),
 status text not null default 'offen' check(status in ('offen','erledigt','freigegeben','abgelehnt')),
 erstellt_am timestamptz not null default now(),
 check(art<>'ausgabe' or (betrag_cent is not null and intervall is not null)),
 check(art<>'zahlung' or (betrag_cent is not null and posteingang_id is not null)),
 check(art<>'frist' or frist is not null)
);
alter table office_vorgang enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on office_vorgang from anon,authenticated;
 grant select on office_vorgang to authenticated;
 drop policy if exists office_lesen on office_vorgang;
 create policy office_lesen on office_vorgang for select to authenticated using(true);
end if; end $$;
drop trigger if exists office_audit on office_vorgang;
create trigger office_audit after insert or update on office_vorgang for each row execute function trg_audit();
create or replace function public.office_erfassen(p_art text,p_titel text,p_notiz text,p_beleg uuid,p_frist date,p_cent bigint,p_intervall text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v uuid; begin insert into office_vorgang(art,titel,notiz,posteingang_id,frist,betrag_cent,intervall) values(p_art,btrim(p_titel),coalesce(p_notiz,''),p_beleg,p_frist,p_cent,p_intervall) returning id into v; return v; end $$;
create or replace function public.office_status(p_id uuid,p_status text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin update office_vorgang set status=p_status where id=p_id and status='offen' and ((art='zahlung' and p_status in ('freigegeben','abgelehnt')) or (art<>'zahlung' and p_status='erledigt')); if not found then raise exception 'Ungültiger Statuswechsel'; end if; end $$;
revoke all on function public.office_erfassen(text,text,text,uuid,date,bigint,text),public.office_status(uuid,text) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then grant execute on function public.office_erfassen(text,text,text,uuid,date,bigint,text),public.office_status(uuid,text) to authenticated; end if; end $$;
