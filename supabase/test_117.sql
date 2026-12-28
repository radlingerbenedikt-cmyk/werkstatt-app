-- 117: Team und Pflichten; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0117-0000000000c1', 'chef117@example.org'), ('00000000-0000-0000-0117-0000000000b1', 'mit117@example.org'), ('00000000-0000-0000-0117-0000000000b2', 'zwei117@example.org');
delete from mitarbeiter_zugang where user_id::text like '00000000-0000-0000-0117-%';
insert into mitarbeiter_zugang (user_id, email, rolle, rechte) values ('00000000-0000-0000-0117-0000000000c1', 'chef117@example.org', 'chef', '{}'), ('00000000-0000-0000-0117-0000000000b1', 'mit117@example.org', 'mitarbeiter', '{}'), ('00000000-0000-0000-0117-0000000000b2', 'zwei117@example.org', 'mitarbeiter', '{einstellungen}');
insert into werkstatt_mitarbeiter (id, name, email) values ('00000000-0000-0000-0117-0000000000e1', 'Mit117', 'mit117@example.org'), ('00000000-0000-0000-0117-0000000000e2', 'Zwei117', 'zwei117@example.org'), ('00000000-0000-0000-0117-0000000000e3', 'Ohne117', null);
insert into firma (name) select 'Test 117' where not exists (select 1 from firma);
update firma set arbeitszeit_an = false; delete from betriebsruhe;
create function pg_temp.als(k text, mail text) returns void language sql as $$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0117-0000000000%s","email":"%s","role":"authenticated"}', k, mail), true) $$;
grant execute on function pg_temp.als(text, text) to authenticated;

-- Chef: Soll, Zeiten, Abwesenheit. Woche vom 7.6.2027 liegt in der Zukunft, darum rechnen die Tests mit dem Juni 2025 (9.6.2025 = Pfingstmontag)
select pg_temp.als('c1', 'chef117@example.org'); set local role authenticated;
do $$ declare r record; e1 uuid := '00000000-0000-0000-0117-0000000000e1'; begin
  insert into mitarbeiter_soll (mitarbeiter_id, ab, stunden, startsaldo) values (e1, '2025-06-02', '{8,8,8,8,5,0,0}', 2.5);
  insert into arbeitszeit (mitarbeiter_id, kommen, gehen, pause_min) values (e1, '2025-06-02 07:00+02', '2025-06-02 16:00+02', 30), (e1, '2025-06-03 07:00+02', '2025-06-03 11:00+02', 0), (e1, '2025-06-03 12:00+02', '2025-06-03 16:00+02', 0);
  insert into arbeitszeit (mitarbeiter_id, kommen) values (e1, '2025-06-04 07:00+02');
  insert into abwesenheit (mitarbeiter_id, von, bis) values (e1, '2025-06-05', '2025-06-05'); insert into abwesenheit (mitarbeiter_id, von, bis, aus_konto) values (e1, '2025-06-06', '2025-06-06', true);
  select string_agg(format('%s/%s/%s/%s', soll_min, ist_min, coalesce(frei, '-'), offen), ' ') as t into r from arbeitszeit_tage(e1, '2025-06-02', '2025-06-06');
  if r.t <> '480/510/-/f 480/480/-/f 480/0/-/t 0/0/Nicht da/f 300/0/Überstunden abbauen/f' then raise exception 'TEST: Tage %', r.t; end if;
  if (select soll_min from arbeitszeit_tage(e1, '2025-06-09', '2025-06-09')) <> 0 then raise exception 'TEST: Feiertag'; end if;
  begin insert into arbeitszeit (mitarbeiter_id, kommen, gehen) values (e1, '2025-06-02 15:00+02', '2025-06-02 17:00+02'); raise exception 'TEST: überschnitten'; exception when check_violation then null; end;
  begin insert into arbeitszeit (mitarbeiter_id, kommen, gehen) values (e1, now() + interval '1 day', now() + interval '2 days'); raise exception 'TEST: Zukunft'; exception when check_violation then null; end;
  begin insert into mitarbeiter_soll (mitarbeiter_id, ab, stunden) values (e1, '2025-07-01', '{8,8}'); raise exception 'TEST: halbe Woche'; exception when check_violation then null; end;
  if (select fehlt from arbeitszeit_konto() where mitarbeiter_id = e1) <> 1 or (select count(*) from arbeitszeit_konto() where name like '%117') <> 3 then raise exception 'TEST: Konto'; end if;
  -- Der schnelle Kontostand muss dasselbe ergeben wie Tag für Tag gerechnet, auch mit neuem Soll, Betriebsruhe und zwei Freigründen am selben Tag
  insert into mitarbeiter_soll (mitarbeiter_id, ab, stunden) values (e1, '2025-07-01', '{4,4,4,4,4,2.25,0}'), ('00000000-0000-0000-0117-0000000000e2', '2026-01-05', '{7.7,7.7,7.7,7.7,7.7,0,0}');
  insert into betriebsruhe (von, bis) values ('2025-08-11', '2025-08-22'); insert into abwesenheit (mitarbeiter_id, von, bis, aus_konto) values (e1, '2025-08-20', '2025-09-03', false), (e1, '2025-09-01', '2025-09-10', true);
  for r in select k.*, (select sum(t.ist_min - t.soll_min) from arbeitszeit_tage(k.mitarbeiter_id, k.seit, least(k.seit + 390, (now() at time zone 'Europe/Berlin')::date - 1)) t) + coalesce((select sum(t.ist_min - t.soll_min) from arbeitszeit_tage(k.mitarbeiter_id, k.seit + 391, least(k.seit + 780, (now() at time zone 'Europe/Berlin')::date - 1)) t), 0)
      + (select startsaldo * 60 from mitarbeiter_soll x where x.mitarbeiter_id = k.mitarbeiter_id order by ab limit 1) as einzeln from arbeitszeit_konto() k where k.seit is not null and k.name like '%117' and (now() at time zone 'Europe/Berlin')::date <= k.seit + 780 loop
    if r.saldo_min <> r.einzeln then raise exception 'TEST: Konto % rechnet % statt %', r.name, r.saldo_min, r.einzeln; end if;
  end loop;
  begin delete from arbeitszeit; raise exception 'TEST: löschbar'; exception when insufficient_privilege then null; end;
  update firma set arbeitszeit_an = true;
end $$;
-- Mitarbeiter: stempelt, sieht nur sich, ändert nichts von Hand
select pg_temp.als('b1', 'mit117@example.org');
do $$ declare a arbeitszeit; b arbeitszeit; t timestamptz := now() - interval '2 hours'; e1 uuid := '00000000-0000-0000-0117-0000000000e1'; begin
  a := arbeit_stempeln('kommen', t); b := arbeit_stempeln('kommen', t); if a.id <> b.id then raise exception 'TEST: doppelt gekommen'; end if;
  b := arbeit_stempeln('gehen', now(), 15); if b.id <> a.id or b.pause_min <> 15 or b.gehen is null then raise exception 'TEST: gehen'; end if;
  if (arbeit_stempeln('gehen', now(), 15)).id <> a.id then raise exception 'TEST: doppelt gegangen'; end if;
  if (arbeit_stempeln('gehen', now() - interval '3 minutes', 15)).id <> a.id then raise exception 'TEST: nochmal gesendet mit falscher Uhr'; end if;
  begin perform arbeit_stempeln('gehen', now() - interval '3 days'); raise exception 'TEST: gehen ohne kommen'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  if exists (select 1 from arbeitszeit where mitarbeiter_id <> e1) or (select count(*) from arbeitszeit_konto()) <> 1 then raise exception 'TEST: sieht Kollegen'; end if;
  begin perform * from arbeitszeit_tage('00000000-0000-0000-0117-0000000000e2', '2025-06-02', '2025-06-03'); raise exception 'TEST: Tage eines Kollegen'; exception when insufficient_privilege then null; end;
  begin insert into arbeitszeit (mitarbeiter_id, kommen, gehen) values (e1, '2025-06-10 07:00+02', '2025-06-10 09:00+02'); raise exception 'TEST: selbst nachgetragen'; exception when insufficient_privilege then null; end;
  update arbeitszeit set pause_min = 0; if (select pause_min from arbeitszeit where id = a.id) <> 15 then raise exception 'TEST: selbst geändert'; end if;
  if (select count(*) from abwesend('2025-06-05', '2025-06-06')) <> 2 then raise exception 'TEST: abwesend'; end if;
  begin insert into geraet (name) values ('G117'); raise exception 'TEST: Gerät ohne Recht'; exception when insufficient_privilege then null; end;
  begin insert into unterweisung (thema, datum, durch) values ('T117', '2025-06-02', 'Chef'); raise exception 'TEST: Unterweisung ohne Recht'; exception when insufficient_privilege then null; end;
end $$;
-- Mit dem Recht „Einstellungen“: Geräte und Unterweisungen ja, fremde Zeiten nein, Konto umhängen nein
select pg_temp.als('b2', 'zwei117@example.org');
do $$ declare g uuid; u uuid; tn uuid; s uuid; begin
  if exists (select 1 from arbeitszeit) or exists (select 1 from abwesenheit) then raise exception 'TEST: Einstellungen liest Zeiten'; end if;
  begin update werkstatt_mitarbeiter set email = null where name = 'Mit117'; raise exception 'TEST: Konto umgehängt'; exception when insufficient_privilege then null; end;
  begin update werkstatt_mitarbeiter set aktiv = false where name = 'Mit117'; raise exception 'TEST: ausgeblendet'; exception when insufficient_privilege then null; end;
  begin update firma set arbeitszeit_an = false; raise exception 'TEST: Arbeitszeit ohne Chef ausgeschaltet'; exception when insufficient_privilege then null; end;
  insert into geraet (name, intervall_monate, ausleihbar) values ('Bühne117', 12, true) returning id into g;
  insert into geraet_pruefung (geraet_id, datum, ergebnis, pruefer) values (g, '2025-06-10', 'ok', 'TÜV');
  if (select naechste from geraet where id = g) <> '2026-06-10' then raise exception 'TEST: nächste Prüfung'; end if;
  insert into geraet_pruefung (geraet_id, datum, ergebnis, pruefer) values (g, '2024-06-10', 'mangel', 'TÜV'); if (select gesperrt from geraet where id = g) then raise exception 'TEST: alte Prüfung sperrt'; end if;
  insert into geraet_pruefung (geraet_id, datum, ergebnis, pruefer) values (g, '2025-07-10', 'mangel', 'TÜV'); if not (select gesperrt from geraet where id = g) then raise exception 'TEST: Mangel sperrt nicht'; end if;
  begin insert into geraet_ausgabe (geraet_id, mitarbeiter_id) values (g, '00000000-0000-0000-0117-0000000000e3'); raise exception 'TEST: gesperrt ausgegeben'; exception when check_violation then null; end;
  insert into geraet_pruefung (geraet_id, datum, ergebnis, pruefer) values (g, '2025-07-11', 'ok', 'TÜV');
  insert into geraet_ausgabe (geraet_id, mitarbeiter_id) values (g, '00000000-0000-0000-0117-0000000000e3');
  begin insert into geraet_ausgabe (geraet_id, mitarbeiter_id) values (g, '00000000-0000-0000-0117-0000000000e1'); raise exception 'TEST: zweimal ausgegeben'; exception when unique_violation then null; end;
  update geraet_ausgabe set zurueck_am = now() - interval '1 day' where geraet_id = g; if (select zurueck_am < ausgegeben_am from geraet_ausgabe where geraet_id = g) then raise exception 'TEST: Uhr am Gerät'; end if;
  insert into geraet (name, gesperrt) values ('Gesperrt117', true);
  begin update geraet_pruefung set ergebnis = 'ok'; raise exception 'TEST: Prüfung änderbar'; exception when insufficient_privilege then null; end;
  insert into unterweisung (thema, datum, durch) values ('Hebebühne117', '2025-06-02', 'Chef') returning id into u;
  insert into unterweisung_teilnahme (unterweisung_id, mitarbeiter_id) values (u, '00000000-0000-0000-0117-0000000000e1'), (u, '00000000-0000-0000-0117-0000000000e3');
  update unterweisung set inhalt = 'Not-Aus' where id = u;
  insert into stoffnachweis (art, vorgang, datum, stoff, menge, einheit) values ('entsorgung', 'abgegeben', '2025-06-02', 'Altöl', 200, 'l') returning id into s;
  begin update stoffnachweis set menge = 1 where id = s; raise exception 'TEST: Nachweis geändert'; exception when check_violation then null; end;
  update stoffnachweis set storniert = true where id = s;
  begin insert into stoffnachweis (art, vorgang, datum, stoff, menge, einheit) values ('entsorgung', 'eingefuellt', '2025-06-02', 'Altöl', 1, 'l'); raise exception 'TEST: Vorgang passt nicht'; exception when check_violation then null; end;
end $$;
-- Der Teilnehmer unterschreibt für sich, danach steht alles fest
select pg_temp.als('b1', 'mit117@example.org');
do $$ begin
  begin insert into geraet_pruefung (geraet_id, datum, ergebnis, pruefer) select id, '2025-07-12', 'ok', 'Selbst' from geraet where name = 'Gesperrt117'; raise exception 'TEST: ohne Recht freigegeben'; exception when insufficient_privilege then null; end;
  insert into geraet_pruefung (geraet_id, datum, ergebnis, pruefer) select id, '2025-07-12', 'mangel', 'Selbst' from geraet where name = 'Gesperrt117';
  if (select count(*) from unterweisung_teilnahme) <> 1 then raise exception 'TEST: fremde Teilnahme sichtbar'; end if;
  update unterweisung_teilnahme set unterschrift = 'data:image/png;base64,iVBORw0KGgo=', unterschrieben_am = '2020-01-01';
  if (select unterschrieben_am from unterweisung_teilnahme) < now() - interval '1 minute' then raise exception 'TEST: Zeitpunkt'; end if;
  begin update unterweisung_teilnahme set unterschrift = null; raise exception 'TEST: Unterschrift entfernt'; exception when check_violation then null; end;
end $$;
select pg_temp.als('b2', 'zwei117@example.org');
do $$ begin begin update unterweisung set inhalt = 'anders' where thema = 'Hebebühne117'; raise exception 'TEST: Inhalt nach Unterschrift'; exception when check_violation then null; end; update unterweisung set storniert = true where thema = 'Hebebühne117'; end $$;
reset role;
do $$ begin
  if werkstatt_intern.noch_da('2025-06-02 15:30+02', '2025-06-03 07:00+02') or not werkstatt_intern.noch_da('2025-06-02 22:00+02', '2025-06-03 06:30+02') or not werkstatt_intern.noch_da('2025-06-02 05:00+02', '2025-06-02 20:00+02') then raise exception 'TEST: noch da'; end if;
end $$;
do $$ begin if has_table_privilege('anon', 'arbeitszeit', 'select') or has_function_privilege('anon', 'public.abwesend(date, date)', 'execute') then raise exception 'TEST: anon'; end if; end $$;
rollback;
