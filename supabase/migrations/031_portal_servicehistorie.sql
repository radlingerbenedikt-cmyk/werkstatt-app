-- Nur festgeschriebene, nicht stornierte eigene Rechnungen; keine internen Positionseigenschaften.
create or replace function public.portal_servicehistorie(p_token uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
 select coalesce(jsonb_agg(to_jsonb(h) order by h.datum desc, h.rechnungsnr desc), '[]'::jsonb)
 from (
  select r.id, r.rechnungsnr, r.fahrzeug_id, r.fahrzeug_snapshot->>'kennzeichen' as kennzeichen,
   coalesce(r.leistungsdatum,r.rechnungsdatum) as datum, r.km_stand,
   coalesce((select jsonb_agg(p.bezeichnung order by p.pos) from rechnungsposition p where p.rechnung_id=r.id),'[]'::jsonb) as arbeiten
  from rechnung r join kunde k on k.id=r.kunde_id
  where k.aktiv and k.portal_token=p_token and r.status='festgeschrieben' and r.typ='rechnung'
   and r.fahrzeug_id is not null and r.rechnungsdatum > current_date - interval '3 years'
   and not exists (select 1 from rechnung s where s.storno_von_id=r.id and s.status='festgeschrieben')
  order by coalesce(r.leistungsdatum,r.rechnungsdatum) desc, r.rechnungsnr desc limit 200
 ) h
$$;
revoke all on function public.portal_servicehistorie(uuid) from public;
do $$ begin
 if exists (select 1 from pg_roles where rolname='anon') then
  grant execute on function public.portal_servicehistorie(uuid) to anon, authenticated;
 end if;
end $$;
