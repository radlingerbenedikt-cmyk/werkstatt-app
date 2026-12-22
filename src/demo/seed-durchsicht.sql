-- Demo: Beispielpreise für die Durchsicht und eine frühere Empfehlung (alle Angaben erfunden)
do $$
declare a record;
begin
  if exists (select 1 from zusatzangebot) then return; end if;
  insert into zusatzangebot (punkt, netto) values
    ('wischer_vorn', 33.61), ('wischer_hinten', 16.81), ('scheibe', 75.63), ('scheinwerfer', 66.39), ('licht_vorn', 20.17), ('licht_hinten', 16.81),
    ('oel', 109.24), ('bremsfluessigkeit', 57.98), ('wischwasser', 8.40), ('batterie', 142.86), ('luftfilter', 29.41), ('innenraumfilter', 41.18), ('klima', 99.00),
    ('verbandskasten', 14.29), ('warndreieck', 11.76), ('schluessel', 8.40), ('raeder', 33.61), ('hu', 126.05), ('saisoncheck', 25.21), ('waesche', 21.01),
    ('innenreinigung', 58.82), ('versiegelung', 33.61), ('oel_liter', 15.13), ('reifen_vorn', 218.49), ('reifen_hinten', 218.49);
  select x.id, x.fahrzeug_id, x.annahme_am into a from auftrag x join fahrzeug f on f.id = x.fahrzeug_id
   where f.kennzeichen = 'RO-AB 456' and x.status = 'abgerechnet' order by x.annahme_am desc limit 1;
  if a.id is null then return; end if;
  insert into fahrzeugcheck (auftrag_id, fahrzeug_id, art, punkte, angebote, erstellt_am, geaendert_am) values (a.id, a.fahrzeug_id, 'annahme',
    '{"wischer_vorn":{"s":"bald","notiz":"schmieren"},"licht_vorn":{"s":"ok"},"licht_hinten":{"s":"ok"},"innenraumfilter":{"s":"bald"}}',
    '[{"id":"00000000-0000-0000-0077-0000000000d1","punkt":"wischer_vorn","stufe":"bald","text":"Wischerblätter vorn erneuern","netto":33.61,"antwort":"nein"},{"id":"00000000-0000-0000-0077-0000000000d2","punkt":"innenraumfilter","stufe":"bald","text":"Innenraumfilter erneuern","netto":41.18,"antwort":"nein"}]', a.annahme_am, a.annahme_am);
end $$;
