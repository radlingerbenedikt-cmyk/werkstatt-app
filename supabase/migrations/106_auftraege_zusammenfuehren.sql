-- =====================================================================
--  106: Zwei offene Aufträge zum selben Auto zusammenführen
--    Positionen, Arbeitszeiten, Bestellungen, Tickets und Leihwagen wandern in den Zielauftrag. Der andere bleibt mit Verweis stehen (storniert),
--    samt Unterschrift, Fotos, Dokumenten und Chat: Nachweise gehören zu dem Auftrag, zu dem sie entstanden sind.
--    Abgelehnt wird, was die Abrechnung verfälschen könnte: Rechnung, Freigabe des Kunden, HU, Unfall, Übergabe.
--    Nur eine neue Funktion. Mehrfach ausführbar.
-- =====================================================================
create or replace function public.auftrag_zusammenfuehren(p_ziel uuid, p_quelle uuid) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare z auftrag; o auftrag; n int; v text; notiz text;
begin
  if to_regprocedure('auth.uid()') is not null and not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  if p_ziel is null or p_quelle is null or p_ziel = p_quelle then raise exception 'Bitte zwei verschiedene Aufträge wählen.'; end if;
  perform 1 from auftrag where id in (p_ziel, p_quelle) order by id for update;
  select * into z from auftrag where id = p_ziel; if not found then raise exception 'Den Zielauftrag gibt es nicht mehr.'; end if;
  select * into o from auftrag where id = p_quelle; if not found then raise exception 'Den Auftrag gibt es nicht mehr.'; end if;
  if z.status not in ('angenommen', 'in_arbeit') then raise exception 'Der Auftrag % ist nicht mehr offen.', z.auftragsnr; end if;
  if o.status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Der Auftrag % ist schon abgeschlossen.', o.auftragsnr; end if;
  if z.kunde_id <> o.kunde_id or z.fahrzeug_id is null or z.fahrzeug_id is distinct from o.fahrzeug_id then raise exception 'Zusammenführen geht nur bei gleichem Kunden und gleichem Fahrzeug.'; end if;
  v := case when exists (select 1 from rechnung where auftrag_id = o.id) then 'eine Rechnung'
            when exists (select 1 from freigabe where auftrag_id = o.id and status <> 'zurueckgezogen') then 'eine Freigabe-Anfrage an den Kunden'
            when exists (select 1 from hu_pruefung where auftrag_id = o.id) then 'eine HU'
            when exists (select 1 from unfall where auftrag_id = o.id) then 'eine Unfallakte'
            when exists (select 1 from fahrzeuguebergabe where auftrag_id = o.id) then 'eine Fahrzeugübergabe' end;
  if v is not null then raise exception 'Auftrag % hat %. Bitte getrennt abrechnen oder andersherum zusammenführen.', o.auftragsnr, v; end if;

  update auftrag_zeit set ende = greatest(now(), start + interval '1 minute') where auftrag_id = o.id and ende is null;   -- laufende Uhr gehört zur alten Nummer
  update auftragsposition p set auftrag_id = z.id, pos = s.neu
    from (select x.id, (select coalesce(max(pos), 0) from auftragsposition where auftrag_id = z.id) + row_number() over (order by x.pos, x.id) neu from auftragsposition x where x.auftrag_id = o.id) s where p.id = s.id;
  get diagnostics n = row_count;
  update auftrag_zeit set auftrag_id = z.id where auftrag_id = o.id;
  update bestellung set auftrag_id = z.id where auftrag_id = o.id;
  update ticket set auftrag_id = z.id where auftrag_id = o.id;
  update leihvertrag set auftrag_id = z.id where auftrag_id = o.id;
  notiz := concat_ws(E'\n', 'Zusammengeführt mit ' || o.auftragsnr || '. Unterschrift, Fotos und Dokumente dazu stehen dort.',
    'Kundenwunsch dort: ' || nullif(btrim(o.kundenwunsch), ''), 'Kostengrenze dort: ' || replace(o.kostengrenze::text, '.', ',') || ' €', 'Notiz dort: ' || nullif(btrim(o.interne_notiz), ''));
  update auftrag set interne_notiz = concat_ws(E'\n', nullif(btrim(interne_notiz), ''), notiz) where id = z.id;
  update auftrag set status = 'storniert', buehne_id = null, interne_notiz = concat_ws(E'\n', nullif(btrim(interne_notiz), ''), 'Zusammengeführt in ' || z.auftragsnr || '. Dort wird abgerechnet.') where id = o.id;
  return jsonb_build_object('auftrag_id', z.id, 'auftragsnr', z.auftragsnr, 'positionen', n);
end $$;

revoke all on function public.auftrag_zusammenfuehren(uuid, uuid) from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on function public.auftrag_zusammenfuehren(uuid, uuid) from anon, service_role;
  grant execute on function public.auftrag_zusammenfuehren(uuid, uuid) to authenticated;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
