-- Customer-visible allowlist; never expose storage location or internal notes.
create or replace function public.portal_reifenhotel(p_token uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.eingelagert_am desc, x.id),'[]'::jsonb) from (
 select e.id,e.einlagerungsnr,e.saison,e.hersteller,e.profil,e.dimension,e.dot,
 e.profil_vl,e.profil_vr,e.profil_hl,e.profil_hr,e.mit_felge,e.eingelagert_am,f.kennzeichen
 from reifeneinlagerung e join kunde k on k.id=e.kunde_id
 left join fahrzeug f on f.id=e.fahrzeug_id and f.kunde_id=k.id
 where k.aktiv and k.portal_token=p_token and e.status='eingelagert'
 and (e.fahrzeug_id is null or f.id is not null)
 order by e.eingelagert_am desc,e.id limit 100) x
$$;
revoke all on function public.portal_reifenhotel(uuid) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='authenticated') then
 grant execute on function public.portal_reifenhotel(uuid) to anon,authenticated;
end if; end $$;
