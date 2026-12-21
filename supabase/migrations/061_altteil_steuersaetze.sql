-- =====================================================================
--  061: Altteilsteuer und besondere Steuerfälle
--  * altteil_netto je Position: Wert des zurückgenommenen Altteils. Er erhöht nur die
--    Bemessungsgrundlage der Umsatzsteuer, nicht den Nettobetrag
--    (Tausch mit Baraufgabe, § 10 Abs. 2 UStG, Abschn. 10.5 Abs. 3 UStAE).
--  * artikel.austauschteil: Position bekommt automatisch 10 % als Altteilwert.
--  * ust_art: warum keine Umsatzsteuer berechnet wird (z. B. innergemeinschaftlich).
--  * firma.ust_saetze: auswählbare Steuersätze.
--  Bestehende Rechnungen und ihre Prüfsummen bleiben unverändert. Mehrfach ausführbar.
-- =====================================================================
alter table artikel add column if not exists austauschteil boolean not null default false;
alter table firma add column if not exists ust_saetze jsonb not null default '[19, 7, 0]'::jsonb;
do $$
declare t text;
begin
  foreach t in array array['auftragsposition', 'rechnungsposition'] loop
    execute format('alter table %I add column if not exists altteil_netto numeric(12,2)', t);
    execute format('alter table %I add column if not exists ust_art text', t);
    execute format('alter table %I drop constraint if exists %I', t, t || '_steuer_check');
    execute format($c$alter table %I add constraint %I check (
      (ust_art is null or (ust_art in ('ig', 'ausfuhr', 'rc', 'diff', 'durchlaufend') and ust_satz = 0))
      and (altteil_netto is null or (altteil_netto <> 0 and sign(altteil_netto) = sign(menge) and ust_art is null and coalesce(ust_satz, 19) > 0)))$c$, t, t || '_steuer_check');
  end loop;
end $$;

-- 10 % automatisch: beim Hinzufügen eines Austauschteils und wenn sich Preis oder Menge ändern
create or replace function trg_altteil() returns trigger
language plpgsql set search_path = public as $$
declare neu numeric := round(new.menge * new.einzelpreis_netto * (1 - new.rabatt_prozent / 100) * 0.1, 2);
begin
  if tg_op = 'INSERT' then
    if new.altteil_netto is null and new.ust_art is null and coalesce(new.ust_satz, 19) > 0 and neu <> 0
       and exists (select 1 from artikel where id = new.artikel_id and austauschteil) then
      new.altteil_netto := neu;
    end if;
  elsif new.altteil_netto is not null and new.altteil_netto = old.altteil_netto
        and old.altteil_netto = round(old.menge * old.einzelpreis_netto * (1 - old.rabatt_prozent / 100) * 0.1, 2) then
    new.altteil_netto := nullif(neu, 0);
  end if;
  return new;
end $$;
drop trigger if exists auftragsposition_altteil on auftragsposition;
create trigger auftragsposition_altteil before insert or update on auftragsposition for each row execute function trg_altteil();
-- Rechnung: beim Übernehmen aus dem Auftrag zählt dessen Wert, deshalb nur bei Änderungen
drop trigger if exists rechnungsposition_altteil on rechnungsposition;
create trigger rechnungsposition_altteil before update on rechnungsposition for each row execute function trg_altteil();

-- Prüfsumme: leere neue Felder zählen nicht mit, damit alte Rechnungen gültig bleiben
create or replace function rechnung_hash_berechnen(r rechnung) returns text
language sql stable set timezone = 'UTC' as $$
 select case r.hash_version
 when 1 then rechnung_hash_v1(r)
 when 2 then encode(sha256(convert_to(jsonb_build_object(
   'rechnung', to_jsonb(r) - 'hash' - 'pdf_pfad' - 'pdf_sha256',
   'positionen', coalesce((select jsonb_agg((to_jsonb(p) - 'altteil_netto' - 'ust_art')
        || jsonb_strip_nulls(jsonb_build_object('altteil_netto', p.altteil_netto, 'ust_art', p.ust_art)) order by p.pos)
      from rechnungsposition p where p.rechnung_id = r.id), '[]'::jsonb)
 )::text, 'UTF8')), 'hex') end
$$;

create or replace function rechnung_aus_auftrag(p_auftrag uuid) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  if exists (select 1 from rechnung r
              where r.auftrag_id = p_auftrag and r.typ = 'rechnung'
                and not exists (select 1 from rechnung s where s.storno_von_id = r.id)) then
    raise exception 'Für diesen Auftrag gibt es bereits eine (nicht stornierte) Rechnung.';
  end if;

  insert into rechnung (kunde_id, fahrzeug_id, auftrag_id, leistungsdatum, km_stand)
  select a.kunde_id, a.fahrzeug_id, a.id, coalesce(a.fertig_am::date, current_date), a.km_stand
    from auftrag a where a.id = p_auftrag
  returning id into v_id;
  if v_id is null then raise exception 'Auftrag nicht gefunden'; end if;

  insert into rechnungsposition (rechnung_id, pos, artikel_id, bezeichnung, menge, einheit,
                                 einzelpreis_netto, rabatt_prozent, ust_satz, ek_netto, altteil_netto, ust_art)
  select v_id, ap.pos, ap.artikel_id, ap.bezeichnung, ap.menge, ap.einheit,
         ap.einzelpreis_netto, ap.rabatt_prozent,
         coalesce(ap.ust_satz, ar.ust_satz, f.standard_ust),
         coalesce(ap.ek_netto, ar.ek_netto), ap.altteil_netto, ap.ust_art
    from auftragsposition ap
    cross join firma f
    left join artikel ar on ar.id = ap.artikel_id
   where ap.auftrag_id = p_auftrag;

  return v_id;
end $$;

create or replace function rechnung_stornieren(p_id uuid, p_grund text) returns rechnung
language plpgsql as $$
declare
  r     rechnung;
  v_neu uuid;
begin
  select * into r from rechnung where id = p_id for update;
  if not found then raise exception 'Rechnung nicht gefunden'; end if;
  if r.status <> 'festgeschrieben' then raise exception 'Entwürfe werden gelöscht, nicht storniert.'; end if;
  if r.typ <> 'rechnung' then raise exception 'Eine Storno-Rechnung kann nicht storniert werden.'; end if;
  if exists (select 1 from rechnung where storno_von_id = p_id) then
    raise exception 'Rechnung % ist bereits storniert.', r.rechnungsnr;
  end if;
  if coalesce(trim(p_grund), '') = '' then raise exception 'Bitte einen Stornogrund angeben.'; end if;

  insert into rechnung (typ, kunde_id, fahrzeug_id, auftrag_id, storno_von_id, storno_grund,
                        leistungsdatum, leistungszeitraum_bis, km_stand, kopftext)
  values ('storno', r.kunde_id, r.fahrzeug_id, r.auftrag_id, r.id, p_grund,
          r.leistungsdatum, r.leistungszeitraum_bis, r.km_stand,
          'Stornorechnung zu Rechnung ' || r.rechnungsnr || ' vom ' || to_char(r.rechnungsdatum, 'DD.MM.YYYY'))
  returning id into v_neu;

  insert into rechnungsposition (rechnung_id, pos, artikel_id, bezeichnung, menge, einheit,
                                 einzelpreis_netto, rabatt_prozent, ust_satz, ek_netto, altteil_netto, ust_art)
  select v_neu, pos, artikel_id, bezeichnung, -menge, einheit,
         einzelpreis_netto, rabatt_prozent, ust_satz, ek_netto, -altteil_netto, ust_art
    from rechnungsposition where rechnung_id = p_id;

  return rechnung_festschreiben(v_neu);
end $$;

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

  if r.typ = 'rechnung' and not f.kleinunternehmer
     and exists (select 1 from rechnungsposition where rechnung_id = p_id and ust_art in ('ig', 'rc')) then
    if nullif(trim((select ust_id from kunde where id = r.kunde_id)), '') is null then
      raise exception 'Ohne USt-IdNr. des Kunden ist eine steuerfreie EU-Lieferung oder Reverse Charge nicht möglich.';
    end if;
    if nullif(trim(f.ust_id), '') is null then raise exception 'Für diese Rechnung fehlt die eigene USt-IdNr. (Einstellungen).'; end if;
  end if;

  -- Nummer zuerst: sperrt den Nummernkreis und serialisiert damit auch die Hash-Kette
  v_nr := nummer_intern('rechnung');

  select hash, kette_nr into v_prev, v_kette
    from rechnung where kette_nr is not null
   order by kette_nr desc limit 1;
  v_kette := coalesce(v_kette, 0) + 1;

  -- Summen je Steuersatz (USt wird je Steuersatz gerundet)
  -- Altteilwert erhöht nur die Bemessungsgrundlage, nicht den Nettobetrag
  select coalesce(jsonb_agg(jsonb_build_object('ust_satz', s.satz, 'netto', s.netto, 'ust', s.ust)
                  || case when s.art is null then '{}'::jsonb else jsonb_build_object('art', s.art) end
                  || case when s.altteil = 0 then '{}'::jsonb else jsonb_build_object('altteil', s.altteil) end order by s.satz, s.art nulls first), '[]'::jsonb),
         coalesce(sum(s.netto), 0),
         coalesce(sum(s.ust), 0)
    into v_aufschl, v_netto, v_ust
    from (select x.satz, x.art, sum(x.betrag_netto) as netto, sum(x.altteil) as altteil,
                 round((sum(x.betrag_netto) + sum(x.altteil)) * x.satz / 100, 2) as ust
            from (select p.betrag_netto,
                         case when f.kleinunternehmer then 0 else p.ust_satz end as satz,
                         case when f.kleinunternehmer then null else p.ust_art end as art,
                         case when f.kleinunternehmer then 0 else coalesce(p.altteil_netto, 0) end as altteil
                    from rechnungsposition p where p.rechnung_id = p_id) x
           group by x.satz, x.art) s;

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

create or replace view v_export_rechnungen as
select r.rechnungsnr, r.typ, r.rechnungsdatum, r.leistungsdatum,
       r.kunde_snapshot ->> 'kundennr'    as kundennr,
       r.kunde_snapshot ->> 'anzeigename' as kunde,
       r.kunde_snapshot ->> 'ust_id'      as kunde_ust_id,
       p.pos, p.bezeichnung, p.menge, p.einheit, p.einzelpreis_netto, p.rabatt_prozent,
       p.ust_satz, p.betrag_netto,
       round((p.betrag_netto + case when r.kleinunternehmer then 0 else coalesce(p.altteil_netto, 0) end) * case when r.kleinunternehmer then 0 else p.ust_satz end / 100, 2) as ust_betrag,
       r.summe_netto, r.summe_ust, r.summe_brutto,
       (select rr.rechnungsnr from rechnung rr where rr.id = r.storno_von_id) as storno_zu,
       r.hash, r.festgeschrieben_am, r.festgeschrieben_von, p.altteil_netto, p.ust_art
  from rechnung r
  join rechnungsposition p on p.rechnung_id = r.id
 where r.status = 'festgeschrieben'
 order by r.kette_nr, p.pos;

create or replace function public.portal_rechnung(p_token uuid,p_rechnung uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('rechnung', (select jsonb_object_agg(key,value) from jsonb_each(to_jsonb(r)) where key in ('status','typ','rechnungsnr','rechnungsdatum','leistungsdatum','leistungszeitraum_bis','zahlungsziel','kopftext','fusstext','km_stand','festgeschrieben_am','storno_grund','kleinunternehmer','summe_netto','summe_ust','summe_brutto','ust_aufschluesselung')) || jsonb_build_object(
 'firma_snapshot',(select jsonb_object_agg(key,value) from jsonb_each(r.firma_snapshot) where key in ('name','strasse','plz','ort','telefon','email','web','steuernummer','ust_id','handelsregister','geschaeftsfuehrer','iban','bic','bank')),
 'kunde_snapshot',(select jsonb_object_agg(key,value) from jsonb_each(r.kunde_snapshot) where key in ('anrede','firmenname','vorname','nachname','strasse','plz','ort','land','ust_id','kundennr')),
 'fahrzeug_snapshot',(select jsonb_object_agg(key,value) from jsonb_each(r.fahrzeug_snapshot) where key in ('kennzeichen','marke','modell','fin'))),
 'positionen',coalesce((select jsonb_agg(jsonb_build_object('pos',p.pos,'bezeichnung',p.bezeichnung,'menge',p.menge,'einheit',p.einheit,'einzelpreis_netto',p.einzelpreis_netto,'rabatt_prozent',p.rabatt_prozent,'ust_satz',p.ust_satz,'betrag_netto',p.betrag_netto,'altteil_netto',p.altteil_netto,'ust_art',p.ust_art) order by p.pos) from rechnungsposition p where p.rechnung_id=r.id),'[]'::jsonb),
 'original',(select jsonb_build_object('rechnungsnr',o.rechnungsnr,'rechnungsdatum',o.rechnungsdatum) from rechnung o where o.id=r.storno_von_id and o.kunde_id=k.id))
 from rechnung r join kunde k on k.id=r.kunde_id where k.aktiv and k.portal_token=p_token and r.id=p_rechnung and r.status='festgeschrieben'
$$;
