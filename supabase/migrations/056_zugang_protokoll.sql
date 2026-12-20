-- =====================================================================
--  056: Freischaltungen und Sperren im Änderungsprotokoll
--  Wer hat wann wen freigeschaltet oder gesperrt? Bisher stand das nirgends.
--  Jetzt landet jede Änderung an mitarbeiter_zugang im audit_log
--  (Tabelle „mitarbeiter_zugang“, Datensatz = Benutzer-ID, Benutzer = wer es tat).
--  Mehrfach ausführbar.
-- =====================================================================
create or replace function trg_zugang_audit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare z mitarbeiter_zugang;
begin
  z := case when tg_op = 'DELETE' then old else new end;
  insert into audit_log (tabelle, datensatz_id, aktion, alt, neu)
  values ('mitarbeiter_zugang', z.user_id::text, tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
revoke all on function trg_zugang_audit() from public;

drop trigger if exists mitarbeiter_zugang_audit on mitarbeiter_zugang;
create trigger mitarbeiter_zugang_audit after insert or update or delete on mitarbeiter_zugang
  for each row execute function trg_zugang_audit();
