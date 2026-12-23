-- =====================================================================
--  098: Stempeluhr – mehrere Mechaniker an einem Auto, Chef sieht wer woran arbeitet
--    1. Eine laufende Uhr je Mechaniker und Auftrag (bisher je Auftrag: der Zweite ging leer aus)
--    2. zeit_start / zeit_stopp betreffen nur die eigene Uhr. „Fertig“ und „zurück auf Angenommen“ halten alle an
--    3. Der Name am Stempel kommt vom Konto und bleibt. Fremde Stempel ändert nur ein Chef
--    4. stempel_liste(): laufende und heutige Stempel. Namen anderer sieht nur ein Chef
--  Benötigt 094. Mehrfach ausführbar.
-- =====================================================================
drop index if exists auftrag_zeit_laeuft_uidx;
create unique index auftrag_zeit_laeuft_uidx on auftrag_zeit (auftrag_id, erfasst_von) where ende is null;   -- gleicher Name: 015 legt den alten nicht wieder an

create or replace function zeit_start(p_auftrag uuid, p_zeit timestamptz default null) returns auftrag_zeit
language plpgsql as $$
declare
  v_t timestamptz := coalesce(p_zeit, now());
  v auftrag_zeit;
begin
  if p_zeit is not null then
    select * into v from auftrag_zeit where auftrag_id = p_auftrag and start = p_zeit and erfasst_von = app_benutzer();
    if found then return v; end if;   -- Wiederholung: schon gebucht
  end if;
  select * into v from auftrag_zeit where auftrag_id = p_auftrag and ende is null and erfasst_von = app_benutzer();
  if found then return v; end if;
  update auftrag_zeit set ende = greatest(v_t, start + interval '1 minute') where ende is null and auftrag_id <> p_auftrag and erfasst_von = app_benutzer();
  insert into auftrag_zeit (auftrag_id, start) values (p_auftrag, v_t) returning * into v;
  return v;
end $$;

create or replace function zeit_stopp(p_auftrag uuid, p_zeit timestamptz default null) returns auftrag_zeit
language plpgsql as $$
declare v auftrag_zeit;
begin
  update auftrag_zeit set ende = greatest(coalesce(p_zeit, now()), start + interval '1 minute')
   where auftrag_id = p_auftrag and ende is null and erfasst_von = app_benutzer() returning * into v;
  return v;
end $$;

create or replace function werkstatt_intern.trg_uhr_anhalten() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.status <> old.status and new.status in ('angenommen', 'fertig', 'storniert', 'abgerechnet') then
    -- Ohne Netz fertig gemeldet: Zeitpunkt vom Handy (fertig_am), nicht der Zeitpunkt der Übertragung
    update auftrag_zeit set ende = greatest(least(case when new.fertig_am is distinct from old.fertig_am then new.fertig_am end, now()), start + interval '1 minute')
     where auftrag_id = new.id and ende is null;
  end if;
  return new;
end $$;

create or replace function werkstatt_intern.trg_stempel_eigen() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then new.erfasst_von := app_benutzer(); return new; end if;
  new.erfasst_von := old.erfasst_von;
  if pg_trigger_depth() > 1 then return new; end if;   -- der Auftrag wurde fertig gemeldet
  if old.erfasst_von is distinct from app_benutzer() and not public.ist_chef() then
    raise exception using errcode = '42501', message = 'Das ist der Stempel eines Kollegen. Ändern kann ihn nur ein Chef.';
  end if;
  return new;
end $$;
drop trigger if exists ab_stempel_eigen on auftrag_zeit;
create trigger ab_stempel_eigen before insert or update on auftrag_zeit for each row execute function werkstatt_intern.trg_stempel_eigen();

create or replace function public.stempel_liste() returns table (id uuid, auftrag_id uuid, start timestamptz, ende timestamptz, person text, eigen boolean)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ohne_konten boolean := to_regprocedure('auth.uid()') is null;   -- Browser-Demo
  chef boolean; ich text := app_benutzer();
begin
  if not ohne_konten and not public.ist_mitarbeiter() then return; end if;
  chef := ohne_konten or public.ist_chef();
  return query select z.id, z.auftrag_id, z.start, z.ende, case when chef or z.erfasst_von = ich then z.erfasst_von end, z.erfasst_von = ich
    from auftrag_zeit z
   where z.ende is null or ((chef or z.erfasst_von = ich) and z.start >= (now() at time zone 'Europe/Berlin')::date::timestamp at time zone 'Europe/Berlin')
   order by z.start limit 500;
end $$;
create index if not exists auftrag_zeit_start_idx on auftrag_zeit (start);

revoke all on function public.stempel_liste() from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on function public.stempel_liste() from anon, service_role;
  grant execute on function public.stempel_liste() to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
