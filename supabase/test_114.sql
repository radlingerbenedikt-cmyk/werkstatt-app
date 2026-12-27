-- 114: Unmögliche Werte, Rückgabe berichtigen, Unbenutztes löschen; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0114-0000000000b1', 'a114@example.org'), ('00000000-0000-0000-0114-0000000000c9', 'chef114@example.org');
delete from mitarbeiter_zugang where user_id::text like '00000000-0000-0000-0114-%';
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0114-0000000000c9', 'chef114@example.org', 'chef');
insert into mitarbeiter_zugang (user_id, email, rolle, rechte) values ('00000000-0000-0000-0114-0000000000b1', 'a114@example.org', 'mitarbeiter', '{}');
insert into firma (id, name) values (1, 'Test') on conflict (id) do nothing;
insert into kunde (id, nachname) values ('00000000-0000-0000-0114-000000000001', 'Test 114');
insert into fahrzeug (id, kunde_id, kennzeichen) values ('00000000-0000-0000-0114-0000000000f1', '00000000-0000-0000-0114-000000000001', 'RO-T 1'), ('00000000-0000-0000-0114-0000000000f2', '00000000-0000-0000-0114-000000000001', 'RO-T 2');
insert into auftrag (kunde_id, fahrzeug_id) values ('00000000-0000-0000-0114-000000000001', '00000000-0000-0000-0114-0000000000f2');
insert into lieferant (id, name) values ('00000000-0000-0000-0114-0000000000e1', 'Leer');
insert into leihwagen (id, kennzeichen, km_stand) values ('00000000-0000-0000-0114-0000000000d1', 'RO-L 1', 12010);
insert into leihvertrag (id, leihwagen_id, kunde_id, von, bis) values ('00000000-0000-0000-0114-0000000000a1', '00000000-0000-0000-0114-0000000000d1', '00000000-0000-0000-0114-000000000001', now() - interval '1 day', now() + interval '1 day');
update leihvertrag set status = 'ausgegeben', ausgabe_km = 12010, ausgabe_tank = 8, ausgabe_am = now() - interval '1 day', fahrer_name = 'T', fuehrerschein_geprueft_am = now(), unterschrift = 'data:image/png;base64,iVBORw0KGgo=', unterschrift_name = 'T' where id = '00000000-0000-0000-0114-0000000000a1';
insert into inventur (id, bezeichnung) values ('00000000-0000-0000-0114-0000000000e2', 'Versehen');
create function pg_temp.als(p text, m text) returns void language sql as $$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0114-0000000000%s","email":"%s114@example.org","role":"authenticated"}', p, m), true) $$;
create function pg_temp.nein(p text, muster text) returns void language plpgsql as $$ begin
  begin execute p; exception when others then if sqlerrm not like muster then raise exception 'TEST: % → %', p, sqlerrm; end if; return; end;
  raise exception 'TEST: ging durch: %', p;
end $$;
grant execute on function pg_temp.als(text, text), pg_temp.nein(text, text) to authenticated;
select pg_temp.als('c9', 'chef'); set local role authenticated;
do $$ declare l leihvertrag; begin
  perform pg_temp.nein('insert into paket (name, festpreis_netto) values (''T'', -5)', 'Festpreis muss%');
  perform pg_temp.nein('update lieferant set skonto_prozent = 150 where id = ''00000000-0000-0000-0114-0000000000e1''', 'Skonto%');
  perform pg_temp.nein('update lieferant set name = ''  '' where id = ''00000000-0000-0000-0114-0000000000e1''', 'Bitte einen Namen%');
  perform pg_temp.nein('update auftrag set kostengrenze = -100 where kunde_id = ''00000000-0000-0000-0114-000000000001''', 'Kostengrenze%');
  perform pg_temp.nein('insert into reifeneinlagerung (kunde_id, lagerplatz, profil_vl) values (''00000000-0000-0000-0114-000000000001'', ''A'', 30)', 'Profil%');
  perform pg_temp.nein('update firma set iban = ''DE6389299577190''', 'Die IBAN%');
  perform pg_temp.nein('update firma set ust_id = ''DE9405027''', 'Die USt-IdNr%');
  perform pg_temp.nein('insert into datenschutz_vorgang (art, eingang_am) values (''auskunft'', now() + interval ''5 days'')', '%Zukunft%');
  update firma set iban = 'DE89 3704 0044 0532 0130 00', ust_id = 'DE123456789';
  update lieferant set iban = 'GB82WEST12345698765432', skonto_prozent = 2 where id = '00000000-0000-0000-0114-0000000000e1';
  -- Rückgabe mit Tippfehler, dann berichtigt
  update leihvertrag set status = 'zurueck', rueckgabe_km = 999999, rueckgabe_tank = 8 where id = '00000000-0000-0000-0114-0000000000a1';
  if (select km_stand from leihwagen where id = '00000000-0000-0000-0114-0000000000d1') <> 999999 then raise exception 'TEST: Ausgangslage'; end if;
  perform pg_temp.nein('update leihvertrag set rueckgabe_km = 5 where id = ''00000000-0000-0000-0114-0000000000a1''', 'km-Stand bei Rückgabe%');
  perform pg_temp.nein('update leihvertrag set fahrer_name = ''X'' where id = ''00000000-0000-0000-0114-0000000000a1''', '%unterschrieben%');
  update leihvertrag set rueckgabe_km = 12050 where id = '00000000-0000-0000-0114-0000000000a1' returning * into l;
  if l.notiz not like '%vorher 999999 km%' then raise exception 'TEST: alter Wert fehlt: %', l.notiz; end if;
  if (select km_stand from leihwagen where id = '00000000-0000-0000-0114-0000000000d1') <> 12050 then raise exception 'TEST: Wagen nicht berichtigt'; end if;
  -- Löschen
  perform pg_temp.nein('select unbenutzt_loeschen(''fahrzeug'', ''00000000-0000-0000-0114-0000000000f2'')', 'Das wird schon verwendet%');
  perform pg_temp.nein('select unbenutzt_loeschen(''kunde'', ''00000000-0000-0000-0114-000000000001'')', 'Das lässt sich nicht%');
  perform pg_temp.nein('select unbenutzt_loeschen(''leihwagen'', ''00000000-0000-0000-0114-0000000000d1'')', 'Das wird schon verwendet%');
end $$;
select pg_temp.als('b1', 'a');
select pg_temp.nein('select unbenutzt_loeschen(''lieferant'', ''00000000-0000-0000-0114-0000000000e1'')', 'Dafür fehlt%');
select pg_temp.als('c9', 'chef');
select unbenutzt_loeschen('lieferant', '00000000-0000-0000-0114-0000000000e1'), unbenutzt_loeschen('fahrzeug', '00000000-0000-0000-0114-0000000000f1'), unbenutzt_loeschen('inventur', '00000000-0000-0000-0114-0000000000e2');
reset role;
do $$ begin
  if exists (select 1 from lieferant where name = 'Leer') or exists (select 1 from inventur where bezeichnung = 'Versehen') then raise exception 'TEST: nicht gelöscht'; end if;
  if not exists (select 1 from audit_log where tabelle = 'lieferant' and aktion = 'DELETE' and datensatz_id = '00000000-0000-0000-0114-0000000000e1') then raise exception 'TEST: Löschen nicht protokolliert'; end if;
  if has_function_privilege('anon', 'public.unbenutzt_loeschen(text, uuid)', 'execute') then raise exception 'TEST: anon'; end if;
  if pg_get_functiondef('werkstatt_intern.kunde_hindernisse(uuid)'::regprocedure) not like '%o.offen < 0%' then raise exception 'TEST: Hindernisse'; end if;
end $$;
rollback;
