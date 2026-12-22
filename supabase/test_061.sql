-- 061: Altteilsteuer, Steuerfälle; keine bleibenden Testdaten
begin;
do $$
declare k uuid; a uuid; ar uuid; re rechnung; st rechnung; p record; i uuid;
begin
  insert into firma (name, strasse, plz, ort, ust_id) values ('Test', 'Weg 1', '83022', 'Rosenheim', 'DE123456789') on conflict (id) do update set kleinunternehmer = false, ust_id = 'DE123456789';
  insert into kunde (typ, firmenname) values ('gewerbe', 'Test 061') returning id into k;
  insert into artikel (artikelnr, bezeichnung, kategorie, ek_netto, austauschteil) values ('T061', 'Austauschmotor', 'fremdleistung', 700, true) returning id into ar;
  insert into auftrag (kunde_id) values (k) returning id into a;
  -- UStAE-Beispiel: Austauschmotor 1.000 € → 209 € Umsatzsteuer, Rechnungsbetrag 1.209 €
  insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einzelpreis_netto, ust_satz) values (a, 1, ar, 'Austauschmotor', 1, 900, 19) returning id into i;
  if (select altteil_netto from auftragsposition where id = i) <> 90 then raise exception 'TEST: 10 Prozent nicht gesetzt'; end if;
  update auftragsposition set einzelpreis_netto = 1000 where id = i;
  if (select altteil_netto from auftragsposition where id = i) <> 100 then raise exception 'TEST: 10 Prozent nicht mitgezogen'; end if;
  select * into re from rechnung_festschreiben(rechnung_aus_auftrag(a));
  if re.summe_netto <> 1000 or re.summe_ust <> 209 or re.summe_brutto <> 1209 then raise exception 'TEST: Altteilsteuer falsch: % / % / %', re.summe_netto, re.summe_ust, re.summe_brutto; end if;
  if (re.ust_aufschluesselung -> 0 ->> 'altteil')::numeric <> 100 then raise exception 'TEST: Aufschlüsselung %', re.ust_aufschluesselung; end if;
  if (select ust_betrag from v_export_rechnungen where rechnungsnr = re.rechnungsnr) <> 209 then raise exception 'TEST: Export ohne Altteilsteuer'; end if;
  select * into st from rechnung_stornieren(re.id, 'Test');
  if st.summe_ust <> -209 or st.summe_brutto <> -1209 then raise exception 'TEST: Storno falsch: %', st.summe_brutto; end if;
  -- eigener Wert bleibt bei Preisänderung stehen, gelöschter Wert kommt nicht zurück
  insert into auftragsposition (auftrag_id, pos, artikel_id, bezeichnung, menge, einzelpreis_netto, ust_satz, altteil_netto) values (a, 2, ar, 'X', 1, 500, 19, 80) returning id into i;
  update auftragsposition set einzelpreis_netto = 600 where id = i;
  if (select altteil_netto from auftragsposition where id = i) <> 80 then raise exception 'TEST: eigener Altteilwert überschrieben'; end if;
  update auftragsposition set altteil_netto = null where id = i;
  update auftragsposition set menge = 2 where id = i;
  if (select altteil_netto from auftragsposition where id = i) is not null then raise exception 'TEST: gelöschter Altteilwert kam zurück'; end if;
  begin update auftragsposition set ust_art = 'ig' where id = i; raise exception 'TEST: steuerfrei mit 19 Prozent möglich';
  exception when check_violation then null; end;

  -- steuerfreie EU-Lieferung nur mit USt-IdNr. des Kunden
  insert into rechnung (kunde_id, leistungsdatum) values (k, current_date) returning id into i;
  insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz, ust_art) values (i, 1, 'Teil', 1, 200, 0, 'ig'), (i, 2, 'Arbeit', 1, 100, 0, 'rc'), (i, 3, 'Bar', 1, 50, 7, null);
  begin perform rechnung_festschreiben(i); raise exception 'TEST: EU-Lieferung ohne USt-IdNr.';
  exception when raise_exception then if sqlerrm not like 'Ohne USt-IdNr.%' then raise; end if; end;
  update kunde set ust_id = 'ATU12345678' where id = k;
  select * into re from rechnung_festschreiben(i);
  if re.summe_brutto <> 353.5 or jsonb_array_length(re.ust_aufschluesselung) <> 3 then raise exception 'TEST: getrennte Steuerfälle: %', re.ust_aufschluesselung; end if;
  if exists (select 1 from pruefe_hashkette()) then raise exception 'TEST: Hash-Kette gebrochen'; end if;
end $$;
rollback;
