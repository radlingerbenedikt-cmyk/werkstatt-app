-- =====================================================================
--  109: Positionen in einem Schritt neu ordnen
--    Beim Ziehen wurde bisher Nachbar für Nachbar getauscht, jeder Tausch eine eigene Anfrage. Brach das Netz ab, blieb die Liste halb sortiert.
--    Jetzt geht die ganze Reihenfolge auf einmal: alles oder nichts. Hat sich die Liste inzwischen geändert, wird nichts überschrieben.
--    Läuft mit den Rechten des Angemeldeten; festgeschriebene Rechnungen bleiben gesperrt. Nur eine neue Funktion, mehrfach ausführbar. Benötigt 087.
-- =====================================================================
create or replace function public.positionen_ordnen(p_tabelle text, p_eltern uuid, p_ids uuid[]) returns void
language plpgsql volatile set search_path = public, pg_temp as $$
declare eltern text := case p_tabelle when 'auftragsposition' then 'auftrag_id' when 'rechnungsposition' then 'rechnung_id' end; da uuid[]; hoch int; n int := coalesce(cardinality(p_ids), 0);
begin
  if eltern is null then raise exception 'Tabelle nicht vorgesehen'; end if;
  if p_eltern is null or n not between 1 and 1000 then raise exception 'Keine gültige Reihenfolge'; end if;
  execute format('select 1 from public.%I where id = $1 for no key update', left(eltern, -3)) using p_eltern;
  execute format('select array_agg(id order by id), max(pos) from public.%I where %I = $1', p_tabelle, eltern) into da, hoch using p_eltern;
  if da is distinct from (select array_agg(x order by x) from unnest(p_ids) x) then raise exception 'Die Positionen haben sich geändert. Bitte neu laden.'; end if;
  hoch := greatest(hoch, n);
  -- Erst aus dem Weg, dann an den Platz: Jede Nummer darf es je Auftrag nur einmal geben. Unveränderte Zeilen bleiben unberührt
  execute format('update public.%1$I p set pos = $1 + x.nr from unnest($2) with ordinality x(id, nr) where p.id = x.id and p.pos <> x.nr', p_tabelle) using hoch, p_ids;
  execute format('update public.%1$I p set pos = x.nr from unnest($1) with ordinality x(id, nr) where p.id = x.id and p.pos <> x.nr', p_tabelle) using p_ids;
end $$;

revoke all on function public.positionen_ordnen(text, uuid, uuid[]) from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on function public.positionen_ordnen(text, uuid, uuid[]) from anon;
  grant execute on function public.positionen_ordnen(text, uuid, uuid[]) to authenticated;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
