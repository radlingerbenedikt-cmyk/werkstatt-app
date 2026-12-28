-- Demo: Team, Arbeitszeit und Pflichten (alle Namen und Angaben erfunden)
do $$
declare s uuid; l uuid; a uuid; t date; g uuid; u uuid; heute date := (now() at time zone 'Europe/Berlin')::date;
begin
  if exists (select 1 from werkstatt_mitarbeiter) then return; end if;
  insert into werkstatt_mitarbeiter (name, funktion, email, sort) values ('Stefan Berger', 'Meister', 'stefan@kfz-muster.example', 1) returning id into s;
  insert into werkstatt_mitarbeiter (name, funktion, email, sort) values ('Lukas Sommer', 'Mechaniker', 'lukas@kfz-muster.example', 2) returning id into l;
  insert into werkstatt_mitarbeiter (name, funktion, sort) values ('Anna Winkler', 'Azubi', 3) returning id into a;
  update firma set arbeitszeit_an = true;
  insert into mitarbeiter_soll (mitarbeiter_id, ab, stunden, startsaldo) values (s, heute - 20, '{8,8,8,8,6,0,0}', 4), (l, heute - 20, '{8,8,8,8,6,0,0}', 0);
  for t in select d::date from generate_series(heute - 20, heute - 1, interval '1 day') d where extract(isodow from d) < 6 and feiertag_by(d::date) is null and not exists (select 1 from betriebsruhe r where d::date between r.von and r.bis) loop
    insert into arbeitszeit (mitarbeiter_id, kommen, gehen, pause_min) values
      (s, (t + time '07:05') at time zone 'Europe/Berlin', (t + case when extract(isodow from t) = 5 then time '13:20' else time '15:50' end) at time zone 'Europe/Berlin', case when extract(isodow from t) = 5 then 15 else 30 end),
      (l, (t + time '07:30') at time zone 'Europe/Berlin', (t + case when extract(isodow from t) = 5 then time '13:30' else time '16:00' end) at time zone 'Europe/Berlin', case when extract(isodow from t) = 5 then 15 else 30 end);
  end loop;
  insert into abwesenheit (mitarbeiter_id, von, bis) values (a, heute, heute + 2), (l, heute + 9, heute + 13);
  -- Geräte, Unterweisung, Nachweise und Entsorgung
  insert into geraet (name, nummer, standort, pruefart, intervall_monate, naechste) values ('Hebebühne 1', '1', 'Halle', 'Sachkundiger', 12, heute + 12) returning id into g;
  insert into geraet_pruefung (geraet_id, datum, ergebnis, pruefer, naechste) values (g, heute - 353, 'ok', 'Prüfdienst Muster', heute + 12);
  insert into geraet (name, standort, pruefart, intervall_monate, naechste) values ('Kompressor', 'Technikraum', 'Druckbehälter', 24, heute + 300), ('Feuerlöscher Halle', 'Tor 2', 'Wartung', 24, heute + 200);
  insert into geraet (name, nummer, ausleihbar) values ('Drehmomentschlüssel 40–200 Nm', '7', true) returning id into g;
  insert into geraet_ausgabe (geraet_id, mitarbeiter_id, ausgegeben_am) values (g, l, now() - interval '2 hours');
  insert into geraet (name, nummer, ausleihbar) values ('Diagnosetester', '2', true);
  insert into unterweisung (thema, datum, durch, inhalt, naechste) values ('Hebebühne', heute - 40, 'Stefan Berger', E'Auto mittig aufnehmen\nTragarme sichern\nNot-Aus zeigen', heute + 325) returning id into u;
  insert into unterweisung_teilnahme (unterweisung_id, mitarbeiter_id) values (u, l), (u, a);
  insert into mitarbeiter_nachweis (mitarbeiter_id, art, erworben, gueltig_bis) values (s, 'Hochvolt-Qualifikation', heute - 700, null), (l, 'Klima-Sachkunde', heute - 900, null);
  insert into stoffnachweis (art, vorgang, datum, stoff, menge, einheit, firma, belegnr) values ('entsorgung', 'abgegeben', heute, 'Altöl', 180, 'l', 'Entsorger Muster', 'E-1042');
  insert into stoffnachweis (art, vorgang, datum, stoff, menge, einheit, kennzeichen, durch) values ('kaeltemittel', 'entnommen', heute, 'R134a', 420, 'g', 'RO-MM 123', 'Lukas Sommer'), ('kaeltemittel', 'eingefuellt', heute, 'R134a', 550, 'g', 'RO-MM 123', 'Lukas Sommer');
end $$;
