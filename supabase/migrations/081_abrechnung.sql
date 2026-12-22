-- =====================================================================
--  081: Abrechnung und Zahlungen lassen sich nicht an der Rechnung vorbei verändern
--   1. „Abgerechnet“ entsteht nur durch eine festgeschriebene Rechnung und endet nur durch deren Storno.
--      Vorher konnte ein Mitarbeiterkonto einen Auftrag ohne Rechnung als abgerechnet ablegen.
--   2. Positionen abgerechneter Aufträge bleiben, wie sie abgerechnet wurden. Die Zuordnung von Lieferscheinen bleibt möglich.
--   3. Auftragsnummer fest; Kunde und Fahrzeug fest, sobald unterschrieben oder abgerechnet ist. Unterschriften nie in der Zukunft.
--   4. Zahlungen: kein Datum in der Zukunft oder lange vor der Rechnung, keine Tippfehler-Beträge.
--  Benötigt 080. Mehrfach ausführbar.
-- =====================================================================
-- Wie in 080 ohne „security definer“: rechnung_festschreiben & Co. laufen als Datenbank und sind ausgenommen.
create or replace function werkstatt_intern.trg_auftrag_abrechnung() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.unterschrieben_am > now() then new.unterschrieben_am := now(); end if;   -- Uhr des Geräts geht vor
  if tg_op = 'INSERT' then
    if new.status = 'abgerechnet' then raise exception 'Abgerechnet wird ein Auftrag nur durch das Festschreiben der Rechnung.'; end if;
    return new;
  end if;
  if new.auftragsnr is distinct from old.auftragsnr then raise exception 'Die Auftragsnummer kann nicht geändert werden.'; end if;
  if new.status = 'abgerechnet' and old.status <> 'abgerechnet' then raise exception 'Abgerechnet wird ein Auftrag nur durch das Festschreiben der Rechnung.'; end if;
  if old.status = 'abgerechnet' and new.status <> 'abgerechnet'
     and exists (select 1 from rechnung r where r.auftrag_id = old.id and r.status = 'festgeschrieben' and r.typ = 'rechnung'
                   and not exists (select 1 from rechnung s where s.storno_von_id = r.id and s.status = 'festgeschrieben')) then
    raise exception 'Der Auftrag ist abgerechnet. Zum Ändern bitte zuerst die Rechnung stornieren.';
  end if;
  if (old.status = 'abgerechnet' or old.unterschrieben_am is not null)
     and (new.kunde_id is distinct from old.kunde_id or new.fahrzeug_id is distinct from old.fahrzeug_id) then
    raise exception 'Kunde und Fahrzeug stehen fest, weil der Auftrag unterschrieben oder abgerechnet ist.';
  end if;
  return new;
end $$;
drop trigger if exists auftrag_abrechnung on auftrag;
create trigger auftrag_abrechnung before insert or update on auftrag for each row execute function werkstatt_intern.trg_auftrag_abrechnung();

create or replace function werkstatt_intern.trg_position_abrechnung() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  a uuid[] := case tg_op when 'INSERT' then array[new.auftrag_id] when 'DELETE' then array[old.auftrag_id] else array[old.auftrag_id, new.auftrag_id] end;
begin
  if current_user in ('authenticated', 'anon') and exists (select 1 from auftrag where id = any(a) and status = 'abgerechnet') then
    if tg_op <> 'UPDATE' then raise exception 'Der Auftrag ist abgerechnet. Positionen können nicht mehr geändert werden.'; end if;
    if (new.auftrag_id, new.bezeichnung, new.menge, new.einheit, new.einzelpreis_netto, new.ust_satz, new.rabatt_prozent, new.altteil_netto, new.ust_art)
       is distinct from (old.auftrag_id, old.bezeichnung, old.menge, old.einheit, old.einzelpreis_netto, old.ust_satz, old.rabatt_prozent, old.altteil_netto, old.ust_art) then
      raise exception 'Der Auftrag ist abgerechnet. Positionen können nicht mehr geändert werden.';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists auftragsposition_abrechnung on auftragsposition;
create trigger auftragsposition_abrechnung before insert or update or delete on auftragsposition for each row execute function werkstatt_intern.trg_position_abrechnung();

create or replace function werkstatt_intern.trg_zahlung_plausibel() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare r rechnung; v_summe numeric;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  select * into r from rechnung where id = new.rechnung_id;
  if not found then return new; end if;            -- meldet zahlung_pruefen
  if new.datum > (now() at time zone 'Europe/Berlin')::date then raise exception 'Das Zahlungsdatum liegt in der Zukunft.'; end if;
  if new.datum < r.rechnungsdatum - 366 then raise exception 'Das Zahlungsdatum liegt mehr als ein Jahr vor der Rechnung.'; end if;
  select coalesce(sum(betrag), 0) + new.betrag into v_summe from zahlung where rechnung_id = r.id;
  if r.summe_brutto < 0 then v_summe := -v_summe; end if;                     -- Storno: Auszahlung ist negativ
  if v_summe < -0.01 then raise exception 'Es kann nicht mehr zurückgezahlt werden, als bezahlt wurde.'; end if;
  if v_summe > 2 * abs(r.summe_brutto) + 100 then raise exception 'Der Betrag ist viel höher als die Rechnung. Bitte Komma und Betrag prüfen.'; end if;
  return new;
end $$;
drop trigger if exists zahlung_plausibel on zahlung;
create trigger zahlung_plausibel before insert on zahlung for each row execute function werkstatt_intern.trg_zahlung_plausibel();
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then perform werkstatt_intern.nur_mitarbeiter_absichern(); end if;
end $$;
