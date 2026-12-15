-- Kundenbezogener Nachweis, ohne zusätzliche Freigabe-Tokens in der Historie.
create or replace function public.portal_freigaben_historie(p_token uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(to_jsonb(h) order by h.erstellt_am desc,h.id),'[]'::jsonb) from (
 select fr.id,fr.text,round(fr.betrag_netto*(1+fr.ust_satz/100),2) as brutto,
 fr.status,fr.erstellt_am,fr.entschieden_am,fr.gueltig_bis,a.auftragsnr
 from freigabe fr join auftrag a on a.id=fr.auftrag_id join kunde k on k.id=a.kunde_id
 where k.aktiv and k.portal_token=p_token
 order by fr.erstellt_am desc,fr.id limit 100) h
$$;
revoke all on function public.portal_freigaben_historie(uuid) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='anon') then
 grant execute on function public.portal_freigaben_historie(uuid) to anon,authenticated;
end if; end $$;
