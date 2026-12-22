-- =====================================================================
--  075: Kundenlinks laufen ab
--   Ein Portal-Link gilt 12 Monate. Jeder neue Auftrag verlängert ihn wieder auf 12 Monate.
--   Ein abgelaufener Link lebt nicht wieder auf: Es braucht einen neuen.
--   Bestehende Links: 12 Monate ab dem letzten Auftrag, mindestens aber noch 30 Tage.
--  Benötigt 074. Mehrfach ausführbar.
-- =====================================================================
alter table kunde add column if not exists portal_bis timestamptz;

create or replace function werkstatt_intern.trg_portal_ablauf() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.portal_token is null then new.portal_bis := null; return new; end if;
  if tg_op = 'INSERT' or new.portal_token is distinct from old.portal_token then
    new.portal_bis := now() + interval '12 months';
  elsif new.portal_bis is distinct from old.portal_bis then
    if old.portal_bis <= now() then raise exception 'Der Kundenlink ist abgelaufen. Bitte einen neuen erzeugen.'; end if;
    new.portal_bis := least(new.portal_bis, now() + interval '12 months');
  end if;
  return new;
end $$;

-- Bestand, bevor der Auslöser greift
drop trigger if exists portal_ablauf on kunde;
update kunde k set portal_bis = greatest(now() + interval '30 days',
         coalesce((select max(coalesce(a.annahme_am, a.erstellt_am)) from auftrag a where a.kunde_id = k.id), k.erstellt_am) + interval '12 months')
 where k.portal_token is not null and k.portal_bis is null;
create trigger portal_ablauf before insert or update of portal_token, portal_bis on kunde
  for each row execute function werkstatt_intern.trg_portal_ablauf();

create or replace function werkstatt_intern.trg_portal_verlaengern() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- Nur wenn sich mehr als ein Monat ändert, sonst stünde jeder Auftrag zusätzlich im Protokoll des Kunden
  update kunde set portal_bis = now() + interval '12 months'
   where id = new.kunde_id and portal_token is not null and portal_bis > now() and portal_bis < now() + interval '11 months';
  -- Abgelaufenen Link entfernen, damit die App beim nächsten Versand einen neuen erzeugt
  update kunde set portal_token = null where id = new.kunde_id and portal_token is not null and (portal_bis is null or portal_bis <= now());
  return null;
end $$;
drop trigger if exists portal_verlaengern on auftrag;
create trigger portal_verlaengern after insert on auftrag for each row execute function werkstatt_intern.trg_portal_verlaengern();

-- Jede Portal-Funktion prüft den Link selbst. Die Ablaufprüfung kommt überall an dieselbe Stelle.
do $$
declare f record; d text; offen text;
begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
             and p.prosrc ~ 'portal_token\s*=\s*p_token' and p.prosrc !~ 'portal_bis' loop
    d := pg_get_functiondef(f.oid);
    execute regexp_replace(d, '(k\.)?portal_token\s*=\s*p_token', '(\1portal_token = p_token and \1portal_bis > now())', 'g');
  end loop;
  select string_agg(p.proname, ', ') into offen from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname like 'portal\_%' and pg_get_function_identity_arguments(p.oid) like '%p_token uuid%' and p.prosrc !~ 'portal_bis > now\(\)';
  if offen is not null then raise exception 'Ohne Ablaufprüfung: %', offen; end if;
  -- Erinnerungen: Die App lässt den Link weg, wenn er bald abläuft
  for f in select c.oid, c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'v' and c.relname in ('v_erinnerungen', 'v_bewertung_offen') loop
    d := pg_get_viewdef(f.oid);
    if d !~ 'portal_bis' then
      execute format('create or replace view public.%I with (security_invoker = true) as %s', f.relname, replace(d, 'k.portal_token', 'k.portal_token, k.portal_bis'));
    end if;
  end loop;
end $$;

revoke all on function werkstatt_intern.trg_portal_ablauf(), werkstatt_intern.trg_portal_verlaengern() from public;
