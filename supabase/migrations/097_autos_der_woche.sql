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

alter table rechnung_versand drop constraint if exists rechnung_versand_art_check;
alter table rechnung_versand add constraint rechnung_versand_art_check
  check (art in ('rechnung', 'storno', 'erinnerung', 'mahnung', 'test', 'annahme', 'freigabe', 'abholbereit', 'reifenangebot', 'portal', 'chat', 'assistent', 'dokument', 'angebot'));
