-- 116: Endkontrolle vor „Fertig“ und Terminerinnerung am Vortag. Ergänzt nur, mehrfach ausführbar.

/* Endkontrolle: Die Liste steht bei der Firma, das Ergebnis am Auftrag: {punkte: [{text, stand: ok|entfaellt}], von, am} */
alter table firma add column if not exists endkontrolle text[] not null default array['Radschrauben mit Drehmoment angezogen', 'Probefahrt gemacht', 'Serviceanzeige zurückgestellt', 'Fehlerspeicher geprüft'];
alter table firma drop constraint if exists firma_endkontrolle_gueltig;
alter table firma add constraint firma_endkontrolle_gueltig check (cardinality(endkontrolle) <= 20 and array_position(endkontrolle, null) is null and length(array_to_string(endkontrolle, '')) <= 2000);
alter table auftrag add column if not exists endkontrolle jsonb;

/* Wer und wann schreibt der Server. Eine Uhrzeit vom Handy gilt nur, wenn sie zu einer späteren Übertragung passt */
create or replace function werkstatt_intern.trg_endkontrolle() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare p jsonb := new.endkontrolle -> 'punkte'; t timestamptz := now();
begin
  if new.endkontrolle is null or (tg_op = 'UPDATE' and new.endkontrolle is not distinct from old.endkontrolle) then return new; end if;
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 1 and 20
     or exists (select 1 from jsonb_array_elements(p) x where jsonb_typeof(x) <> 'object' or coalesce(length(btrim(x ->> 'text')), 0) not between 1 and 200 or coalesce(x ->> 'stand', '') not in ('ok', 'entfaellt')) then
    raise exception 'Endkontrolle unvollständig: Jeder Punkt braucht „geprüft“ oder „entfällt“.' using errcode = 'check_violation';
  end if;
  begin t := (new.endkontrolle ->> 'am')::timestamptz; exception when others then t := null; end;
  if t is null or t > now() or t < now() - interval '7 days' then t := now(); end if;
  new.endkontrolle := jsonb_build_object('punkte', (select jsonb_agg(jsonb_build_object('text', btrim(x ->> 'text'), 'stand', x ->> 'stand') order by n) from jsonb_array_elements(p) with ordinality e (x, n)), 'von', app_benutzer(), 'am', t);
  return new;
end $$;
drop trigger if exists ab_endkontrolle on auftrag;
create trigger ab_endkontrolle before insert or update of endkontrolle on auftrag for each row execute function werkstatt_intern.trg_endkontrolle();

/* Terminerinnerung */
alter table firma add column if not exists termin_erinnerung boolean not null default false;   -- E-Mail am Vortag von selbst
alter table kunde_nachricht drop constraint if exists kunde_nachricht_typ_check;
alter table kunde_nachricht add constraint kunde_nachricht_typ_check check (typ in ('hu', 'reifen_winter', 'reifen_sommer', 'inspektion', 'bewertung', 'aktion', 'portal', 'termin'));
create table if not exists werkstatt_intern.termin_erinnert (
  auftrag_id uuid not null references public.auftrag(id) on delete cascade,
  termin     timestamptz not null,
  versuche   int not null default 1,
  am         timestamptz not null default now(),
  erledigt   boolean not null default false,
  primary key (auftrag_id, termin)
);

/* Kennung im Nachrichtenverlauf: Ein verlegter Termin zählt als neuer. Gleich wie terminBezug() in der App */
create or replace function werkstatt_intern.termin_bezug(p_auftrag uuid, p_termin timestamptz) returns text
language sql stable set search_path = pg_catalog, pg_temp as $$ select 'termin:' || p_auftrag || ':' || to_char(p_termin at time zone 'UTC', 'YYYYMMDD"T"HH24MI') $$;

/* Termine von morgen, die noch eine E-Mail brauchen. Wer sie abholt, hat sie für zehn Minuten: Zwei Läufe verschicken nichts doppelt. Höchstens drei Versuche */
create or replace function public.termine_erinnern_holen(p_max int default 30) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare f firma; morgen date := (now() at time zone 'Europe/Berlin')::date + 1; l jsonb := '[]'; z record;
begin
  select * into f from firma limit 1;
  if not found or not f.termin_erinnerung then return jsonb_build_object('an', false, 'termine', l); end if;
  for z in
    select a.id, a.termin, k.id as kunde, k.anrede, k.vorname, k.nachname, k.firmenname, k.email, fz.kennzeichen
      from auftrag a join kunde k on k.id = a.kunde_id left join fahrzeug fz on fz.id = a.fahrzeug_id
     where a.status = 'angenommen' and a.da_seit is null and a.unterschrieben_am is null and (a.termin at time zone 'Europe/Berlin')::date = morgen
       and a.erstellt_am < now() - interval '12 hours'   -- gerade erst ausgemacht: keine Erinnerung nötig
       and k.aktiv and k.erinnerung_ok and k.anonymisiert_am is null and coalesce(btrim(k.email), '') <> ''
       and not exists (select 1 from kunde_nachricht n where n.typ = 'termin' and n.bezug = werkstatt_intern.termin_bezug(a.id, a.termin) and n.status = 'gesendet')
     order by a.termin limit least(greatest(coalesce(p_max, 30), 1), 100)
  loop
    insert into werkstatt_intern.termin_erinnert as t (auftrag_id, termin) values (z.id, z.termin)
      on conflict (auftrag_id, termin) do update set versuche = t.versuche + 1, am = now() where not t.erledigt and t.versuche < 3 and t.am < now() - interval '10 minutes';
    if found then l := l || jsonb_build_object('auftrag', z.id, 'termin', z.termin, 'anrede', z.anrede, 'vorname', z.vorname, 'nachname', z.nachname, 'firmenname', z.firmenname, 'email', z.email, 'kennzeichen', z.kennzeichen); end if;
  end loop;
  return jsonb_build_object('an', true, 'termine', l, 'firma', jsonb_build_object('name', f.name, 'telefon', f.telefon, 'email', f.email, 'strasse', f.strasse, 'plz', f.plz, 'ort', f.ort));
end $$;

/* Ergebnis eintragen: im Verlauf des Kunden steht, was rausging oder warum nicht */
create or replace function public.termin_erinnert_melden(p_auftrag uuid, p_termin timestamptz, p_empfaenger text, p_betreff text, p_text text, p_fehler text default null) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare t werkstatt_intern.termin_erinnert; a auftrag;
begin
  update werkstatt_intern.termin_erinnert set erledigt = p_fehler is null, am = now() where auftrag_id = p_auftrag and termin = p_termin and not erledigt returning * into t;
  if not found then return; end if;
  select * into a from auftrag where id = p_auftrag;
  insert into kunde_nachricht (kunde_id, fahrzeug_id, typ, bezug, kanal, empfaenger, betreff, text, status, fehler, erstellt_von)
    values (a.kunde_id, a.fahrzeug_id, 'termin', werkstatt_intern.termin_bezug(p_auftrag, p_termin), 'email', left(p_empfaenger, 300), left(p_betreff, 300), left(p_text, 5000), case when p_fehler is null then 'gesendet' else 'fehler' end, left(p_fehler, 300), 'automatisch');
end $$;

revoke all on function public.termine_erinnern_holen(int), public.termin_erinnert_melden(uuid, timestamptz, text, text, text, text) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on werkstatt_intern.termin_erinnert from anon, authenticated, service_role;
  revoke all on function public.termine_erinnern_holen(int), public.termin_erinnert_melden(uuid, timestamptz, text, text, text, text) from anon, authenticated;
  grant execute on function public.termine_erinnern_holen(int), public.termin_erinnert_melden(uuid, timestamptz, text, text, text, text) to service_role;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
