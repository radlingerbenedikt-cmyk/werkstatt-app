-- =====================================================================
--  082: Nachweise tragen die echte Zeit und den echten Namen
--   1. Wareneingang und Inventur gelten nur als gebucht, wenn der Bestand wirklich gebucht wurde. Zeit und Name setzt die Datenbank.
--   2. Bankumsätze gelten nur als zugeordnet, wenn die passende Zahlung oder der Lieferantenbeleg dazugehört.
--   3. Unterschriften, Widerrufe, Ausgabe und Rückgabe liegen nie in der Zukunft; Versand, Chat und Mahnung tragen den Speicherzeitpunkt.
--   4. Angaben des Kunden in Terminanfragen, Kundennummer und Anonymisierungsvermerk sind fest. Freigabe-Links laufen spätestens nach 60 Tagen ab.
--   5. Push: Ein Gerät lässt sich nicht auf eine andere Adresse umbiegen; wer es wieder einschaltet, steht als Benutzer darin.
--  Benötigt 081. Mehrfach ausführbar.
-- =====================================================================
-- Wie in 080/081 ohne „security definer“: Datenbankfunktionen mit eigener Prüfung sind ausgenommen.
create or replace function werkstatt_intern.trg_nachweis() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  case tg_table_name
    when 'wareneingang' then
      if tg_op = 'INSERT' then
        if new.status <> 'entwurf' then raise exception 'Ein Wareneingang beginnt als Entwurf und wird dann gebucht.'; end if;
      elsif new.status <> 'entwurf' and old.status = 'entwurf' then
        if exists (select 1 from (
             select p.artikel_id, sum(p.menge) menge from wareneingang_position p join artikel a on a.id = p.artikel_id and a.bestandsgefuehrt
              where p.wareneingang_id = new.id group by 1) s
             full join (select artikel_id, sum(menge) menge from lagerbewegung where wareneingang_id = new.id and art = 'wareneingang' group by 1) l using (artikel_id)
             where s.menge is distinct from l.menge) then
          raise exception 'Der Wareneingang wurde nicht über „Buchen“ gebucht, der Bestand passt nicht dazu.';
        end if;
        new.gebucht_am := now(); new.gebucht_von := app_benutzer();
      elsif new.gebucht_am is distinct from old.gebucht_am or new.gebucht_von is distinct from old.gebucht_von then
        raise exception 'Zeit und Name der Buchung setzt die Datenbank.';
      end if;
    when 'inventur' then
      if tg_op = 'INSERT' then
        if new.status = 'gebucht' then raise exception 'Eine Inventur wird erst gezählt und dann gebucht.'; end if;
      elsif new.status = 'gebucht' and old.status <> 'gebucht' then
        if exists (select 1 from inventur_position p where p.inventur_id = new.id and p.ist <> p.soll
                     and not exists (select 1 from lagerbewegung l where l.artikel_id = p.artikel_id and l.art = 'inventur' and l.menge = p.ist - p.soll and l.erstellt_am = now())) then
          raise exception 'Die Inventur wurde nicht über „Buchen“ gebucht, der Bestand passt nicht dazu.';
        end if;
        new.gebucht_am := now(); new.gebucht_von := app_benutzer();
      end if;
    when 'lagerbewegung' then
      if new.art in ('verkauf', 'storno') or new.rechnung_id is not null then raise exception 'Verkäufe bucht nur die Rechnung.'; end if;
      if (new.art = 'wareneingang' or new.wareneingang_id is not null)
         and not exists (select 1 from wareneingang where id = new.wareneingang_id and status = 'entwurf') then
        raise exception 'Zugänge bucht nur der Wareneingang.';
      end if;
    when 'bankumsatz' then
      if new.status = 'zugeordnet' and not (
           (new.betrag > 0 and exists (select 1 from zahlung z where z.id = new.zahlung_id and z.rechnung_id = new.rechnung_id and z.betrag = new.betrag))
        or (new.betrag < 0 and exists (select 1 from wareneingang w where w.id = new.wareneingang_id))) then
        raise exception 'Zugeordnet ist ein Bankumsatz nur mit passender Zahlung oder Lieferantenrechnung.';
      end if;
    when 'dokument' then
      if tg_op = 'INSERT' then new.erstellt_am := now(); else new.erstellt_am := old.erstellt_am; end if;
      if new.unterschrieben_am > now() then new.unterschrieben_am := now(); end if; if new.widerrufen_am > now() then new.widerrufen_am := now(); end if;
    when 'einwilligung' then
      if new.erteilt_am > now() then new.erteilt_am := now(); end if; if new.widerrufen_am > now() then new.widerrufen_am := now(); end if;
    when 'leihvertrag' then
      if new.ausgabe_am > now() then new.ausgabe_am := now(); end if; if new.rueckgabe_am > now() then new.rueckgabe_am := now(); end if;
    when 'rechnung_versand' then new.gesendet_am := now();
    when 'nachricht' then
      if tg_op = 'INSERT' then new.erstellt_am := now(); end if;
    when 'mahnung' then new.datum := (now() at time zone 'Europe/Berlin')::date;
    when 'freigabe' then
      if tg_op = 'INSERT' or new.gueltig_bis is distinct from old.gueltig_bis then new.gueltig_bis := least(new.gueltig_bis, now() + interval '60 days'); end if;
    when 'termin_anfrage' then
      if (to_jsonb(new) - array['status', 'auftrag_id', 'bearbeitet_am', 'bearbeitet_von']) is distinct from (to_jsonb(old) - array['status', 'auftrag_id', 'bearbeitet_am', 'bearbeitet_von']) then
        raise exception 'Die Angaben des Kunden in einer Terminanfrage können nicht geändert werden.';
      end if;
      if new.status is distinct from old.status then new.bearbeitet_am := now(); new.bearbeitet_von := app_benutzer();
      else new.bearbeitet_am := old.bearbeitet_am; new.bearbeitet_von := old.bearbeitet_von; end if;
    when 'kunde' then
      if new.anonymisiert_am is distinct from old.anonymisiert_am then raise exception 'Anonymisiert wird ein Kunde nur über den Datenschutz-Bereich.'; end if;
      if new.kundennr is distinct from old.kundennr then raise exception 'Die Kundennummer kann nicht geändert werden.'; end if;
    when 'push_abo' then
      if new.endpoint is distinct from old.endpoint then raise exception 'Die Adresse eines Geräts kann nicht geändert werden.'; end if;
      if new.p256dh is distinct from old.p256dh or new.auth is distinct from old.auth or (new.aktiv and not old.aktiv) then new.benutzer := app_benutzer(); end if;
  end case;
  return new;
end $$;
do $$
declare x record;
begin
  for x in select * from (values ('wareneingang', 'insert or update'), ('inventur', 'insert or update'), ('lagerbewegung', 'insert'), ('bankumsatz', 'insert or update'),
      ('dokument', 'insert or update'), ('einwilligung', 'insert or update'), ('leihvertrag', 'insert or update'), ('rechnung_versand', 'insert'), ('nachricht', 'insert'),
      ('mahnung', 'insert'), ('freigabe', 'insert or update'), ('termin_anfrage', 'update'), ('kunde', 'update'), ('push_abo', 'update')) v(t, e) loop
    execute format('drop trigger if exists ac_nachweis on %I', x.t);
    execute format('create trigger ac_nachweis before %s on %I for each row execute function werkstatt_intern.trg_nachweis()', x.e, x.t);
  end loop;
end $$;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then perform werkstatt_intern.nur_mitarbeiter_absichern(); end if;
end $$;
