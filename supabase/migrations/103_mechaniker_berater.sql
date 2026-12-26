-- =====================================================================
--  103: Mechaniker und Berater am Auftrag
--    Name oder Anmelde-E-Mail als Text, wie „zuständig“ bei den Tickets: Wer den Betrieb verlässt, bleibt am alten Auftrag lesbar.
--    Nur zwei neue, leere Spalten. Bestehende Aufträge ändern sich nicht. Mehrfach ausführbar.
-- =====================================================================
alter table auftrag add column if not exists mechaniker text;
alter table auftrag add column if not exists berater text;
alter table auftrag drop constraint if exists auftrag_team_gueltig;
alter table auftrag add constraint auftrag_team_gueltig check (length(btrim(mechaniker)) between 1 and 200 and length(btrim(berater)) between 1 and 200) not valid;
alter table auftrag validate constraint auftrag_team_gueltig;

-- Neue Textspalten in die Regel aus 079 (Längen) aufnehmen
do $$
declare alt text;
begin
  select pg_get_expr(conbin, conrelid) into alt from pg_constraint where conrelid = 'public.auftrag'::regclass and conname = 'eingaben_gueltig';
  if alt is null or alt like '%berater%' then return; end if;
  alter table auftrag drop constraint eingaben_gueltig;
  execute format('alter table auftrag add constraint eingaben_gueltig check ((%s) and length(mechaniker) <= 100000 and length(berater) <= 100000) not valid', alt);
  begin
    alter table auftrag validate constraint eingaben_gueltig;
  exception when check_violation then raise warning 'In „auftrag“ stehen schon ungültige Werte. Neue werden abgewiesen, die alten bleiben stehen.';
  end;
end $$;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
