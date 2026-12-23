-- Demo: Speisekarte mit Nummern (Vorschläge aus src/lib/speisekarte.js)
do $$
declare z record; p uuid;
begin
  if exists (select 1 from paket where nr is not null) then return; end if;
  update paket set nr = case name when 'Ölwechsel-Paket' then 1 when 'Klimaservice' then 2 when 'Räderwechsel + Einlagerung' then 3 when 'Bremsen vorne BMW 3er' then 12 end;
  for z in select * from (values
      (4, 'arbeit', 'Reifen montieren und wuchten', 1),
      (5, 'arbeit', 'Bremse reinigen und gangbar machen', 0.5),
      (6, 'arbeit', 'Bremsflüssigkeit wechseln', 0.5),
      (7, 'arbeit', 'Batterie wechseln', 0.25),
      (8, 'arbeit', 'Fehlerspeicher auslesen', 0.25),
      (9, 'arbeit', 'Innenraumfilter wechseln', 0.25),
      (10, 'arbeit', 'Leuchtmittel wechseln', 0.25),
      (11, 'arbeit', 'Durchsicht zur Hauptuntersuchung', 0.5),
      (40, 'erschwernis', 'Erschwerter Ausbau', 0.5),
      (41, 'erschwernis', 'Radschraube fest, gelöst', 0.25),
      (42, 'erschwernis', 'Felgenschloss ohne Nuss geöffnet', 0.5),
      (43, 'erschwernis', 'Abgerissene Schraube ausgebohrt', 0.5),
      (44, 'erschwernis', 'Gewinde nachgeschnitten', 0.25),
      (45, 'erschwernis', 'Rad auf Nabe festgerostet, gelöst', 0.25),
      (46, 'erschwernis', 'Stecker oder Kabel instand gesetzt', 0.25),
      (70, 'kleinigkeit', 'Wasserablauf gereinigt', 0.25),
      (71, 'kleinigkeit', 'Reifendruck eingestellt, Sensoren angelernt', 0.25),
      (72, 'kleinigkeit', 'Flüssigkeiten geprüft und aufgefüllt', 0.15),
      (73, 'kleinigkeit', 'Schlösser und Scharniere geschmiert', 0.15),
      (74, 'kleinigkeit', 'Service-Anzeige zurückgesetzt', 0.15),
      (75, 'kleinigkeit', 'Probefahrt', 0.25),
      (76, 'kleinigkeit', 'Batterie geladen', 0.25)) v(nr, gruppe, name, std) loop
    insert into paket (nr, gruppe, name, sort) values (z.nr, z.gruppe, z.name, z.nr) returning id into p;
    insert into paket_position (paket_id, pos, bezeichnung, menge, einheit) values (p, 1, z.name, z.std, 'Std');
  end loop;
end $$;
