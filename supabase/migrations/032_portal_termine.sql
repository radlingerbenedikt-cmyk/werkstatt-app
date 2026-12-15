alter table public.termin_anfrage add column if not exists portal_kunde_id uuid references public.kunde(id);
create index if not exists termin_anfrage_portal_idx on public.termin_anfrage(portal_kunde_id,start);
create or replace function public.portal_termin_buchen(p_token uuid,p_start timestamptz,p_kennzeichen text,p_leistung uuid,p_aktion uuid,p_notiz text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare k kunde; f fahrzeug; r jsonb;
begin
 select * into k from kunde where aktiv and portal_token=p_token;
 if not found then raise exception 'Link ungültig'; end if;
 select * into f from fahrzeug where kunde_id=k.id and aktiv and kennzeichen=p_kennzeichen;
 if not found then raise exception 'Fahrzeug nicht verfügbar'; end if;
 if (p_leistung is null) = (p_aktion is null) then raise exception 'Bitte eine Leistung wählen'; end if;
 r := termin_buchen(p_start,k.anzeigename,coalesce(nullif(k.mobil,''),k.telefon),k.email,f.kennzeichen,concat_ws(' ',f.marke,f.modell),left(p_notiz,500),p_leistung,p_aktion,null);
 update termin_anfrage set portal_kunde_id=k.id where id=(r->>'id')::uuid;
 return r;
end $$;
create or replace function public.portal_termine(p_token uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(to_jsonb(t) order by t.start),'[]'::jsonb) from (
 select a.id,a.start,a.leistung,a.kennzeichen,a.status from termin_anfrage a join kunde k on k.id=a.portal_kunde_id
 where k.aktiv and k.portal_token=p_token and a.start >= now()-interval '30 days' order by a.start limit 100) t
$$;
revoke all on function public.portal_termin_buchen(uuid,timestamptz,text,uuid,uuid,text), public.portal_termine(uuid) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='anon') then
 grant execute on function public.portal_termin_buchen(uuid,timestamptz,text,uuid,uuid,text), public.portal_termine(uuid) to anon,authenticated;
end if; end $$;
