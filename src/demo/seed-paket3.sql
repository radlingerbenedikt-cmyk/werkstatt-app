-- Demo-Beispiele für Paket 3 (einmalig, nur mit Beispieldaten)
do $$
declare a uuid;
begin
  if not exists (select 1 from artikel where artikelnr = 'OEL-5W30') or exists (select 1 from artikel where artikelnr = 'ZR-OPEL-16') then return; end if;
  -- EAN-Codes zum Scannen ausprobieren
  update artikel set ean = '4008177071034' where artikelnr = 'OEL-5W30' and ean is null;
  update artikel set ean = '4011558706308' where artikelnr = 'OF-N47' and ean is null;
  update artikel set ean = '4006633376742' where artikelnr = 'BB-VA-E90' and ean is null;
  -- Ladenhüter: seit über einem Jahr im Regal
  insert into artikel (artikelnr, bezeichnung, kategorie, einheit, ek_netto, lagerplatz, hersteller, herstellernr)
  values ('ZR-OPEL-16', 'Zahnriemensatz Opel 1.6 16V', 'teil', 'Satz', 89.90, 'C3-02', 'Gates', 'K015603XS') returning id into a;
  insert into lagerbewegung (artikel_id, menge, art, ek_netto, bemerkung, erstellt_am)
  values (a, 2, 'inventur', 89.90, 'Anfangsbestand', now() - interval '420 days');
end $$;
