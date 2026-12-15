-- API-Zugriff: nur ausdrücklich öffentliche RPCs für anonyme Nutzer.
-- In PGlite ohne Supabase-Rollen bleibt die Migration wirkungslos.
do $$
declare f record; v record;
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') or
     not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  for f in select p.oid::regprocedure as signatur, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public, anon', f.signatur);
    execute format('grant execute on function %s to authenticated', f.signatur);
    if f.proname in ('freigabe_lesen','freigabe_entscheiden','freigabe_frage',
      'portal_lesen','portal_rechnung','portal_erinnerungen','portal_nachrichten','portal_schreiben',
      'termin_angebot','termin_slots','aktion_slots','termin_buchen','feiertag_by') then
      execute format('grant execute on function %s to anon', f.signatur);
    end if;
  end loop;
  for v in select schemaname, viewname from pg_views where schemaname = 'public' loop
    execute format('revoke all on %I.%I from public, anon', v.schemaname, v.viewname);
  end loop;
end $$;
