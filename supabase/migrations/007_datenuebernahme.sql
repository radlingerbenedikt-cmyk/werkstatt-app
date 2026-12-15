-- =====================================================================
--  Datenübernahme aus anderen Programmen (z. B. Centro Faktura, RepDoc)
--  Die alte Kundennummer wird mitgespeichert – so lassen sich Fahrzeuge
--  und spätere Nachimporte eindeutig zuordnen.
--  Kann mehrfach ausgeführt werden.
-- =====================================================================
alter table kunde add column if not exists alt_nr text;
create index if not exists kunde_alt_nr_idx on kunde (alt_nr) where alt_nr is not null;
