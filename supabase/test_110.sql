-- 110: Angebote im Kundenportal; keine bleibenden Testdaten
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0110-0000000000b1', 'mit110@example.org'), ('00000000-0000-0000-0110-0000000000f1', 'fremd110@example.org');
delete from mitarbeiter_zugang where user_id::text like '00000000-0000-0000-0110-%';
insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0110-0000000000b1', 'mit110@example.org', 'mitarbeiter');
create function pg_temp.als(p text) returns void language sql as $$ select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0110-0000000000%s","role":"authenticated"}', p), true) $$;
grant execute on function pg_temp.als(text) to authenticated, anon;
insert into firma (id, name) values (1, 'Test110') on conflict (id) do nothing;
update firma set widerruf_online = true, kleinunternehmer = false, standard_ust = 19 where id = 1;
insert into kunde (id, nachname, email, portal_token) values ('00000000-0000-0000-0110-0000000000a1', 'Angebot110', 'k110@example.org', '00000000-0000-0000-0110-0000000000d1'),
  ('00000000-0000-0000-0110-0000000000a2', 'Fremd110', null, '00000000-0000-0000-0110-0000000000d2');
-- Seit 118 öffnet nur eine Sitzung das Portal: hier steht der Link selbst als Kennung einer Sitzung
insert into werkstatt_intern.portal_sitzung (pruefwert, kunde_id, link, gueltig_bis) select h, id, h, now() + interval '1 day' from (select id, werkstatt_intern.portal_pruefwert(portal_token) h from kunde where portal_token is not null) x on conflict do nothing;
insert into auftrag (id, kunde_id, angebot, kundenwunsch) values ('00000000-0000-0000-0110-0000000000e1', '00000000-0000-0000-0110-0000000000a1', 'offen', 'Bremse');
select pg_temp.als('b1'); set local role authenticated;
do $$ declare a uuid := '00000000-0000-0000-0110-0000000000e1'; r jsonb; begin
  begin perform angebot_ins_portal(a); raise exception 'TEST: leeres Angebot'; exception when others then if sqlerrm not like '%zuerst Arbeit%' then raise; end if; end;
  insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz, ek_netto) values (a, 1, 'Beläge', 1, 33.33, 19, 11.11), (a, 2, 'Arbeit', 0.5, 99.99, 19, null), (a, 3, 'Buch', 1, 10, 7, null);
  r := angebot_ins_portal(a);
  if (r ->> 'brutto')::numeric <> round((33.33 + 50.00) * 0.19, 2) + 83.33 + 10.70 then raise exception 'TEST: Summe %', r; end if;
  if (select angebot from auftrag where id = a) <> 'verschickt' then raise exception 'TEST: Status'; end if;
  begin insert into angebot (auftrag_id, nr, positionen, netto, brutto, gueltig_bis) values (a, 'x', '[]', 1, 1, current_date); raise exception 'TEST: direkt angelegt'; exception when insufficient_privilege then null; end;
  begin update angebot set status = 'bestaetigt'; raise exception 'TEST: selbst bestätigt'; exception when insufficient_privilege then null; end;
end $$;
reset role; select set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
do $$ declare t uuid := '00000000-0000-0000-0110-0000000000d1'; r jsonb; n jsonb; begin
  r := portal_angebote(t); n := r -> 'angebote' -> 0;
  if jsonb_array_length(r -> 'angebote') <> 1 or n ->> 'status' <> 'offen' or n::text like '%ek_netto%' or n::text like '%11.11%' then raise exception 'TEST: Portal %', r; end if;
  if jsonb_array_length(portal_lesen(t) -> 'auftraege') <> 0 then raise exception 'TEST: Auftrag vor der Zusage sichtbar'; end if;
  if jsonb_array_length(portal_angebote('00000000-0000-0000-0110-0000000000d2') -> 'angebote') <> 0 then raise exception 'TEST: fremdes Angebot'; end if;
  if portal_angebote(gen_random_uuid()) is not null then raise exception 'TEST: falscher Link'; end if;
  begin perform portal_angebot_entscheiden('00000000-0000-0000-0110-0000000000d2', (n ->> 'id')::uuid, true, 'Fremd', (n ->> 'brutto')::numeric); raise exception 'TEST: fremd bestätigt'; exception when others then if sqlerrm <> 'Angebot nicht gefunden' then raise; end if; end;
  begin perform portal_angebot_entscheiden(t, (n ->> 'id')::uuid, true, 'Kunde', 1); raise exception 'TEST: falscher Preis'; exception when others then if sqlerrm not like 'Der Preis hat sich%' then raise; end if; end;
  begin perform portal_angebot_entscheiden(t, (n ->> 'id')::uuid, true, ' ', (n ->> 'brutto')::numeric); raise exception 'TEST: ohne Namen'; exception when others then if sqlerrm not like '%Namen%' then raise; end if; end;
  begin perform angebot_ins_portal('00000000-0000-0000-0110-0000000000e1'); raise exception 'TEST: anon stellt ein'; exception when insufficient_privilege then null; end;
end $$;
-- Werkstatt ändert den Preis: Der Kunde sieht den alten Stand, bis neu eingestellt wird
reset role; select pg_temp.als('b1'); set local role authenticated;
do $$ declare a uuid := '00000000-0000-0000-0110-0000000000e1'; alt numeric; begin
  select brutto into alt from angebot where auftrag_id = a and status = 'offen';
  update auftragsposition set einzelpreis_netto = 200 where auftrag_id = a and pos = 1;
  if (select brutto from angebot where auftrag_id = a and status = 'offen') <> alt then raise exception 'TEST: Angebot hat sich geändert'; end if;
  perform angebot_ins_portal(a);
  if (select count(*) from angebot where auftrag_id = a) <> 2 or (select count(*) from angebot where auftrag_id = a and status = 'offen') <> 1 then raise exception 'TEST: altes nicht zurückgezogen'; end if;
end $$;
reset role; select set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
do $$ declare t uuid := '00000000-0000-0000-0110-0000000000d1'; r jsonb; n jsonb; begin
  n := portal_angebote(t) -> 'angebote' -> 0;
  r := portal_angebot_entscheiden(t, (n ->> 'id')::uuid, true, '  Karl   Kunde ', (n ->> 'brutto')::numeric, true);
  if r ->> 'freigabe' is null or not (r -> 'vertrag' ->> 'aktiv')::boolean or not (r -> 'vertrag' ->> 'sofort_beginn')::boolean then raise exception 'TEST: Vertrag %', r; end if;
  if portal_angebote(t) -> 'angebote' -> 0 ->> 'status' <> 'bestaetigt' or jsonb_array_length(portal_lesen(t) -> 'auftraege') <> 1 then raise exception 'TEST: nach der Zusage'; end if;
  begin perform portal_angebot_entscheiden(t, (n ->> 'id')::uuid, false, 'Karl', null); raise exception 'TEST: zweimal'; exception when others then if sqlerrm not like '%schon beantwortet%' then raise; end if; end;
end $$;
reset role;
do $$ declare a uuid := '00000000-0000-0000-0110-0000000000e1'; j jsonb; begin
  if (select angebot from auftrag where id = a) <> 'zugesagt' or (select count(*) from auftragsposition where auftrag_id = a) <> 3 then raise exception 'TEST: Auftrag nach der Zusage'; end if;
  if (select entschieden_von from freigabe where auftrag_id = a) <> 'Karl Kunde' then raise exception 'TEST: Nachweis'; end if;
  j := bestaetigung_holen('auftrag', (select token from freigabe where auftrag_id = a));
  if (j ->> 'brutto')::numeric <> (select brutto from angebot where auftrag_id = a and status = 'bestaetigt') then raise exception 'TEST: Bestätigung %', j; end if;
  begin update angebot set brutto = 1; raise exception 'TEST: nachträglich geändert'; exception when others then if sqlerrm not like '%nicht geändert werden%' then raise; end if; end;
end $$;
-- Ablehnen, zurückziehen, abgelaufen
insert into auftrag (id, kunde_id, angebot) values ('00000000-0000-0000-0110-0000000000e2', '00000000-0000-0000-0110-0000000000a2', 'offen');
insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto) values ('00000000-0000-0000-0110-0000000000e2', 1, 'Öl', 1, 50);
select pg_temp.als('b1'); set local role authenticated;
do $$ declare a uuid := '00000000-0000-0000-0110-0000000000e2'; t uuid := '00000000-0000-0000-0110-0000000000d2'; begin
  perform angebot_ins_portal(a); if not angebot_zurueckziehen(a) or angebot_zurueckziehen(a) then raise exception 'TEST: zurückziehen'; end if;
  if (select angebot from auftrag where id = a) <> 'offen' or jsonb_array_length(portal_angebote(t) -> 'angebote') <> 0 then raise exception 'TEST: noch sichtbar'; end if;
  perform angebot_ins_portal(a); perform portal_angebot_entscheiden(t, (select id from angebot where auftrag_id = a and status = 'offen'), false, 'Resi', null);
  if (select angebot from auftrag where id = a) <> 'verschickt' or portal_angebote(t) -> 'angebote' -> 0 ->> 'status' <> 'abgelehnt' then raise exception 'TEST: Ablehnung'; end if;
  perform angebot_ins_portal(a);   -- neues Angebot nach einer Ablehnung
end $$;
reset role; alter table angebot disable trigger angebot_fest; update angebot set gueltig_bis = current_date - 2 where status = 'offen'; alter table angebot enable trigger angebot_fest;
do $$ begin
  begin perform portal_angebot_entscheiden('00000000-0000-0000-0110-0000000000d2', (select id from angebot where status = 'offen' and auftrag_id = '00000000-0000-0000-0110-0000000000e2'), true, 'Resi', 59.50); raise exception 'TEST: abgelaufen'; exception when others then if sqlerrm not like '%abgelaufen%' then raise; end if; end;
end $$;
select pg_temp.als('f1'); set local role authenticated;
do $$ begin if exists (select 1 from angebot) then raise exception 'TEST: gesperrtes Konto liest mit'; end if;
  begin perform angebot_ins_portal('00000000-0000-0000-0110-0000000000e2'); raise exception 'TEST: gesperrtes Konto stellt ein'; exception when insufficient_privilege then null; end; end $$;
reset role; rollback;
