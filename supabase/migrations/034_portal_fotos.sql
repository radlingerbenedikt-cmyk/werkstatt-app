-- Separate Freigabe, damit unterschriebene Annahmefotos unverändert bleiben.
create table if not exists portal_foto_freigabe (
 foto_id uuid primary key references auftrag_foto(id) on delete cascade,
 kunde_id uuid not null references kunde(id),
 freigegeben boolean not null default false,
 geaendert_am timestamptz not null default now()
);
alter table portal_foto_freigabe enable row level security;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 revoke all on portal_foto_freigabe from anon;
 grant select,insert,update on portal_foto_freigabe to authenticated;
 drop policy if exists portal_foto_intern on portal_foto_freigabe;
 create policy portal_foto_intern on portal_foto_freigabe for all to authenticated using (true) with check (true);
end if; end $$;
drop trigger if exists portal_foto_audit on portal_foto_freigabe;
create trigger portal_foto_audit after insert or update or delete on portal_foto_freigabe for each row execute function trg_audit();
create or replace function public.portal_foto_setzen(p_foto uuid,p_freigabe boolean) returns boolean
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 insert into portal_foto_freigabe(foto_id,kunde_id,freigegeben,geaendert_am)
 select f.id,a.kunde_id,p_freigabe,now() from auftrag_foto f join auftrag a on a.id=f.auftrag_id
 where f.id=p_foto and a.kunde_id is not null and f.art in ('schaden','fertig','sonstiges')
 and f.bild like 'data:image/jpeg;base64,%' and length(f.bild)<=1000000
 on conflict(foto_id) do update set kunde_id=excluded.kunde_id,freigegeben=excluded.freigegeben,geaendert_am=now();
 return found;
end $$;
revoke all on function public.portal_foto_setzen(uuid,boolean) from public;
create or replace function public.portal_fotos(p_token uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(to_jsonb(h) order by h.erstellt_am desc,h.id),'[]'::jsonb) from (
 select f.id,f.art,f.bild,f.erstellt_am,a.auftragsnr
 from portal_foto_freigabe s join auftrag_foto f on f.id=s.foto_id join auftrag a on a.id=f.auftrag_id
 join kunde k on k.id=a.kunde_id and k.id=s.kunde_id
 where k.aktiv and k.portal_token=p_token and s.freigegeben and a.status<>'storniert'
 and f.art in ('schaden','fertig','sonstiges') and f.bild like 'data:image/jpeg;base64,%' and length(f.bild)<=1000000
 order by f.erstellt_am desc,f.id limit 20) h
$$;
revoke all on function public.portal_fotos(uuid) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='anon') then
 grant execute on function public.portal_fotos(uuid) to anon,authenticated;
 grant execute on function public.portal_foto_setzen(uuid,boolean) to authenticated;
end if; end $$;
