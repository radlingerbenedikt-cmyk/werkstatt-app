-- =====================================================================
--  051: Zeiterfassung sicher gegen Offline-Wiederholung
--  Die Offline-Warteschlange sendet zeit_start/zeit_stopp mit der Gerätezeit erneut,
--  wenn die Antwort im Funkloch verloren ging. Bisher entstand dabei ein zweiter
--  Zeitblock mit derselben Startzeit (Arbeitszeit doppelt in der Nachkalkulation).
--  Jetzt gilt: Start mit identischer Gerätezeit für denselben Auftrag = derselbe Block.
--  Mehrfach ausführbar.
-- =====================================================================
create or replace function zeit_start(p_auftrag uuid, p_zeit timestamptz default null) returns auftrag_zeit
language plpgsql as $$
declare
  v_t timestamptz := coalesce(p_zeit, now());
  v auftrag_zeit;
begin
  if p_zeit is not null then
    select * into v from auftrag_zeit where auftrag_id = p_auftrag and start = p_zeit;
    if found then return v; end if;   -- Wiederholung: schon gebucht
  end if;
  select * into v from auftrag_zeit where auftrag_id = p_auftrag and ende is null;
  if found then return v; end if;
  update auftrag_zeit set ende = greatest(v_t, start + interval '1 minute') where ende is null and auftrag_id <> p_auftrag;
  insert into auftrag_zeit (auftrag_id, start) values (p_auftrag, v_t) returning * into v;
  return v;
end $$;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke execute on function zeit_start(uuid, timestamptz) from public;
    grant execute on function zeit_start(uuid, timestamptz) to authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function zeit_start(uuid, timestamptz) from anon;
  end if;
end $$;
