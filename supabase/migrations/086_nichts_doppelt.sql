-- =====================================================================
--  086: Nichts doppelt buchen
--   1. Ein Auftrag wird nur einmal abgerechnet, auch wenn zwei Geräte gleichzeitig eine Rechnung anlegen.
--   2. Dieselbe Zahlung, Lagerbewegung oder Bonusbuchung zweimal innerhalb von zwei Minuten wird abgelehnt
--      (Doppelklick, schlechtes Netz, zwei Geräte). Mit anderer Bemerkung geht sie durch.
--   3. Jede Mahnstufe je Rechnung nur einmal am Tag.
--  Die Sperre gilt bis zum Ende der Transaktion: Der zweite Vorgang wartet und sieht dann den ersten.
--  Vorhandene Daten bleiben unberührt. Benötigt 085. Mehrfach ausführbar.
-- =====================================================================
create or replace function werkstatt_intern.trg_rechnung_einmalig() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare nr text;
begin
  if new.typ <> 'rechnung' or new.auftrag_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.auftrag_id is not distinct from old.auftrag_id and new.status = old.status then return new; end if;
  perform pg_advisory_xact_lock(hashtext('rechnung_auftrag'), hashtext(new.auftrag_id::text));
  -- Beim Festschreiben zählt nur eine fertige Rechnung: Sonst blockierten sich zwei alte Entwürfe gegenseitig
  select coalesce(r.rechnungsnr, 'Entwurf') into nr from rechnung r
   where r.auftrag_id = new.auftrag_id and r.typ = 'rechnung' and r.id <> new.id
     and (r.status = 'festgeschrieben' or new.status = 'entwurf')
     and not exists (select 1 from rechnung s where s.storno_von_id = r.id) limit 1;
  if found then raise exception 'Für diesen Auftrag gibt es bereits eine (nicht stornierte) Rechnung: %.', nr; end if;
  return new;
end $$;
drop trigger if exists ab_einmalig on rechnung;
create trigger ab_einmalig before insert or update on rechnung for each row execute function werkstatt_intern.trg_rechnung_einmalig();

create or replace function werkstatt_intern.trg_nicht_doppelt() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare doppelt boolean := false; n jsonb := to_jsonb(new);
begin
  if tg_table_name = 'lagerbewegung' and (n ->> 'rechnung_id' is not null or n ->> 'wareneingang_id' is not null) then return new; end if;   -- gehört zu einem Beleg
  perform pg_advisory_xact_lock(hashtext(tg_table_name), hashtext(coalesce(n ->> 'rechnung_id', n ->> 'artikel_id', n ->> 'kunde_id')));
  if tg_table_name = 'zahlung' then
    if current_user not in ('authenticated', 'anon') then return new; end if;   -- Bankabgleich prüft selbst
    select exists (select 1 from zahlung z where z.rechnung_id = new.rechnung_id and z.betrag = new.betrag and z.art = new.art and z.datum = new.datum
      and z.bemerkung is not distinct from new.bemerkung and z.erstellt_am > now() - interval '2 minutes') into doppelt;
  elsif tg_table_name = 'lagerbewegung' then
    if current_user not in ('authenticated', 'anon') then return new; end if;
    select exists (select 1 from lagerbewegung l where l.artikel_id = new.artikel_id and l.menge = new.menge and l.art = new.art and l.rechnung_id is null and l.wareneingang_id is null
      and l.bemerkung is not distinct from new.bemerkung and l.erstellt_am > now() - interval '2 minutes') into doppelt;
  elsif tg_table_name = 'kundenbonus_buchung' then
    if exists (select 1 from kundenbonus_buchung b where b.kunde_id = new.kunde_id and b.punkte = new.punkte and b.grund = new.grund and b.erstellt_am > now() - interval '2 minutes') then
      raise exception 'Genau diese Punkte wurden gerade schon gebucht. Bitte zuerst den Punktestand ansehen.';
    end if;
  elsif tg_table_name = 'mahnung' then
    if current_user in ('authenticated', 'anon') and exists (select 1 from mahnung m where m.rechnung_id = new.rechnung_id and m.stufe = new.stufe and m.erstellt_am > now() - interval '1 day') then
      raise exception 'Diese Mahnstufe wurde für die Rechnung heute schon erstellt. Bitte die Liste neu laden.';
    end if;
  end if;
  if doppelt then
    raise exception 'Genau diese Buchung wurde gerade schon gespeichert. Bitte zuerst nachsehen. Ist es wirklich eine zweite, trage eine andere Bemerkung ein.';
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['zahlung', 'lagerbewegung', 'kundenbonus_buchung', 'mahnung'] loop
    execute format('drop trigger if exists ab_nicht_doppelt on %I', t);
    execute format('create trigger ab_nicht_doppelt before insert on %I for each row execute function werkstatt_intern.trg_nicht_doppelt()', t);
  end loop;
end $$;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then perform werkstatt_intern.nur_mitarbeiter_absichern(); end if;
end $$;
