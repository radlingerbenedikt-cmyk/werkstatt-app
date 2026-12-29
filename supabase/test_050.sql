-- Nach Migration 050: anon darf nur die öffentlichen RPCs aufrufen und keine Tabelle lesen.
begin;
do $$
declare offen text; tab text;
begin
  select string_agg(p.proname, ', ' order by p.proname) into offen
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
     and has_function_privilege('anon', p.oid, 'EXECUTE')
     and p.proname not in ('freigabe_lesen', 'freigabe_entscheiden', 'freigabe_frage',
       'portal_tor', 'portal_anmelden', 'portal_abmelden', 'portal_lesen', 'portal_rechnung', 'portal_erinnerungen', 'portal_nachrichten', 'portal_schreiben',
       'portal_servicehistorie', 'portal_termine', 'portal_termin_buchen', 'portal_freigaben_historie',
       'portal_fotos', 'portal_uebergaben', 'portal_reifenhotel', 'portal_zahlungsdaten', 'portal_bonus', 'portal_einwilligungen', 'portal_einwilligung', 'portal_angebote', 'portal_angebot_entscheiden', 'portal_aussehen', 'portal_nachrichten_stand',
       'termin_angebot', 'termin_slots', 'aktion_slots', 'termin_buchen', 'feiertag_by', 'datenschutz_angaben', 'impressum_angaben', 'freigabe_vertrag_lesen', 'freigabe_beauftragen', 'widerruf_erklaeren');
  if offen is not null then raise exception 'anon darf ausführen: %', offen; end if;

  select string_agg(c.relname, ', ' order by c.relname) into tab
    from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm')
     and (has_table_privilege('anon', c.oid, 'SELECT') or has_table_privilege('anon', c.oid, 'INSERT')
       or has_table_privilege('anon', c.oid, 'UPDATE') or has_table_privilege('anon', c.oid, 'DELETE'));
  if tab is not null then raise exception 'anon hat Tabellenrechte auf: %', tab; end if;

  if not has_function_privilege('anon', 'public.portal_lesen(uuid)', 'EXECUTE') then
    raise exception 'Kundenportal für anon gesperrt';
  end if;
  if not has_function_privilege('authenticated', 'public.bonus_buchen(uuid,integer,text)', 'EXECUTE') then
    raise exception 'Angemeldete Nutzer dürfen keine Bonuspunkte mehr buchen';
  end if;
end $$;

-- Neue Objekte dürfen nicht automatisch für anon offen sein
create function public.test_050_neu() returns int language sql as 'select 1';
create table public.test_050_neu (id int);
do $$ begin
  if has_function_privilege('anon', 'public.test_050_neu()', 'EXECUTE') then raise exception 'Neue Funktion für anon offen'; end if;
  if has_table_privilege('anon', 'public.test_050_neu', 'SELECT') then raise exception 'Neue Tabelle für anon offen'; end if;
end $$;
rollback;
