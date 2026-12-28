-- =====================================================================
--  117: Team und Pflichten
--    1. Abwesenheit: alle sehen nur, wer wann nicht da ist. Ein Grund wird nicht gespeichert
--    2. Arbeitszeitkonto: Kommen, Gehen, Pause, Sollstunden. Jeder sieht nur sein eigenes, Chefs alle. Am Anfang ausgeschaltet
--    3. Geräteprüfungen und Werkzeugausgabe, 4. Unterweisungen mit Unterschrift, 5. Nachweise der Mitarbeiter (Hochvolt, Klima …), 6. Entsorgung und Kältemittel
--    Gelöscht wird nichts: Falsches wird als „storniert“ gekennzeichnet. Benötigt 108. Mehrfach ausführbar.
-- =====================================================================
alter table firma add column if not exists arbeitszeit_an boolean not null default false;

create table if not exists mitarbeiter_soll (
  id uuid primary key default gen_random_uuid(),
  mitarbeiter_id uuid not null references werkstatt_mitarbeiter(id),
  ab date not null,
  stunden numeric(4,2)[] not null,                      -- Montag bis Sonntag
  startsaldo numeric(7,2) not null default 0,           -- Stunden, die bei Beginn schon auf dem Konto stehen
  erstellt_am timestamptz not null default now(),
  unique (mitarbeiter_id, ab),
  constraint werte_gueltig check (isfinite(ab) and isfinite(erstellt_am) and startsaldo <> 'NaN' and array_ndims(stunden) = 1 and array_lower(stunden, 1) = 1 and cardinality(stunden) = 7 and array_position(stunden, null) is null and 0 <= all(stunden) and 24 >= all(stunden) and startsaldo between -10000 and 10000),
  constraint eingaben_gueltig check (ab >= '1990-01-01' and ab < '2200-01-01' and erstellt_am >= '1800-01-01' and erstellt_am < '2200-01-01')
);
create table if not exists arbeitszeit (
  id uuid primary key default gen_random_uuid(),
  mitarbeiter_id uuid not null references werkstatt_mitarbeiter(id),
  kommen timestamptz not null, gehen timestamptz,
  pause_min int not null default 0,
  notiz text, storniert boolean not null default false,
  erfasst_von text not null default app_benutzer(), erstellt_am timestamptz not null default now(),
  constraint werte_gueltig check (isfinite(kommen) and isfinite(gehen) and isfinite(erstellt_am) and pause_min between 0 and 600 and (gehen is null or (gehen > kommen and gehen - kommen <= interval '24 hours' and make_interval(mins => pause_min) < gehen - kommen))),
  constraint eingaben_gueltig check (kommen >= '1990-01-01' and kommen < '2200-01-01' and gehen >= '1990-01-01' and gehen < '2200-01-01' and length(notiz) <= 500 and length(erfasst_von) <= 320 and erstellt_am >= '1800-01-01' and erstellt_am < '2200-01-01')
);
create index if not exists arbeitszeit_person_idx on arbeitszeit (mitarbeiter_id, kommen);
create unique index if not exists arbeitszeit_kommen_uidx on arbeitszeit (mitarbeiter_id, kommen) where not storniert;
create table if not exists abwesenheit (
  id uuid primary key default gen_random_uuid(),
  mitarbeiter_id uuid not null references werkstatt_mitarbeiter(id),
  von date not null, bis date not null,
  aus_konto boolean not null default false,             -- Überstunden abbauen: Die Sollstunden dieser Tage laufen weiter
  storniert boolean not null default false,
  erstellt_am timestamptz not null default now(),
  constraint werte_gueltig check (isfinite(von) and isfinite(bis) and isfinite(erstellt_am) and bis >= von and bis - von <= 800),
  constraint eingaben_gueltig check (von >= '1990-01-01' and von < '2200-01-01' and bis >= '1990-01-01' and bis < '2200-01-01' and erstellt_am >= '1800-01-01' and erstellt_am < '2200-01-01')
);
create index if not exists abwesenheit_person_idx on abwesenheit (mitarbeiter_id, von);

create table if not exists geraet (
  id uuid primary key default gen_random_uuid(),
  name text not null, nummer text, standort text, pruefart text,
  intervall_monate int, naechste date,
  ausleihbar boolean not null default false, gesperrt boolean not null default false, aktiv boolean not null default true,
  notiz text, erstellt_am timestamptz not null default now(),
  constraint werte_gueltig check (isfinite(naechste) and isfinite(erstellt_am) and intervall_monate between 1 and 240),
  constraint eingaben_gueltig check (length(btrim(name)) between 2 and 120 and length(nummer) <= 60 and length(standort) <= 120 and length(pruefart) <= 120 and length(notiz) <= 2000 and naechste >= '1990-01-01' and naechste < '2200-01-01' and erstellt_am >= '1800-01-01' and erstellt_am < '2200-01-01')
);
create table if not exists geraet_pruefung (
  id uuid primary key default gen_random_uuid(),
  geraet_id uuid not null references geraet(id),
  datum date not null, ergebnis text not null check (ergebnis in ('ok', 'mangel')),
  pruefer text not null, bemerkung text, naechste date,
  erfasst_von text not null default app_benutzer(), erstellt_am timestamptz not null default now(),
  constraint werte_gueltig check (isfinite(datum) and isfinite(naechste) and isfinite(erstellt_am)),
  constraint eingaben_gueltig check (datum >= '1990-01-01' and datum < '2200-01-01' and length(ergebnis) <= 20 and length(btrim(pruefer)) between 2 and 120 and length(bemerkung) <= 2000 and naechste >= '1990-01-01' and naechste < '2200-01-01' and length(erfasst_von) <= 320 and erstellt_am >= '1800-01-01' and erstellt_am < '2200-01-01')
);
create index if not exists geraet_pruefung_geraet_idx on geraet_pruefung (geraet_id, datum);
create table if not exists geraet_ausgabe (
  id uuid primary key default gen_random_uuid(),
  geraet_id uuid not null references geraet(id), mitarbeiter_id uuid not null references werkstatt_mitarbeiter(id),
  ausgegeben_am timestamptz not null default now(), zurueck_am timestamptz, zustand text,
  constraint werte_gueltig check (isfinite(ausgegeben_am) and isfinite(zurueck_am) and zurueck_am >= ausgegeben_am),
  constraint eingaben_gueltig check (ausgegeben_am >= '1990-01-01' and ausgegeben_am < '2200-01-01' and zurueck_am >= '1990-01-01' and zurueck_am < '2200-01-01' and length(zustand) <= 500)
);
create unique index if not exists geraet_ausgabe_offen_uidx on geraet_ausgabe (geraet_id) where zurueck_am is null;
create index if not exists geraet_ausgabe_geraet_idx on geraet_ausgabe (geraet_id);
create index if not exists geraet_ausgabe_person_idx on geraet_ausgabe (mitarbeiter_id);

create table if not exists unterweisung (
  id uuid primary key default gen_random_uuid(),
  thema text not null, datum date not null, durch text not null, inhalt text, naechste date,
  storniert boolean not null default false, erstellt_am timestamptz not null default now(),
  constraint werte_gueltig check (isfinite(datum) and isfinite(naechste) and isfinite(erstellt_am)),
  constraint eingaben_gueltig check (length(btrim(thema)) between 2 and 120 and datum >= '1990-01-01' and datum < '2200-01-01' and length(btrim(durch)) between 2 and 120 and length(inhalt) <= 5000 and naechste >= '1990-01-01' and naechste < '2200-01-01' and erstellt_am >= '1800-01-01' and erstellt_am < '2200-01-01')
);
create table if not exists unterweisung_teilnahme (
  id uuid primary key default gen_random_uuid(),
  unterweisung_id uuid not null references unterweisung(id), mitarbeiter_id uuid not null references werkstatt_mitarbeiter(id),
  unterschrift text, unterschrieben_am timestamptz,
  unique (unterweisung_id, mitarbeiter_id),
  constraint werte_gueltig check (isfinite(unterschrieben_am)),
  constraint eingaben_gueltig check (length(unterschrift) <= 2000000 and unterschrift ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' and unterschrieben_am >= '1800-01-01' and unterschrieben_am < '2200-01-01')
);
create index if not exists unterweisung_teilnahme_person_idx on unterweisung_teilnahme (mitarbeiter_id);
create table if not exists mitarbeiter_nachweis (
  id uuid primary key default gen_random_uuid(),
  mitarbeiter_id uuid not null references werkstatt_mitarbeiter(id),
  art text not null, nummer text, erworben date, gueltig_bis date, notiz text,
  storniert boolean not null default false, erstellt_am timestamptz not null default now(),
  constraint werte_gueltig check (isfinite(erworben) and isfinite(gueltig_bis) and isfinite(erstellt_am) and gueltig_bis >= erworben),
  constraint eingaben_gueltig check (length(btrim(art)) between 2 and 120 and length(nummer) <= 120 and length(notiz) <= 1000 and erworben >= '1950-01-01' and erworben < '2200-01-01' and gueltig_bis >= '1950-01-01' and gueltig_bis < '2200-01-01' and erstellt_am >= '1800-01-01' and erstellt_am < '2200-01-01')
);
create index if not exists mitarbeiter_nachweis_person_idx on mitarbeiter_nachweis (mitarbeiter_id);
create table if not exists stoffnachweis (
  id uuid primary key default gen_random_uuid(),
  art text not null check (art in ('entsorgung', 'kaeltemittel')),
  vorgang text not null check (vorgang in ('abgegeben', 'entnommen', 'eingefuellt')),
  datum date not null, stoff text not null, menge numeric(10,3) not null, einheit text not null,
  firma text, belegnr text, kennzeichen text, durch text, notiz text,
  storniert boolean not null default false, erfasst_von text not null default app_benutzer(), erstellt_am timestamptz not null default now(),
  constraint werte_gueltig check (isfinite(datum) and isfinite(erstellt_am) and menge <> 'NaN' and menge > 0 and (art = 'kaeltemittel') = (vorgang <> 'abgegeben')),
  constraint eingaben_gueltig check (length(art) <= 20 and length(vorgang) <= 20 and datum >= '1990-01-01' and datum < '2200-01-01' and length(btrim(stoff)) between 2 and 120 and length(einheit) between 1 and 20 and length(firma) <= 200 and length(belegnr) <= 120 and length(kennzeichen) <= 20 and length(durch) <= 120 and length(notiz) <= 1000 and length(erfasst_von) <= 320 and erstellt_am >= '1800-01-01' and erstellt_am < '2200-01-01')
);
create index if not exists stoffnachweis_datum_idx on stoffnachweis (datum);

do $$ declare t text; begin
  foreach t in array array['mitarbeiter_soll', 'arbeitszeit', 'abwesenheit', 'geraet', 'geraet_pruefung', 'geraet_ausgabe', 'unterweisung', 'mitarbeiter_nachweis', 'stoffnachweis'] loop
    execute format('drop trigger if exists %I on %I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function trg_audit()', t || '_audit', t);
  end loop;
  foreach t in array array['arbeitszeit', 'geraet_pruefung', 'stoffnachweis'] loop   -- wer es eingetragen hat, bestimmt die Datenbank
    execute format('drop trigger if exists aa_urheber on %I', t);
    execute format('create trigger aa_urheber before insert or update on %I for each row execute function trg_urheber(''erfasst_von'', ''erstellt_am'')', t);
  end loop;
  foreach t in array array['geraet', 'unterweisung', 'mitarbeiter_nachweis'] loop
    execute format('drop trigger if exists ab_recht on %I', t);
    execute format('create trigger ab_recht before insert or update or delete on %I for each statement execute function trg_recht(''einstellungen'')', t);
  end loop;
end $$;

/* Wer bin ich in der Mitarbeiterliste? In der Browser-Demo ohne Konten: der Erste */
create or replace function werkstatt_intern.mein_mitarbeiter() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select id from werkstatt_mitarbeiter where aktiv and (email = lower(app_benutzer()) or to_regprocedure('auth.uid()') is null) order by sort, name limit 1
$$;
create or replace function werkstatt_intern.darf_zeiten(p_mitarbeiter uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case when to_regprocedure('auth.uid()') is null then true when not public.ist_mitarbeiter() then false else public.ist_chef() or p_mitarbeiter = werkstatt_intern.mein_mitarbeiter() end
$$;

/* Ein Konto umzuhängen würde fremde Zeiten zeigen: Hat jemand schon Zeiten, macht das nur ein Chef */
create or replace function werkstatt_intern.trg_konto_umhaengen() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'authenticated' and not public.ist_chef()
     and (exists (select 1 from arbeitszeit where mitarbeiter_id = new.id) or exists (select 1 from mitarbeiter_soll where mitarbeiter_id = new.id) or exists (select 1 from abwesenheit where mitarbeiter_id = new.id) or exists (select 1 from unterweisung_teilnahme where mitarbeiter_id = new.id)) then
    raise exception using errcode = '42501', message = 'Dieser Mitarbeiter hat schon Arbeitszeiten oder Unterweisungen. Das Konto ändern kann nur ein Chef.';
  end if;
  return new;
end $$;
drop trigger if exists ab_konto_umhaengen on werkstatt_mitarbeiter;
create trigger ab_konto_umhaengen before update of email, aktiv on werkstatt_mitarbeiter for each row when (old.email is distinct from new.email or old.aktiv is distinct from new.aktiv) execute function werkstatt_intern.trg_konto_umhaengen();

/* Arbeitszeiten der Mitarbeiter ein- oder ausschalten entscheidet ein Chef, das Recht „Einstellungen“ reicht dafür nicht */
create or replace function werkstatt_intern.trg_arbeitszeit_schalter() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'authenticated' and not public.ist_chef() then
    raise exception using errcode = '42501', message = 'Die Arbeitszeit ein- oder ausschalten kann nur ein Chef.';
  end if;
  return new;
end $$;
drop trigger if exists ab_arbeitszeit_schalter on firma;
create trigger ab_arbeitszeit_schalter before update of arbeitszeit_an on firma for each row when (old.arbeitszeit_an is distinct from new.arbeitszeit_an) execute function werkstatt_intern.trg_arbeitszeit_schalter();

create or replace function werkstatt_intern.trg_arbeitszeit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.storniert then return new; end if;
  if new.kommen > now() + interval '5 minutes' or new.gehen > now() + interval '5 minutes' then raise exception 'Die Zeit liegt in der Zukunft.' using errcode = 'check_violation'; end if;
  perform pg_advisory_xact_lock(hashtext('arbeitszeit:' || new.mitarbeiter_id));
  if exists (select 1 from arbeitszeit z where z.mitarbeiter_id = new.mitarbeiter_id and z.id <> new.id and not z.storniert
              and z.kommen < coalesce(new.gehen, new.kommen + interval '1 second') and coalesce(z.gehen, z.kommen + interval '1 second') > new.kommen) then
    raise exception 'Zu dieser Zeit gibt es schon einen Eintrag.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists ab_arbeitszeit on arbeitszeit;
create trigger ab_arbeitszeit before insert or update on arbeitszeit for each row execute function werkstatt_intern.trg_arbeitszeit();

/* Noch derselbe Arbeitstag? Gleicher Tag oder Nachtschicht bis zwölf Stunden. Ein vergessenes Gehen von gestern blockiert den neuen Tag nicht */
create or replace function werkstatt_intern.noch_da(p_kommen timestamptz, p_jetzt timestamptz) returns boolean
language sql stable set search_path = public, pg_temp as $$
  select p_kommen > p_jetzt - interval '12 hours' or (p_kommen at time zone 'Europe/Berlin')::date = (p_jetzt at time zone 'Europe/Berlin')::date
$$;
/* Kommen und Gehen am eigenen Konto. p_zeit: ohne Netz gestempelt, höchstens sieben Tage alt. Zweimal übertragen bucht nichts doppelt */
create or replace function public.arbeit_stempeln(p_was text, p_zeit timestamptz default null, p_pause int default null) returns arbeitszeit
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare m uuid; t timestamptz := coalesce(p_zeit, now()); z arbeitszeit;
begin
  if to_regprocedure('auth.uid()') is not null then perform werkstatt_intern.nur_freigeschaltet(); end if;
  if not coalesce((select arbeitszeit_an from firma limit 1), false) then raise exception 'Die Arbeitszeit ist ausgeschaltet.'; end if;
  m := werkstatt_intern.mein_mitarbeiter();
  if m is null then raise exception 'Dein Konto ist noch keinem Mitarbeiter zugeordnet. Ein Chef macht das unter Einstellungen → Werkstatt einrichten.'; end if;
  if t > now() + interval '5 minutes' or t < now() - interval '7 days' then raise exception 'Die Uhrzeit passt nicht. Bitte die Uhr am Gerät prüfen.'; end if;
  if t > now() then t := now(); end if;
  perform pg_advisory_xact_lock(hashtext('arbeitszeit:' || m));
  if p_was = 'kommen' then
    select * into z from arbeitszeit where mitarbeiter_id = m and not storniert and (kommen = t or (gehen is null and kommen <= t and werkstatt_intern.noch_da(kommen, t))) order by kommen desc limit 1;
    if found then return z; end if;
    insert into arbeitszeit (mitarbeiter_id, kommen) values (m, t) returning * into z;
  elsif p_was = 'gehen' then
    select * into z from arbeitszeit where mitarbeiter_id = m and not storniert and gehen = t;
    if found then return z; end if;
    update arbeitszeit set gehen = greatest(t, kommen + interval '1 minute'), pause_min = case when t - kommen > make_interval(mins => coalesce(p_pause, 0)) then coalesce(p_pause, 0) else 0 end
     where id = (select id from arbeitszeit where mitarbeiter_id = m and not storniert and gehen is null and kommen <= t and werkstatt_intern.noch_da(kommen, t) order by kommen desc limit 1) returning * into z;
    if found then return z; end if;
    -- Antwort ging verloren und die App schickt noch einmal: Die gespeicherte Zeit kann leicht abweichen, wenn die Uhr am Gerät vorgeht
    select * into z from arbeitszeit where mitarbeiter_id = m and not storniert and gehen between t - interval '5 minutes' and t + interval '5 minutes' order by gehen desc limit 1;
    if not found then raise exception 'Heute fehlt das Kommen. Ein Chef kann die Zeit nachtragen.'; end if;
  else raise exception 'Unbekannt: %', p_was; end if;
  return z;
end $$;

/* Je Tag Soll und Ist. Feiertag, Betriebsruhe und „nicht da“ zählen ohne Soll, außer es werden Überstunden abgebaut */
create or replace function werkstatt_intern.arbeitstage(p_mitarbeiter uuid, p_von date, p_bis date) returns table (tag date, soll_min int, ist_min int, frei text, offen boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select d.tag, case when f.frei is not null and f.frei <> 'Überstunden abbauen' then 0 else coalesce(round(s.stunden[extract(isodow from d.tag)::int] * 60), 0)::int end, coalesce(i.ist, 0)::int, f.frei, coalesce(i.offen, false)
    from (select generate_series(p_von, p_bis, interval '1 day')::date as tag) d
    left join lateral (select x.stunden from mitarbeiter_soll x where x.mitarbeiter_id = p_mitarbeiter and x.ab <= d.tag order by x.ab desc limit 1) s on true
    left join lateral (select sum(case when z.gehen is null then 0 else round(extract(epoch from z.gehen - z.kommen) / 60) - z.pause_min end) as ist, bool_or(z.gehen is null) as offen
                         from arbeitszeit z where z.mitarbeiter_id = p_mitarbeiter and not z.storniert and (z.kommen at time zone 'Europe/Berlin')::date = d.tag) i on true
    left join lateral (select coalesce(feiertag_by(d.tag)::text, (select 'Betriebsruhe' from betriebsruhe r where d.tag between r.von and r.bis limit 1),
                         (select case when bool_or(not a.aus_konto) then 'Nicht da' else 'Überstunden abbauen' end from abwesenheit a where a.mitarbeiter_id = p_mitarbeiter and not a.storniert and d.tag between a.von and a.bis having count(*) > 0)) as frei) f on true
$$;
create or replace function public.arbeitszeit_tage(p_mitarbeiter uuid, p_von date, p_bis date) returns table (tag date, soll_min int, ist_min int, frei text, offen boolean)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if to_regprocedure('auth.uid()') is not null then perform werkstatt_intern.nur_freigeschaltet(); end if;
  if not werkstatt_intern.darf_zeiten(p_mitarbeiter) then raise exception using errcode = '42501', message = 'Das sind die Zeiten eines Kollegen.'; end if;
  if p_bis - p_von > 400 then raise exception 'Bitte höchstens ein Jahr auf einmal.'; end if;
  return query select * from werkstatt_intern.arbeitstage(p_mitarbeiter, p_von, p_bis) t order by t.tag;
end $$;
/* Kontostand bis gestern. Chefs sehen alle, sonst jeder nur sich */
create or replace function public.arbeitszeit_konto() returns table (mitarbeiter_id uuid, name text, eigen boolean, seit date, saldo_min int, fehlt int, da_seit timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare heute date := (now() at time zone 'Europe/Berlin')::date; ich uuid := werkstatt_intern.mein_mitarbeiter();
begin
  if to_regprocedure('auth.uid()') is not null then perform werkstatt_intern.nur_freigeschaltet(); end if;
  -- In einem Rutsch statt Tag für Tag: Auch nach Jahren bleibt das schnell. Muss dasselbe ergeben wie arbeitstage(), das prüft test_117
  return query with leute as (select x.* from werkstatt_mitarbeiter x where x.aktiv and werkstatt_intern.darf_zeiten(x.id)),
    plan as (select x.mitarbeiter_id as mid, x.ab, x.stunden, lead(x.ab, 1, heute) over (partition by x.mitarbeiter_id order by x.ab) as bis from mitarbeiter_soll x join leute on leute.id = x.mitarbeiter_id),
    beginn as (select distinct on (x.mitarbeiter_id) x.mitarbeiter_id as mid, x.ab, x.startsaldo from mitarbeiter_soll x join leute on leute.id = x.mitarbeiter_id order by x.mitarbeiter_id, x.ab),
    offene_tage as materialized (select d::date as tag, extract(isodow from d)::int as wt from generate_series((select min(b.ab) from beginn b), heute - 1, interval '1 day') d
      where feiertag_by(d::date) is null and not exists (select 1 from betriebsruhe r where d::date between r.von and r.bis)),
    soll as (select p.mid, sum(round(p.stunden[t.wt] * 60)) as min from plan p join offene_tage t on t.tag >= p.ab and t.tag < least(p.bis, heute)
      where not exists (select 1 from abwesenheit a where a.mitarbeiter_id = p.mid and not a.storniert and not a.aus_konto and t.tag between a.von and a.bis) group by p.mid),
    ist as (select z.mitarbeiter_id as mid, sum(round(extract(epoch from z.gehen - z.kommen) / 60) - z.pause_min) as min from arbeitszeit z join beginn b on b.mid = z.mitarbeiter_id
      where not z.storniert and z.gehen is not null and (z.kommen at time zone 'Europe/Berlin')::date between b.ab and heute - 1 group by z.mitarbeiter_id),
    offen as (select z.mitarbeiter_id as mid, count(*) filter (where not werkstatt_intern.noch_da(z.kommen, now()))::int as fehlt, max(z.kommen) filter (where werkstatt_intern.noch_da(z.kommen, now())) as seit
      from arbeitszeit z where not z.storniert and z.gehen is null group by z.mitarbeiter_id)
  select m.id, m.name, m.id is not distinct from ich, b.ab, (coalesce(b.startsaldo, 0) * 60 + coalesce(i.min, 0) - coalesce(s.min, 0))::int, coalesce(o.fehlt, 0), o.seit
    from leute m left join beginn b on b.mid = m.id left join soll s on s.mid = m.id left join ist i on i.mid = m.id left join offen o on o.mid = m.id order by m.sort, m.name;
end $$;
/* Für den Terminplan: nur Name und Zeitraum */
create or replace function public.abwesend(p_von date, p_bis date) returns table (name text, von date, bis date)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if to_regprocedure('auth.uid()') is not null then perform werkstatt_intern.nur_freigeschaltet(); end if;
  return query select m.name, a.von, a.bis from abwesenheit a join werkstatt_mitarbeiter m on m.id = a.mitarbeiter_id where m.aktiv and not a.storniert and a.von <= p_bis and a.bis >= p_von order by a.von, m.name;
end $$;

/* Prüfung eingetragen: nächsten Termin fortschreiben. Ein Mangel sperrt das Gerät, die nächste bestandene Prüfung gibt es frei */
create or replace function werkstatt_intern.trg_geraet_pruefung() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare g geraet; n date;
begin
  select * into g from geraet where id = new.geraet_id for update;
  if new.datum > (now() at time zone 'Europe/Berlin')::date then raise exception 'Die Prüfung liegt in der Zukunft.' using errcode = 'check_violation'; end if;
  n := coalesce(new.naechste, (new.datum + make_interval(months => g.intervall_monate))::date);
  new.naechste := case when new.ergebnis = 'ok' then n end;
  if exists (select 1 from geraet_pruefung p where p.geraet_id = new.geraet_id and p.datum > new.datum) then return new; end if;   -- nachgetragen: Es gilt die neuere
  if new.ergebnis = 'ok' and g.gesperrt and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'authenticated' and not public.darf('einstellungen') then
    raise exception using errcode = '42501', message = 'Das Gerät ist wegen eines Mangels gesperrt. Wieder freigeben kann es nur, wer das Recht „Einstellungen“ hat.';
  end if;
  if new.ergebnis = 'ok' then update geraet set naechste = n, gesperrt = false where id = g.id; else update geraet set gesperrt = true where id = g.id; end if;
  return new;
end $$;
drop trigger if exists ab_geraet_pruefung on geraet_pruefung;
create trigger ab_geraet_pruefung before insert on geraet_pruefung for each row execute function werkstatt_intern.trg_geraet_pruefung();
create or replace function werkstatt_intern.trg_geraet_ausgabe() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    if old.zurueck_am is not null then raise exception 'Diese Ausgabe ist schon abgeschlossen.' using errcode = 'check_violation'; end if;
    new.geraet_id := old.geraet_id; new.mitarbeiter_id := old.mitarbeiter_id; new.ausgegeben_am := old.ausgegeben_am;
    if new.zurueck_am is not null then new.zurueck_am := greatest(now(), old.ausgegeben_am); end if;   -- Uhrzeit der Datenbank: Die Uhr am Gerät kann falsch gehen
    return new;
  end if;
  if exists (select 1 from geraet where id = new.geraet_id and (gesperrt or not aktiv)) then raise exception 'Das Gerät ist gesperrt oder ausgeblendet.' using errcode = 'check_violation'; end if;
  return new;
end $$;
drop trigger if exists ab_geraet_ausgabe on geraet_ausgabe;
create trigger ab_geraet_ausgabe before insert or update on geraet_ausgabe for each row execute function werkstatt_intern.trg_geraet_ausgabe();

/* Unterschrieben heißt fest: Weder die Unterschrift noch das, was unterschrieben wurde, ändert sich danach */
create or replace function werkstatt_intern.trg_unterweisung() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_table_name = 'unterweisung' then
    if (new.thema, new.datum, new.durch, new.inhalt) is distinct from (old.thema, old.datum, old.durch, old.inhalt) and exists (select 1 from unterweisung_teilnahme where unterweisung_id = old.id and unterschrift is not null) then
      raise exception 'Diese Unterweisung ist schon unterschrieben und bleibt so. Bitte stornieren und neu anlegen.' using errcode = 'check_violation';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.unterschrift is not null then raise exception 'Schon unterschrieben.' using errcode = 'check_violation'; end if;
    new.unterweisung_id := old.unterweisung_id; new.mitarbeiter_id := old.mitarbeiter_id;
  end if;
  if exists (select 1 from unterweisung where id = new.unterweisung_id and storniert) then raise exception 'Die Unterweisung ist storniert.' using errcode = 'check_violation'; end if;
  new.unterschrieben_am := case when new.unterschrift is not null then now() end;
  return new;
end $$;
drop trigger if exists ac_unterweisung on unterweisung;
create trigger ac_unterweisung before update on unterweisung for each row execute function werkstatt_intern.trg_unterweisung();
drop trigger if exists ac_unterweisung on unterweisung_teilnahme;
create trigger ac_unterweisung before insert or update on unterweisung_teilnahme for each row execute function werkstatt_intern.trg_unterweisung();
/* Stoffnachweis: Eingetragenes bleibt, nur stornieren geht */
create or replace function werkstatt_intern.trg_stoffnachweis() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if old.storniert or to_jsonb(new) - 'storniert' <> to_jsonb(old) - 'storniert' then raise exception 'Ein Nachweis lässt sich nur stornieren, nicht ändern.' using errcode = 'check_violation'; end if;
  return new;
end $$;
drop trigger if exists ab_stoffnachweis on stoffnachweis;
create trigger ab_stoffnachweis before update on stoffnachweis for each row execute function werkstatt_intern.trg_stoffnachweis();

revoke all on function public.arbeit_stempeln(text, timestamptz, int), public.arbeitszeit_tage(uuid, date, date), public.arbeitszeit_konto(), public.abwesend(date, date) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ declare t text; begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  foreach t in array array['mitarbeiter_soll', 'arbeitszeit', 'abwesenheit', 'geraet', 'geraet_pruefung', 'geraet_ausgabe', 'unterweisung', 'unterweisung_teilnahme', 'mitarbeiter_nachweis', 'stoffnachweis'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, insert%s on %I to authenticated', case when t = 'geraet_pruefung' then '' else ', update' end, t);
    execute format('grant all on %I to service_role', t);
    execute format('drop policy if exists %I on %I', t || '_angemeldet', t);
    execute format('drop policy if exists nur_eigene on %I', t); execute format('drop policy if exists nur_chef_schreibt on %I', t); execute format('drop policy if exists nur_chef_aendert on %I', t);
    execute format('create policy %I on %I for all to authenticated using (true) with check (true)', t || '_angemeldet', t);   -- dazu gilt „nur_mitarbeiter“
  end loop;
  grant execute on function werkstatt_intern.mein_mitarbeiter(), werkstatt_intern.darf_zeiten(uuid) to authenticated;
  foreach t in array array['mitarbeiter_soll', 'arbeitszeit', 'abwesenheit'] loop   -- lesen: eigene oder Chef, schreiben: nur Chef (Stempeln läuft über arbeit_stempeln)
    execute format('create policy nur_eigene on %I as restrictive for select to authenticated using ((select public.ist_chef()) or mitarbeiter_id = (select werkstatt_intern.mein_mitarbeiter()))', t);
    execute format('create policy nur_chef_schreibt on %I as restrictive for insert to authenticated with check ((select public.ist_chef()))', t);
    execute format('create policy nur_chef_aendert on %I as restrictive for update to authenticated using ((select public.ist_chef())) with check ((select public.ist_chef()))', t);
  end loop;
  create policy nur_eigene on unterweisung_teilnahme as restrictive for all to authenticated
    using ((select public.darf('einstellungen')) or mitarbeiter_id = (select werkstatt_intern.mein_mitarbeiter())) with check ((select public.darf('einstellungen')) or mitarbeiter_id = (select werkstatt_intern.mein_mitarbeiter()));
  revoke all on function public.arbeit_stempeln(text, timestamptz, int), public.arbeitszeit_tage(uuid, date, date), public.arbeitszeit_konto(), public.abwesend(date, date) from anon, service_role;
  grant execute on function public.arbeit_stempeln(text, timestamptz, int), public.arbeitszeit_tage(uuid, date, date), public.arbeitszeit_konto(), public.abwesend(date, date) to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
