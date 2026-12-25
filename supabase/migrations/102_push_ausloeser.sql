-- =====================================================================
--  102: Neue Meldungen gehen von selbst als Push raus
--    Statt des Webhooks aus dem Dashboard: Der legt den Hauptschlüssel des Projekts in die Trigger-Definition. Hier weist
--    sich die Datenbank mit einem eigenen Zufallsschlüssel aus (Vault „dienst_key“), der nur Push und Postfach öffnet.
--    Aktiv erst, wenn im Vault auch die Adresse steht: select vault.create_secret('https://<projekt>.supabase.co/functions/v1', 'dienst_url');
--    Klappt das Verschicken nicht, wird die Meldung trotzdem gespeichert. Benötigt 093. Mehrfach ausführbar.
-- =====================================================================
create or replace function werkstatt_intern.dienst_geheimnis(p_name text) returns text
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare s text;
begin
  if to_regclass('vault.decrypted_secrets') is null then return null; end if;   -- Browser-Demo
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into s using p_name;
  return s;
end $$;

create or replace function public.dienst_key_ok(p_key text) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(length(p_key) >= 32 and sha256(convert_to(p_key, 'UTF8')) = sha256(convert_to(werkstatt_intern.dienst_geheimnis('dienst_key'), 'UTF8')), false)
$$;

create or replace function werkstatt_intern.trg_meldung_push() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare adresse text := werkstatt_intern.dienst_geheimnis('dienst_url'); k text := werkstatt_intern.dienst_geheimnis('dienst_key');
begin
  if adresse is null or k is null then return null; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 10000)'
    using adresse || '/push-senden', jsonb_build_object('type', 'INSERT', 'record', jsonb_build_object('art', new.art, 'titel', new.titel, 'text', new.text, 'link', new.link)),
          jsonb_build_object('content-type', 'application/json', 'x-dienst-key', k);
  return null;
exception when others then
  raise warning 'Push nicht verschickt: %', sqlerrm;
  return null;
end $$;
drop trigger if exists meldung_push on meldung;
create trigger meldung_push after insert on meldung for each row execute function werkstatt_intern.trg_meldung_push();

revoke all on function werkstatt_intern.dienst_geheimnis(text), werkstatt_intern.trg_meldung_push(), public.dienst_key_ok(text) from public;
do $$ begin
  if to_regprocedure('vault.create_secret(text, text, text, uuid)') is not null and werkstatt_intern.dienst_geheimnis('dienst_key') is null then
    execute 'select vault.create_secret($1, ''dienst_key'')' using replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on function werkstatt_intern.dienst_geheimnis(text), werkstatt_intern.trg_meldung_push(), public.dienst_key_ok(text) from anon, authenticated;
  grant execute on function public.dienst_key_ok(text) to service_role;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
