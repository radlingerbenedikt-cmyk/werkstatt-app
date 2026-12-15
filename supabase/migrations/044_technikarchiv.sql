create table if not exists technikarchiv (
 id uuid primary key default gen_random_uuid(), fahrzeug_id uuid not null references fahrzeug(id),
 art text not null check(art in ('drehmoment','diagnose','reparatur','service','arbeitszeit','wissen')),
 titel text not null check(length(btrim(titel)) between 1 and 150),
 inhalt text not null check(length(btrim(inhalt)) between 1 and 5000),
 quelle text not null check(length(btrim(quelle)) between 1 and 500),
 minuten integer check(minuten between 1 and 100000),
 erstellt_am timestamptz not null default now(), check(minuten is null or art='arbeitszeit')
);
create index if not exists technikarchiv_fz_idx on technikarchiv(fahrzeug_id,erstellt_am desc,id desc);
alter table technikarchiv enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on technikarchiv from anon,authenticated;
 grant select on technikarchiv to authenticated;
 drop policy if exists technikarchiv_lesen on technikarchiv;
 create policy technikarchiv_lesen on technikarchiv for select to authenticated using(true);
end if; end $$;
drop trigger if exists technikarchiv_audit on technikarchiv;
create trigger technikarchiv_audit after insert on technikarchiv for each row execute function trg_audit();
create or replace function public.technikarchiv_erfassen(p_fahrzeug uuid,p_art text,p_titel text,p_inhalt text,p_quelle text,p_minuten integer) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid;
begin
 insert into technikarchiv(fahrzeug_id,art,titel,inhalt,quelle,minuten) values(p_fahrzeug,p_art,btrim(p_titel),btrim(p_inhalt),btrim(p_quelle),p_minuten) returning id into v_id;
 return v_id;
end $$;
revoke all on function public.technikarchiv_erfassen(uuid,text,text,text,text,integer) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on function public.technikarchiv_erfassen(uuid,text,text,text,text,integer) from anon;
 grant execute on function public.technikarchiv_erfassen(uuid,text,text,text,text,integer) to authenticated;
end if; end $$;
