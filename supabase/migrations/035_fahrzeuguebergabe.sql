-- Separate, append-only handover record; no change to invoice or acceptance protocol.
create table if not exists fahrzeuguebergabe (
 auftrag_id uuid primary key references auftrag(id),
 empfaenger text not null check(length(btrim(empfaenger)) between 1 and 120),
 erstellt_am timestamptz not null default now()
);
alter table fahrzeuguebergabe enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on fahrzeuguebergabe from anon,authenticated;
 grant select on fahrzeuguebergabe to authenticated;
 drop policy if exists uebergabe_lesen on fahrzeuguebergabe;
 create policy uebergabe_lesen on fahrzeuguebergabe for select to authenticated using(true);
end if; end $$;
drop trigger if exists uebergabe_audit on fahrzeuguebergabe;
create trigger uebergabe_audit after insert on fahrzeuguebergabe for each row execute function trg_audit();
create or replace function public.uebergabe_erfassen(p_auftrag uuid,p_empfaenger text,p_arbeiten boolean,p_schluessel boolean,p_bestaetigt boolean) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare s text;
begin
 if p_arbeiten is distinct from true or p_schluessel is distinct from true or p_bestaetigt is distinct from true then raise exception 'Checkliste unvollständig'; end if;
 select status::text into s from auftrag where id=p_auftrag for update;
 if s is null or s not in ('fertig','abgerechnet') then raise exception 'Auftrag nicht abholbereit'; end if;
 insert into fahrzeuguebergabe(auftrag_id,empfaenger) values(p_auftrag,btrim(p_empfaenger));
 return true;
end $$;
revoke all on function public.uebergabe_erfassen(uuid,text,boolean,boolean,boolean) from public;
create or replace function public.portal_uebergaben(p_token uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.erstellt_am desc),'[]'::jsonb) from (
 select a.auftragsnr,u.erstellt_am from fahrzeuguebergabe u join auftrag a on a.id=u.auftrag_id join kunde k on k.id=a.kunde_id
 where k.aktiv and k.portal_token=p_token and a.status<>'storniert' order by u.erstellt_am desc limit 100) x
$$;
revoke all on function public.portal_uebergaben(uuid) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 grant execute on function public.uebergabe_erfassen(uuid,text,boolean,boolean,boolean) to authenticated;
 grant execute on function public.portal_uebergaben(uuid) to anon,authenticated;
end if; end $$;
