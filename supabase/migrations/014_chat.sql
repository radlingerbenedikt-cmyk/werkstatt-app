-- =====================================================================
--  Chat: Kunden-Chat (über Portal/Freigabe-Link), Team-Chat (auch je Auftrag)
--  und Datenzugriff für den KI-Assistenten (nur lesend).
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

create table if not exists nachricht (
  id           uuid primary key default gen_random_uuid(),
  kanal        text not null check (kanal in ('kunde', 'team')),
  kunde_id     uuid references kunde(id),          -- Kunden-Chat
  auftrag_id   uuid references auftrag(id),        -- Bezug (Team-Chat am Auftrag, Frage zur Freigabe …)
  von          text not null check (von in ('werkstatt', 'kunde')),
  autor        text not null default app_benutzer(),
  text         text not null check (length(text) between 1 and 4000),
  bild         text,                               -- optionales Foto (data-URL)
  gelesen_am   timestamptz,                        -- vom Empfänger gelesen
  erstellt_am  timestamptz not null default now(),
  check (kanal = 'team' or kunde_id is not null)
);
create index if not exists nachricht_kunde_idx on nachricht (kunde_id, erstellt_am);
create index if not exists nachricht_team_idx on nachricht (kanal, auftrag_id, erstellt_am);

-- Nachrichten sind Belege der Kommunikation: nicht änder-/löschbar, nur „gelesen“ setzen
create or replace function trg_nachricht_schutz() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'Nachrichten werden nicht gelöscht.'; end if;
  if (to_jsonb(new) - 'gelesen_am') is distinct from (to_jsonb(old) - 'gelesen_am') then
    raise exception 'Gesendete Nachrichten können nicht geändert werden.';
  end if;
  return new;
end $$;
drop trigger if exists nachricht_schutz on nachricht;
create trigger nachricht_schutz before update or delete on nachricht for each row execute function trg_nachricht_schutz();

-- Meldung (→ Push), wenn ein Kunde schreibt oder im Team etwas kommt
create or replace function trg_meldung_nachricht() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; kz text;
begin
  if new.von = 'kunde' then
    select anzeigename into k from kunde where id = new.kunde_id;
    insert into meldung (art, titel, text, link) values ('chat', '💬 ' || coalesce(k, 'Kunde'), left(new.text, 140), '#/chat?kunde=' || new.kunde_id);
  elsif new.kanal = 'team' then
    select fz.kennzeichen into kz from auftrag a left join fahrzeug fz on fz.id = a.fahrzeug_id where a.id = new.auftrag_id;
    insert into meldung (art, titel, text, link)
    values ('team', '👥 ' || split_part(new.autor, '@', 1) || coalesce(' · ' || kz, ''), left(new.text, 140), '#/chat?team=' || coalesce(new.auftrag_id::text, 'allgemein'));
  end if;
  return new;
end $$;
drop trigger if exists nachricht_meldung on nachricht;
create trigger nachricht_meldung after insert on nachricht for each row execute function trg_meldung_nachricht();

-- ---------------------------------------------------------------------
-- Kunde schreibt über sein Portal bzw. den Freigabe-Link (ohne Anmeldung)
-- ---------------------------------------------------------------------
create or replace function portal_nachrichten(p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare k kunde;
begin
  select * into k from kunde where portal_token = p_token and aktiv;
  if not found then return null; end if;
  update nachricht set gelesen_am = now() where kunde_id = k.id and von = 'werkstatt' and gelesen_am is null;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'von', von, 'text', text, 'bild', bild, 'erstellt_am', erstellt_am,
                     'autor', case when von = 'werkstatt' then (select name from firma limit 1) else k.anzeigename end) order by erstellt_am)
                     from nachricht where kunde_id = k.id and kanal = 'kunde'), '[]');
end $$;

create or replace function portal_schreiben(p_token uuid, p_text text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare k kunde;
begin
  select * into k from kunde where portal_token = p_token and aktiv;
  if not found then raise exception 'Link ungültig'; end if;
  if coalesce(trim(p_text), '') = '' then raise exception 'Bitte eine Nachricht eingeben.'; end if;
  if (select count(*) from nachricht where kunde_id = k.id and von = 'kunde' and erstellt_am > now() - interval '1 hour') >= 20 then
    raise exception 'Zu viele Nachrichten – bitte rufen Sie uns an.';
  end if;
  insert into nachricht (kanal, kunde_id, von, autor, text) values ('kunde', k.id, 'kunde', k.anzeigename, left(trim(p_text), 2000));
  return true;
end $$;

-- Frage direkt aus der Freigabe-Seite
create or replace function freigabe_frage(p_token uuid, p_name text, p_text text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare fr freigabe; a auftrag;
begin
  select * into fr from freigabe where token = p_token;
  if not found then raise exception 'Link ungültig'; end if;
  if coalesce(trim(p_text), '') = '' then raise exception 'Bitte eine Frage eingeben.'; end if;
  select * into a from auftrag where id = fr.auftrag_id;
  if (select count(*) from nachricht where kunde_id = a.kunde_id and von = 'kunde' and erstellt_am > now() - interval '1 hour') >= 20 then
    raise exception 'Zu viele Nachrichten – bitte rufen Sie uns an.';
  end if;
  insert into nachricht (kanal, kunde_id, auftrag_id, von, autor, text)
  values ('kunde', a.kunde_id, a.id, 'kunde', coalesce(nullif(trim(p_name), ''), 'Kunde'), 'Frage zur Freigabe „' || fr.text || '“: ' || left(trim(p_text), 2000));
  return true;
end $$;

-- ---------------------------------------------------------------------
-- KI-Assistent: nur lesender Datenzugriff (RLS gilt, Transaktion read-only)
-- ---------------------------------------------------------------------
create or replace function assistent_sql(p_sql text) returns jsonb
language plpgsql volatile as $$
declare
  v_sql text := regexp_replace(trim(p_sql), ';\s*$', '');
  v jsonb;
begin
  if v_sql !~* '^\s*(select|with)\s' or position(';' in v_sql) > 0 then
    raise exception 'Nur einzelne SELECT-Abfragen sind erlaubt.';
  end if;
  set local transaction_read_only = on;     -- ab hier kann nichts mehr verändert werden
  set local statement_timeout = '8s';
  execute format('select coalesce(jsonb_agg(x), ''[]''::jsonb) from (select * from (%s) q limit 200) x', v_sql) into v;
  return v;
end $$;

-- Kurzbeschreibung der Datenbank für den Assistenten
create or replace function assistent_schema() returns text
language sql stable as $$
  select string_agg(t.table_name || case when t.table_type = 'VIEW' then ' (Sicht)' else '' end || ': ' || c.spalten, E'\n' order by t.table_name)
    from information_schema.tables t
    join lateral (select string_agg(column_name || ' ' || case when data_type = 'USER-DEFINED' then udt_name else data_type end, ', ' order by ordinal_position) as spalten
                    from information_schema.columns where table_schema = 'public' and table_name = t.table_name
                     and column_name not in ('inhalt_base64', 'bild', 'unterschrift', 'beleg_xml', 'hash', 'hash_vorher', 'portal_token', 'token', 'p256dh', 'auth', 'endpoint')) c on true
   where t.table_schema = 'public' and t.table_name not in ('audit_log', 'push_abo', 'posteingang')
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    alter table nachricht enable row level security;
    if not exists (select 1 from pg_policies where tablename = 'nachricht' and policyname = 'nachricht_angemeldet') then
      create policy nachricht_angemeldet on nachricht for all to authenticated using (true) with check (true);
    end if;
    revoke all on nachricht from anon;
    revoke delete, truncate on nachricht from authenticated;
    revoke all on function assistent_sql(text), assistent_schema() from public, anon;
    grant execute on function assistent_sql(text), assistent_schema() to authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function portal_nachrichten(uuid), portal_schreiben(uuid, text), freigabe_frage(uuid, text, text) from public;
    grant execute on function portal_nachrichten(uuid), portal_schreiben(uuid, text), freigabe_frage(uuid, text, text) to anon, authenticated;
  end if;
end $$;

-- Versandprotokoll: Mails aus Chat und Assistent
alter table rechnung_versand drop constraint if exists rechnung_versand_art_check;
alter table rechnung_versand add constraint rechnung_versand_art_check
  check (art in ('rechnung', 'storno', 'erinnerung', 'mahnung', 'test', 'annahme', 'freigabe', 'abholbereit', 'reifenangebot', 'portal', 'chat', 'assistent'));
