-- =====================================================================
--  093: Push-Nachrichten nur an freigeschaltete Konten
--  Bisher blieb das Handy eines gesperrten Mitarbeiters als Empfänger eingetragen und bekam
--  weiter Meldungen mit Kundennamen, Kennzeichen und Beträgen.
--   1. Jedes Gerät gehört fest zu dem Konto, das es zuletzt angemeldet hat (nicht frei wählbar).
--   2. Konto gesperrt oder „auf allen Geräten abgemeldet“: Seine Geräte bekommen nichts mehr.
--   3. push-senden fragt die Empfänger über push_empfaenger() ab: kein gelöschtes Konto, nichts während der Notsperre.
--  Geräte ohne erkennbares Konto werden abgemeldet und müssen einmal neu aktiviert werden.
--  Benötigt 082. Mehrfach ausführbar.
-- =====================================================================
alter table push_abo add column if not exists konto uuid;

update push_abo p set konto = z.user_id from mitarbeiter_zugang z where p.konto is null and lower(z.email) = lower(p.benutzer);
update push_abo p set aktiv = false where p.aktiv and not exists (select 1 from mitarbeiter_zugang z where z.user_id = p.konto)
  and exists (select 1 from pg_roles where rolname = 'authenticated');   -- nicht in der Browser-Demo

create or replace function werkstatt_intern.trg_push_konto() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' or new.aktiv then
    new.konto := (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid;
    new.benutzer := app_benutzer();
  else
    new.konto := old.konto; new.benutzer := old.benutzer;
  end if;
  return new;
end $$;
drop trigger if exists ad_push_konto on push_abo;
create trigger ad_push_konto before insert or update on push_abo for each row execute function werkstatt_intern.trg_push_konto();

create or replace function werkstatt_intern.trg_push_abmelden() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' or new.sitzung_ab is distinct from old.sitzung_ab then
    update push_abo set aktiv = false where konto = old.user_id and aktiv;
  end if;
  return null;
end $$;
drop trigger if exists push_abmelden on mitarbeiter_zugang;
create trigger push_abmelden after delete or update on mitarbeiter_zugang for each row execute function werkstatt_intern.trg_push_abmelden();

create or replace function public.push_empfaenger() returns table (id uuid, endpoint text, p256dh text, auth text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if werkstatt_intern.notsperre_aktiv() or to_regclass('auth.users') is null then return; end if;
  return query execute 'select p.id, p.endpoint, p.p256dh, p.auth from public.push_abo p
    join public.mitarbeiter_zugang z on z.user_id = p.konto join auth.users u on u.id = p.konto where p.aktiv';
end $$;

revoke all on all functions in schema werkstatt_intern from public;
revoke all on function public.push_empfaenger() from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on function public.push_empfaenger() from anon, authenticated;
  grant execute on function public.push_empfaenger() to service_role;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
