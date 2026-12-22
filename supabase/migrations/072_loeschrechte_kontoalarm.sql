-- =====================================================================
--  072: Löschrechte, Kontoalarm, Tickets
--   1. Angemeldete Konten löschen nur noch Entwürfe, Positionen und Ähnliches.
--      Kunden, Fahrzeuge, Aufträge, Artikel … lassen sich über die API nicht mehr löschen.
--   2. Alarm, wenn sich Passwort, E-Mail oder zweiter Faktor eines Kontos ändert
--   3. Ein Ticket zum Auftrag gehört immer zum Kunden des Auftrags (Löschen nach DSGVO)
--  Benötigt 071. Mehrfach ausführbar.
-- =====================================================================

-- ---------- 1. Löschrechte ----------
do $$
declare t record;
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
             -- Was in der App einen Löschknopf hat; festgeschriebene Belege schützen eigene Regeln
             and c.relname not in ('auftrag_foto', 'auftrag_zeit', 'auftragsposition', 'bestellposition', 'betriebsruhe', 'dokument', 'inventur_position',
                                   'paket', 'paket_position', 'rechnung', 'rechnungsposition', 'wareneingang', 'wareneingang_position')
  loop
    execute format('revoke delete on public.%I from authenticated', t.relname);
  end loop;
  revoke update on zahlung, lagerbewegung from authenticated;   -- waren schon per Regel gesperrt, jetzt auch ohne Recht
end $$;

-- ---------- 2. Alarm bei Änderungen am Konto ----------
-- Darf Anmeldung und Passwortwechsel nie verhindern: jeder Fehler wird geschluckt
create or replace function werkstatt_intern.trg_konto_alarm() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare a jsonb; n jsonb; mail text;
begin
  begin
    if tg_op <> 'INSERT' then a := to_jsonb(old); end if;
    if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
    select email into mail from mitarbeiter_zugang where user_id = (coalesce(n, a) ->> case when tg_table_name = 'users' then 'id' else 'user_id' end)::uuid;
    if not found then return null; end if;
    if tg_table_name = 'users' then
      if a ->> 'encrypted_password' is distinct from n ->> 'encrypted_password' then
        perform werkstatt_intern.ereignis('passwort', 'Passwort geändert: ' || coalesce(mail, '?'), true);
      end if;
      if a ->> 'email' is distinct from n ->> 'email' then
        perform werkstatt_intern.ereignis('email', 'E-Mail eines Kontos geändert: ' || coalesce(mail, '?') || ' → ' || coalesce(n ->> 'email', '?'), true);
        update mitarbeiter_zugang set email = n ->> 'email' where user_id = (n ->> 'id')::uuid;
      end if;
    elsif a ->> 'status' = 'verified' and n ->> 'status' is distinct from 'verified' then
      perform werkstatt_intern.ereignis('faktor', 'Zweiter Faktor entfernt: ' || coalesce(mail, '?'), true);
    elsif n ->> 'status' = 'verified' and a ->> 'status' is distinct from 'verified' then
      perform werkstatt_intern.ereignis('faktor', 'Zweiter Faktor eingerichtet: ' || coalesce(mail, '?'), true);
    end if;
  exception when others then null; end;
  return null;
end $$;
revoke all on function werkstatt_intern.trg_konto_alarm() from public;
do $$
declare t text;
begin
  foreach t in array array['users', 'mfa_factors'] loop
    begin
      if to_regclass('auth.' || t) is null then continue; end if;
      execute format('drop trigger if exists werkstatt_konto_alarm on auth.%I', t);
      execute format('create trigger werkstatt_konto_alarm after %s on auth.%I for each row execute function werkstatt_intern.trg_konto_alarm()', case t when 'users' then 'update' else 'insert or update or delete' end, t);
    exception when insufficient_privilege then
      raise warning 'Alarm für auth.% nicht möglich (fehlende Rechte).', t;
    end;
  end loop;
end $$;

-- ---------- 3. Tickets ----------
create or replace function trg_ticket_regeln() returns trigger
language plpgsql set search_path = public as $$
begin
  new.titel := btrim(new.titel);
  new.zustaendig := nullif(btrim(new.zustaendig), '');
  -- Sonst bliebe ein Ticket mit falschem Kunden beim Löschen des richtigen stehen
  if new.auftrag_id is not null then select coalesce(kunde_id, new.kunde_id) into new.kunde_id from auftrag where id = new.auftrag_id; end if;
  if tg_op = 'UPDATE' then new.erstellt_am := old.erstellt_am; new.erstellt_von := old.erstellt_von; end if;
  if new.status = 'erledigt' then
    new.erledigt_am := case when tg_op = 'UPDATE' and old.status = 'erledigt' then old.erledigt_am else now() end;
  else new.erledigt_am := null; end if;
  return new;
end $$;
update ticket t set kunde_id = a.kunde_id from auftrag a where a.id = t.auftrag_id and a.kunde_id is not null and t.kunde_id is distinct from a.kunde_id;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
