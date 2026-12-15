-- =====================================================================
--  Paket 2: Kunden kommen wieder
--  1. Erinnerungen: HU fällig, Reifenwechsel-Saison, Inspektion
--  2. Bewertungsanfrage nach dem Besuch
--  3. Kundenportal per Link (ohne Anmeldung, nur mit geheimem Token)
--  4. Protokoll aller Nachrichten an Kunden (nur anfügen)
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

alter table kunde add column if not exists erinnerung_ok boolean not null default true;   -- Widerspruch → false
alter table kunde add column if not exists portal_token uuid unique;
alter table firma add column if not exists bewertung_link text;          -- z. B. Google-Bewertungslink
alter table firma add column if not exists erinnerung_hu_tage int not null default 42;
alter table firma add column if not exists bewertung_nach_tage int not null default 2;
alter table firma add column if not exists oeffnungszeiten text;

create table if not exists kunde_nachricht (
  id            bigint generated always as identity primary key,
  kunde_id      uuid not null references kunde(id),
  fahrzeug_id   uuid references fahrzeug(id),
  typ           text not null check (typ in ('hu', 'reifen_winter', 'reifen_sommer', 'inspektion', 'bewertung', 'aktion', 'portal')),
  bezug         text,                           -- verhindert doppelte Erinnerung (z. B. HU-Datum, Saison)
  kanal         text not null check (kanal in ('email', 'whatsapp', 'sms', 'telefon', 'brief')),
  empfaenger    text,
  betreff       text,
  text          text,
  status        text not null default 'gesendet' check (status in ('gesendet', 'fehler')),
  fehler        text,
  erstellt_am   timestamptz not null default now(),
  erstellt_von  text not null default app_benutzer()
);
create index if not exists kunde_nachricht_idx on kunde_nachricht (kunde_id, typ, erstellt_am desc);
create index if not exists kunde_nachricht_bezug_idx on kunde_nachricht (typ, bezug);

drop trigger if exists kunde_nachricht_nur_anfuegen on kunde_nachricht;
create trigger kunde_nachricht_nur_anfuegen before update or delete on kunde_nachricht
  for each row execute function trg_nur_anfuegen();

-- ---------------------------------------------------------------------
-- Wer sollte jetzt erinnert werden?
-- ---------------------------------------------------------------------
drop view if exists v_erinnerungen;
create view v_erinnerungen as
with f as (select * from firma limit 1),
basis as (
  -- HU fällig (bis x Tage vorher, bis 30 Tage überfällig)
  select 'hu'::text as typ, k.id as kunde_id, fz.id as fahrzeug_id, fz.naechste_hu as datum,
         'hu:' || fz.id || ':' || fz.naechste_hu as bezug,
         'HU fällig ' || to_char(fz.naechste_hu, 'MM/YYYY') as info
    from fahrzeug fz join kunde k on k.id = fz.kunde_id, f
   where fz.aktiv and fz.naechste_hu between current_date - 30 and current_date + f.erinnerung_hu_tage
  union all
  -- Reifenwechsel: Winterreifen eingelagert → Oktober bis Dezember; Sommerreifen → März bis Mai
  select case when e.saison = 'winter' then 'reifen_winter' else 'reifen_sommer' end, e.kunde_id, e.fahrzeug_id, null::date,
         'reifen:' || e.id || ':' || extract(year from current_date),
         initcap(e.saison) || 'reifen eingelagert · Platz ' || e.lagerplatz || coalesce(' · ' || e.dimension, '')
    from reifeneinlagerung e
   where e.status = 'eingelagert'
     and ((e.saison = 'winter' and extract(month from current_date) in (10, 11, 12))
       or (e.saison = 'sommer' and extract(month from current_date) in (3, 4, 5)))
  union all
  -- Inspektion: letzter abgeschlossener Auftrag am Fahrzeug 11–24 Monate her
  select 'inspektion', fz.kunde_id, fz.id, l.letzter::date,
         'insp:' || fz.id || ':' || to_char(l.letzter, 'YYYY-MM'),
         'letzter Besuch ' || to_char(l.letzter, 'MM/YYYY')
    from fahrzeug fz
    join lateral (select max(coalesce(fertig_am, annahme_am)) as letzter from auftrag a
                   where a.fahrzeug_id = fz.id and a.status in ('fertig', 'abgerechnet')) l on true
   where fz.aktiv and l.letzter between now() - interval '24 months' and now() - interval '11 months'
     and not exists (select 1 from auftrag a where a.fahrzeug_id = fz.id and a.status in ('angenommen', 'in_arbeit'))
)
select b.typ, b.kunde_id, b.fahrzeug_id, b.datum, b.bezug, b.info,
       k.anzeigename as kunde, k.anrede, k.vorname, k.nachname, k.firmenname, k.email, coalesce(k.mobil, k.telefon) as telefon,
       fz.kennzeichen, concat_ws(' ', fz.marke, fz.modell) as fahrzeug, k.portal_token
  from basis b
  join kunde k on k.id = b.kunde_id
  left join fahrzeug fz on fz.id = b.fahrzeug_id
 where k.aktiv and k.erinnerung_ok
   and not exists (select 1 from kunde_nachricht n where n.typ = b.typ and n.bezug = b.bezug and n.status = 'gesendet');

-- Bewertungsanfrage: Rechnung der letzten 30 Tage, frühestens x Tage danach, einmal im Jahr je Kunde
drop view if exists v_bewertung_offen;
create view v_bewertung_offen as
select distinct on (r.kunde_id) r.kunde_id, r.id as rechnung_id, r.rechnungsnr, r.rechnungsdatum,
       k.anzeigename as kunde, k.anrede, k.vorname, k.nachname, k.firmenname, k.email, coalesce(k.mobil, k.telefon) as telefon,
       fz.kennzeichen, k.portal_token
  from rechnung r
  join kunde k on k.id = r.kunde_id
  left join fahrzeug fz on fz.id = r.fahrzeug_id
  cross join (select bewertung_nach_tage from firma limit 1) f
 where r.status = 'festgeschrieben' and r.typ = 'rechnung'
   and not exists (select 1 from rechnung s where s.storno_von_id = r.id)
   and r.rechnungsdatum between current_date - 30 and current_date - f.bewertung_nach_tage
   and k.aktiv and k.erinnerung_ok and not k.ist_kooperationspartner
   and not exists (select 1 from kunde_nachricht n where n.kunde_id = r.kunde_id and n.typ = 'bewertung'
                    and n.status = 'gesendet' and n.erstellt_am > now() - interval '365 days')
 order by r.kunde_id, r.rechnungsdatum desc;

-- ---------------------------------------------------------------------
-- Kundenportal (öffentlich, nur über Token)
-- ---------------------------------------------------------------------
create or replace function portal_lesen(p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'kunde', jsonb_build_object('anzeigename', k.anzeigename, 'kundennr', k.kundennr, 'erinnerung_ok', k.erinnerung_ok),
    'firma', (select jsonb_build_object('name', name, 'telefon', telefon, 'email', email, 'strasse', strasse, 'plz', plz, 'ort', ort,
                                         'web', web, 'oeffnungszeiten', oeffnungszeiten, 'bewertung_link', bewertung_link) from firma limit 1),
    'fahrzeuge', coalesce((select jsonb_agg(jsonb_build_object('kennzeichen', kennzeichen, 'fahrzeug', concat_ws(' ', marke, modell),
                                         'naechste_hu', naechste_hu, 'km_stand', km_stand) order by kennzeichen)
                             from fahrzeug where kunde_id = k.id and aktiv), '[]'),
    'auftraege', coalesce((select jsonb_agg(jsonb_build_object('auftragsnr', a.auftragsnr, 'status', a.status, 'kennzeichen', fz.kennzeichen,
                                         'kundenwunsch', a.kundenwunsch, 'abholung', a.abholung, 'annahme_am', a.annahme_am) order by a.annahme_am desc)
                             from auftrag a left join fahrzeug fz on fz.id = a.fahrzeug_id
                            where a.kunde_id = k.id and a.status in ('angenommen', 'in_arbeit', 'fertig')), '[]'),
    'freigaben', coalesce((select jsonb_agg(jsonb_build_object('token', fr.token, 'text', fr.text,
                                         'brutto', round(fr.betrag_netto * (1 + fr.ust_satz / 100), 2)))
                             from freigabe fr join auftrag a on a.id = fr.auftrag_id
                            where a.kunde_id = k.id and fr.status = 'offen' and fr.gueltig_bis > now()), '[]'),
    'rechnungen', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'rechnungsnr', r.rechnungsnr, 'typ', r.typ,
                                         'rechnungsdatum', r.rechnungsdatum, 'summe_brutto', r.summe_brutto,
                                         'offen', r.summe_brutto - coalesce((select sum(betrag) from zahlung z where z.rechnung_id = r.id), 0))
                                         order by r.rechnungsdatum desc, r.rechnungsnr desc)
                             from rechnung r where r.kunde_id = k.id and r.status = 'festgeschrieben'
                              and r.rechnungsdatum > current_date - interval '3 years'), '[]'),
    'reifen', coalesce((select jsonb_agg(jsonb_build_object('einlagerungsnr', e.einlagerungsnr, 'saison', e.saison, 'dimension', e.dimension,
                                         'hersteller', e.hersteller, 'eingelagert_am', e.eingelagert_am, 'mit_felge', e.mit_felge,
                                         'profil_min', least(e.profil_vl, e.profil_vr, e.profil_hl, e.profil_hr)))
                         from reifeneinlagerung e where e.kunde_id = k.id and e.status = 'eingelagert'), '[]')
  )
  from kunde k
  where k.portal_token = p_token and k.aktiv
$$;

-- Rechnung als Daten für das PDF – nur eigene, festgeschriebene Rechnungen
create or replace function portal_rechnung(p_token uuid, p_rechnung uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('rechnung', to_jsonb(r) - 'hash' - 'hash_vorher' - 'pdf_pfad',
           'positionen', coalesce((select jsonb_agg(to_jsonb(p) order by p.pos) from rechnungsposition p where p.rechnung_id = r.id), '[]'),
           'original', (select jsonb_build_object('rechnungsnr', o.rechnungsnr, 'rechnungsdatum', o.rechnungsdatum) from rechnung o where o.id = r.storno_von_id))
    from rechnung r join kunde k on k.id = r.kunde_id
   where k.portal_token = p_token and r.id = p_rechnung and r.status = 'festgeschrieben'
$$;

-- Kunde widerspricht Erinnerungen
create or replace function portal_erinnerungen(p_token uuid, p_ok boolean) returns boolean
language sql volatile security definer set search_path = public as $$
  update kunde set erinnerung_ok = p_ok where portal_token = p_token returning erinnerung_ok
$$;

-- Versandprotokoll: Portal-Link per Mail
alter table rechnung_versand drop constraint if exists rechnung_versand_art_check;
alter table rechnung_versand add constraint rechnung_versand_art_check
  check (art in ('rechnung', 'storno', 'erinnerung', 'mahnung', 'test', 'annahme', 'freigabe', 'abholbereit', 'reifenangebot', 'portal'));

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    alter table kunde_nachricht enable row level security;
    if not exists (select 1 from pg_policies where tablename = 'kunde_nachricht' and policyname = 'kunde_nachricht_angemeldet') then
      create policy kunde_nachricht_angemeldet on kunde_nachricht for all to authenticated using (true) with check (true);
    end if;
    revoke all on kunde_nachricht from anon;
    revoke update, delete, truncate on kunde_nachricht from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function portal_lesen(uuid), portal_rechnung(uuid, uuid), portal_erinnerungen(uuid, boolean) from public;
    grant execute on function portal_lesen(uuid), portal_rechnung(uuid, uuid), portal_erinnerungen(uuid, boolean) to anon, authenticated;
  end if;
end $$;
