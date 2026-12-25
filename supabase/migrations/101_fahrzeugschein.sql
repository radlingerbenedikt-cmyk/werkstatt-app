-- =====================================================================
--  101: Alle Angaben aus dem Fahrzeugschein
--    Eigene Tabelle neben „fahrzeug“, damit Rechnungen (Fahrzeugdaten zum Zeitpunkt der Rechnung) unverändert bleiben.
--    Kennzeichen, FIN, HSN, TSN, Marke, Modell, Kraftstoff, Erstzulassung und HU stehen weiter nur in „fahrzeug“.
--    Auskunft und Anonymisieren kennen die neuen Angaben. Benötigt 100. Mehrfach ausführbar.
-- =====================================================================
create table if not exists fahrzeugschein (
  id           uuid primary key references fahrzeug(id) on delete cascade,   -- dieselbe Nummer wie das Fahrzeug
  daten        jsonb not null default '{}',                                  -- {"P.1": "1395", "F.1": "1780", …} Schlüssel = Feld im Schein
  erstellt_am  timestamptz not null default now(),
  constraint werte_gueltig check (isfinite(erstellt_am)),
  constraint eingaben_gueltig check (jsonb_typeof(daten) = 'object' and length(daten::text) <= 8000
    and erstellt_am >= '1800-01-01' and erstellt_am < '2200-01-01')
);

drop trigger if exists fahrzeugschein_audit on fahrzeugschein;
create trigger fahrzeugschein_audit after insert or update or delete on fahrzeugschein for each row execute function trg_audit();

-- Auskunft und Anonymisieren nur ergänzen: 071, 077 und 085 haben beide Funktionen seit 067 erweitert
do $do$
declare f record; anker text;
begin
  select oid, prosrc into f from pg_proc where oid = 'werkstatt_intern.kunde_leeren(uuid)'::regprocedure;
  if f.prosrc not like '%fahrzeugschein%' then
    anker := 'perform werkstatt_intern.protokoll_leeren(''fahrzeug'', f::text[]';
    if position(anker in f.prosrc) = 0 then raise exception '101: kunde_leeren konnte nicht ergänzt werden (067 fehlt?)'; end if;
    execute replace(pg_get_functiondef(f.oid), anker, 'delete from fahrzeugschein where id = any(f);
  perform werkstatt_intern.protokoll_leeren(''fahrzeugschein'', f::text[], array[''daten'']);
  ' || anker);
  end if;
  select oid, prosrc into f from pg_proc where oid = 'public.kunde_auskunft(uuid)'::regprocedure;
  if f.prosrc not like '%fahrzeugschein%' then
    anker := '''bonus'', (select';
    if position(anker in f.prosrc) = 0 then raise exception '101: kunde_auskunft konnte nicht ergänzt werden (067 fehlt?)'; end if;
    execute replace(pg_get_functiondef(f.oid), anker, $x$'fahrzeugscheine', (select coalesce(jsonb_agg(jsonb_build_object('kennzeichen', w.kennzeichen, 'angaben', s.daten) order by w.erstellt_am), '[]') from fahrzeugschein s join fahrzeug w on w.id = s.id where w.kunde_id = p_kunde),
    $x$ || anker);
  end if;
end $do$;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  alter table fahrzeugschein enable row level security;
  revoke all on fahrzeugschein from anon, authenticated;
  drop policy if exists fahrzeugschein_angemeldet on fahrzeugschein;
  create policy fahrzeugschein_angemeldet on fahrzeugschein for all to authenticated using (true) with check (true);   -- dazu gilt „nur_mitarbeiter“
  grant select, insert, update on fahrzeugschein to authenticated;
  grant all on fahrzeugschein to service_role;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
