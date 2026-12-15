-- Restrict legacy public invoice endpoint to PDF fields, including nested snapshots.
create or replace function public.portal_rechnung(p_token uuid,p_rechnung uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('rechnung', (select jsonb_object_agg(key,value) from jsonb_each(to_jsonb(r)) where key in ('status','typ','rechnungsnr','rechnungsdatum','leistungsdatum','leistungszeitraum_bis','zahlungsziel','kopftext','fusstext','km_stand','festgeschrieben_am','storno_grund','kleinunternehmer','summe_netto','summe_ust','summe_brutto','ust_aufschluesselung')) || jsonb_build_object(
 'firma_snapshot',(select jsonb_object_agg(key,value) from jsonb_each(r.firma_snapshot) where key in ('name','strasse','plz','ort','telefon','email','web','steuernummer','ust_id','handelsregister','geschaeftsfuehrer','iban','bic','bank')),
 'kunde_snapshot',(select jsonb_object_agg(key,value) from jsonb_each(r.kunde_snapshot) where key in ('anrede','firmenname','vorname','nachname','strasse','plz','ort','land','ust_id','kundennr')),
 'fahrzeug_snapshot',(select jsonb_object_agg(key,value) from jsonb_each(r.fahrzeug_snapshot) where key in ('kennzeichen','marke','modell','fin'))),
 'positionen',coalesce((select jsonb_agg(jsonb_build_object('pos',p.pos,'bezeichnung',p.bezeichnung,'menge',p.menge,'einheit',p.einheit,'einzelpreis_netto',p.einzelpreis_netto,'rabatt_prozent',p.rabatt_prozent,'ust_satz',p.ust_satz,'betrag_netto',p.betrag_netto) order by p.pos) from rechnungsposition p where p.rechnung_id=r.id),'[]'::jsonb),
 'original',(select jsonb_build_object('rechnungsnr',o.rechnungsnr,'rechnungsdatum',o.rechnungsdatum) from rechnung o where o.id=r.storno_von_id and o.kunde_id=k.id))
 from rechnung r join kunde k on k.id=r.kunde_id where k.aktiv and k.portal_token=p_token and r.id=p_rechnung and r.status='festgeschrieben'
$$;
create or replace function public.portal_erinnerungen(p_token uuid,p_ok boolean) returns boolean
language sql volatile security definer set search_path=public,pg_temp as $$
 update kunde set erinnerung_ok=p_ok where aktiv and portal_token=p_token and p_ok is not null returning erinnerung_ok
$$;
revoke all on function public.portal_rechnung(uuid,uuid),public.portal_erinnerungen(uuid,boolean) from public;
do $$ begin if exists(select 1 from pg_roles where rolname='anon') then
 grant execute on function public.portal_rechnung(uuid,uuid),public.portal_erinnerungen(uuid,boolean) to anon,authenticated;
end if; end $$;
