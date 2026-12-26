-- =====================================================================
--  108: Werkstatt frei einrichten: Bühnen, Arbeitsplätze, Mitarbeiter
--    1. Arbeitsplätze bekommen eine frei wählbare Bezeichnung („Achsvermessung“) und einen Hinweis („bis 3,5 t“).
--       Die bisherige Art bleibt: Nach ihr rechnet die Online-Buchung freie Plätze.
--    2. Mitarbeiter mit Aufgabe und festem Platz, auch ohne eigene Anmeldung. Das ist nur eine Namensliste:
--       Rechte und Zugänge hängen weiter allein am Konto.
--    Ändern darf, wer das Recht „Einstellungen“ hat. Bestehende Plätze und Aufträge bleiben, wie sie sind. Benötigt 104. Mehrfach ausführbar.
-- =====================================================================
alter table hebebuehne add column if not exists typ text;
alter table hebebuehne add column if not exists hinweis text;
do $$
declare alt text;
begin
  select pg_get_expr(conbin, conrelid) into alt from pg_constraint where conrelid = 'public.hebebuehne'::regclass and conname = 'eingaben_gueltig';
  if alt is not null and alt like '%hinweis%' then return; end if;
  if alt is not null then alter table hebebuehne drop constraint eingaben_gueltig; end if;
  execute format('alter table hebebuehne add constraint eingaben_gueltig check (%s length(typ) <= 40 and length(hinweis) <= 200) not valid', case when alt is null then '' else '(' || alt || ') and' end);
  begin
    alter table hebebuehne validate constraint eingaben_gueltig;
  exception when check_violation then raise warning 'In „hebebuehne“ stehen schon ungültige Werte. Neue werden abgewiesen, die alten bleiben stehen.';
  end;
end $$;

create table if not exists werkstatt_mitarbeiter (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  funktion     text,
  email        text,                                                       -- Anmelde-E-Mail, falls die Person ein Konto hat
  platz_id     uuid references hebebuehne(id) on delete set null,
  sort         int not null default 0,
  aktiv        boolean not null default true,
  erstellt_am  timestamptz not null default now(),
  constraint werte_gueltig check (isfinite(erstellt_am)),                  -- Regeln aus 078 und 079
  constraint eingaben_gueltig check (length(btrim(name)) between 2 and 60 and name !~ '[@<>[:cntrl:]]' and length(funktion) <= 60 and length(email) <= 320 and email = lower(email)
    and erstellt_am >= '1800-01-01' and erstellt_am < '2200-01-01')
);
create unique index if not exists werkstatt_mitarbeiter_name_uidx on werkstatt_mitarbeiter (lower(btrim(name))) where aktiv;
create unique index if not exists werkstatt_mitarbeiter_email_uidx on werkstatt_mitarbeiter (email) where aktiv;
create index if not exists werkstatt_mitarbeiter_platz_idx on werkstatt_mitarbeiter (platz_id);

drop trigger if exists werkstatt_mitarbeiter_audit on werkstatt_mitarbeiter;
create trigger werkstatt_mitarbeiter_audit after insert or update or delete on werkstatt_mitarbeiter for each row execute function trg_audit();
drop trigger if exists aa_recht on werkstatt_mitarbeiter;
create trigger aa_recht before insert or update or delete on werkstatt_mitarbeiter for each statement execute function trg_recht('einstellungen');

-- Wie 104, dazu die Mitarbeiterliste: für Vorschläge am Auftrag und die Namen am Arbeitsplatz
create or replace function public.team_liste() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_freigeschaltet();
  return jsonb_build_object('ich', app_benutzer(),
    'team', (select coalesce(jsonb_agg(email order by email), '[]') from mitarbeiter_zugang where email is not null),
    'namen', (select coalesce(jsonb_object_agg(email, name), '{}') from mitarbeiter_name),
    'leute', (select coalesce(jsonb_agg(jsonb_build_object('name', btrim(name), 'funktion', funktion, 'email', email, 'platz', platz_id) order by sort, name), '[]') from werkstatt_mitarbeiter where aktiv));
end $$;

revoke all on function public.team_liste() from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  alter table werkstatt_mitarbeiter enable row level security;
  revoke all on werkstatt_mitarbeiter from anon, authenticated;
  drop policy if exists werkstatt_mitarbeiter_angemeldet on werkstatt_mitarbeiter;
  create policy werkstatt_mitarbeiter_angemeldet on werkstatt_mitarbeiter for all to authenticated using (true) with check (true);   -- dazu gilt „nur_mitarbeiter“
  grant select, insert, update, delete on werkstatt_mitarbeiter to authenticated;
  grant all on werkstatt_mitarbeiter to service_role;
  revoke all on function public.team_liste() from anon, service_role;
  grant execute on function public.team_liste() to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
