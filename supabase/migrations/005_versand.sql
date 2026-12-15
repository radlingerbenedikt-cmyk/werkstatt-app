-- =====================================================================
--  E-Mail-Versand von Rechnungen
--  * Protokoll jedes Versands (auch Fehlversuche) – nur anfügen
--  * E-Mail-Signatur in den Firmendaten
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

alter table firma add column if not exists email_signatur text;

create table if not exists rechnung_versand (
  id            bigint generated always as identity primary key,
  rechnung_id   uuid references rechnung(id),            -- null = Test-Mail
  art           text not null check (art in ('rechnung', 'storno', 'erinnerung', 'test')),
  empfaenger    text not null,
  cc            text,
  betreff       text not null,
  text          text not null,
  anhaenge      text[] not null default '{}',
  status        text not null check (status in ('gesendet', 'fehler')),
  fehler        text,
  nachricht_id  text,
  gesendet_am   timestamptz not null default now(),
  gesendet_von  text not null default app_benutzer()
);
create index if not exists rechnung_versand_rechnung_idx on rechnung_versand (rechnung_id, gesendet_am desc);

drop trigger if exists rechnung_versand_nur_anfuegen on rechnung_versand;
create trigger rechnung_versand_nur_anfuegen before update or delete on rechnung_versand
  for each row execute function trg_nur_anfuegen();
drop trigger if exists rechnung_versand_kein_truncate on rechnung_versand;
create trigger rechnung_versand_kein_truncate before truncate on rechnung_versand
  for each statement execute function trg_nur_anfuegen();

-- Letzter erfolgreicher Versand je Rechnung (für Listen)
create or replace view v_rechnung_versand_letzter as
select distinct on (rechnung_id) rechnung_id, art, empfaenger, gesendet_am
  from rechnung_versand
 where status = 'gesendet' and rechnung_id is not null
 order by rechnung_id, gesendet_am desc;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    alter table rechnung_versand enable row level security;
    if not exists (select 1 from pg_policies where tablename = 'rechnung_versand' and policyname = 'rechnung_versand_angemeldet') then
      create policy rechnung_versand_angemeldet on rechnung_versand for all to authenticated using (true) with check (true);
    end if;
    revoke all on rechnung_versand from anon;
    revoke update, delete, truncate on rechnung_versand from authenticated;
  end if;
end $$;
