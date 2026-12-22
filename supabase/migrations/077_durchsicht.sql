-- =====================================================================
--  077: Durchsicht beim Check-in und in der Werkstatt, Zusatzangebote
--   1. fahrzeugcheck: angekreuzte Prüfpunkte und die Angebote daraus, je Auftrag einmal bei der Annahme und einmal in der Werkstatt.
--      Nach der Unterschrift ist die Durchsicht der Annahme eingefroren.
--   2. zusatzangebot: Standardpreise je Prüfpunkt
--   3. check_speichern(): „Ja“ wird zur Position im Auftrag, „Später“ zu einer Freigabe-Anfrage. Alles oder nichts, wiederholbar.
--   4. Fehler aus 071: Beim Anonymisieren eines Kunden blieben Ticketinhalte stehen, weil dabei die Auslöser ruhen.
--  Benötigt 076. Mehrfach ausführbar.
-- =====================================================================
create table if not exists fahrzeugcheck (
  id            uuid primary key default gen_random_uuid(),
  auftrag_id    uuid not null references auftrag(id),
  fahrzeug_id   uuid references fahrzeug(id),
  art           text not null check (art in ('annahme', 'werkstatt')),
  punkte        jsonb not null default '{}' check (jsonb_typeof(punkte) = 'object' and octet_length(punkte::text) <= 30000),
  angebote      jsonb not null default '[]' check (jsonb_typeof(angebote) = 'array' and octet_length(angebote::text) <= 60000),
  erstellt_am   timestamptz not null default now(),
  geaendert_am  timestamptz not null default now(),
  erstellt_von  text not null default app_benutzer(),
  unique (auftrag_id, art)
);
create index if not exists fahrzeugcheck_fahrzeug_idx on fahrzeugcheck (fahrzeug_id, erstellt_am desc);

create table if not exists zusatzangebot (
  punkt         text primary key check (punkt ~ '^[a-z_]{2,40}$'),
  netto         numeric(12,2) not null check (netto > 0),
  geaendert_am  timestamptz not null default now()
);

create or replace function public.check_speichern(p_auftrag uuid, p_art text, p_punkte jsonb, p_angebote jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare a auftrag; v_a jsonb; v_id uuid; v_netto numeric; v_text text; v_foto uuid; v_satz numeric; v_klein boolean; alt fahrzeugcheck; neu jsonb := '[]';
begin
  perform werkstatt_intern.nur_freigeschaltet();
  select * into a from auftrag where id = p_auftrag for update;
  if not found then raise exception 'Auftrag nicht gefunden.'; end if;
  if p_art is null or p_art not in ('annahme', 'werkstatt') then raise exception 'Unbekannte Art der Durchsicht.'; end if;
  if jsonb_typeof(p_punkte) is distinct from 'object' or jsonb_typeof(p_angebote) is distinct from 'array' or jsonb_array_length(p_angebote) > 100 then raise exception 'Die Durchsicht ist unvollständig.'; end if;
  select * into alt from fahrzeugcheck where auftrag_id = p_auftrag and art = p_art;
  if p_art = 'annahme' and a.unterschrieben_am is not null then
    if alt.id is null then raise exception 'Das Annahmeprotokoll ist schon unterschrieben. Bitte die Durchsicht in der Werkstatt benutzen.'; end if;
    return to_jsonb(alt);   -- zweite Übertragung nach einem Funkloch
  end if;
  if a.status not in ('angenommen', 'in_arbeit', 'fertig') then raise exception 'Der Auftrag ist schon abgeschlossen.'; end if;
  select coalesce(standard_ust, 19), coalesce(kleinunternehmer, false) into v_satz, v_klein from firma limit 1;

  for v_a in select * from jsonb_array_elements(p_angebote) loop
    v_id := (v_a ->> 'id')::uuid; v_netto := round((v_a ->> 'netto')::numeric, 2); v_text := left(btrim(v_a ->> 'text'), 300);
    if v_id is null or coalesce(v_text, '') = '' or v_a ->> 'antwort' is null or v_a ->> 'antwort' not in ('ja', 'spaeter', 'nein', 'offen') then raise exception 'Ein Angebot ist unvollständig.'; end if;
    if v_netto <= 0 then raise exception 'Der Preis für „%“ muss über 0 € liegen.', v_text; end if;
    -- Eine Zusage, die schon im Auftrag steht, lässt sich hier nicht mehr umdrehen
    if exists (select 1 from jsonb_array_elements(coalesce(alt.angebote, '[]')) y where y ->> 'id' = v_a ->> 'id' and (y ->> 'antwort' = 'ja' or (y ->> 'antwort' = 'spaeter' and y ->> 'netto' is not null))) then
      neu := neu || (select y from jsonb_array_elements(alt.angebote) y where y ->> 'id' = v_a ->> 'id' limit 1);
      continue;
    end if;
    if v_a ->> 'antwort' = 'ja' then
      if v_netto is null then raise exception 'Für „%“ fehlt der Preis.', v_text; end if;
      insert into auftragsposition (id, auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz)
        values (v_id, a.id, (select coalesce(max(pos), 0) + 1 from auftragsposition where auftrag_id = a.id), v_text, 1, 'pausch.', v_netto, coalesce(v_satz, 19)) on conflict (id) do nothing;
    elsif v_a ->> 'antwort' = 'spaeter' and v_netto is not null then
      select id into v_foto from auftrag_foto where id = (v_a ->> 'foto_id')::uuid and auftrag_id = a.id;
      insert into freigabe (id, auftrag_id, text, betrag_netto, ust_satz, foto_id, erstellt_von)
        values (v_id, a.id, v_text, v_netto, case when v_klein then 0 else coalesce(v_satz, 19) end, v_foto, app_benutzer()) on conflict (id) do nothing;
    end if;
    neu := neu || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id', v_id, 'punkt', left(v_a ->> 'punkt', 40), 'stufe', left(v_a ->> 'stufe', 10), 'text', v_text, 'netto', v_netto, 'antwort', v_a ->> 'antwort')));
  end loop;
  -- Früher Zugesagtes oder Angefragtes bleibt stehen, auch wenn die App es nicht mitschickt
  neu := (select coalesce(jsonb_agg(y), '[]') from jsonb_array_elements(coalesce(alt.angebote, '[]')) y
           where (y ->> 'antwort' = 'ja' or (y ->> 'antwort' = 'spaeter' and y ->> 'netto' is not null)) and not exists (select 1 from jsonb_array_elements(neu) z where z ->> 'id' = y ->> 'id')) || neu;

  insert into fahrzeugcheck (auftrag_id, fahrzeug_id, art, punkte, angebote, erstellt_von) values (a.id, a.fahrzeug_id, p_art, p_punkte, neu, app_benutzer())
    on conflict (auftrag_id, art) do update set punkte = excluded.punkte, angebote = excluded.angebote, fahrzeug_id = excluded.fahrzeug_id, geaendert_am = now()
    returning * into alt;
  return to_jsonb(alt);
end $$;

create or replace function public.zusatzangebot_setzen(p_punkt text, p_netto numeric) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_freigeschaltet();
  if p_netto is null then delete from zusatzangebot where punkt = p_punkt; return; end if;
  insert into zusatzangebot (punkt, netto) values (p_punkt, p_netto) on conflict (punkt) do update set netto = excluded.netto, geaendert_am = now();
end $$;

-- ---------- Datenschutz: ohne Auslöser, die beim Anonymisieren ruhen ----------
create or replace function werkstatt_intern.kunde_zusatz_leeren(p_kunde uuid) returns void
language plpgsql volatile set search_path = public, pg_temp as $$
declare t text[];
begin
  select coalesce(array_agg(id::text), '{}') into t from ticket where kunde_id = p_kunde;
  delete from ticket_eintrag where art = 'kommentar' and ticket_id::text = any(t);
  delete from meldung where link in (select '#/tickets?id=' || x from unnest(t) x);
  update ticket set titel = 'gelöscht', beschreibung = null where id::text = any(t);
  update audit_log set alt = alt - array['titel', 'beschreibung'], neu = neu - array['titel', 'beschreibung'] where tabelle = 'ticket' and datensatz_id = any(t);
  -- Freitext zu den Prüfpunkten; Zustand und Preise ohne Personenbezug bleiben
  update fahrzeugcheck c set punkte = (select coalesce(jsonb_object_agg(k, v - 'notiz'), '{}') from jsonb_each(c.punkte) e(k, v)) from auftrag a where a.id = c.auftrag_id and a.kunde_id = p_kunde;
  update audit_log set alt = alt - 'punkte', neu = neu - 'punkte' where tabelle = 'fahrzeugcheck' and coalesce(neu, alt) ->> 'auftrag_id' in (select id::text from auftrag where kunde_id = p_kunde);
end $$;
do $$
declare f record; anker constant text := 'perform werkstatt_intern.protokoll_leeren(''kunde'', array[p_kunde::text]';
begin
  select oid, prosrc into f from pg_proc where oid = 'werkstatt_intern.kunde_leeren(uuid)'::regprocedure;
  if f.prosrc not like '%kunde_zusatz_leeren%' then
    if position(anker in f.prosrc) = 0 then raise exception '077: kunde_leeren konnte nicht ergänzt werden (067 fehlt?)'; end if;
    execute replace(pg_get_functiondef(f.oid), anker, 'perform werkstatt_intern.kunde_zusatz_leeren(p_kunde);' || E'\n  ' || anker);
  end if;
  select oid, prosrc into f from pg_proc where oid = 'public.kunde_auskunft(uuid)'::regprocedure;
  if f.prosrc not like '%''durchsichten''%' then
    if position('''bonus'', (select' in f.prosrc) = 0 then raise exception '077: kunde_auskunft konnte nicht ergänzt werden (067 fehlt?)'; end if;
    execute replace(pg_get_functiondef(f.oid), '''bonus'', (select', $x$'durchsichten', (select coalesce(jsonb_agg(jsonb_build_object('auftrag', a.auftragsnr, 'am', c.erstellt_am, 'punkte', c.punkte, 'angebote', c.angebote) order by c.erstellt_am), '[]') from fahrzeugcheck c join auftrag a on a.id = c.auftrag_id where a.kunde_id = p_kunde),
    $x$ || '''bonus'', (select');
  end if;
  -- Schon anonymisierte Kunden nachholen
  if exists (select 1 from kunde k join ticket t on t.kunde_id = k.id where k.anonymisiert_am is not null and t.titel <> 'gelöscht') then
    perform werkstatt_intern.trigger_schalten(false);   -- sonst verbietet der Protokollschutz das Leeren
    perform werkstatt_intern.kunde_zusatz_leeren(k.id) from kunde k where k.anonymisiert_am is not null and exists (select 1 from ticket t where t.kunde_id = k.id and t.titel <> 'gelöscht');
    perform werkstatt_intern.trigger_schalten(true);
  end if;
end $$;

-- ---------- Rechte ----------
revoke all on function public.check_speichern(uuid, text, jsonb, jsonb), public.zusatzangebot_setzen(text, numeric) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$
declare t text;
begin
  drop trigger if exists fahrzeugcheck_audit on fahrzeugcheck;
  create trigger fahrzeugcheck_audit after insert or update or delete on fahrzeugcheck for each row execute function trg_audit();
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  foreach t in array array['fahrzeugcheck', 'zusatzangebot'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('drop policy if exists %I on %I', t || '_angemeldet', t);
    execute format('create policy %I on %I for select to authenticated using (true)', t || '_angemeldet', t);
    execute format('grant select on %I to authenticated', t);   -- geschrieben wird nur über die Funktionen
    execute format('grant all on %I to service_role', t);
  end loop;
  revoke all on function public.check_speichern(uuid, text, jsonb, jsonb), public.zusatzangebot_setzen(text, numeric) from anon;
  grant execute on function public.check_speichern(uuid, text, jsonb, jsonb), public.zusatzangebot_setzen(text, numeric) to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
