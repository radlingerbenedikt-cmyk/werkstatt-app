-- 102: Push-Auslöser mit nachgebautem Vault und Netz; keine bleibenden Testdaten
begin;
-- Ohne Vault: Meldung wird gespeichert, nichts passiert
insert into meldung (art, titel) values ('test102', 'ohne Vault');
do $$ begin
  if to_regclass('vault.decrypted_secrets') is not null then raise exception 'TEST: nur für die Testdatenbank'; end if;
  if public.dienst_key_ok(repeat('a', 64)) or public.dienst_key_ok(null) then raise exception 'TEST: Schlüssel ohne Vault gültig'; end if;
end $$;
create schema vault; create schema net;
create table vault.decrypted_secrets (name text, decrypted_secret text);
create table net.gesendet (url text, body jsonb, headers jsonb);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ insert into net.gesendet values (url, body, headers); select 1::bigint $$;
insert into vault.decrypted_secrets values ('dienst_key', repeat('k', 64));
insert into meldung (art, titel) values ('test102', 'ohne Adresse');
do $$ begin if exists (select 1 from net.gesendet) then raise exception 'TEST: ohne Adresse gesendet'; end if; end $$;
insert into vault.decrypted_secrets values ('dienst_url', 'https://x.supabase.co/functions/v1');
insert into meldung (art, titel, text, link) values ('test102', 'Neu', 'Text', '#/halle');
do $$ declare g net.gesendet; begin
  select * into strict g from net.gesendet;
  if g.url <> 'https://x.supabase.co/functions/v1/push-senden' or g.headers ->> 'x-dienst-key' <> repeat('k', 64) or g.body #>> '{record,titel}' <> 'Neu' then raise exception 'TEST: falscher Aufruf %', g; end if;
  if not public.dienst_key_ok(repeat('k', 64)) or public.dienst_key_ok(repeat('k', 63)) or public.dienst_key_ok('') then raise exception 'TEST: Schlüsselprüfung'; end if;
end $$;
-- Netz gestört: Meldung bleibt
drop function net.http_post;
insert into meldung (art, titel) values ('test102', 'gestört');
do $$ begin if (select count(*) from meldung where art = 'test102') <> 4 then raise exception 'TEST: Meldung verloren'; end if; end $$;
set local role authenticated;
do $$ begin
  begin perform public.dienst_key_ok('x'); raise exception 'TEST: Mitarbeiter prüft Schlüssel'; exception when insufficient_privilege then null; end;
  begin perform werkstatt_intern.dienst_geheimnis('dienst_key'); raise exception 'TEST: Mitarbeiter liest Schlüssel'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
