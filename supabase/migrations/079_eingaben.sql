-- =====================================================================
--  079: Eingaben begrenzen, auch gegen ein übernommenes Mitarbeiterkonto
--   1. Fotos und Unterschriften: nur eingebettete Bilder (JPEG, PNG, WebP), keine fremden Adressen, kein SVG, begrenzte Größe.
--      Kunden sehen diese Bilder in Freigabe und Kundenportal.
--   2. Texte höchstens 100.000 Zeichen, eingelesene Belege höchstens 40 Millionen. Vorher waren es bis zu 1 GB je Feld.
--   3. E-Mail-Adressen, Empfänger und Betreff ohne Zeilenumbrüche und Steuerzeichen.
--   4. Datumsangaben zwischen 1800 und 2200.
--  Benötigt 078. Mehrfach ausführbar, erfasst dann auch neue Spalten.
-- =====================================================================
-- Steuerzeichen aus früheren Importen entfernen, sonst ließen sich diese Kunden nicht mehr bearbeiten
update kunde set email = nullif(btrim(regexp_replace(email, '[[:cntrl:]]', '', 'g')), '') where email ~ '[[:cntrl:]]';
update lieferant set email = nullif(btrim(regexp_replace(email, '[[:cntrl:]]', '', 'g')), '') where email ~ '[[:cntrl:]]';

do $$
declare r record;
begin
  for r in
    select c.relname, string_agg(case
        when a.atttypid in ('date'::regtype, 'timestamptz'::regtype, 'timestamp'::regtype) then format('%1$I >= ''1800-01-01'' and %1$I < ''2200-01-01''', a.attname)
        when a.attname = 'bild' then format('length(%1$I) <= 8000000 and %1$I ~ ''^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$''', a.attname)
        when a.attname in ('unterschrift', 'rueckgabe_unterschrift') then format('length(%1$I) <= 2000000 and %1$I ~ ''^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$''', a.attname)
        when a.attname in ('inhalt_base64', 'beleg_xml') then format('length(%I) <= 40000000', a.attname)
        when a.attname in ('email', 'empfaenger', 'cc', 'gesendet_an', 'versicherung_email') or (a.attname = 'betreff' and c.relname <> 'posteingang') then format('length(%1$I) <= 1000 and %1$I !~ ''[[:cntrl:]]''', a.attname)
        else format('length(%I) <= 100000', a.attname) end, ' and ' order by a.attnum) as regel
      from pg_class c join pg_attribute a on a.attrelid = c.oid
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname <> 'audit_log' and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
       and a.atttypid in ('text'::regtype, 'varchar'::regtype, 'date'::regtype, 'timestamptz'::regtype, 'timestamp'::regtype)
     group by c.oid, c.relname
  loop
    execute format('alter table public.%I drop constraint if exists eingaben_gueltig', r.relname);
    execute format('alter table public.%I add constraint eingaben_gueltig check (%s) not valid', r.relname, r.regel);
    begin
      execute format('alter table public.%I validate constraint eingaben_gueltig', r.relname);
    exception when check_violation then raise warning 'In „%“ stehen schon Einträge, die den neuen Regeln widersprechen. Neue werden abgewiesen, die alten bleiben stehen.', r.relname;
    end;
  end loop;
end $$;
