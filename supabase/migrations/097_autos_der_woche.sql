-- =====================================================================
--  097: Autos der Woche – wer braucht ein Angebot, wer steht auf dem Hof?
--    auftrag.angebot     offen → verschickt → zugesagt (leer = kein Angebot nötig; abgelehnt = Auftrag storniert)
--    auftrag.angebot_am  wann verschickt bzw. zugesagt
--    auftrag.da_seit     seit wann das Auto auf dem Hof steht (auch ohne Check-in)
--  Mehrfach ausführbar.
-- =====================================================================
alter table auftrag add column if not exists angebot text;
alter table auftrag add column if not exists angebot_am timestamptz;
alter table auftrag add column if not exists da_seit timestamptz;
alter table auftrag drop constraint if exists auftrag_angebot_check;
alter table auftrag add constraint auftrag_angebot_check check (angebot in ('offen', 'verschickt', 'zugesagt'));

-- Neue Spalten in die Regeln aus 078 (keine unendlichen Daten) und 079 (Längen, Jahre) aufnehmen
do $$
declare r record; alt text;
begin
  for r in select * from (values
      ('werte_gueltig', 'isfinite(angebot_am) and isfinite(da_seit)'),
      ('eingaben_gueltig', 'length(angebot) <= 100000 and angebot_am >= ''1800-01-01'' and angebot_am < ''2200-01-01'' and da_seit >= ''1800-01-01'' and da_seit < ''2200-01-01''')) x(name, regel)
  loop
    select pg_get_expr(conbin, conrelid) into alt from pg_constraint where conrelid = 'public.auftrag'::regclass and conname = r.name;
    continue when alt is null or alt like '%da_seit%';
    execute format('alter table auftrag drop constraint %I', r.name);
    execute format('alter table auftrag add constraint %I check ((%s) and %s) not valid', r.name, alt, r.regel);
    begin
      execute format('alter table auftrag validate constraint %I', r.name);
    exception when check_violation then raise warning 'In „auftrag“ stehen schon ungültige Werte. Neue werden abgewiesen, die alten bleiben stehen.';
    end;
  end loop;
end $$;

alter table rechnung_versand drop constraint if exists rechnung_versand_art_check;
alter table rechnung_versand add constraint rechnung_versand_art_check
  check (art in ('rechnung', 'storno', 'erinnerung', 'mahnung', 'test', 'annahme', 'freigabe', 'abholbereit', 'reifenangebot', 'portal', 'chat', 'assistent', 'dokument', 'angebot'));
