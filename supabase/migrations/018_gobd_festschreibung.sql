-- 018: Festschreibung, Nummernvergabe und versionierte Hash-Kette.
-- Historische Hashes bleiben unverändert. PDF-Archivmetadaten bleiben separat.
begin;
alter table rechnung add column if not exists hash_version integer not null default 1;


create or replace function nummer_intern(p_typ text) returns text
language plpgsql security definer set search_path = public as $$
declare
  r      nummernkreis;
  v_jahr int := extract(year from current_date)::int;
  v_nr   bigint;
begin
  select * into r from nummernkreis where typ = p_typ for update;
  if not found then
    raise exception 'Nummernkreis "%" existiert nicht', p_typ;
  end if;
  if r.jahresbezogen and r.jahr is distinct from v_jahr then
    r.jahr := v_jahr;
    r.naechste_nr := 1;
  end if;
  v_nr := r.naechste_nr;
  update nummernkreis set naechste_nr = v_nr + 1, jahr = r.jahr where typ = p_typ;
  return r.praefix
      || case when r.jahresbezogen then v_jahr::text || '-' else '' end
      || lpad(v_nr::text, greatest(r.stellen, length(v_nr::text)), '0');
end $$;

create or replace function naechste_nummer(p_typ text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_typ = 'rechnung' then raise exception 'Rechnungsnummern nur bei Festschreibung.'; end if;
  return nummer_intern(p_typ);
end $$;

create or replace function rechnung_hash_v1(r rechnung) returns text
language sql stable as $$
  select encode(sha256(convert_to(concat_ws('|',
    r.kette_nr, coalesce(r.hash_vorher, 'START'), r.rechnungsnr, r.typ,
    r.rechnungsdatum, r.leistungsdatum, r.leistungszeitraum_bis, r.storno_von_id,
    r.kunde_id, r.kunde_snapshot::text, r.firma_snapshot::text,
    r.summe_netto, r.summe_ust, r.summe_brutto, r.ust_aufschluesselung::text,
    (select string_agg(concat_ws(';', p.pos, p.artikel_id, p.bezeichnung, p.menge, p.einheit,
                                 p.einzelpreis_netto, p.rabatt_prozent, p.ust_satz, p.betrag_netto),
                       '#' order by p.pos)
       from rechnungsposition p where p.rechnung_id = r.id)
  ), 'UTF8')), 'hex')
$$;

create or replace function rechnung_hash_berechnen(r rechnung) returns text
language sql stable set timezone = 'UTC' as $$
 select case r.hash_version
 when 1 then rechnung_hash_v1(r)
 when 2 then encode(sha256(convert_to(jsonb_build_object(
   'rechnung', to_jsonb(r) - 'hash' - 'pdf_pfad' - 'pdf_sha256',
   'positionen', coalesce((select jsonb_agg(to_jsonb(p) order by p.pos)
      from rechnungsposition p where p.rechnung_id = r.id), '[]'::jsonb)
 )::text, 'UTF8')), 'hex') end
$$;

create or replace function rechnung_festschreiben(p_id uuid) returns rechnung
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r           rechnung;
  f           firma;
  v_nr        text;
  v_prev      text;
  v_kette     bigint;
  v_netto     numeric(12,2);
  v_ust       numeric(12,2);
  v_aufschl   jsonb;
  v_kunde     jsonb;
  v_fahrzeug  jsonb;
  v_ziel      int;
begin
  select * into r from rechnung where id = p_id for update;
  if not found then raise exception 'Rechnung nicht gefunden'; end if;
  if r.status <> 'entwurf' then raise exception 'Rechnung % ist bereits festgeschrieben', r.rechnungsnr; end if;
  if not exists (select 1 from rechnungsposition where rechnung_id = p_id) then
    raise exception 'Rechnung hat keine Positionen';
  end if;
  if r.leistungsdatum is null then
    raise exception 'Leistungsdatum fehlt (Pflichtangabe nach § 14 UStG)';
  end if;
  select * into f from firma where id = 1;
  if not found then raise exception 'Firmendaten fehlen (Tabelle firma)'; end if;

  -- Nummer zuerst: sperrt den Nummernkreis und serialisiert damit auch die Hash-Kette
  v_nr := nummer_intern('rechnung');

  select hash, kette_nr into v_prev, v_kette
    from rechnung where kette_nr is not null
   order by kette_nr desc limit 1;
  v_kette := coalesce(v_kette, 0) + 1;

  -- Summen je Steuersatz (USt wird je Steuersatz gerundet)
  select coalesce(jsonb_agg(jsonb_build_object('ust_satz', s.satz, 'netto', s.netto, 'ust', s.ust) order by s.satz), '[]'::jsonb),
         coalesce(sum(s.netto), 0),
         coalesce(sum(s.ust), 0)
    into v_aufschl, v_netto, v_ust
    from (select case when f.kleinunternehmer then 0 else p.ust_satz end as satz,
                 sum(p.betrag_netto) as netto,
                 round(sum(p.betrag_netto) * (case when f.kleinunternehmer then 0 else p.ust_satz end) / 100, 2) as ust
            from rechnungsposition p
           where p.rechnung_id = p_id
           group by 1) s;

  -- Snapshots (Storno übernimmt die Kundendaten der Originalrechnung)
  if r.typ = 'storno' then
    select kunde_snapshot, fahrzeug_snapshot into v_kunde, v_fahrzeug
      from rechnung where id = r.storno_von_id;
  else
    select to_jsonb(k) - 'erstellt_am' - 'notiz' into v_kunde from kunde k where k.id = r.kunde_id;
    select to_jsonb(fz) - 'erstellt_am' - 'notiz' into v_fahrzeug from fahrzeug fz where fz.id = r.fahrzeug_id;
  end if;
  select coalesce(zahlungsziel_tage, f.standard_zahlungsziel_tage) into v_ziel from kunde where id = r.kunde_id;

  perform set_config('app.festschreiben', 'an', true);

  update rechnung set
    status               = 'festgeschrieben',
    hash_version         = 2,
    rechnungsnr          = v_nr,
    rechnungsdatum       = current_date,
    zahlungsziel         = coalesce(r.zahlungsziel, current_date + v_ziel),
    firma_snapshot       = to_jsonb(f) - 'geaendert_am',
    kunde_snapshot       = v_kunde,
    fahrzeug_snapshot    = v_fahrzeug,
    summe_netto          = v_netto,
    summe_ust            = v_ust,
    summe_brutto         = v_netto + v_ust,
    ust_aufschluesselung = v_aufschl,
    kleinunternehmer     = f.kleinunternehmer,
    kette_nr             = v_kette,
    hash_vorher          = v_prev,
    festgeschrieben_am   = now(),
    festgeschrieben_von  = app_benutzer()
  where id = p_id
  returning * into r;          -- Hash wird im Trigger berechnet

  perform set_config('app.festschreiben', '', true);

  -- Lager: Verkauf bucht ab, Storno bucht zurück (Menge ist dort negativ)
  insert into lagerbewegung (artikel_id, menge, art, ek_netto, rechnung_id)
  select p.artikel_id, -p.menge,
         case when r.typ = 'storno' then 'storno'::bewegungsart else 'verkauf'::bewegungsart end,
         p.ek_netto, p_id
    from rechnungsposition p
    join artikel a on a.id = p.artikel_id and a.bestandsgefuehrt
   where p.rechnung_id = p_id;

  -- Auftragsstatus nachziehen
  if r.auftrag_id is not null then
    update auftrag
       set status = case when r.typ = 'storno' then 'fertig'::auftragsstatus else 'abgerechnet'::auftragsstatus end
     where id = r.auftrag_id;
  end if;

  return r;
end $$;

create or replace function trg_rechnung_schutz() returns trigger
language plpgsql as $$
declare
  v_darf boolean := coalesce(current_setting('app.festschreiben', true), '') = 'an'
    and current_user = (select pg_get_userbyid(proowner) from pg_proc where oid = 'public.rechnung_festschreiben(uuid)'::regprocedure);
begin
  if tg_op = 'DELETE' then
    if old.status = 'festgeschrieben' then
      raise exception 'GoBD: Rechnung % ist festgeschrieben und darf nicht gelöscht werden – bitte stornieren.', old.rechnungsnr;
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'entwurf' or new.rechnungsnr is not null or new.hash is not null or new.kette_nr is not null or new.hash_vorher is not null then
      raise exception 'Neue Rechnungen müssen als Entwurf ohne Nummer angelegt werden.';
    end if;
    return new;
  end if;

  -- UPDATE
  if old.status = 'festgeschrieben' then
    -- einzige erlaubte Änderung: PDF einmalig ablegen
    if old.pdf_sha256 is null and new.pdf_sha256 is not null
       and (to_jsonb(new) - 'pdf_pfad' - 'pdf_sha256') = (to_jsonb(old) - 'pdf_pfad' - 'pdf_sha256') then
      return new;
    end if;
    raise exception 'GoBD: Rechnung % ist festgeschrieben und unveränderbar.', old.rechnungsnr;
  end if;

  -- Entwurf -> Festschreiben nur über rechnung_festschreiben()
  if (new.status = 'festgeschrieben' or new.rechnungsnr is not null or new.kette_nr is not null or new.hash is not null or new.hash_vorher is not null) and not v_darf then
    raise exception 'Festschreiben nur über die Funktion rechnung_festschreiben().';
  end if;

  if new.status = 'festgeschrieben' then
    new.hash := rechnung_hash_berechnen(new);
  end if;
  return new;
end $$;

create or replace function trg_rechnungsposition_schutz() returns trigger
language plpgsql as $$
declare v_alt uuid; v_neu uuid; r record;
begin
  if tg_op <> 'INSERT' then v_alt := old.rechnung_id; end if;
  if tg_op <> 'DELETE' then v_neu := new.rechnung_id; end if;
  for r in select id, status from rechnung where id in (v_alt, v_neu) order by id for update loop
    if r.status = 'festgeschrieben' then
      raise exception 'GoBD: Positionen einer festgeschriebenen Rechnung sind unveränderbar.';
    end if;
  end loop;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create or replace function pruefe_hashkette()
returns table (kette_nr bigint, rechnungsnr text, problem text)
language sql stable as $$
  with k as (
    select r.id, r.kette_nr, r.rechnungsnr, r.hash, r.hash_vorher,
           lag(r.hash) over (order by r.kette_nr) as hash_davor,
           lag(r.kette_nr) over (order by r.kette_nr) as nr_davor
      from rechnung r where r.status = 'festgeschrieben'
  )
  select k.kette_nr, k.rechnungsnr, 'Inhalt verändert (Hash stimmt nicht)'
    from k join rechnung r on r.id = k.id
   where k.hash is distinct from rechnung_hash_berechnen(r)
  union all
  select k.kette_nr, k.rechnungsnr, 'Verkettung gebrochen (Vorgänger-Hash passt nicht)'
    from k where k.hash_vorher is distinct from k.hash_davor
  union all
  select k.kette_nr, k.rechnungsnr, 'Lücke in der Kette (Rechnung fehlt)'
    from k where k.kette_nr is distinct from coalesce(k.nr_davor, 0) + 1
  order by 1
$$;

revoke execute on function nummer_intern(text), rechnung_festschreiben(uuid) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function nummer_intern(text), rechnung_festschreiben(uuid) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke execute on function nummer_intern(text) from authenticated;
    grant execute on function rechnung_festschreiben(uuid) to authenticated;
  end if;
end $$;
commit;
