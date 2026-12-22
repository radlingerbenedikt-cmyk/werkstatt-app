-- =====================================================================
--  078: Nur gültige Werte, Durchsicht von mehreren Geräten
--   1. Zahlen dürfen nicht „NaN“ oder unendlich sein, Datumsangaben nicht unendlich. Bisher nahm die Datenbank beides an;
--      „NaN > 0“ gilt dort sogar als wahr. Ein einziger solcher Wert machte Summen unbrauchbar und Seiten unbedienbar.
--   2. check_speichern(): prüft und kürzt die Prüfpunkte, erkennt doppelte und fremde Angebots-IDs.
--      In der Werkstatt werden nur Änderungen übernommen: Zwei Handys löschen sich nicht mehr gegenseitig die Kreuze.
--   3. Kunde anonymisieren scheitert nicht mehr an ungewöhnlich gespeicherten Prüfpunkten.
--  Benötigt 077. Mehrfach ausführbar, erfasst dann auch neue Spalten.
-- =====================================================================
do $$
declare r record;
begin
  for r in
    select c.oid, c.relname, string_agg(case when a.atttypid = 'numeric'::regtype then format('%I not in (''NaN'', ''Infinity'', ''-Infinity'')', a.attname) else format('isfinite(%I)', a.attname) end, ' and ' order by a.attnum) as regel
      from pg_class c join pg_attribute a on a.attrelid = c.oid
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
       and a.atttypid in ('numeric'::regtype, 'date'::regtype, 'timestamptz'::regtype, 'timestamp'::regtype)
     group by c.oid, c.relname
  loop
    execute format('alter table public.%I drop constraint if exists werte_gueltig', r.relname);
    execute format('alter table public.%I add constraint werte_gueltig check (%s) not valid', r.relname, r.regel);
    begin
      execute format('alter table public.%I validate constraint werte_gueltig', r.relname);
    exception when check_violation then raise warning 'In „%“ stehen schon ungültige Zahlen oder Daten. Neue werden abgewiesen, die alten bitte berichtigen.', r.relname;
    end;
  end loop;
end $$;

create or replace function werkstatt_intern.punkte_pruefen(p jsonb) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare k text; v jsonb; r jsonb := '{}';
begin
  if (select count(*) from jsonb_object_keys(p)) > 100 then raise exception 'Die Durchsicht ist unvollständig.'; end if;
  for k, v in select * from jsonb_each(p) loop
    if k !~ '^[a-z_]{2,40}$' or jsonb_typeof(v) not in ('object', 'null') or coalesce(v ->> 's', 'ok') not in ('ok', 'bald', 'jetzt') or coalesce(v ->> 'mm', '') !~ '^[0-9.,]{0,4}$'
      or coalesce(v ->> 'foto', '00000000-0000-0000-0000-000000000000') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then raise exception 'Ein Prüfpunkt der Durchsicht ist ungültig.'; end if;
    r := r || jsonb_build_object(k, case when jsonb_typeof(v) = 'null' then v else jsonb_strip_nulls(jsonb_build_object('s', v ->> 's', 'mm', nullif(v ->> 'mm', ''), 'notiz', nullif(left(btrim(v ->> 'notiz'), 300), ''), 'foto', v ->> 'foto')) end);
  end loop;
  return r;
end $$;

-- p_punkte: bei der Annahme der ganze Stand, in der Werkstatt nur Änderungen (null = Kreuz entfernt)
create or replace function public.check_speichern(p_auftrag uuid, p_art text, p_punkte jsonb, p_angebote jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare a auftrag; v_a jsonb; v_id uuid; v_ids uuid[] := '{}'; v_netto numeric; v_text text; v_foto uuid; v_satz numeric; v_klein boolean; alt fahrzeugcheck; neu jsonb := '[]'; v_punkte jsonb;
begin
  perform werkstatt_intern.nur_freigeschaltet();
  select * into a from auftrag where id = p_auftrag for update;
  if not found then raise exception 'Auftrag nicht gefunden.'; end if;
  if p_art is null or p_art not in ('annahme', 'werkstatt') then raise exception 'Unbekannte Art der Durchsicht.'; end if;
  if jsonb_typeof(p_punkte) is distinct from 'object' or jsonb_typeof(p_angebote) is distinct from 'array' then raise exception 'Die Durchsicht ist unvollständig.'; end if;
  if jsonb_array_length(p_angebote) > 100 then raise exception 'Die Durchsicht ist unvollständig.'; end if;
  select * into alt from fahrzeugcheck where auftrag_id = p_auftrag and art = p_art;
  if p_art = 'annahme' and a.unterschrieben_am is not null then
    if alt.id is null then raise exception 'Das Annahmeprotokoll ist schon unterschrieben. Bitte die Durchsicht in der Werkstatt benutzen.'; end if;
    return to_jsonb(alt);   -- zweite Übertragung nach einem Funkloch
  end if;
  if a.status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Der Auftrag ist schon abgeschlossen.'; end if;
  select coalesce(standard_ust, 19), coalesce(kleinunternehmer, false) into v_satz, v_klein from firma limit 1;

  v_punkte := werkstatt_intern.punkte_pruefen(p_punkte);
  if p_art = 'werkstatt' then v_punkte := coalesce(alt.punkte, (select punkte from fahrzeugcheck where auftrag_id = p_auftrag and art = 'annahme'), '{}') || v_punkte; end if;
  v_punkte := (select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(v_punkte) e(k, v) where jsonb_typeof(v) = 'object');

  for v_a in select * from jsonb_array_elements(p_angebote) loop
    v_id := (v_a ->> 'id')::uuid; v_netto := round((v_a ->> 'netto')::numeric, 2); v_text := left(btrim(v_a ->> 'text'), 300);
    if v_id is null or v_id = any(v_ids) or coalesce(v_text, '') = '' or coalesce(v_a ->> 'punkt', '') !~ '^[a-z_]{2,40}$' or v_a ->> 'antwort' is null or v_a ->> 'antwort' not in ('ja', 'spaeter', 'nein', 'offen') then raise exception 'Ein Angebot ist unvollständig.'; end if;
    v_ids := v_ids || v_id;
    if v_netto <= 0 then raise exception 'Der Preis für „%“ muss über 0 € liegen.', v_text; end if;
    if v_netto > 1000000 then raise exception 'Der Preis für „%“ ist ungültig.', v_text; end if;   -- auch NaN: zählt als größte Zahl
    -- Eine Zusage, die schon im Auftrag steht, lässt sich hier nicht mehr umdrehen
    if exists (select 1 from jsonb_array_elements(coalesce(alt.angebote, '[]')) y where y ->> 'id' = v_id::text and (y ->> 'antwort' = 'ja' or (y ->> 'antwort' = 'spaeter' and y ->> 'netto' is not null))) then
      neu := neu || (select y from jsonb_array_elements(alt.angebote) y where y ->> 'id' = v_id::text limit 1);
      continue;
    end if;
    if v_a ->> 'antwort' = 'ja' then
      if v_netto is null then raise exception 'Für „%“ fehlt der Preis.', v_text; end if;
      insert into auftragsposition (id, auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz)
        values (v_id, a.id, (select coalesce(max(pos), 0) + 1 from auftragsposition where auftrag_id = a.id), v_text, 1, 'pausch.', v_netto, coalesce(v_satz, 19)) on conflict (id) do nothing;
      if not found then raise exception 'Das Angebot „%“ ist schon vergeben. Bitte die Seite neu laden.', v_text; end if;
    elsif v_a ->> 'antwort' = 'spaeter' and v_netto is not null then
      select id into v_foto from auftrag_foto where id = (v_a ->> 'foto_id')::uuid and auftrag_id = a.id;
      insert into freigabe (id, auftrag_id, text, betrag_netto, ust_satz, foto_id, erstellt_von)
        values (v_id, a.id, v_text, v_netto, case when v_klein then 0 else coalesce(v_satz, 19) end, v_foto, app_benutzer()) on conflict (id) do nothing;
      if not found then raise exception 'Das Angebot „%“ ist schon vergeben. Bitte die Seite neu laden.', v_text; end if;
    end if;
    neu := neu || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id', v_id, 'punkt', v_a ->> 'punkt', 'stufe', left(v_a ->> 'stufe', 10), 'text', v_text, 'netto', v_netto, 'antwort', v_a ->> 'antwort')));
  end loop;
  -- Früher Zugesagtes oder Angefragtes bleibt stehen, auch wenn die App es nicht mitschickt; in der Werkstatt auch Abgelehntes (anderes Handy)
  neu := (select coalesce(jsonb_agg(y), '[]') from jsonb_array_elements(coalesce(alt.angebote, '[]')) y
           where (y ->> 'antwort' = 'ja' or (y ->> 'antwort' = 'spaeter' and y ->> 'netto' is not null) or (p_art = 'werkstatt' and y ->> 'antwort' <> 'offen')) and not ((y ->> 'id')::uuid = any(v_ids))) || neu;

  insert into fahrzeugcheck (auftrag_id, fahrzeug_id, art, punkte, angebote, erstellt_von) values (a.id, a.fahrzeug_id, p_art, v_punkte, neu, app_benutzer())
    on conflict (auftrag_id, art) do update set punkte = excluded.punkte, angebote = excluded.angebote, fahrzeug_id = excluded.fahrzeug_id, geaendert_am = now()
    returning * into alt;
  return to_jsonb(alt);
end $$;

do $$
declare f record;
begin
  select oid, prosrc into f from pg_proc where oid = 'werkstatt_intern.kunde_zusatz_leeren(uuid)'::regprocedure;
  if f.prosrc not like '%jsonb_typeof(v)%' then
    if position('v - ''notiz''' in f.prosrc) = 0 then raise exception '078: kunde_zusatz_leeren konnte nicht ergänzt werden (077 fehlt?)'; end if;
    execute replace(pg_get_functiondef(f.oid), 'v - ''notiz''', 'case when jsonb_typeof(v) = ''object'' then v - ''notiz'' end');
  end if;
end $$;

revoke all on function public.check_speichern(uuid, text, jsonb, jsonb) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  revoke all on function public.check_speichern(uuid, text, jsonb, jsonb) from anon;
  grant execute on function public.check_speichern(uuid, text, jsonb, jsonb) to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
