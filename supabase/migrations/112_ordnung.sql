-- =====================================================================
--  112: Menü und Seiten frei ordnen
--    Reihenfolge, Größe und Ausgeblendetes je Konto, damit es auf PC und Handy gleich ist. Liegt neben der eigenen Übersicht (071)
--    und ist damit schon in der Datensicherung. Jedes Konto liest und schreibt nur seine eigene. Mehrfach ausführbar. Benötigt 071.
-- =====================================================================
alter table uebersicht add column if not exists ordnung jsonb;
alter table uebersicht drop constraint if exists uebersicht_ordnung_check;
alter table uebersicht add constraint uebersicht_ordnung_check check (jsonb_typeof(ordnung) = 'object' and octet_length(ordnung::text) <= 30000);

create or replace function public.ordnung_lesen() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_freigeschaltet();
  return (select ordnung from uebersicht where benutzer = app_benutzer());
end $$;
create or replace function public.ordnung_speichern(p_daten jsonb) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_freigeschaltet();
  if p_daten is null then raise exception 'Keine Ordnung angegeben'; end if;
  insert into uebersicht (benutzer, daten, ordnung) values (app_benutzer(), '{}', p_daten)
    on conflict (benutzer) do update set ordnung = excluded.ordnung, geaendert_am = now();
end $$;

revoke all on function public.ordnung_lesen(), public.ordnung_speichern(jsonb) from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on function public.ordnung_lesen(), public.ordnung_speichern(jsonb) from anon, service_role;
  grant execute on function public.ordnung_lesen(), public.ordnung_speichern(jsonb) to authenticated;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
