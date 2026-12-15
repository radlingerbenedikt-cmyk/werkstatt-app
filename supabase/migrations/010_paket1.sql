-- =====================================================================
--  Paket 1: Geld reinholen und Geld sparen
--  1. Mahnwesen mit Stufen, Gebühren und Verzugszinsen (§ 288 BGB)
--  2. Skonto-Wächter für Lieferantenrechnungen
--  3. Reifen-Zusatzverkauf aus Profiltiefe und DOT der Einlagerung
--  4. Festpreis-Pakete (Ölwechsel, Klimaservice …) für Aufträge
--  Kann mehrfach ausgeführt werden.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Mahnwesen
-- ---------------------------------------------------------------------
alter table firma add column if not exists mahn_frist_tage int not null default 10;
alter table firma add column if not exists mahn_gebuehr_2 numeric(8,2) not null default 2.50;
alter table firma add column if not exists mahn_gebuehr_3 numeric(8,2) not null default 5.00;
alter table firma add column if not exists basiszinssatz numeric(5,2) not null default 1.52;   -- § 247 BGB, ändert sich 1.1. und 1.7.
alter table firma add column if not exists mahn_pauschale_b2b boolean not null default true;  -- 40 € nach § 288 Abs. 5 BGB

create table if not exists mahnung (
  id            uuid primary key default gen_random_uuid(),
  rechnung_id   uuid not null references rechnung(id),
  stufe         smallint not null check (stufe between 1 and 3),   -- 1 Zahlungserinnerung, 2 Mahnung, 3 letzte Mahnung
  datum         date not null default current_date,
  offen         numeric(12,2) not null,
  gebuehr       numeric(12,2) not null default 0,
  zinsen        numeric(12,2) not null default 0,
  zinssatz      numeric(5,2),
  pauschale     numeric(12,2) not null default 0,
  frist_bis     date not null,
  text          text,
  erstellt_am   timestamptz not null default now(),
  erstellt_von  text not null default app_benutzer()
);
create index if not exists mahnung_rechnung_idx on mahnung (rechnung_id, stufe);

drop trigger if exists mahnung_nur_anfuegen on mahnung;
create trigger mahnung_nur_anfuegen before update or delete on mahnung
  for each row execute function trg_nur_anfuegen();
drop trigger if exists mahnung_audit on mahnung;
create trigger mahnung_audit after insert on mahnung for each row execute function trg_audit();

-- Was ist bei welcher Rechnung als nächstes dran?
create or replace view v_mahnwesen as
select op.id as rechnung_id, op.rechnungsnr, op.rechnungsdatum, op.zahlungsziel, op.summe_brutto, op.bezahlt, op.offen,
       op.tage_ueberfaellig, r.kunde_id, op.kunde,
       coalesce(r.kunde_snapshot ->> 'typ', k.typ::text) as kunde_typ, k.email, coalesce(k.mobil, k.telefon) as telefon,
       m.stufe as letzte_stufe, m.datum as letzte_mahnung, m.frist_bis as letzte_frist,
       (select min(datum) from mahnung x where x.rechnung_id = op.id) as verzug_seit,
       (select coalesce(sum(gebuehr + pauschale), 0) from mahnung x where x.rechnung_id = op.id) as gebuehren_bisher,
       case when m.stufe is null then 1
            when m.frist_bis < current_date then m.stufe + 1
            else null end as naechste_stufe
  from v_offene_posten op
  join rechnung r on r.id = op.id
  join kunde k on k.id = r.kunde_id
  left join lateral (select stufe, datum, frist_bis from mahnung where rechnung_id = op.id order by stufe desc, erstellt_am desc limit 1) m on true
 where op.tage_ueberfaellig > 0 and op.offen > 0;

-- Versandprotokoll: Mahnungen
alter table rechnung_versand drop constraint if exists rechnung_versand_art_check;
alter table rechnung_versand add constraint rechnung_versand_art_check
  check (art in ('rechnung', 'storno', 'erinnerung', 'mahnung', 'test', 'annahme', 'freigabe', 'abholbereit', 'reifenangebot'));

-- ---------------------------------------------------------------------
-- 2. Skonto-Wächter
-- ---------------------------------------------------------------------
alter table lieferant add column if not exists skonto_prozent numeric(5,2);
alter table lieferant add column if not exists skonto_tage int;
alter table lieferant add column if not exists zahlungsziel_tage int;
alter table wareneingang add column if not exists skonto_prozent numeric(5,2);
alter table wareneingang add column if not exists skonto_bis date;

-- Zahlungsbedingungen (Skonto) dürfen auch nach dem Buchen noch eingetragen werden –
-- alles andere am gebuchten Wareneingang bleibt gesperrt.
create or replace function trg_wareneingang_schutz() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and old.status = 'gebucht' then
    raise exception 'Gebuchter Wareneingang % kann nicht gelöscht werden – Korrektur über Retoure/Korrekturbuchung.', old.nummer;
  end if;
  if tg_op = 'UPDATE' and old.status = 'gebucht'
     and (to_jsonb(new) - 'skonto_prozent' - 'skonto_bis') is distinct from (to_jsonb(old) - 'skonto_prozent' - 'skonto_bis') then
    raise exception 'Gebuchter Wareneingang % ist unveränderbar.', old.nummer;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create or replace view v_skonto as
select w.id, w.nummer, w.datum, w.rechnung_lieferant_nr, l.id as lieferant_id, l.name as lieferant, w.beleg_brutto,
       coalesce(w.skonto_prozent, l.skonto_prozent) as skonto_prozent,
       coalesce(w.skonto_bis, w.datum + l.skonto_tage) as skonto_bis,
       round(w.beleg_brutto * coalesce(w.skonto_prozent, l.skonto_prozent) / 100, 2) as skonto_betrag,
       w.beleg_brutto - round(w.beleg_brutto * coalesce(w.skonto_prozent, l.skonto_prozent) / 100, 2) as zahlbetrag,
       coalesce(w.skonto_bis, w.datum + l.skonto_tage) - current_date as tage_rest,
       coalesce(w.faellig_am, w.datum + l.zahlungsziel_tage) as faellig_am
  from wareneingang w
  join lieferant l on l.id = w.lieferant_id
 where w.beleg_brutto is not null and w.beleg_brutto > 0
   and coalesce(w.skonto_prozent, l.skonto_prozent) > 0
   and coalesce(w.skonto_bis, w.datum + l.skonto_tage) is not null
   and not exists (select 1 from bankumsatz b where b.wareneingang_id = w.id and b.status = 'zugeordnet');

-- ---------------------------------------------------------------------
-- 3. Reifen-Zusatzverkauf
-- ---------------------------------------------------------------------
alter table reifeneinlagerung add column if not exists angebot_am timestamptz;

-- DOT „2319“ = KW 23 / 2019 → Alter in Jahren
create or replace function dot_alter_jahre(p_dot text) returns numeric
language sql immutable as $$
  select case when right(regexp_replace(coalesce(p_dot, ''), '\D', '', 'g'), 4) ~ '^\d{4}$'
              and substr(right(regexp_replace(p_dot, '\D', '', 'g'), 4), 1, 2)::int between 1 and 53
    then round(((current_date - (make_date(2000 + right(regexp_replace(p_dot, '\D', '', 'g'), 2)::int, 1, 1)
                 + (substr(right(regexp_replace(p_dot, '\D', '', 'g'), 4), 1, 2)::int - 1) * 7)) / 365.25)::numeric, 1)
  end
$$;

create or replace view v_reifen_angebot as
select e.id, e.einlagerungsnr, e.kunde_id, k.anzeigename as kunde, k.email, coalesce(k.mobil, k.telefon) as telefon,
       e.fahrzeug_id, f.kennzeichen, e.saison, e.dimension, e.li_si, e.hersteller, e.profil, e.lagerplatz, e.dot,
       least(e.profil_vl, e.profil_vr, e.profil_hl, e.profil_hr) as profil_min,
       dot_alter_jahre(e.dot) as dot_jahre,
       case when e.saison = 'sommer' then 3.0 else 4.0 end as grenze_mm,
       concat_ws(' · ',
         case when least(e.profil_vl, e.profil_vr, e.profil_hl, e.profil_hr) < 1.6 then 'unter gesetzlichem Minimum (1,6 mm)'
              when least(e.profil_vl, e.profil_vr, e.profil_hl, e.profil_hr) < case when e.saison = 'sommer' then 3.0 else 4.0 end
              then 'Profil ' || replace(least(e.profil_vl, e.profil_vr, e.profil_hl, e.profil_hr)::text, '.', ',') || ' mm' end,
         case when dot_alter_jahre(e.dot) >= 6 then 'Reifen ' || floor(dot_alter_jahre(e.dot))::int || ' Jahre alt' end) as grund,
       (coalesce(least(e.profil_vl, e.profil_vr, e.profil_hl, e.profil_hr) < 1.6, false) or coalesce(dot_alter_jahre(e.dot) >= 8, false)) as dringend,
       e.angebot_am,
       (select count(*) from artikel a where a.aktiv and a.reifen_dimension = e.dimension) as passende_artikel
  from reifeneinlagerung e
  join kunde k on k.id = e.kunde_id
  left join fahrzeug f on f.id = e.fahrzeug_id
 where e.status = 'eingelagert'
   and (least(e.profil_vl, e.profil_vr, e.profil_hl, e.profil_hr) < case when e.saison = 'sommer' then 3.0 else 4.0 end
        or dot_alter_jahre(e.dot) >= 6);

-- ---------------------------------------------------------------------
-- 4. Festpreis-Pakete
-- ---------------------------------------------------------------------
create table if not exists paket (
  id               uuid primary key default gen_random_uuid(),
  name             text not null unique,
  beschreibung     text,
  festpreis_netto  numeric(12,2),        -- NULL = Einzelpreise der Positionen
  ust_satz         numeric(5,2) not null default 19,
  sort             int not null default 0,
  aktiv            boolean not null default true,
  erstellt_am      timestamptz not null default now()
);
create table if not exists paket_position (
  id                 uuid primary key default gen_random_uuid(),
  paket_id           uuid not null references paket(id) on delete cascade,
  pos                int not null,
  artikel_id         uuid references artikel(id),
  bezeichnung        text not null,
  menge              numeric(12,3) not null default 1,
  einheit            text not null default 'Stk',
  einzelpreis_netto  numeric(12,4)       -- NULL = VK des Artikels bzw. Stundensatz
);
create index if not exists paket_position_paket_idx on paket_position (paket_id, pos);

do $$
declare t text;
begin
  foreach t in array array['paket', 'paket_position'] loop
    execute format('drop trigger if exists %I on %I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function trg_audit()', t || '_audit', t);
  end loop;
end $$;

-- Paket in einen Auftrag übernehmen. Festpreis: eine Zeile mit dem Preis,
-- die enthaltenen Teile mit 0 € (damit Lager und Wareneinsatz stimmen).
create or replace function paket_einfuegen(p_auftrag uuid, p_paket uuid) returns int
language plpgsql as $$
declare
  a  auftrag;
  pk paket;
  pp record;
  v_pos int;
  v_n int := 0;
  v_preis numeric;
  v_stunde numeric;
begin
  select * into a from auftrag where id = p_auftrag;
  if not found then raise exception 'Auftrag nicht gefunden'; end if;
  if a.status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Auftrag ist abgeschlossen'; end if;
  select * into pk from paket where id = p_paket and aktiv;
  if not found then raise exception 'Paket nicht gefunden'; end if;
  select stundensatz_netto into v_stunde from firma limit 1;
  select coalesce(max(pos), 0) into v_pos from auftragsposition where auftrag_id = p_auftrag;

  if pk.festpreis_netto is not null then
    v_pos := v_pos + 1;
    insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz)
    values (p_auftrag, v_pos, pk.name || coalesce(' – ' || pk.beschreibung, ''), 1, 'pausch.', pk.festpreis_netto, pk.ust_satz);
    v_n := 1;
  end if;

  for pp in select x.*, ar.ek_netto as ar_ek, ar.ust_satz as ar_ust
              from paket_position x left join artikel ar on ar.id = x.artikel_id
             where x.paket_id = p_paket order by x.pos loop
    if pk.festpreis_netto is not null then
      v_preis := 0;
    elsif pp.einzelpreis_netto is not null then
      v_preis := pp.einzelpreis_netto;
    elsif pp.artikel_id is not null then
      v_preis := vk_preis(pp.artikel_id, a.kunde_id);
    elsif lower(pp.einheit) in ('std', 'h') then
      v_preis := coalesce(v_stunde, 0);
    else
      v_preis := 0;
    end if;
    v_pos := v_pos + 1;
    insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz)
    values (p_auftrag, v_pos, pp.artikel_id,
            case when pk.festpreis_netto is not null then 'inkl. ' || pp.bezeichnung else pp.bezeichnung end,
            pp.menge, pp.einheit, v_preis, pp.ar_ek, coalesce(pp.ar_ust, pk.ust_satz));
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ---------------------------------------------------------------------
-- Supabase-Rechte
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    foreach t in array array['mahnung', 'paket', 'paket_position'] loop
      execute format('alter table %I enable row level security', t);
      if not exists (select 1 from pg_policies where tablename = t and policyname = t || '_angemeldet') then
        execute format('create policy %I on %I for all to authenticated using (true) with check (true)', t || '_angemeldet', t);
      end if;
      execute format('revoke all on %I from anon', t);
    end loop;
    revoke update, delete, truncate on mahnung from authenticated;
  end if;
end $$;
