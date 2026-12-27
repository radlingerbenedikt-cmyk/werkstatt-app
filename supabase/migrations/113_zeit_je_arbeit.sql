-- =====================================================================
--  113: Stempeln auf eine Arbeit im Auftrag
--    Ein Stempel gehört wie bisher zum Auftrag und kann zusätzlich zu einer Position gehören. Zuordnen geht vorher und nachher.
--    Der Name der Arbeit wird mitgeschrieben: Wird die Position gelöscht, bleibt lesbar, woran gearbeitet wurde.
--    Nur Neues, zeit_start bleibt unverändert. Mehrfach ausführbar. Benötigt 098.
-- =====================================================================
alter table auftrag_zeit add column if not exists position_id uuid references auftragsposition(id) on delete set null;
alter table auftrag_zeit add column if not exists arbeit text;
create index if not exists auftrag_zeit_position_idx on auftrag_zeit (position_id);
-- Die Textgrenze aus 079 gilt auch für das neue Feld
do $$ declare alt text; begin
  select pg_get_expr(conbin, conrelid) into alt from pg_constraint where conrelid = 'public.auftrag_zeit'::regclass and conname = 'eingaben_gueltig';
  if alt like '%arbeit%' then return; end if;
  if alt is not null then alter table auftrag_zeit drop constraint eingaben_gueltig; end if;
  execute format('alter table auftrag_zeit add constraint eingaben_gueltig check (%s length(arbeit) <= 2000) not valid', case when alt is null then '' else '(' || alt || ') and' end);
  begin
    alter table auftrag_zeit validate constraint eingaben_gueltig;
  exception when check_violation then raise warning 'In „auftrag_zeit“ stehen schon ungültige Werte. Neue werden abgewiesen, die alten bleiben stehen.';
  end;
end $$;

create or replace function werkstatt_intern.trg_zeit_arbeit() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare p auftragsposition;
begin
  if tg_op = 'UPDATE' then
    if new.position_id is not distinct from old.position_id then new.arbeit := old.arbeit; return new; end if;
    if new.position_id is null and pg_trigger_depth() > 1 then new.arbeit := old.arbeit; return new; end if;   -- Position gelöscht: Name bleibt
  end if;
  new.arbeit := null;
  if new.position_id is null then return new; end if;
  select * into p from auftragsposition where id = new.position_id;
  if not found or p.auftrag_id <> new.auftrag_id then raise exception 'Diese Arbeit gehört nicht zu diesem Auftrag'; end if;
  new.arbeit := left(p.bezeichnung, 2000);
  return new;
end $$;
drop trigger if exists ac_zeit_arbeit on auftrag_zeit;
create trigger ac_zeit_arbeit before insert or update on auftrag_zeit for each row execute function werkstatt_intern.trg_zeit_arbeit();

/** Uhr auf eine Arbeit starten. Läuft die eigene Uhr schon woanders oder an einer anderen Arbeit, endet dieser Abschnitt dabei. p_position null = ganzer Auftrag */
create or replace function public.zeit_start_arbeit(p_auftrag uuid, p_zeit timestamptz, p_position uuid) returns auftrag_zeit
language plpgsql set search_path = public, pg_temp as $$
declare v_t timestamptz := coalesce(p_zeit, now()); v auftrag_zeit;
begin
  if p_zeit is not null then
    select * into v from auftrag_zeit where auftrag_id = p_auftrag and start = p_zeit and erfasst_von = app_benutzer();
    if found then return v; end if;   -- Wiederholung: schon gebucht
  end if;
  select * into v from auftrag_zeit where auftrag_id = p_auftrag and ende is null and erfasst_von = app_benutzer();
  if found and v.position_id is not distinct from p_position then return v; end if;
  update auftrag_zeit set ende = greatest(v_t, start + interval '1 minute') where ende is null and erfasst_von = app_benutzer();
  insert into auftrag_zeit (auftrag_id, start, position_id) values (p_auftrag, v_t, p_position) returning * into v;
  return v;
end $$;

revoke all on function public.zeit_start_arbeit(uuid, timestamptz, uuid) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on function public.zeit_start_arbeit(uuid, timestamptz, uuid) from anon;
  grant execute on function public.zeit_start_arbeit(uuid, timestamptz, uuid) to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
