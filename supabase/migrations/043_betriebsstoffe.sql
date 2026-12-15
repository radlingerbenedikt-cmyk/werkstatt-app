create table if not exists betriebsstoff (
 id uuid primary key default gen_random_uuid(), fahrzeug_id uuid not null references fahrzeug(id),
 art text not null check(art in ('Motoröl','Getriebeöl','Differentialöl','Kühlmittel','Bremsflüssigkeit','Kältemittel','Sonstiges')),
 bereich text not null check(length(btrim(bereich)) between 1 and 150),
 freigabe text not null check(length(btrim(freigabe)) between 1 and 300),
 menge numeric check(menge > 0 and menge <= 100000),
 einheit text check(einheit in ('l','ml','g','kg')),
 quelle text not null check(length(btrim(quelle)) between 1 and 500),
 
 erstellt_am timestamptz not null default now(), check((menge is null and einheit is null) or (menge is not null and einheit is not null))
);
create index if not exists betriebsstoff_fz_idx on betriebsstoff(fahrzeug_id,erstellt_am desc);
alter table betriebsstoff enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on betriebsstoff from anon,authenticated;
 grant select on betriebsstoff to authenticated;
 drop policy if exists betriebsstoff_lesen on betriebsstoff;
 create policy betriebsstoff_lesen on betriebsstoff for select to authenticated using(true);
end if; end $$;
drop trigger if exists betriebsstoff_audit on betriebsstoff;
create trigger betriebsstoff_audit after insert on betriebsstoff for each row execute function trg_audit();
create or replace function public.betriebsstoff_erfassen(p_fahrzeug uuid,p_art text,p_bereich text,p_freigabe text,p_quelle text,p_menge numeric,p_einheit text) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid;
begin
 insert into betriebsstoff(fahrzeug_id,art,bereich,freigabe,quelle,menge,einheit) values(p_fahrzeug,p_art,btrim(p_bereich),btrim(p_freigabe),btrim(p_quelle),p_menge,p_einheit) returning id into v_id;
 return v_id;
end $$;
revoke all on function public.betriebsstoff_erfassen(uuid,text,text,text,text,numeric,text) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on function public.betriebsstoff_erfassen(uuid,text,text,text,text,numeric,text) from anon;
 grant execute on function public.betriebsstoff_erfassen(uuid,text,text,text,text,numeric,text) to authenticated;
end if; end $$;
