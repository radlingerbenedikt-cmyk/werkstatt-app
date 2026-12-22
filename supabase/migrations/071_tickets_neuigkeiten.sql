-- =====================================================================
--  071: Tickets, Neuigkeiten, eigene Übersicht
--   1. Tickets: Anliegen, Reklamationen und Aufgaben mit Status, Zuständigem, Frist und Verlauf
--   2. Neuigkeiten: Zähler im Menü und gelesen/ungelesen je Konto
--   3. Selbst zusammengestellte Übersicht je Konto (gleich auf PC und Handy)
--  Benötigt 070. Mehrfach ausführbar.
-- =====================================================================

-- ---------- 1. Tickets ----------
create table if not exists ticket (
  id            uuid primary key default gen_random_uuid(),
  nr            int generated always as identity unique,
  titel         text not null check (length(btrim(titel)) between 1 and 200),
  beschreibung  text check (length(beschreibung) <= 10000),
  art           text not null default 'aufgabe' check (art in ('anfrage', 'reklamation', 'aufgabe', 'betrieb', 'app')),
  prioritaet    text not null default 'normal' check (prioritaet in ('niedrig', 'normal', 'hoch', 'dringend')),
  status        text not null default 'neu' check (status in ('neu', 'in_arbeit', 'wartet', 'erledigt')),
  zustaendig    text check (length(zustaendig) <= 200),
  faellig       date,
  kunde_id      uuid references kunde(id),
  auftrag_id    uuid references auftrag(id),
  erledigt_am   timestamptz,
  erstellt_am   timestamptz not null default now(),
  erstellt_von  text not null default app_benutzer()
);
create index if not exists ticket_status_idx on ticket (status, faellig);
create index if not exists ticket_kunde_idx on ticket (kunde_id);
create index if not exists ticket_auftrag_idx on ticket (auftrag_id);

create table if not exists ticket_eintrag (
  id            bigint generated always as identity primary key,
  ticket_id     uuid not null references ticket(id) on delete cascade,
  art           text not null default 'kommentar' check (art in ('kommentar', 'aenderung')),
  text          text not null check (length(btrim(text)) between 1 and 5000),
  erstellt_am   timestamptz not null default now(),
  erstellt_von  text not null default app_benutzer()
);
create index if not exists ticket_eintrag_idx on ticket_eintrag (ticket_id, id);

-- Wer hat eine Meldung ausgelöst? Eigene zählen nicht als neu.
alter table meldung add column if not exists von text default app_benutzer();

create or replace function trg_ticket_regeln() returns trigger
language plpgsql set search_path = public as $$
begin
  new.titel := btrim(new.titel);
  new.zustaendig := nullif(btrim(new.zustaendig), '');
  if new.kunde_id is null and new.auftrag_id is not null then select kunde_id into new.kunde_id from auftrag where id = new.auftrag_id; end if;
  if tg_op = 'UPDATE' then new.erstellt_am := old.erstellt_am; new.erstellt_von := old.erstellt_von; end if;
  if new.status = 'erledigt' then
    new.erledigt_am := case when tg_op = 'UPDATE' and old.status = 'erledigt' then old.erledigt_am else now() end;
  else new.erledigt_am := null; end if;
  return new;
end $$;
drop trigger if exists ticket_regeln on ticket;
create trigger ticket_regeln before insert or update on ticket for each row execute function trg_ticket_regeln();

-- Verlauf und Meldungen schreibt die Datenbank, nicht die App
create or replace function werkstatt_intern.trg_ticket_verlauf() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare s constant jsonb := '{"neu":"Neu","in_arbeit":"In Arbeit","wartet":"Wartet","erledigt":"Erledigt"}'; l text := '#/tickets?id=' || new.id;
begin
  if tg_op = 'INSERT' then
    insert into meldung (art, titel, text, link) values ('ticket', 'Neues Ticket T-' || new.nr, left(new.titel, 140), l);
    return null;
  end if;
  if new.titel is distinct from old.titel and new.titel = 'gelöscht' then return null; end if;   -- Kundendaten entfernt
  if new.status <> old.status then
    insert into ticket_eintrag (ticket_id, art, text) values (new.id, 'aenderung', (s ->> old.status) || ' → ' || (s ->> new.status));
    if new.status = 'erledigt' then insert into meldung (art, titel, text, link) values ('ticket', 'Ticket T-' || new.nr || ' erledigt', left(new.titel, 140), l); end if;
  end if;
  if new.zustaendig is distinct from old.zustaendig then
    insert into ticket_eintrag (ticket_id, art, text) values (new.id, 'aenderung', case when new.zustaendig is null then 'Niemand zuständig' else 'Zuständig: ' || new.zustaendig end);
    if new.zustaendig is not null then insert into meldung (art, titel, text, link) values ('ticket', 'Ticket T-' || new.nr || ' für ' || split_part(new.zustaendig, '@', 1), left(new.titel, 140), l); end if;
  end if;
  if new.prioritaet <> old.prioritaet then insert into ticket_eintrag (ticket_id, art, text) values (new.id, 'aenderung', 'Priorität: ' || new.prioritaet); end if;
  if new.faellig is distinct from old.faellig then insert into ticket_eintrag (ticket_id, art, text) values (new.id, 'aenderung', coalesce('Frist: ' || to_char(new.faellig, 'DD.MM.YYYY'), 'Frist entfernt')); end if;
  return null;
end $$;
drop trigger if exists ticket_verlauf on ticket;
create trigger ticket_verlauf after insert or update on ticket for each row execute function werkstatt_intern.trg_ticket_verlauf();

create or replace function werkstatt_intern.trg_ticket_kommentar() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.art = 'kommentar' then
    insert into meldung (art, titel, text, link) select 'ticket', 'Kommentar zu T-' || t.nr, left(t.titel, 140), '#/tickets?id=' || t.id from ticket t where t.id = new.ticket_id;
  end if;
  return null;
end $$;
drop trigger if exists ticket_kommentar on ticket_eintrag;
create trigger ticket_kommentar after insert on ticket_eintrag for each row execute function werkstatt_intern.trg_ticket_kommentar();

-- Datenschutz (067): Ticketinhalte beim Löschen eines Kunden entfernen, bei der Auskunft mitgeben
create or replace function werkstatt_intern.trg_ticket_anonym() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.anonymisiert_am is null and new.anonymisiert_am is not null then
    delete from ticket_eintrag where art = 'kommentar' and ticket_id in (select id from ticket where kunde_id = new.id);
    delete from meldung where link in (select '#/tickets?id=' || id from ticket where kunde_id = new.id);
    update ticket set titel = 'gelöscht', beschreibung = null where kunde_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists kunde_ticket_anonym on kunde;
create trigger kunde_ticket_anonym after update of anonymisiert_am on kunde for each row execute function werkstatt_intern.trg_ticket_anonym();

do $$
declare f record; neu text; anker constant text := '''bonus'', (select';
begin
  select oid, prosrc into f from pg_proc where oid = 'public.kunde_auskunft(uuid)'::regprocedure;
  if f.prosrc like '%''tickets''%' then return; end if;
  if position(anker in f.prosrc) = 0 then raise exception '071: kunde_auskunft konnte nicht ergänzt werden (067 fehlt?)'; end if;
  neu := replace(f.prosrc, anker, $x$'tickets', (select coalesce(jsonb_agg(jsonb_build_object('nummer', 'T-' || t.nr, 'titel', t.titel, 'beschreibung', t.beschreibung, 'status', t.status, 'erstellt_am', t.erstellt_am,
        'kommentare', (select string_agg(e.text, ' | ' order by e.id) from ticket_eintrag e where e.ticket_id = t.id and e.art = 'kommentar')) order by t.nr), '[]') from ticket t where t.kunde_id = p_kunde),
    $x$ || anker);
  execute replace(pg_get_functiondef(f.oid), f.prosrc, neu);
end $$;

-- Namen für „zuständig“
create or replace function public.team_liste() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_freigeschaltet();
  return jsonb_build_object('ich', app_benutzer(), 'team', (select coalesce(jsonb_agg(email order by email), '[]') from mitarbeiter_zugang where email is not null));
end $$;

-- ---------- 2. Neuigkeiten ----------
create table if not exists meldung_stand (
  benutzer     text primary key,
  gelesen_bis  bigint not null default 0
);

-- Zahlen fürs Menü. Offene Arbeit zählt, bis sie erledigt ist; Neuigkeiten, bis sie angesehen sind.
create or replace function public.neues_zaehler() returns jsonb
language plpgsql stable set search_path = public as $$
declare ich text := app_benutzer(); bis bigint;
begin
  select gelesen_bis into bis from meldung_stand where benutzer = ich;
  if bis is null then select coalesce(max(id), 0) into bis from meldung where erstellt_am < now() - interval '2 days'; end if;
  return jsonb_build_object(
    'posteingang', (select count(*) from posteingang where status = 'neu'),
    'chat', (select count(*) from nachricht where von = 'kunde' and gelesen_am is null),
    'plan', (select count(*) from termin_anfrage where status = 'neu'),
    'tickets', (select count(*) from ticket where (status = 'neu' and zustaendig is null) or (status <> 'erledigt' and zustaendig = ich)),
    'datenschutz', (select count(*) from widerruf where status = 'offen') + (select count(*) from datenschutz_vorgang where status = 'offen'),
    'gelesen_bis', bis,
    'neues', (select count(*) from (select 1 from meldung where id > bis and not (coalesce(von, '') = ich and ich like '%@%') limit 100) x));
end $$;

create or replace function public.neues_gelesen(p_bis bigint) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_freigeschaltet();
  insert into meldung_stand (benutzer, gelesen_bis) values (app_benutzer(), least(p_bis, (select coalesce(max(id), 0) from meldung)))
    on conflict (benutzer) do update set gelesen_bis = greatest(meldung_stand.gelesen_bis, excluded.gelesen_bis);
end $$;

-- ---------- 3. Eigene Übersicht ----------
create table if not exists uebersicht (
  benutzer     text primary key,
  daten        jsonb not null check (jsonb_typeof(daten) = 'object' and octet_length(daten::text) <= 60000),
  geaendert_am timestamptz not null default now()
);
-- Enthält persönliche Notizen: jedes Konto liest nur die eigene, nie die Tabelle selbst
create or replace function public.uebersicht_lesen() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_freigeschaltet();
  return (select daten from uebersicht where benutzer = app_benutzer());
end $$;
create or replace function public.uebersicht_speichern(p_daten jsonb) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_freigeschaltet();
  insert into uebersicht (benutzer, daten) values (app_benutzer(), p_daten)
    on conflict (benutzer) do update set daten = excluded.daten, geaendert_am = now();
end $$;

-- Datensicherung (069): die Übersichten gehören dazu
create or replace function public.sicherung_geschuetzt(p_tabelle text) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare j jsonb;
begin
  perform werkstatt_intern.nur_chef();
  if p_tabelle is null or p_tabelle not in ('kundenbonus', 'kundenbonus_buchung', 'mitarbeiter_zugang', 'sicherheit', 'uebersicht') then raise exception 'Tabelle nicht vorgesehen'; end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t', p_tabelle) into j;
  return j;
end $$;

-- ---------- Rechte ----------
revoke all on function trg_ticket_regeln(), public.team_liste(), public.neues_zaehler(), public.neues_gelesen(bigint), public.uebersicht_lesen(), public.uebersicht_speichern(jsonb) from public;
revoke all on all functions in schema werkstatt_intern from public;
drop trigger if exists aa_urheber on ticket;
create trigger aa_urheber before insert or update on ticket for each row execute function trg_urheber('erstellt_von', 'erstellt_am');
drop trigger if exists aa_urheber on ticket_eintrag;
create trigger aa_urheber before insert or update on ticket_eintrag for each row execute function trg_urheber('erstellt_von', 'erstellt_am');
drop trigger if exists aa_urheber on meldung;
create trigger aa_urheber before insert or update on meldung for each row execute function trg_urheber('von');
do $$
declare t text;
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  foreach t in array array['ticket', 'ticket_eintrag', 'meldung_stand', 'uebersicht'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('drop policy if exists %I on %I', t || '_angemeldet', t);
    execute format('create policy %I on %I for all to authenticated using (true) with check (true)', t || '_angemeldet', t);
    execute format('grant select on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
  revoke select on uebersicht from authenticated;          -- nur über uebersicht_lesen()
  grant insert, update on ticket to authenticated;          -- löschen gibt es nicht: erledigen
  grant insert on ticket_eintrag to authenticated;
  drop policy if exists ticket_eintrag_nur_kommentar on ticket_eintrag;
  create policy ticket_eintrag_nur_kommentar on ticket_eintrag as restrictive for insert to authenticated with check (art = 'kommentar');
  revoke all on function trg_ticket_regeln(), public.team_liste(), public.neues_zaehler(), public.neues_gelesen(bigint), public.uebersicht_lesen(), public.uebersicht_speichern(jsonb) from anon;
  grant execute on function trg_ticket_regeln() to authenticated, service_role;
  grant execute on function public.team_liste(), public.neues_zaehler(), public.neues_gelesen(bigint), public.uebersicht_lesen(), public.uebersicht_speichern(jsonb) to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
