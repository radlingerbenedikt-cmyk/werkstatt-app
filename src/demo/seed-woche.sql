-- Demo: Autos der Woche – 4 auf dem Hof, 3 brauchen ein Angebot, 1 ist fertig (alle Angaben erfunden)
do $$
declare
  fz record; i int := 0; a uuid; heute timestamptz := (current_date + time '08:10') at time zone 'Europe/Berlin';
begin
  if exists (select 1 from auftrag where angebot is not null) then return; end if;
  update auftrag set da_seit = heute - interval '1 day' where status = 'in_arbeit' and fahrzeug_id = (select id from fahrzeug where kennzeichen = 'RO-MM 123');
  update auftrag set angebot = 'offen' where status = 'angenommen' and fahrzeug_id = (select id from fahrzeug where kennzeichen = 'RO-AB 456') and termin is null;
  update auftrag set termin = (current_date + 1 + time '10:30') at time zone 'Europe/Berlin' where status = 'angenommen' and fahrzeug_id = (select id from fahrzeug where kennzeichen = 'RO-BM 789');
  for fz in
    select f.id, f.kunde_id, f.km_stand from fahrzeug f join kunde k on k.id = f.kunde_id
     where f.aktiv and k.aktiv and not k.ist_kooperationspartner and f.kennzeichen not in ('RO-MM 123', 'RO-AB 456', 'RO-BM 789')
       and not exists (select 1 from auftrag x where x.fahrzeug_id = f.id and x.status in ('angenommen', 'in_arbeit', 'fertig'))
     order by md5(f.id::text) limit 6
  loop
    i := i + 1;
    insert into auftrag (kunde_id, fahrzeug_id, km_stand, annahme_am, kundenwunsch, status, angebot, angebot_am, da_seit, fertig_am)
    values (fz.kunde_id, fz.id, fz.km_stand, heute - interval '5 days',
      (array['Zahnriemen und Wasserpumpe, was kostet das?', 'Kratzer an der Tür lackieren', 'Klimaanlage kühlt nicht', 'Kupplung rutscht', 'Anlasser dreht nicht, abgeschleppt', 'Auspuff erneuern'])[i],
      (array['angenommen', 'angenommen', 'angenommen', 'in_arbeit', 'angenommen', 'fertig'])[i]::auftragsstatus,
      case i when 1 then 'offen' when 2 then 'verschickt' end, case i when 2 then heute - interval '4 days' end,
      case i when 3 then heute when 4 then heute - interval '3 days' when 5 then heute - interval '1 day' when 6 then heute - interval '2 days' end,
      case i when 6 then heute end) returning id into a;
    if i in (1, 2, 4, 6) then
      insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ek_netto, ust_satz) values
        (a, 1, (array['Zahnriemensatz mit Wasserpumpe', 'Lackmaterial', '', 'Kupplungssatz', '', 'Endschalldämpfer mit Dichtung'])[i], 1, 'Stk', (array[189, 95, 0, 265, 0, 148])[i], (array[121, 58, 0, 172, 0, 92])[i], 19),
        (a, 2, 'Arbeitszeit', (array[4, 3.5, 0, 5, 0, 1.2])[i], 'Std', 85, null, 19);
    end if;
  end loop;
  -- Zwei Mechaniker sind gerade eingestempelt (Namen erfunden)
  insert into auftrag_zeit (auftrag_id, start, ende, erfasst_von)
  select x.id, greatest(now() - z.von, date_trunc('day', now())), now() - z.bis, z.wer from (values
      ('RO-MM 123', interval '85 minutes', null::interval, 'stefan@kfz-muster.example'), ('RO-MM 123', interval '20 minutes', null, 'lukas@kfz-muster.example')) z(kz, von, bis, wer)
    join fahrzeug f on f.kennzeichen = z.kz join auftrag x on x.fahrzeug_id = f.id and x.status = 'in_arbeit';
end $$;
