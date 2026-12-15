-- Öffentliche Freigabe-Links als anonymer Besucher (Rolle anon)
begin;
create temp table t052 (gueltig uuid, alt uuid);
grant select on t052 to anon;
do $$
declare k uuid; a uuid; g uuid; alt uuid;
begin
  insert into kunde (typ, nachname) values ('privat', 'Test 052') returning id into k;
  insert into auftrag (kunde_id, kundenwunsch) values (k, 'Bremsen') returning id into a;
  insert into freigabe (auftrag_id, text, betrag_netto, ust_satz) values (a, 'Bremsscheiben hinten', 120, 19) returning token into g;
  insert into freigabe (auftrag_id, text, betrag_netto, ust_satz, gueltig_bis) values (a, 'Alt', 50, 19, now() - interval '1 day') returning token into alt;
  insert into t052 values (g, alt);
end $$;

set local role anon;
do $$
declare g uuid; abgelaufen uuid;
begin
  select t.gueltig, t.alt into g, abgelaufen from t052 t;
  -- Direkter Tabellenzugriff ist verboten
  begin perform 1 from freigabe limit 1; raise exception 'TEST: anon liest Tabelle freigabe';
  exception when insufficient_privilege then null; end;
  -- Falscher Token
  if freigabe_lesen(gen_random_uuid()) is not null then raise exception 'TEST: fremder Token liefert Daten'; end if;
  begin perform freigabe_entscheiden(gen_random_uuid(), true, 'Max'); raise exception 'TEST: fremder Token entschieden';
  exception when raise_exception then if sqlerrm not like '%nicht gefunden%' then raise; end if; end;
  -- Abgelaufener Link: weder entscheiden noch fragen
  begin perform freigabe_entscheiden(abgelaufen, true, 'Max'); raise exception 'TEST: abgelaufene Freigabe entschieden';
  exception when raise_exception then if sqlerrm not like 'Der Link ist abgelaufen%' then raise; end if; end;
  begin perform freigabe_frage(abgelaufen, 'Max', 'Hallo?'); raise exception 'TEST: Frage über abgelaufenen Link';
  exception when raise_exception then if sqlerrm not like 'Der Link ist abgelaufen%' then raise; end if; end;
  -- Gültiger Link: fragen, freigeben, kein zweites Mal
  perform freigabe_frage(g, 'Max', 'Was kostet das genau?');
  perform freigabe_entscheiden(g, true, 'Max Kunde');
  begin perform freigabe_entscheiden(g, false, 'Max Kunde'); raise exception 'TEST: doppelt entschieden';
  exception when raise_exception then if sqlerrm not like '%bereits beantwortet%' then raise; end if; end;
end $$;
reset role;

do $$ begin
  if (select count(*) from auftragsposition p join freigabe f on f.position_id = p.id where f.status = 'freigegeben' and f.text = 'Bremsscheiben hinten') <> 1 then
    raise exception 'TEST: freigegebene Position fehlt oder doppelt';
  end if;
  if (select count(*) from nachricht where text like 'Frage zur Freigabe%Was kostet%') <> 1 then raise exception 'TEST: Frage nicht gespeichert'; end if;
end $$;
rollback;
