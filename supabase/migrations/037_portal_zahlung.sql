-- Aktuelle offene Beträge und ausschließlich notwendige Überweisungsdaten.
create or replace function public.portal_zahlungsdaten(p_token uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.rechnungsdatum desc, x.rechnungsnr desc), '[]'::jsonb)
 from (select r.id, r.rechnungsnr, r.rechnungsdatum, r.zahlungsziel, r.summe_brutto,
 r.summe_brutto - coalesce((select sum(z.betrag) from zahlung z where z.rechnung_id=r.id),0) as offen,
 r.firma_snapshot->>'name' as name, r.firma_snapshot->>'iban' as iban,
 r.firma_snapshot->>'bic' as bic
 from rechnung r join kunde k on k.id=r.kunde_id
 where k.aktiv and k.portal_token=p_token and r.status='festgeschrieben' and r.typ='rechnung'
 and not exists (select 1 from rechnung s where s.storno_von_id=r.id)
 and r.summe_brutto - coalesce((select sum(z.betrag) from zahlung z where z.rechnung_id=r.id),0)>0
 order by r.rechnungsdatum desc,r.rechnungsnr desc limit 200) x
$$;
revoke all on function public.portal_zahlungsdaten(uuid) from public;
do $$ begin
 if exists (select 1 from pg_roles where rolname='anon') then
 grant execute on function public.portal_zahlungsdaten(uuid) to anon, authenticated;
 end if;
end $$;
