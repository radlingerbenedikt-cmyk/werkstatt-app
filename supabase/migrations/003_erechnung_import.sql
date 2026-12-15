-- =====================================================================
--  E-Rechnungs-Eingang
--  * Original-XML der Lieferantenrechnung wird im Wareneingang gespeichert
--    (GoBD: elektronische Rechnungen im Originalformat aufbewahren).
--    Nach dem Buchen ist es durch den bestehenden Trigger unveränderbar.
--  * Dublettenschutz: dieselbe Lieferantenrechnung kann nicht zweimal
--    eingebucht werden.
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

alter table wareneingang add column if not exists beleg_xml      text;
alter table wareneingang add column if not exists beleg_format   text;      -- 'CII' | 'UBL'
alter table wareneingang add column if not exists beleg_netto    numeric(12,2);
alter table wareneingang add column if not exists beleg_ust      numeric(12,2);
alter table wareneingang add column if not exists beleg_brutto   numeric(12,2);
alter table wareneingang add column if not exists faellig_am     date;

alter table lieferant add column if not exists steuernummer text;

create unique index if not exists wareneingang_lieferantenrechnung_uidx
  on wareneingang (lieferant_id, rechnung_lieferant_nr)
  where rechnung_lieferant_nr is not null;

-- Die Übersicht der Eingangsrechnungen (v_eingangsrechnungen) wird in 004_bank.sql angelegt.
