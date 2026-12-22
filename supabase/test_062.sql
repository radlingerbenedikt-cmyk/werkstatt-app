-- 062: nicht freigeschaltete Konten sehen auch in Auswertungen nichts; Mitarbeiter weiterhin alles
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a6', 'chef62@example.org'), ('00000000-0000-0000-0000-0000000000b6', 'fremd62@example.org');
insert into mitarbeiter_zugang (user_id, email) values ('00000000-0000-0000-0000-0000000000a6', 'chef62@example.org') on conflict do nothing;
insert into firma (name, strasse, plz, ort, steuernummer) values ('Test', 'Weg 1', '83022', 'Rosenheim', '1') on conflict do nothing;
do $$
declare k uuid; i uuid; fehlt text;
begin
  select string_agg(relname, ', ') into fehlt from pg_class where relnamespace = 'public'::regnamespace and relkind = 'v'
    and not coalesce(reloptions::text, '') ~ 'security_invoker=(true|on)';
  if fehlt is not null then raise exception 'TEST: Ansichten umgehen den Mitarbeiter-Schutz (security_invoker fehlt): %', fehlt; end if;
  insert into kunde (typ, firmenname) values ('gewerbe', 'Geheim 062') returning id into k;
  insert into rechnung (kunde_id, leistungsdatum) values (k, current_date) returning id into i;
  insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) values (i, 1, 'A', 1, 100, 19);
  perform rechnung_festschreiben(i);
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b6","role":"authenticated"}', true);
set local role authenticated;
do $$ begin if exists (select 1 from v_offene_posten) or exists (select 1 from v_export_rechnungen) then raise exception 'TEST: fremdes Konto sieht Auswertungen'; end if; end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}', true);
set local role authenticated;
do $$
declare v record;
begin
  if not exists (select 1 from v_export_rechnungen) then raise exception 'TEST: Mitarbeiter sieht keine Auswertungen'; end if;
  for v in select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'v' loop
    execute format('select count(*) from public.%I', v.relname);
  end loop;
end $$;
rollback;
