-- =====================================================================
--  060: Leihwagen, Miet-/Leihverträge, Unfallakte, Versicherungsdokumente
--  * leihwagen, leihvertrag (Reservierung → Ausgabe → Rücknahme), Fotos
--  * keine Doppelbelegung, unterschriebene Verträge sind unveränderbar
--  * unfall: Schadendaten je Auftrag
--  * dokument_vorlage (änderbar) und dokument (unterschrieben = fest;
--    speichert den Wortlaut, spätere Vorlagenänderungen wirken nicht zurück)
--  Mehrfach ausführbar; geänderte Vorlagen werden nicht überschrieben.
-- =====================================================================
insert into nummernkreis (typ, praefix, jahresbezogen, stellen) values ('leihvertrag', 'LV-', true, 4)
on conflict (typ) do nothing;

create table if not exists leihwagen (
  id                uuid primary key default gen_random_uuid(),
  kennzeichen       text not null check (length(trim(kennzeichen)) between 2 and 15),
  marke             text,
  modell            text,
  fin               text check (fin is null or length(fin) = 17),
  kraftstoff        text,
  km_stand          int not null default 0 check (km_stand >= 0),
  tank              int check (tank between 0 and 8),
  schaeden          text,
  naechste_hu       date,
  versicherung      text,
  vermietfahrzeug   boolean not null default false,   -- als Selbstfahrervermietfahrzeug zugelassen/versichert
  tagessatz_brutto  numeric(10,2) not null default 0 check (tagessatz_brutto >= 0),
  km_frei_tag       int check (km_frei_tag >= 0),
  mehrkm_brutto     numeric(10,2) not null default 0 check (mehrkm_brutto >= 0),
  kaution           numeric(10,2) not null default 0 check (kaution >= 0),
  selbstbeteiligung numeric(10,2) check (selbstbeteiligung >= 0),
  notiz             text,
  aktiv             boolean not null default true,
  erstellt_am       timestamptz not null default now()
);
create unique index if not exists leihwagen_kennzeichen_idx on leihwagen (upper(regexp_replace(kennzeichen, '[\s-]', '', 'g'))) where aktiv;

create table if not exists leihvertrag (
  id                  uuid primary key default gen_random_uuid(),
  nummer              text not null unique default naechste_nummer('leihvertrag'),
  leihwagen_id        uuid not null references leihwagen(id),
  kunde_id            uuid not null references kunde(id),
  auftrag_id          uuid references auftrag(id),
  art                 text not null default 'leihe' check (art in ('leihe', 'miete')),
  status              text not null default 'reserviert' check (status in ('reserviert', 'ausgegeben', 'zurueck', 'storniert')),
  von                 timestamptz not null,
  bis                 timestamptz not null,
  verlaengert_bis     timestamptz,
  fahrer_name         text,
  fahrer_geburtsdatum date,
  fuehrerschein_nr    text,
  fuehrerschein_geprueft_am timestamptz,
  tagessatz_brutto    numeric(10,2) not null default 0 check (tagessatz_brutto >= 0),
  km_frei_tag         int check (km_frei_tag >= 0),
  mehrkm_brutto       numeric(10,2) not null default 0 check (mehrkm_brutto >= 0),
  kaution             numeric(10,2) not null default 0 check (kaution >= 0),
  selbstbeteiligung   numeric(10,2) check (selbstbeteiligung >= 0),
  bedingungen         text,
  stand               jsonb,                     -- Kunde/Fahrzeug, wie sie bei der Unterschrift waren
  ausgabe_am          timestamptz,
  ausgabe_km          int check (ausgabe_km >= 0),
  ausgabe_tank        int check (ausgabe_tank between 0 and 8),
  ausgabe_schaeden    text,
  unterschrift        text,
  unterschrift_name   text,
  rueckgabe_am        timestamptz,
  rueckgabe_km        int check (rueckgabe_km >= 0),
  rueckgabe_tank      int check (rueckgabe_tank between 0 and 8),
  rueckgabe_schaeden  text,
  rueckgabe_unterschrift      text,
  rueckgabe_unterschrift_name text,
  auftragsposition_id uuid references auftragsposition(id) on delete set null,
  notiz               text,
  erstellt_am         timestamptz not null default now(),
  check (bis > von),
  check (verlaengert_bis is null or verlaengert_bis > bis)
);
create index if not exists leihvertrag_wagen_idx on leihvertrag (leihwagen_id, von);
create index if not exists leihvertrag_auftrag_idx on leihvertrag (auftrag_id);
create index if not exists leihvertrag_kunde_idx on leihvertrag (kunde_id);
create unique index if not exists leihvertrag_unterwegs_idx on leihvertrag (leihwagen_id) where status = 'ausgegeben';

create table if not exists leihvertrag_foto (
  id             uuid primary key default gen_random_uuid(),
  leihvertrag_id uuid not null references leihvertrag(id) on delete cascade,
  phase          text not null check (phase in ('ausgabe', 'rueckgabe')),
  bild           text not null check (length(bild) < 3000000),
  erstellt_am    timestamptz not null default now()
);
create index if not exists leihvertrag_foto_idx on leihvertrag_foto (leihvertrag_id);

create or replace function trg_leihvertrag_pruefen() returns trigger
language plpgsql set search_path = public as $$
declare w leihwagen; n text; frei text[];
begin
  if tg_op = 'DELETE' then
    if old.status <> 'reserviert' then raise exception 'Vertrag % kann nicht gelöscht werden.', old.nummer; end if;
    return old;
  end if;
  select * into w from leihwagen where id = new.leihwagen_id for update;   -- Belegung je Wagen nacheinander prüfen

  if tg_op = 'INSERT' then
    if new.status <> 'reserviert' then raise exception 'Neue Verträge beginnen als Reservierung.'; end if;
    if not w.aktiv then raise exception 'Leihwagen % ist nicht mehr aktiv.', w.kennzeichen; end if;
  else
    if old.status <> new.status and (old.status, new.status) not in (('reserviert', 'ausgegeben'), ('reserviert', 'storniert'), ('ausgegeben', 'zurueck')) then
      raise exception 'Vertrag %: Wechsel von „%“ zu „%“ ist nicht möglich.', old.nummer, old.status, new.status;
    end if;
    if old.status <> 'reserviert' then
      frei := array['notiz', 'auftragsposition_id'];
      if old.status = 'ausgegeben' then
        frei := frei || array['status', 'verlaengert_bis', 'auftrag_id', 'rueckgabe_am', 'rueckgabe_km', 'rueckgabe_tank', 'rueckgabe_schaeden',
                              'rueckgabe_unterschrift', 'rueckgabe_unterschrift_name'];
      end if;
      if (to_jsonb(new) - frei) is distinct from (to_jsonb(old) - frei) then
        raise exception 'Vertrag % ist unterschrieben und kann nicht mehr geändert werden.', old.nummer;
      end if;
    end if;
  end if;

  if new.status = 'ausgegeben' and (tg_op = 'INSERT' or old.status = 'reserviert') then
    if new.unterschrift is null or nullif(trim(new.unterschrift_name), '') is null then raise exception 'Unterschrift und Name fehlen.'; end if;
    if new.fuehrerschein_geprueft_am is null then raise exception 'Führerschein muss vor der Ausgabe geprüft sein.'; end if;
    if nullif(trim(new.fahrer_name), '') is null then raise exception 'Fahrer fehlt.'; end if;
    if new.ausgabe_km is null or new.ausgabe_km < w.km_stand then raise exception 'km-Stand bei Ausgabe muss mindestens % sein.', w.km_stand; end if;
    if new.art = 'miete' and new.tagessatz_brutto <= 0 then raise exception 'Bei Miete fehlt der Tagessatz.'; end if;
    new.ausgabe_am := coalesce(new.ausgabe_am, now());
    select l.nummer into n from leihvertrag l where l.leihwagen_id = new.leihwagen_id and l.id <> new.id and l.status = 'ausgegeben';
    if found then raise exception 'Der Wagen ist noch unterwegs (Vertrag %).', n; end if;
  end if;
  if new.status = 'zurueck' and old.status = 'ausgegeben' then
    if new.rueckgabe_km is null or new.rueckgabe_km < old.ausgabe_km then raise exception 'km-Stand bei Rückgabe muss mindestens % sein.', old.ausgabe_km; end if;
    new.rueckgabe_am := coalesce(new.rueckgabe_am, now());
    if new.rueckgabe_am < old.ausgabe_am then raise exception 'Rückgabe liegt vor der Ausgabe.'; end if;
  end if;

  -- Belegung: überfällige Wagen gelten als belegt, bis sie zurück sind
  if new.status in ('reserviert', 'ausgegeben')
     and (tg_op = 'INSERT' or (new.leihwagen_id, new.von, new.bis, new.verlaengert_bis) is distinct from (old.leihwagen_id, old.von, old.bis, old.verlaengert_bis)) then
    select l.nummer into n from leihvertrag l
     where l.leihwagen_id = new.leihwagen_id and l.id <> new.id and l.status in ('reserviert', 'ausgegeben')
       and l.von < coalesce(new.verlaengert_bis, new.bis)
       and case when l.status = 'ausgegeben' then greatest(coalesce(l.verlaengert_bis, l.bis), now()) else l.bis end > new.von
     order by l.von limit 1;
    if found then raise exception '% ist in diesem Zeitraum schon vergeben (Vertrag %).', w.kennzeichen, n; end if;
  end if;
  return new;
end $$;
drop trigger if exists leihvertrag_pruefen on leihvertrag;
create trigger leihvertrag_pruefen before insert or update or delete on leihvertrag for each row execute function trg_leihvertrag_pruefen();

-- km, Tank und Schäden am Wagen nachführen
create or replace function trg_leihvertrag_wagen() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = old.status then return null; end if;
  if new.status = 'ausgegeben' then update leihwagen set km_stand = new.ausgabe_km, tank = new.ausgabe_tank where id = new.leihwagen_id;
  elsif new.status = 'zurueck' then
    update leihwagen set km_stand = new.rueckgabe_km, tank = new.rueckgabe_tank, schaeden = new.rueckgabe_schaeden where id = new.leihwagen_id;
  end if;
  return null;
end $$;
drop trigger if exists leihvertrag_wagen on leihvertrag;
create trigger leihvertrag_wagen after update on leihvertrag for each row execute function trg_leihvertrag_wagen();

create or replace function trg_leihvertrag_foto_schutz() returns trigger
language plpgsql set search_path = public as $$
declare s text;
begin
  if tg_op = 'UPDATE' then raise exception 'Übergabefotos können nicht geändert werden.'; end if;
  select status into s from leihvertrag where id = coalesce(new.leihvertrag_id, old.leihvertrag_id);
  if tg_op = 'DELETE' then
    if s is not null and s not in ('reserviert', 'storniert') and not (s = 'ausgegeben' and old.phase = 'rueckgabe') then raise exception 'Übergabefotos eines unterschriebenen Vertrags bleiben erhalten.'; end if;
    return old;
  end if;
  if not ((new.phase = 'ausgabe' and s = 'reserviert') or (new.phase = 'rueckgabe' and s = 'ausgegeben')) then
    raise exception 'Fotos nur vor der jeweiligen Unterschrift.';
  end if;
  return new;
end $$;
drop trigger if exists leihvertrag_foto_schutz on leihvertrag_foto;
create trigger leihvertrag_foto_schutz before insert or update or delete on leihvertrag_foto for each row execute function trg_leihvertrag_foto_schutz();

-- Miete: angefangene 24 Stunden zählen als Tag, 1 Stunde Kulanz
create or replace function leihvertrag_kosten(p_id uuid) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('tage', t.tage, 'km', t.km, 'mehr_km', t.mehr,
           'miete_brutto', case when v.art = 'miete' then t.tage * v.tagessatz_brutto else 0 end,
           'mehrkm_brutto', case when v.art = 'miete' then t.mehr * v.mehrkm_brutto else 0 end,
           'gesamt_brutto', case when v.art = 'miete' then t.tage * v.tagessatz_brutto + t.mehr * v.mehrkm_brutto else 0 end)
    from leihvertrag v
    cross join lateral (select greatest(1, ceil((extract(epoch from v.rueckgabe_am - v.ausgabe_am) - 3600) / 86400))::int as tage, v.rueckgabe_km - v.ausgabe_km as km) x
    cross join lateral (select x.tage, x.km, case when v.km_frei_tag is null then 0 else greatest(0, x.km - x.tage * v.km_frei_tag) end as mehr) t
   where v.id = p_id and v.status = 'zurueck'
$$;

create or replace function leihvertrag_berechnen(p_id uuid) returns uuid
language plpgsql volatile set search_path = public as $$
declare v leihvertrag; k jsonb; ust numeric; pid uuid; p int; a auftrag; kz text;
begin
  select * into v from leihvertrag where id = p_id for update;
  if not found or v.status <> 'zurueck' or v.art <> 'miete' then raise exception 'Berechnen geht erst nach der Rückgabe eines Mietvertrags.'; end if;
  if v.auftragsposition_id is not null then raise exception 'Vertrag % ist schon berechnet.', v.nummer; end if;
  if v.auftrag_id is null then raise exception 'Vertrag % gehört zu keinem Auftrag.', v.nummer; end if;
  select * into a from auftrag where id = v.auftrag_id for update;
  if a.status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Auftrag % ist schon abgerechnet oder storniert.', a.auftragsnr; end if;
  k := leihvertrag_kosten(p_id);
  select case when kleinunternehmer then 0 else standard_ust end into ust from firma limit 1;
  ust := coalesce(ust, 19);
  select kennzeichen into kz from leihwagen where id = v.leihwagen_id;
  select coalesce(max(pos), 0) into p from auftragsposition where auftrag_id = a.id;
  insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz)
  values (a.id, p + 1, 'Mietwagen ' || kz || ' (' || v.nummer || ')', (k ->> 'tage')::numeric, 'Tag', round(v.tagessatz_brutto / (1 + ust / 100), 4), ust)
  returning id into pid;
  if (k ->> 'mehrkm_brutto')::numeric > 0 then
    insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz)
    values (a.id, p + 2, 'Mietwagen ' || kz || ': Mehrkilometer', (k ->> 'mehr_km')::numeric, 'km', round(v.mehrkm_brutto / (1 + ust / 100), 4), ust);
  end if;
  update leihvertrag set auftragsposition_id = pid where id = p_id;
  return pid;
end $$;

-- ---------- Unfallakte ----------
create table if not exists unfall (
  id                  uuid primary key default gen_random_uuid(),
  auftrag_id          uuid not null unique references auftrag(id),
  art                 text not null default 'haftpflicht' check (art in ('haftpflicht', 'vollkasko', 'teilkasko')),
  unfall_am           date,
  unfall_ort          text,
  hergang             text,
  polizei_az          text,
  versicherung        text,
  versicherung_email  text,
  schadennummer       text,
  versicherungsnr     text,
  gegner_name         text,
  gegner_kennzeichen  text,
  gutachter           text,
  gutachten_nr        text,
  anwalt              text,
  selbstbeteiligung   numeric(10,2) check (selbstbeteiligung >= 0),
  vorsteuerabzug      boolean not null default false,
  erstellt_am         timestamptz not null default now()
);

create table if not exists dokument_vorlage (
  id            text primary key,
  titel         text not null,
  bereich       text not null check (bereich in ('unfall', 'leihwagen')),
  text          text not null,
  unterschrift  boolean not null default true,
  geprueft_am   date,                              -- von dir / deinem Anwalt freigegeben
  sort          int not null default 100,
  aktiv         boolean not null default true
);

create table if not exists dokument (
  id                 uuid primary key default gen_random_uuid(),
  auftrag_id         uuid not null references auftrag(id),
  vorlage_id         text references dokument_vorlage(id),
  titel              text not null,
  text               text not null,
  unterschrift       text,
  unterschrift_name  text,
  unterschrieben_am  timestamptz,
  widerrufen_am      timestamptz,
  erstellt_am        timestamptz not null default now(),
  check ((unterschrift is null) = (unterschrieben_am is null))
);
create index if not exists dokument_auftrag_idx on dokument (auftrag_id, erstellt_am desc);

create or replace function trg_dokument_schutz() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.unterschrieben_am is not null then
    if tg_op = 'DELETE' then raise exception 'Unterschriebene Dokumente werden nicht gelöscht (nur widerrufen).'; end if;
    if (to_jsonb(new) - 'widerrufen_am') is distinct from (to_jsonb(old) - 'widerrufen_am') or old.widerrufen_am is not null then
      raise exception 'Unterschriebene Dokumente können nicht geändert werden.';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists dokument_schutz on dokument;
create trigger dokument_schutz before update or delete on dokument for each row execute function trg_dokument_schutz();

do $$
declare t text;
begin
  foreach t in array array['leihwagen', 'leihvertrag', 'unfall', 'dokument', 'dokument_vorlage'] loop
    execute format('drop trigger if exists %I on %I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function trg_audit()', t || '_audit', t);
  end loop;
end $$;

-- Dokumente per E-Mail an die Versicherung (eigene Versandart im Protokoll)
alter table rechnung_versand drop constraint if exists rechnung_versand_art_check;
alter table rechnung_versand add constraint rechnung_versand_art_check
  check (art in ('rechnung', 'storno', 'erinnerung', 'mahnung', 'test', 'annahme', 'freigabe', 'abholbereit', 'reifenangebot', 'portal', 'chat', 'assistent', 'dokument'));

-- ---------- Vorlagen (Entwürfe – vor dem Einsatz rechtlich prüfen lassen) ----------
insert into dokument_vorlage (id, titel, bereich, sort, unterschrift, text) values
('abtretung', 'Abtretung Reparaturkosten (Haftpflichtschaden)', 'unfall', 10, true,
'## Schadenfall
Unfall vom {{unfall_datum}} in {{unfall_ort}}
Mein Fahrzeug: {{fahrzeug}}, Kennzeichen {{kennzeichen}}, FIN {{fin}}
Fahrzeug des Unfallgegners: Kennzeichen {{gegner_kennzeichen}}, Halter/Fahrer {{gegner}}
Haftpflichtversicherung des Unfallgegners: {{versicherung}}, Schadennummer {{schadennummer}}
## Abtretung
Ich, {{kunde}}, {{kunde_adresse}}, trete meinen Anspruch gegen Halter, Fahrer und Haftpflichtversicherung des oben genannten gegnerischen Fahrzeugs auf Erstattung der Reparaturkosten erfüllungshalber an {{firma}}, {{firma_adresse}}, ab. Die Abtretung gilt nur für die Reparaturkosten und nur bis zur Höhe des Rechnungsbetrags der Werkstatt zum Auftrag {{auftrag}}.
Nicht abgetreten sind alle übrigen Ansprüche, insbesondere Wertminderung, Nutzungsausfall, Mietwagenkosten, Sachverständigenkosten, Anwaltskosten und Schmerzensgeld.
## Was das für mich bedeutet
Die Werkstatt darf die Reparaturkosten direkt von der Versicherung verlangen. Ich bleibe trotzdem zur Zahlung der Reparaturrechnung verpflichtet, soweit die Versicherung nicht oder nicht vollständig zahlt.
Soweit ich die Rechnung selbst bezahle, überträgt mir die Werkstatt Zug um Zug den abgetretenen Anspruch in der Höhe meiner Zahlung zurück.
## Zahlungsanweisung
Ich weise die Versicherung an, die Reparaturkosten direkt an {{firma}}, IBAN {{iban}}, zu zahlen.'),
('zahlungsanweisung_kasko', 'Zahlungsanweisung Kaskoschaden', 'unfall', 20, true,
'## Schadenfall
Schaden vom {{unfall_datum}} in {{unfall_ort}}
Fahrzeug: {{fahrzeug}}, Kennzeichen {{kennzeichen}}, FIN {{fin}}
Kaskoversicherung: {{versicherung}}, Versicherungsnummer {{versicherungsnr}}, Schadennummer {{schadennummer}}
## Zahlungsanweisung
Ich, {{kunde}}, {{kunde_adresse}}, bitte meine Kaskoversicherung, die Entschädigung für die Reparaturkosten zum Auftrag {{auftrag}} direkt an {{firma}}, IBAN {{iban}}, zu zahlen. Dies ist eine Zahlungsanweisung und keine Abtretung.
Meine Selbstbeteiligung von {{selbstbeteiligung}} und Beträge, die die Versicherung nicht übernimmt, zahle ich selbst an die Werkstatt.'),
('kostenuebernahme', 'Anfrage Kostenübernahme an Versicherung', 'unfall', 30, false,
'An {{versicherung}}
Schadennummer {{schadennummer}}, Versicherungsnummer {{versicherungsnr}}
## Bitte um Kostenübernahme
Sehr geehrte Damen und Herren,
wir reparieren das Fahrzeug {{fahrzeug}}, Kennzeichen {{kennzeichen}}, FIN {{fin}}, von {{kunde}}. Der Schaden entstand am {{unfall_datum}} in {{unfall_ort}}.
Hergang: {{hergang}}
Beteiligtes Fahrzeug: {{gegner_kennzeichen}}
Voraussichtliche Reparaturkosten nach derzeitigem Stand: {{reparaturkosten}} brutto.
Bitte bestätigen Sie uns kurzfristig schriftlich, dass Sie die Reparaturkosten übernehmen und direkt an uns zahlen. Unsere Bankverbindung: IBAN {{iban}}.
Mit freundlichen Grüßen
{{firma}}'),
('datenweitergabe', 'Einwilligung Datenweitergabe', 'unfall', 40, true,
'## Einwilligung
Ich, {{kunde}}, bin damit einverstanden, dass {{firma}} zur Abwicklung des Schadens vom {{unfall_datum}} am Fahrzeug {{kennzeichen}} folgende Daten an die Versicherung {{versicherung}}, den Sachverständigen {{gutachter}} und gegebenenfalls meinen Rechtsanwalt {{anwalt}} weitergibt:
Name und Kontaktdaten, Fahrzeugdaten, Schadendaten, Schadenfotos, Kostenvoranschlag, Gutachten und Reparaturrechnung.
Die Einwilligung ist freiwillig. Ich kann sie jederzeit für die Zukunft widerrufen; eine Nachricht an {{firma}} genügt. Bereits erfolgte Übermittlungen bleiben rechtmäßig.'),
('reparaturbestaetigung', 'Reparaturbestätigung', 'unfall', 50, false,
'## Bestätigung
Hiermit bestätigen wir, dass am Fahrzeug {{fahrzeug}}, Kennzeichen {{kennzeichen}}, FIN {{fin}}, Halter {{kunde}}, der Schaden vom {{unfall_datum}} in unserer Werkstatt repariert wurde.
Auftrag: {{auftrag}}
Schadennummer: {{schadennummer}}
Fahrzeug in der Werkstatt von {{reparatur_von}} bis {{reparatur_bis}}
{{firma}}, {{firma_adresse}}'),
('bedingungen_leihe', 'Bedingungen Leihwagen (kostenlos)', 'leihwagen', 60, true,
'1. Das Fahrzeug wird für die Dauer des Werkstattaufenthalts unentgeltlich überlassen und ist zum vereinbarten Zeitpunkt vollgetankt bzw. mit dem Tankstand der Übergabe zurückzugeben.
2. Fahren darf nur der im Vertrag genannte Fahrer mit gültiger Fahrerlaubnis. Weitergabe an Dritte, Fahrten unter Alkohol- oder Drogeneinfluss, Rennen und gewerbliche Beförderung sind nicht erlaubt. Fahrten ins Ausland nur nach Absprache.
3. Im Fahrzeug wird nicht geraucht.
4. Schäden, Unfälle, Diebstahl und Warnleuchten sind sofort zu melden. Bei jedem Unfall ist die Polizei zu rufen.
5. Der Kunde haftet für von ihm verschuldete Schäden bis zur vereinbarten Selbstbeteiligung, bei Vorsatz unbegrenzt und bei grober Fahrlässigkeit im Umfang seines Verschuldens.
6. Buß- und Verwarnungsgelder sowie Maut- und Parkgebühren während der Nutzung trägt der Kunde. Bei Behördenanfragen dürfen die Daten des Fahrers mitgeteilt werden.'),
('bedingungen_miete', 'Bedingungen Mietwagen (gegen Entgelt)', 'leihwagen', 70, true,
'1. Die Miete wird je angefangene 24 Stunden berechnet; bis zu einer Stunde Verspätung ist frei. Alle Preise enthalten die gesetzliche Umsatzsteuer.
2. Enthaltene Kilometer und der Preis je Mehrkilometer stehen im Vertrag.
3. Das Fahrzeug ist zum vereinbarten Zeitpunkt mit dem Tankstand der Übergabe zurückzugeben. Eine Verlängerung ist vorher abzusprechen.
4. Fahren darf nur der im Vertrag genannte Fahrer mit gültiger Fahrerlaubnis. Weitergabe an Dritte, Fahrten unter Alkohol- oder Drogeneinfluss, Rennen und gewerbliche Beförderung sind nicht erlaubt. Fahrten ins Ausland nur nach Absprache.
5. Schäden, Unfälle, Diebstahl und Warnleuchten sind sofort zu melden. Bei jedem Unfall ist die Polizei zu rufen.
6. Der Mieter haftet für von ihm verschuldete Schäden bis zur vereinbarten Selbstbeteiligung, bei Vorsatz unbegrenzt und bei grober Fahrlässigkeit im Umfang seines Verschuldens.
7. Die Kaution wird nach Rückgabe zurückgezahlt, soweit keine offenen Forderungen aus diesem Vertrag bestehen.
8. Buß- und Verwarnungsgelder sowie Maut- und Parkgebühren während der Mietzeit trägt der Mieter. Bei Behördenanfragen dürfen die Daten des Fahrers mitgeteilt werden.')
on conflict (id) do nothing;

-- ---------- Rechte ----------
revoke execute on function leihvertrag_kosten(uuid), leihvertrag_berechnen(uuid) from public;
do $$
declare t text;
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  foreach t in array array['leihwagen', 'leihvertrag', 'leihvertrag_foto', 'unfall', 'dokument_vorlage', 'dokument'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_angemeldet', t);
    execute format('create policy %I on %I for all to authenticated using (true) with check (true)', t || '_angemeldet', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
  revoke execute on function leihvertrag_kosten(uuid), leihvertrag_berechnen(uuid) from anon;
  grant execute on function leihvertrag_kosten(uuid), leihvertrag_berechnen(uuid) to authenticated, service_role;
  perform werkstatt_intern.nur_mitarbeiter_absichern();   -- nur freigeschaltete Mitarbeiter (054)
end $$;
