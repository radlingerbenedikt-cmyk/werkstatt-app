-- =====================================================================
--  076: Nachtsicherung in Schritten, Kopie außer Haus, Sicherung ohne Verlust
--   1. Protokoll: Unterschriften, Fotos und Belege standen bei jeder Änderung doppelt darin.
--      Jetzt steht dort ihre Prüfsumme, der volle Inhalt nur, wenn er sonst verloren wäre.
--   2. sicherung_seite liefert die Daten als Text. Im Browser wurde sonst aus 165.40 ein 165.4,
--      und nach dem Zurückspielen passte die Prüfkette der Rechnungen nicht mehr.
--   3. Nachtlauf in kleinen Schritten: Stand und Sperre liegen hier, jeder Aufruf macht ein Stück weiter.
--      Fotos und Belege gehen einmal hinaus, nicht jede Nacht.
--   4. sicherung_stand: Wie alt sind Nachtsicherung und Kopie außer Haus?
--  Benötigt 075. Mehrfach ausführbar.
-- =====================================================================

-- ---------- 1. Protokoll ohne Doppel ----------
-- Kürzt nur, was nach der Änderung unverändert in der Tabelle steht (p_neu)
create or replace function werkstatt_intern.protokoll_kurz(p jsonb, p_neu jsonb) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select p || coalesce((select jsonb_object_agg(k, 'sha256:' || encode(sha256(convert_to(v #>> '{}', 'UTF8')), 'hex')) from jsonb_each(p) e(k, v)
                         where jsonb_typeof(v) = 'string' and length(v #>> '{}') > 4000 and p_neu -> k = v), '{}'::jsonb)
$$;

create or replace function trg_audit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_alt jsonb; v_neu jsonb;
begin
  if tg_op <> 'INSERT' then v_alt := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_neu := to_jsonb(new); end if;
  insert into audit_log (tabelle, datensatz_id, aktion, alt, neu)
  values (tg_table_name, coalesce(v_neu ->> 'id', v_alt ->> 'id', v_neu ->> 'typ', v_alt ->> 'typ'), tg_op,
          werkstatt_intern.protokoll_kurz(v_alt, v_neu), werkstatt_intern.protokoll_kurz(v_neu, v_neu));
  return null;
end $$;

-- ---------- Merkzettel des Nachtlaufs (nicht über die API erreichbar) ----------
create table if not exists werkstatt_intern.sicherung_lauf (
  id            bigint generated always as identity primary key,
  begonnen_am   timestamptz not null default now(),
  satz_am       timestamptz,                         -- Daten vollständig gesichert
  fertig_am     timestamptz,                         -- auch Fotos und Belege
  soll_extern   boolean not null default false,      -- Speicher außer Haus war eingerichtet
  extern        boolean not null default false,      -- Daten liegen vollständig außer Haus
  gesperrt_bis  timestamptz not null default now(),  -- so lange arbeitet ein Aufruf daran
  versuche      int not null default 0,              -- Aufrufe ohne Fortschritt hintereinander
  salz          text not null,
  stand         jsonb not null default '{}',
  fehler        text,
  gemeldet      boolean not null default false
);
-- Große Felder: Prüfsumme je Fassung der Zeile (xmin), damit nicht jede Nacht alle Fotos gelesen werden
create table if not exists werkstatt_intern.sicherung_feld (
  tabelle text not null, schluessel text[] not null, spalte text not null, version text not null, json boolean not null, sha256 text not null, bytes bigint not null,
  primary key (tabelle, schluessel, spalte)
);
-- Welche Datei liegt schon wo?
create table if not exists werkstatt_intern.sicherung_kopie (
  ziel text not null check (ziel in ('intern', 'extern')), objekt text not null, gesichert_am timestamptz not null default now(), verwaist_am timestamptz,
  primary key (ziel, objekt)
);
-- Welcher Speicher mit welchem Passwort? Ändert sich eins davon, liegt dort nichts Brauchbares und alles geht noch einmal hinaus.
create table if not exists werkstatt_intern.sicherung_ziel (ziel text primary key, kennung text not null);
-- … und gilt dort als vorhanden? Außer Haus wird alle 90 Tage erneuert, weil der Anbieter dort nach 180 Tagen löscht.
create or replace view werkstatt_intern.sicherung_da as
  select ziel, objekt from werkstatt_intern.sicherung_kopie where ziel = 'intern' or gesichert_am > now() - interval '90 days';
alter table datensicherung add column if not exists ausser_haus boolean not null default false;

-- ---------- 2. Daten seitenweise als Text ----------
-- Schlüssel einer Tabelle: als Textfeld, zum Sortieren und aus dem Textfeld $1 zurück in die richtigen Typen
create or replace function werkstatt_intern.sicherung_schluessel(p_tabelle oid, out feld text, out folge text, out wert text)
language sql stable set search_path = public, pg_temp as $$
  select 'array[' || string_agg(format('t.%I::text', a.attname), ', ' order by x.i) || ']', string_agg(format('t.%I', a.attname), ', ' order by x.i),
         string_agg(format('($1)[%s]::%s', x.i, format_type(a.atttypid, a.atttypmod)), ', ' order by x.i)
    from pg_constraint o cross join lateral unnest(o.conkey) with ordinality x(n, i) join pg_attribute a on a.attrelid = o.conrelid and a.attnum = x.n
   where o.conrelid = p_tabelle and o.contype = 'p'
$$;

-- Dateien im Speicherbereich „belege“ mit ihrem Namen in der Sicherung
create or replace function werkstatt_intern.sicherung_belege() returns table (name text, objekt text)
language plpgsql stable set search_path = public, pg_temp as $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  return query execute $q$ select o.name::text, 'belege/' || encode(sha256(convert_to(concat_ws('|', o.name, coalesce(o.metadata ->> 'eTag', o.updated_at::text)), 'UTF8')), 'hex')
                             from storage.objects o where o.bucket_id = 'belege' $q$;
end $$;

-- Eine Seite: „=tabelle“, dann je Zeile ein Datensatz. Ausgelagerte Felder sind leer und stehen als Verweis hinter einem Tabulator.
-- enable_sort aus: Jede Seite liest am Schlüssel entlang weiter, statt jedes Mal die ganze Tabelle zu sortieren.
create or replace function werkstatt_intern.sicherung_seite(p_ab jsonb, p_bytes int, p_auslagern boolean) returns json
language plpgsql stable set search_path = public, pg_temp set timezone = 'UTC' set enable_sort = off as $$
declare t record; s record; z record; nach text[]; zeilen text[] := '{}'; groesse bigint := 0; abfrage text;
begin
  nach := array(select jsonb_array_elements_text(p_ab -> 'nach'));
  for t in select c.oid, c.relname::text collate "C" as name from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
              and (p_ab is null or c.relname::text collate "C" >= p_ab ->> 'tabelle')
           union all select null, '~belege' where p_auslagern order by 2 loop
    if t.oid is null then
      abfrage := 'select json_build_object(''name'', b.name, ''objekt'', b.objekt)::text z, array[b.name] k from werkstatt_intern.sicherung_belege() b %s order by b.name collate "C"';
      select 'b.name collate "C"' as folge, '($1)[1]' as wert into s;
    else
      select * into s from werkstatt_intern.sicherung_schluessel(t.oid);
      if s.feld is null then raise exception 'Tabelle % hat keinen Schlüssel', t.name; end if;
      if p_auslagern and exists (select 1 from werkstatt_intern.sicherung_feld f where f.tabelle = t.name) then
        select format('select (select row_to_json(x.*)::text from (select %s) x) || coalesce(E''\t'' || g.felder::text, '''') z, %s k from public.%I t
                 left join lateral (select jsonb_object_agg(f.spalte, case when f.json then ''json:'' else '''' end || f.sha256) felder from werkstatt_intern.sicherung_feld f
                                     where f.tabelle = %L and f.schluessel = %s and f.version = t.xmin::text) g on true', string_agg(format('case when g.felder ? %L then null else t.%I end as %I', a.attname, a.attname, a.attname), ', ' order by a.attnum),
                 s.feld, t.name, t.name, s.feld) into abfrage from pg_attribute a where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped;
      else
        abfrage := format('select row_to_json(t.*)::text z, %s k from public.%I t', s.feld, t.name);
      end if;
      abfrage := replace(abfrage, '%', '%%') || ' %s order by ' || s.folge;
    end if;
    zeilen := zeilen || ('=' || t.name);
    for z in execute format(abfrage, case when t.name = p_ab ->> 'tabelle' then format('where (%s) > (%s)', s.folge, s.wert) end) using nach loop
      zeilen := zeilen || z.z;
      groesse := groesse + octet_length(z.z);
      if groesse >= p_bytes then
        return json_build_object('text', array_to_string(zeilen, E'\n'), 'weiter', json_build_object('tabelle', t.name, 'nach', z.k));
      end if;
    end loop;
  end loop;
  return json_build_object('text', array_to_string(zeilen, E'\n'), 'weiter', null);
end $$;

-- Für „Sicherung jetzt erstellen“ in der App: vollständig, mit allen Fotos
create or replace function public.sicherung_seite(p_ab jsonb default null, p_bytes int default 4000000) returns json
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if to_regprocedure('auth.uid()') is not null then perform werkstatt_intern.nur_chef(); end if;
  return werkstatt_intern.sicherung_seite(p_ab, least(greatest(p_bytes, 1), 8000000), false);
end $$;

-- ---------- 3. Nachtlauf ----------
-- Große Felder erfassen, höchstens p_bytes je Aufruf. Liefert true, solange noch etwas fehlt.
create or replace function werkstatt_intern.sicherung_erfassen(p_bytes bigint) returns boolean
language plpgsql set search_path = public, pg_temp as $$
declare t record; z record; summe bigint := 0; b bigint;
begin
  for t in select f.tabelle, to_regclass('public.' || quote_ident(f.tabelle)) oid from werkstatt_intern.sicherung_feld f group by 1 loop
    if t.oid is null then delete from werkstatt_intern.sicherung_feld where tabelle = t.tabelle; continue; end if;
    execute format('delete from werkstatt_intern.sicherung_feld f where f.tabelle = %L and not exists (select 1 from public.%I t where %s = f.schluessel and t.xmin::text = f.version)',
                   t.tabelle, t.tabelle, (select feld from werkstatt_intern.sicherung_schluessel(t.oid)));
  end loop;
  for t in select c.relname::text tab, k.feld, k.folge, k.wert, string_agg(x.umfang, ', ') umfang, string_agg(format('(%L, %L::boolean, %s)', a.attname, a.atttypid = 'jsonb'::regtype, x.umfang), ', ') felder
             from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.atttypid in ('text'::regtype, 'jsonb'::regtype)
             cross join lateral (select format(case when a.atttypid = 'jsonb'::regtype then 'pg_column_size(t.%I)' else 'octet_length(t.%I)' end, a.attname) umfang) x
             cross join lateral werkstatt_intern.sicherung_schluessel(c.oid) k
            where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and k.feld is not null group by 1, 2, 3, 4 loop
    for z in execute format('select %1$s k, g.sp, g.js from public.%2$I t cross join lateral (values %3$s) g(sp, js, umfang) where greatest(%4$s) > 20000 and g.umfang > 20000 and not exists
               (select 1 from werkstatt_intern.sicherung_feld f where f.tabelle = %2$L and f.schluessel = %1$s and f.spalte = g.sp and f.version = t.xmin::text)', t.feld, t.tab, t.felder, t.umfang) loop
      execute format('insert into werkstatt_intern.sicherung_feld (tabelle, schluessel, spalte, version, json, sha256, bytes)
                      select %1$L, $1, %2$L, t.xmin::text, %3$L, encode(sha256(convert_to(t.%2$I::text, ''UTF8'')), ''hex''), octet_length(t.%2$I::text) from public.%1$I t where (%4$s) = (%5$s)
                      on conflict (tabelle, schluessel, spalte) do update set version = excluded.version, json = excluded.json, sha256 = excluded.sha256, bytes = excluded.bytes returning bytes',
                     t.tab, z.sp, z.js, t.folge, t.wert) into b using z.k;
      summe := summe + coalesce(b, 0);
      if summe >= p_bytes then return true; end if;
    end loop;
  end loop;
  return false;
end $$;

-- Die nächsten Fotos, Unterschriften und Belege aus der Datenbank, höchstens p_bytes (mindestens eines)
create or replace function werkstatt_intern.sicherung_anlagen(p_ziel text, p_bytes bigint) returns json
language plpgsql stable set search_path = public, pg_temp as $$
declare f record; s record; inhalt text; liste json[] := '{}'; summe bigint := 0;
begin
  for f in select distinct on (x.sha256) x.*, to_regclass('public.' || quote_ident(x.tabelle)) oid from werkstatt_intern.sicherung_feld x
            where not exists (select 1 from werkstatt_intern.sicherung_da d where d.ziel = p_ziel and d.objekt = 'anlagen/' || x.sha256) order by x.sha256 loop
    exit when summe > 0 and summe + f.bytes > p_bytes;
    select * into s from werkstatt_intern.sicherung_schluessel(f.oid);
    execute format('select t.%I::text from public.%I t where (%s) = (%s) and t.xmin::text = $2', f.spalte, f.tabelle, s.folge, s.wert) into inhalt using f.schluessel, f.version;
    continue when inhalt is null;   -- gerade geändert: kommt beim nächsten Mal
    liste := liste || json_build_object('objekt', 'anlagen/' || f.sha256, 'inhalt', inhalt);
    summe := summe + f.bytes;
  end loop;
  return array_to_json(liste);
end $$;

-- Einziger Zugang der Edge Function „datensicherung“ (nur Service-Schlüssel)
create or replace function public.sicherung_nacht(p_schritt text, p jsonb default '{}'::jsonb) returns json
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare l werkstatt_intern.sicherung_lauf; j json; tage interval;
begin
  case p_schritt
  when 'holen' then   -- ein Lauf je Tag; wer ihn hält, arbeitet allein daran
    perform pg_advisory_xact_lock(760076);
    select * into l from werkstatt_intern.sicherung_lauf order by id desc limit 1;
    if l.gesperrt_bis > now() then return json_build_object('laeuft', true); end if;
    if l.id is null or (p ->> 'neu')::boolean or l.begonnen_am::date < current_date then
      insert into werkstatt_intern.sicherung_lauf (soll_extern, salz) values (coalesce((p ->> 'extern')::boolean, false), coalesce(l.salz, replace(gen_random_uuid()::text, '-', ''))) returning * into l;
    elsif l.fertig_am is not null then return json_build_object('fertig', true, 'fehler', l.fehler);
    elsif l.versuche >= 8 then
      return public.sicherung_nacht('fehler', jsonb_build_object('id', l.id, 'text', coalesce(l.fehler, 'Der Lauf bricht immer wieder ab')));
    end if;
    update werkstatt_intern.sicherung_lauf set versuche = versuche + 1, gesperrt_bis = now() + interval '3 minutes' where id = l.id returning * into l;
    return json_build_object('id', l.id, 'stand', l.stand, 'salz', l.salz, 'versuche', l.versuche, 'firma', (select name from firma limit 1));

  when 'erfassen' then return to_json(werkstatt_intern.sicherung_erfassen((p ->> 'bytes')::bigint));

  when 'seite' then   -- letzte Seite: Wurde währenddessen gearbeitet?
    j := werkstatt_intern.sicherung_seite(nullif(p -> 'ab', 'null'), (p ->> 'bytes')::int, true);
    return json_build_object('text', j -> 'text', 'weiter', j -> 'weiter', 'jetzt', now(), 'geaendert',
      json_typeof(j -> 'weiter') = 'null' and exists (select 1 from audit_log where zeitpunkt >= (p ->> 'seit')::timestamptz));

  when 'speichern' then
    update werkstatt_intern.sicherung_lauf set stand = p -> 'stand', versuche = 0, gesperrt_bis = now() + case when (p ->> 'frei')::boolean then interval '0' else interval '3 minutes' end,
           satz_am = case when p ? 'satz' then now() else satz_am end, extern = extern or coalesce((p -> 'satz' ->> 'ausser_haus')::boolean, false),
           fertig_am = case when (p ->> 'fertig')::boolean then now() end, fehler = case when p ? 'fehler' then p ->> 'fehler' else fehler end
     where id = (p ->> 'id')::bigint;
    if p ? 'satz' then
      insert into datensicherung (art, datei, bytes, tabellen, datensaetze, sha256, verschluesselt, erstellt_von, ausser_haus)
        select 'automatisch', d.datei, d.bytes, d.tabellen, d.datensaetze, d.sha256, d.verschluesselt, 'automatisch', d.ausser_haus from jsonb_populate_record(null::datensicherung, p -> 'satz') d;
    end if;
    return null;

  when 'ziel' then
    if (select z.kennung from werkstatt_intern.sicherung_ziel z where z.ziel = p ->> 'ziel') is distinct from p ->> 'kennung' then
      delete from werkstatt_intern.sicherung_kopie where ziel = p ->> 'ziel';
      insert into werkstatt_intern.sicherung_ziel values (p ->> 'ziel', p ->> 'kennung') on conflict (ziel) do update set kennung = excluded.kennung;
    end if;
    return null;

  when 'anlagen' then return werkstatt_intern.sicherung_anlagen(p ->> 'ziel', (p ->> 'bytes')::bigint);

  when 'belege' then
    return (select coalesce(json_agg(x), '[]'::json) from (select b.name, b.objekt from werkstatt_intern.sicherung_belege() b
             where not exists (select 1 from werkstatt_intern.sicherung_da d where d.ziel = 'extern' and d.objekt = b.objekt) and not coalesce(p -> 'ohne', '[]') ? b.objekt order by b.name limit 10) x);

  when 'erledigt' then
    insert into werkstatt_intern.sicherung_kopie (ziel, objekt) select p ->> 'ziel', o from jsonb_array_elements_text(p -> 'objekte') o
      on conflict (ziel, objekt) do update set gesichert_am = now(), verwaist_am = null;
    return null;

  when 'fehler' then   -- eine Meldung je Lauf, bei Störungen erst nach dem dritten Versuch
    update werkstatt_intern.sicherung_lauf set fehler = left(p ->> 'text', 500), gesperrt_bis = now() where id = (p ->> 'id')::bigint returning * into l;
    if not l.gemeldet and (l.versuche >= 3 or (p ->> 'sofort')::boolean) then
      insert into meldung (art, titel, text, link) values ('sicherung', 'Nachtsicherung: Bitte prüfen', l.fehler, '#/einstellungen');
      update werkstatt_intern.sicherung_lauf set gemeldet = true where id = l.id;
    end if;
    return json_build_object('fertig', false, 'fehler', l.fehler);

  when 'aufraeumen' then   -- liefert die Dateien, die im Speicherbereich „sicherung“ weg können
    tage := make_interval(days => greatest((p ->> 'tage')::int, 7));
    with da as (select 'anlagen/' || sha256 o from werkstatt_intern.sicherung_feld union select objekt from werkstatt_intern.sicherung_belege())
    update werkstatt_intern.sicherung_kopie k set verwaist_am = case when k.verwaist_am is null then now() end
     where (k.verwaist_am is null) = (k.ziel <> p ->> 'ziel' or not exists (select 1 from da where da.o = k.objekt));
    delete from werkstatt_intern.sicherung_kopie where ziel = 'extern' and verwaist_am < now() - interval '200 days';
    if to_regclass('storage.objects') is null then return '[]'::json; end if;
    execute $q$ delete from werkstatt_intern.sicherung_kopie k where k.ziel = 'intern' and not exists (select 1 from storage.objects o where o.bucket_id = 'sicherung' and o.name = k.objekt || '.wbak') $q$;
    execute $q$ select coalesce(json_agg(x.name), '[]'::json) from (select o.name from storage.objects o left join werkstatt_intern.sicherung_kopie k on k.ziel = 'intern' and k.objekt || '.wbak' = o.name
                 where o.bucket_id = 'sicherung' and case when o.name like 'anlagen/%' then k.verwaist_am else o.created_at end < now() - $1 limit 500) x $q$ into j using tage;
    return j;
  end case;
end $$;

-- ---------- 4. Anzeige ----------
create or replace function public.sicherung_stand() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare l werkstatt_intern.sicherung_lauf; j jsonb;
begin
  perform werkstatt_intern.nur_freigeschaltet();
  select * into l from werkstatt_intern.sicherung_lauf order by id desc limit 1;
  select jsonb_build_object('seit', min(begonnen_am), 'nacht_am', max(satz_am), 'extern_am', max(satz_am) filter (where extern), 'extern_seit', min(begonnen_am) filter (where soll_extern), 'soll_extern', coalesce(l.soll_extern, false), 'fehler', l.fehler)
    into j from werkstatt_intern.sicherung_lauf;
  if l.id is null then return j; end if;
  return j || (select jsonb_build_object('anlagen', count(*), 'offen', count(*) filter (where d.objekt is null))
                 from (select 'anlagen/' || sha256 o from werkstatt_intern.sicherung_feld union select objekt from werkstatt_intern.sicherung_belege() where l.soll_extern) x
                 left join werkstatt_intern.sicherung_da d on d.ziel = case when l.soll_extern then 'extern' else 'intern' end and d.objekt = x.o);
end $$;

-- ---------- Rechte ----------
revoke all on function public.sicherung_seite(jsonb, int), public.sicherung_nacht(text, jsonb), public.sicherung_stand(), trg_audit() from public;
revoke all on all functions in schema werkstatt_intern from public;
revoke all on werkstatt_intern.sicherung_lauf, werkstatt_intern.sicherung_feld, werkstatt_intern.sicherung_kopie, werkstatt_intern.sicherung_ziel, werkstatt_intern.sicherung_da from public;
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;
  revoke all on werkstatt_intern.sicherung_lauf, werkstatt_intern.sicherung_feld, werkstatt_intern.sicherung_kopie, werkstatt_intern.sicherung_ziel, werkstatt_intern.sicherung_da from anon, authenticated;
  revoke all on function public.sicherung_seite(jsonb, int), public.sicherung_nacht(text, jsonb), public.sicherung_stand() from anon, authenticated, service_role;
  grant execute on function public.sicherung_seite(jsonb, int), public.sicherung_stand() to authenticated;
  grant execute on function public.sicherung_nacht(text, jsonb) to service_role;
  grant execute on function trg_audit() to authenticated, service_role;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
