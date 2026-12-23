-- 099: Speisekarte; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0099-0000000000b1', 'max99@example.org'), ('00000000-0000-0000-0099-0000000000f1', 'fremd99@example.org') on conflict do nothing;
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0099-0000000000b1', 'max99@example.org', 'mitarbeiter') on conflict (user_id) do update set rolle = 'mitarbeiter';
delete from mitarbeiter_zugang where user_id = '00000000-0000-0000-0099-0000000000f1';
insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0099-000000000001', 'privat', 'Test 099');
insert into auftrag (id, kunde_id, status) values ('00000000-0000-0000-0099-0000000000a1', '00000000-0000-0000-0099-000000000001', 'in_arbeit'), ('00000000-0000-0000-0099-0000000000a2', '00000000-0000-0000-0099-000000000001', 'angenommen');
update paket set nr = null where nr in (997, 998, 999);
insert into paket (id, name, nr, gruppe, festpreis_netto) values ('00000000-0000-0000-0099-0000000000d1', 'Radschraube fest', 998, 'erschwernis', null), ('00000000-0000-0000-0099-0000000000d2', 'Klima 099', 999, 'arbeit', 99);
insert into paket_position (paket_id, pos, bezeichnung, menge, einheit, einzelpreis_netto) values ('00000000-0000-0000-0099-0000000000d1', 1, 'Radschraube fest', 0.25, 'Std', 80), ('00000000-0000-0000-0099-0000000000d2', 1, 'Kältemittel', 1, 'Stk', null);
insert into artikel (id, artikelnr, bezeichnung, ean, vk_netto) values ('00000000-0000-0000-0099-0000000000e1', 'T99-YZ', 'Testfilter', '4000000000099', 12);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0099-0000000000b1","email":"max99@example.org","role":"authenticated"}', true); set local role authenticated;
do $$
declare x uuid := '00000000-0000-0000-0099-0000000000a1'; r jsonb;
begin
  r := scan_buchen('00000000-0000-0000-0099-000000000101', x, 's-998');
  r := scan_buchen('00000000-0000-0000-0099-000000000101', x, 's-998');   -- vom Handy zweimal geschickt
  if not (r ->> 'schon')::boolean or (select sum(menge) from auftragsposition where auftrag_id = x) <> 0.25 then raise exception 'TEST: doppelt gebucht'; end if;
  perform scan_buchen('00000000-0000-0000-0099-000000000102', x, '998');
  if (select count(*) from auftragsposition where auftrag_id = x) <> 1 or (select menge from auftragsposition where auftrag_id = x) <> 0.5 then raise exception 'TEST: Menge nicht erhöht'; end if;
  perform scan_buchen('00000000-0000-0000-0099-000000000103', x, 'S-999');
  if (select count(*) from auftragsposition where auftrag_id = x) <> 3 or (select sum(menge * einzelpreis_netto) from auftragsposition where auftrag_id = x) <> 139 then raise exception 'TEST: Festpreis falsch'; end if;
  perform scan_buchen('00000000-0000-0000-0099-000000000104', x, '4000000000099'); perform scan_buchen('00000000-0000-0000-0099-000000000105', x, 't99-yz');
  if (select menge from auftragsposition where auftrag_id = x and artikel_id is not null) <> 2 then raise exception 'TEST: Lagerteil nicht gezählt'; end if;
  if (select count(*) from scan_liste() where auftrag_id = x) <> 5 then raise exception 'TEST: Verlauf unvollständig'; end if;
  perform scan_zurueck('00000000-0000-0000-0099-000000000102'); perform scan_zurueck('00000000-0000-0000-0099-000000000102');
  if (select menge from auftragsposition where auftrag_id = x and bezeichnung = 'Radschraube fest') <> 0.25 then raise exception 'TEST: Zurücknehmen falsch'; end if;
  perform scan_zurueck('00000000-0000-0000-0099-000000000103');
  if (select count(*) from auftragsposition where auftrag_id = x) <> 2 then raise exception 'TEST: Paket nicht ganz zurückgenommen'; end if;
  begin perform scan_buchen('00000000-0000-0000-0099-000000000106', x, 'S-997'); raise exception 'TEST: unbekannte Nummer angenommen'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  begin perform scan_buchen('00000000-0000-0000-0099-000000000101', '00000000-0000-0000-0099-0000000000a2', 'S-998'); raise exception 'TEST: Buchung in fremdem Auftrag'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end;
  begin perform 1 from werkstatt_intern.scan_buchung; raise exception 'TEST: Verlauf direkt lesbar'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update auftrag set status = 'storniert' where id = '00000000-0000-0000-0099-0000000000a2';
set local role authenticated;
do $$ begin perform scan_buchen('00000000-0000-0000-0099-000000000107', '00000000-0000-0000-0099-0000000000a2', 'S-998'); raise exception 'TEST: in stornierten Auftrag gebucht'; exception when raise_exception then if sqlerrm like 'TEST%' then raise; end if; end $$;
reset role; select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0099-0000000000f1","email":"fremd99@example.org","role":"authenticated"}', true); set local role authenticated;
do $$ begin perform scan_buchen(gen_random_uuid(), '00000000-0000-0000-0099-0000000000a1', 'S-998'); raise exception 'TEST: fremdes Konto bucht'; exception when insufficient_privilege then null; end $$;
do $$ begin perform scan_liste(); raise exception 'TEST: fremdes Konto sieht Verlauf'; exception when insufficient_privilege then null; end $$;
reset role; set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin perform scan_liste(); raise exception 'TEST: ohne Anmeldung aufrufbar'; exception when insufficient_privilege then null; end $$;
rollback;
