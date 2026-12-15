-- Append-only business planning records, not accounting entries.
create table if not exists public.planungsarchiv (
 id uuid primary key default gen_random_uuid(),
 art text not null check (art in ('energie','fuhrpark','betriebsmittel','ziel','massnahme')),
 titel text not null check (length(btrim(titel)) between 1 and 120),
 daten jsonb not null check (jsonb_typeof(daten)='object' and octet_length(daten::text)<=16000),
 erstellt_am timestamptz not null default now()
);
alter table public.planungsarchiv enable row level security;
create or replace function public.planung_speichern(p_art text,p_titel text,p_daten text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v uuid; begin
 if p_daten is null or octet_length(p_daten)>16000 then raise exception 'Planungsdaten ungültig'; end if;
 insert into public.planungsarchiv(art,titel,daten) values(p_art,btrim(p_titel),p_daten::jsonb) returning id into v; return v;
end $$;
revoke all on function public.planung_speichern(text,text,text) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on public.planungsarchiv from anon,authenticated;
 grant select on public.planungsarchiv to authenticated;
 drop policy if exists planung_lesen on public.planungsarchiv;
 create policy planung_lesen on public.planungsarchiv for select to authenticated using(true);
 grant execute on function public.planung_speichern(text,text,text) to authenticated;
end if; end $$;
drop trigger if exists planung_audit on public.planungsarchiv;
create trigger planung_audit after insert on public.planungsarchiv for each row execute function trg_audit();
