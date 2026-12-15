-- Offline-Wiederholung: Start/Stopp werden mit Gerätezeit erneut gesendet, wenn die Antwort verloren ging.
begin;
do $$
declare k uuid; a uuid; n int; dauer interval;
begin
  insert into kunde (typ, nachname) values ('privat', 'Test 051') returning id into k;
  insert into auftrag (kunde_id, kundenwunsch) values (k, 'Zeit') returning id into a;
  perform zeit_start(a, '2026-12-01 08:00:00.123+01');
  perform zeit_stopp(a, '2026-12-01 09:30:00.456+01');
  -- Antworten gingen verloren → Warteschlange sendet beides noch einmal
  perform zeit_start(a, '2026-12-01 08:00:00.123+01');
  perform zeit_stopp(a, '2026-12-01 09:30:00.456+01');
  select count(*), sum(ende - start) into n, dauer from auftrag_zeit where auftrag_id = a;
  if n <> 1 then raise exception 'TEST: % Zeitblöcke statt 1 nach Wiederholung', n; end if;
  if dauer <> interval '1 hour 30 minutes 0.333 seconds' then raise exception 'TEST: Dauer % statt 1:30', dauer; end if;
  if exists (select 1 from auftrag_zeit where auftrag_id = a and ende is null) then raise exception 'TEST: Uhr läuft noch'; end if;

  -- Neuer echter Start später bleibt möglich
  perform zeit_start(a, '2026-12-01 13:00:00+01');
  perform zeit_stopp(a, '2026-12-01 14:00:00+01');
  select count(*) into n from auftrag_zeit where auftrag_id = a;
  if n <> 2 then raise exception 'TEST: zweiter echter Block fehlt (% Blöcke)', n; end if;
end $$;
rollback;
