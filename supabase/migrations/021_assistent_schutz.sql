-- Keine frei formulierten SQL-Abfragen mehr, auch nicht über alte Clients.
create or replace function public.assistent_sql(p_sql text) returns jsonb
language plpgsql volatile security invoker as $$
begin raise exception 'Freie SQL-Abfragen sind deaktiviert. Bitte App aktualisieren.'; end $$;

create or replace function public.assistent_abfrage(p_art text, p_monat date default null, p_suche text default null) returns jsonb
language plpgsql stable security invoker set search_path = pg_catalog, public as $$
declare v jsonb;
begin
  case p_art
    when 'offene_posten' then select coalesce(jsonb_agg(x), '[]'::jsonb) into v from (select id, rechnungsnr, kunde, offen, tage_ueberfaellig from public.v_offene_posten order by offen desc limit 200) x;
    when 'umsatz' then select coalesce(jsonb_agg(x), '[]'::jsonb) into v from (select * from public.v_umsatz_monat where monat = p_monat limit 200) x;
    when 'hu' then select coalesce(jsonb_agg(x), '[]'::jsonb) into v from (select f.kennzeichen, concat_ws(' ', f.marke, f.modell) fz, f.naechste_hu, k.anzeigename, k.id kid from public.fahrzeug f join public.kunde k on k.id = f.kunde_id where f.naechste_hu <= (now() at time zone 'Europe/Berlin')::date + 60 order by f.naechste_hu limit 200) x;
    when 'lager' then select coalesce(jsonb_agg(x), '[]'::jsonb) into v from (select bezeichnung, bestand, einheit, lagerplatz from public.v_lagerbestand where bezeichnung ilike '%' || p_suche || '%' order by bezeichnung limit 10) x;
    when 'auftraege' then select coalesce(jsonb_agg(x), '[]'::jsonb) into v from (select a.id, a.auftragsnr, a.status, a.kundenwunsch, f.kennzeichen from public.auftrag a left join public.fahrzeug f on f.id = a.fahrzeug_id where a.status in ('angenommen','in_arbeit','fertig') order by a.annahme_am limit 200) x;
    when 'reifen' then select coalesce(jsonb_agg(x), '[]'::jsonb) into v from (select count(*) n, count(*) filter (where saison = 'winter') w, count(*) filter (where saison = 'sommer') s from public.reifeneinlagerung where status = 'eingelagert' limit 200) x;
    else raise exception 'Unbekannte Assistenten-Abfrage.';
  end case;
  return v;
end $$;
revoke execute on function public.assistent_sql(text), public.assistent_abfrage(text,date,text) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname='anon') then
    revoke execute on function public.assistent_sql(text), public.assistent_abfrage(text,date,text) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname='authenticated') then
    revoke execute on function public.assistent_sql(text) from authenticated;
    grant execute on function public.assistent_abfrage(text,date,text) to authenticated;
  end if;
end $$;
