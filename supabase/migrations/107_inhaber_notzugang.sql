-- =====================================================================
--  107: Inhaber-Schutz und Notzugang
--    1. Ein Chef-Konto kann als Inhaber geschützt werden. Niemand kann es sperren, herabstufen oder löschen,
--       auch kein anderer Chef und nicht über Supabase → Authentication. Weitergeben kann nur der Inhaber selbst.
--    2. Notfall-Codes zum Ausdrucken: Ist das Handy mit der Code-App weg, kommt man mit Passwort UND Einmal-Code hinein.
--       Gespeichert ist nur ein Prüfwert, kein Code. Der alte zweite Faktor wird entfernt, andere Geräte werden abgemeldet.
--
--    Nur neue Spalte, Tabellen und Funktionen; niemand wird automatisch Inhaber. Mehrfach ausführbar.
--    Wird 054, 065 oder 073 erneut ausgeführt, danach 096 und diese Datei noch einmal ausführen.
--
--    Letzter Ausweg, wenn der Inhaber dauerhaft ausfällt (nur im SQL-Editor, als Ganzes ausführen):
--      begin; select set_config('werkstatt.inhaber_wechsel', 'ja', true);
--      update mitarbeiter_zugang set inhaber = false where inhaber; commit;
-- =====================================================================
alter table mitarbeiter_zugang add column if not exists inhaber boolean not null default false;
create unique index if not exists mitarbeiter_zugang_inhaber_uidx on mitarbeiter_zugang (inhaber) where inhaber;

create table if not exists werkstatt_intern.notfall_code (
  pruefwert   bytea primary key,
  user_id     uuid not null,
  erzeugt_am  timestamptz not null default now(),
  benutzt_am  timestamptz
);
create index if not exists notfall_code_user_idx on werkstatt_intern.notfall_code (user_id);
create table if not exists werkstatt_intern.notfall_versuch (user_id uuid not null, am timestamptz not null default now());
create index if not exists notfall_versuch_idx on werkstatt_intern.notfall_versuch (user_id, am);

-- ---------- 1. Inhaber ----------
create or replace function werkstatt_intern.trg_inhaber_schutz() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.inhaber and coalesce(current_setting('werkstatt.inhaber_wechsel', true), '') <> 'ja' then
    if tg_op = 'DELETE' then raise exception using errcode = '42501', message = 'Das Inhaber-Konto ist geschützt und kann nicht gesperrt werden.'; end if;
    if not new.inhaber or new.rolle is distinct from 'chef' or new.user_id is distinct from old.user_id then
      raise exception using errcode = '42501', message = 'Das Inhaber-Konto ist geschützt. Weitergeben kann es nur der Inhaber selbst.';
    end if;
  end if;
  if tg_op = 'DELETE' then
    delete from werkstatt_intern.notfall_code where user_id = old.user_id;   -- wird das Konto später wieder frei, gelten alte Ausdrucke nicht mehr
    return old;
  end if;
  return new;
end $$;
revoke all on function werkstatt_intern.trg_inhaber_schutz() from public;
drop trigger if exists aa_inhaber_schutz on mitarbeiter_zugang;
create trigger aa_inhaber_schutz before update or delete on mitarbeiter_zugang for each row execute function werkstatt_intern.trg_inhaber_schutz();

-- Auch das Löschen des Kontos in Supabase (Authentication → Users) wird abgelehnt
create or replace function werkstatt_intern.trg_inhaber_konto() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from mitarbeiter_zugang where user_id = old.id and inhaber) then
    raise exception using errcode = '42501', message = 'Das Inhaber-Konto der Werkstatt-App ist geschützt. Bitte zuerst in der App weitergeben.';
  end if;
  return old;
end $$;
revoke all on function werkstatt_intern.trg_inhaber_konto() from public;
do $$ begin
  if to_regclass('auth.users') is null then return; end if;
  drop trigger if exists werkstatt_inhaber_schutz on auth.users;
  create trigger werkstatt_inhaber_schutz before delete on auth.users for each row execute function werkstatt_intern.trg_inhaber_konto();
exception when insufficient_privilege then raise warning 'Löschschutz für auth.users nicht möglich (fehlende Rechte).';
end $$;

/* Gibt es noch keinen Inhaber, kann ein Chef nur sich selbst eintragen. Danach gibt nur der Inhaber weiter, und nur an einen Chef */
create or replace function public.inhaber_setzen(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid := werkstatt_intern.nur_chef(); alt uuid; z mitarbeiter_zugang;
begin
  perform pg_advisory_xact_lock(hashtext('werkstatt_inhaber'));
  select user_id into alt from mitarbeiter_zugang where inhaber;
  if alt is null and p_user is distinct from ich then raise exception 'Als Inhaber kannst du zuerst nur dein eigenes Konto eintragen.'; end if;
  if alt is not null and alt <> ich then raise exception using errcode = '42501', message = 'Das kann nur der Inhaber selbst weitergeben.'; end if;
  if alt = p_user then return public.schutz_stand(); end if;
  select * into z from mitarbeiter_zugang where user_id = p_user for update;
  if not found or z.rolle <> 'chef' then raise exception 'Inhaber kann nur ein freigeschaltetes Chef-Konto werden.'; end if;
  perform set_config('werkstatt.inhaber_wechsel', 'ja', true);
  update mitarbeiter_zugang set inhaber = false where inhaber;
  update mitarbeiter_zugang set inhaber = true where user_id = p_user;
  perform set_config('werkstatt.inhaber_wechsel', '', true);
  perform werkstatt_intern.ereignis('inhaber', case when alt is null then 'Inhaber-Konto festgelegt: ' else 'Inhaber-Konto weitergegeben an: ' end || coalesce(z.email, '?'), true);
  return public.schutz_stand();
end $$;

/* Wer ist Inhaber (nur für Chefs), wie viele eigene Notfall-Codes sind noch übrig */
create or replace function public.schutz_stand() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ich uuid; chef boolean := public.ist_chef();
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  execute 'select auth.uid()' into ich;
  return jsonb_build_object('inhaber', case when chef then (select user_id from mitarbeiter_zugang where inhaber) end,
    'codes', (select count(*) from werkstatt_intern.notfall_code where user_id = ich and benutzt_am is null),
    'codes_vom', (select max(erzeugt_am) from werkstatt_intern.notfall_code where user_id = ich));
end $$;

-- ---------- 2. Notfall-Codes ----------
create or replace function werkstatt_intern.notfall_pruefwert(p_user uuid, p_code text) returns bytea
language sql immutable set search_path = public, pg_temp as $$
  select sha256(convert_to(p_user::text || ':' || regexp_replace(upper(left(coalesce(p_code, ''), 100)), '[^A-Z0-9]', '', 'g'), 'UTF8'))
$$;

/* Acht neue Codes für das eigene Konto; ältere werden ungültig. Nur diese Antwort enthält sie im Klartext */
create or replace function public.notfall_codes_neu() returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid; mail text; zeichen constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea; c text; alle text[] := '{}';
begin
  if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  if not public.anmeldung_frisch() then raise exception using errcode = '42501', message = 'Bitte die Anmeldung bestätigen und nochmal versuchen.', hint = 'ANMELDUNG_ERNEUERN'; end if;
  execute 'select auth.uid()' into ich;
  select email into mail from mitarbeiter_zugang where user_id = ich for update;
  delete from werkstatt_intern.notfall_code where user_id = ich;
  for i in 1..8 loop
    b := sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()));   -- 16 Zeichen aus 32 = 80 Bit
    c := '';
    for k in 0..15 loop c := c || substr(zeichen, (get_byte(b, k) & 31) + 1, 1); end loop;
    insert into werkstatt_intern.notfall_code (pruefwert, user_id) values (werkstatt_intern.notfall_pruefwert(ich, c), ich);
    alle := alle || regexp_replace(c, '(.{4})(?=.)', '\1-', 'g');
  end loop;
  perform werkstatt_intern.ereignis('notfall', 'Neue Notfall-Codes erstellt: ' || coalesce(mail, '?'), true);
  return jsonb_build_object('codes', to_jsonb(alle), 'stand', public.schutz_stand());
end $$;

/* Nach dem Passwort, statt des Codes vom Handy. Fehler kommen als Antwort zurück, sonst ginge der gezählte Versuch verloren */
create or replace function public.notfall_code_nutzen(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ich uuid; mail text; sid text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id'; n int; uebrig int;
begin
  if to_regprocedure('auth.uid()') is not null then execute 'select auth.uid()' into ich; end if;
  select email into mail from mitarbeiter_zugang where user_id = ich for update;
  if ich is null or not found or not werkstatt_intern.sitzung_gueltig(ich) then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
  if werkstatt_intern.zwei_faktor_stand(ich) <> 'code' then return jsonb_build_object('ok', false, 'grund', 'unnoetig'); end if;
  if not public.anmeldung_frisch() then return jsonb_build_object('ok', false, 'grund', 'anmelden'); end if;
  delete from werkstatt_intern.notfall_versuch where am < now() - interval '1 hour';
  select count(*) into n from werkstatt_intern.notfall_versuch where user_id = ich;
  if n >= 5 then return jsonb_build_object('ok', false, 'grund', 'pause'); end if;
  update werkstatt_intern.notfall_code set benutzt_am = now() where pruefwert = werkstatt_intern.notfall_pruefwert(ich, p_code) and user_id = ich and benutzt_am is null;
  if not found then
    insert into werkstatt_intern.notfall_versuch (user_id) values (ich);
    perform werkstatt_intern.ereignis('notfall', 'Falscher Notfall-Code: ' || coalesce(mail, '?'), n = 4);
    return jsonb_build_object('ok', false, 'grund', 'falsch', 'uebrig', 4 - n);
  end if;
  -- Schlägt das fehl, wird alles zurückgenommen und der Code bleibt gültig
  begin
    execute 'delete from auth.mfa_factors where user_id = $1' using ich;
  exception when insufficient_privilege then raise exception 'Der zweite Faktor lässt sich hier nicht entfernen. Bitte in Supabase unter Authentication → Users entfernen.'; end;
  if nullif(sid, '') is not null then   -- das verlorene Handy darf nicht angemeldet bleiben
    begin
      execute 'insert into werkstatt_intern.sitzung_gesperrt (session_id) select id from auth.sessions where user_id = $1 and id <> $2::uuid on conflict do nothing' using ich, sid;
    exception when undefined_table or undefined_column or invalid_schema_name or insufficient_privilege then null; end;
  end if;
  delete from werkstatt_intern.notfall_versuch where user_id = ich;
  select count(*) into uebrig from werkstatt_intern.notfall_code where user_id = ich and benutzt_am is null;
  perform werkstatt_intern.ereignis('notfall', 'Anmeldung mit Notfall-Code: ' || coalesce(mail, '?') || ' (noch ' || uebrig || ' Codes)', true);
  return jsonb_build_object('ok', true, 'uebrig', uebrig);
end $$;

-- Die Vorprüfung muss diese eine Funktion auch vor dem zweiten Faktor durchlassen; sie prüft selbst
do $$
declare d text; alt constant text := 'if pfad like ''%/rpc/zugang_ich'' then return; end if;';
begin
  select pg_get_functiondef('werkstatt_intern.zugang_pruefen()'::regprocedure) into d;
  if position('notfall_code_nutzen' in d) = 0 then
    if position(alt in d) = 0 then raise exception '107: zugang_pruefen hat einen unerwarteten Stand'; end if;
    execute replace(d, alt, 'if pfad like ''%/rpc/zugang_ich'' or pfad like ''%/rpc/notfall_code_nutzen'' then return; end if;');
  end if;
end $$;

revoke all on werkstatt_intern.notfall_code, werkstatt_intern.notfall_versuch from public;
revoke all on function werkstatt_intern.notfall_pruefwert(uuid, text), public.inhaber_setzen(uuid), public.schutz_stand(), public.notfall_codes_neu(), public.notfall_code_nutzen(text) from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on werkstatt_intern.notfall_code, werkstatt_intern.notfall_versuch from anon, authenticated;
  revoke all on function public.inhaber_setzen(uuid), public.schutz_stand(), public.notfall_codes_neu(), public.notfall_code_nutzen(text) from anon, service_role;
  grant execute on function public.inhaber_setzen(uuid), public.schutz_stand(), public.notfall_codes_neu(), public.notfall_code_nutzen(text) to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
