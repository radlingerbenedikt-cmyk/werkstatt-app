-- Planwerte, keine Buchungsdaten. Bestehende Firma-RLS und Audit gelten weiterhin.
alter table firma add column if not exists plan_fixkosten_monat numeric(12,2) check (plan_fixkosten_monat >= 0);
alter table firma add column if not exists plan_unternehmer_stunde numeric(12,2) check (plan_unternehmer_stunde >= 0);
alter table firma add column if not exists plan_ueberschuss_monat numeric(12,2) check (plan_ueberschuss_monat >= 0);
alter table firma add column if not exists plan_arbeitswochen_jahr numeric(5,2) check (plan_arbeitswochen_jahr > 0 and plan_arbeitswochen_jahr <= 52);
