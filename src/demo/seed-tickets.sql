-- Demo: Tickets (alle Angaben erfunden)
do $$
declare a record; t uuid;
begin
  if exists (select 1 from ticket) then return; end if;
  select x.id, x.kunde_id into a from auftrag x where x.status = 'in_arbeit' and x.kunde_id is not null order by x.annahme_am limit 1;
  insert into ticket (titel, beschreibung, art, prioritaet, faellig, kunde_id, auftrag_id) values
    ('Bremse quietscht nach Reparatur', 'Kunde hat angerufen: vorne links quietscht es beim Rückwärtsfahren.', 'reklamation', 'hoch', current_date + 1, a.kunde_id, a.id) returning id into t;
  insert into ticket_eintrag (ticket_id, text) values (t, 'Rückruf vereinbart, Kunde kommt vorbei.');
  insert into ticket (titel, beschreibung, art, prioritaet, faellig, status, zustaendig) values
    ('Hebebühne 2 verliert Öl', 'Kleine Pfütze am linken Zylinder.', 'betrieb', 'dringend', current_date, 'in_arbeit', 'Meister'),
    ('Prüfplakette Kompressor erneuern', null, 'betrieb', 'normal', current_date + 12, 'wartet', 'Büro'),
    ('Winterreifen-Aktion ins Schaufenster', null, 'aufgabe', 'niedrig', null, 'neu', null);
  insert into ticket (titel, art, status, zustaendig) values ('Neuer Drucker im Büro', 'app', 'erledigt', 'Büro');
end $$;
