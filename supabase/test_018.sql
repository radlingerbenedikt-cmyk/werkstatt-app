-- Nach 001–018 in einer separaten Testdatenbank ausführen. Keine bleibenden Testdaten.
begin;
insert into firma (name, strasse, plz, ort, steuernummer) values ('Kfz-Service Muster', 'Weg 1', '83022', 'Rosenheim', '1') on conflict (id) do nothing;
do $$
declare k uuid; rid uuid; r rechnung; n bigint; h text;
begin
  insert into kunde (nachname) values ('Test Ölwechsel') returning id into k;
  insert into rechnung (kunde_id, leistungsdatum, kopftext) values (k, current_date, 'Ölwechsel') returning id into rid;
  insert into rechnungsposition (rechnung_id,pos,bezeichnung,menge,einzelpreis_netto,ust_satz) values (rid,1,'Ölservice',1,100,19);
  select naechste_nr into n from nummernkreis where typ='rechnung';
  begin
    perform naechste_nummer('rechnung');
    raise exception 'TEST: Nummer direkt vergeben';
  exception when raise_exception then
    if sqlerrm <> 'Rechnungsnummern nur bei Festschreibung.' then raise; end if;
  end;
  if n is distinct from (select naechste_nr from nummernkreis where typ='rechnung') then raise exception 'Zähler verändert'; end if;
  r := rechnung_festschreiben(rid);
  if r.hash_version <> 2 or r.hash is null or r.hash is distinct from rechnung_hash_berechnen(r) then raise exception 'Hash v2 ungültig'; end if;
  h := r.hash;
  r.kopftext := 'Manipuliert';
  if h = rechnung_hash_berechnen(r) then raise exception 'Kopftext nicht geschützt'; end if;
  select * into r from rechnung where id=rid;
  r.zahlungsziel := r.zahlungsziel + 1;
  if h = rechnung_hash_berechnen(r) then raise exception 'Zahlungsziel nicht geschützt'; end if;
  begin
    update rechnungsposition set bezeichnung='Manipuliert' where rechnung_id=rid;
    raise exception 'TEST: Position verändert';
  exception when raise_exception then
    if sqlerrm not like 'GoBD:%' then raise; end if;
  end;
  perform rechnung_stornieren(rid,'Testkorrektur');
  if exists (select 1 from pruefe_hashkette()) then raise exception 'Hash-Kette fehlerhaft'; end if;
end $$;
do $$ begin
  if exists (select 1 from pg_roles where rolname='authenticated') then
    if has_function_privilege('authenticated','public.nummer_intern(text)','EXECUTE') then raise exception 'Interne Nummernvergabe offen'; end if;
  end if;
end $$;
rollback;
