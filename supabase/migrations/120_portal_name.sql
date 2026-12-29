-- =====================================================================
--  120: Kundenportal: Nachweis lässt sich nicht mehr erraten
--    Mit dem Link und der Postleitzahl des Orts ließ sich die Hausnummer in 20 Versuchen oft erraten (gemessen: 28 von 40).
--    1. Zur Anschrift gehört jetzt der Nachname oder Firmenname. Die Seite nennt ihn nirgends.
--    2. Zehn statt zwanzig falsche Eingaben in 30 Tagen machen den Link ungültig.
--  Benötigt 118. Mehrfach ausführbar.
-- =====================================================================
/* Wörter eines Namens zum Vergleichen: „Müller-Lüdenscheidt“ → {mueller,luedenscheidt} */
create or replace function werkstatt_intern.namenswoerter(p text) returns text[]
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(array_agg(w), '{}') from regexp_split_to_table(regexp_replace(translate(replace(replace(replace(replace(lower(coalesce(p, '')), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'),
    'áàâãåéèêëíìîïóòôõúùûçčćñšžýøł', 'aaaaaeeeeiiiioooouuucccnszyol'), '[^[:alnum:]]+', ' ', 'g'), ' ') w where w <> ''
$$;
/* Stimmt der eingegebene Name? Nachname ganz (Vorname, „Familie“ dürfen dabeistehen), bei Firmen ein eigenes Wort des Firmennamens.
   Höchstens sechs Wörter, sonst ließen sich viele Namen auf einmal probieren */
create or replace function werkstatt_intern.portal_name_ok(p_kunde uuid, p_name text) returns boolean
language plpgsql stable set search_path = public, pg_temp as $$
declare e text[] := werkstatt_intern.namenswoerter(p_name); k kunde; n text[]; f text[]; eigen text[];
begin
  if length(coalesce(p_name, '')) > 100 or cardinality(e) not between 1 and 6 then return false; end if;
  select * into k from kunde where id = p_kunde;
  select coalesce(array_agg(w), '{}') into n from unnest(werkstatt_intern.namenswoerter(k.nachname)) w where w <> all (array['dr', 'prof', 'dipl', 'ing', 'familie', 'fam', 'herr', 'frau']);
  f := werkstatt_intern.namenswoerter(k.firmenname);
  if cardinality(n) > 0 and n <@ e then return true; end if;
  select coalesce(array_agg(w), '{}') into eigen from unnest(f) w where length(w) >= 3 and w <> all (array['gmbh', 'gbr', 'ohg', 'mbh', 'und', 'der', 'die', 'das', 'firma', 'autohaus', 'auto', 'kfz', 'service',
    'werkstatt', 'bau', 'handel', 'haus', 'inh', 'inhaber', 'transporte', 'technik', 'verein', 'gemeinde', 'stadt', 'dienst', 'dienste', 'haustechnik', 'elektro', 'bayern', 'deutschland', 'rosenheim']);
  return case when cardinality(eigen) > 0 then eigen && e else cardinality(f) > 0 and f <@ e end;
end $$;

drop function if exists public.portal_anmelden(uuid, text, text, text, boolean);
/* Nachweis prüfen. Falsche Eingaben kommen als Antwort zurück und nicht als Fehler, sonst ginge die Zählung verloren */
create or replace function public.portal_anmelden(p_token uuid, p_plz text default null, p_hausnummer text default null, p_fin text default null, p_merken boolean default false, p_name text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare k kunde; v_arten text[]; v_ok boolean := false; v_werkstatt boolean := werkstatt_intern.portal_werkstatt(); n int; s uuid; v_bis timestamptz;
begin
  delete from werkstatt_intern.portal_sitzung where gueltig_bis < now();
  delete from werkstatt_intern.portal_versuch where am < now() - interval '30 days';
  -- Die Sperre stellt gleichzeitige Versuche hintereinander, sonst ließe sich die Grenze umgehen
  select * into k from kunde where portal_token = p_token and portal_bis > now() and aktiv and anonymisiert_am is null for no key update;
  if not found then return null; end if;
  if v_werkstatt then v_ok := true;
  else
    select count(*) into n from werkstatt_intern.portal_versuch where kunde_id = k.id and am > now() - interval '1 hour';
    if n >= 5 then return jsonb_build_object('ok', false, 'gesperrt', true); end if;
    v_arten := werkstatt_intern.portal_arten(k.id);
    if 'adresse' = any(v_arten) and length(coalesce(p_plz, '')) between 1 and 20 and length(coalesce(p_hausnummer, '')) between 1 and 20
       and cardinality(werkstatt_intern.namenswoerter(p_name)) > 0 then
      v_ok := upper(regexp_replace(p_plz, '[^0-9A-Za-z]', '', 'g')) = upper(regexp_replace(k.plz, '[^0-9A-Za-z]', '', 'g'))
          and ltrim(substring(p_hausnummer from '[0-9]+'), '0') = werkstatt_intern.hausnummer(k.strasse)
          and werkstatt_intern.portal_name_ok(k.id, p_name);
    elsif 'fin' = any(v_arten) and length(regexp_replace(coalesce(p_fin, ''), '[^0-9A-Za-z]', '', 'g')) between 4 and 17 then
      v_ok := exists (select 1 from fahrzeug f where f.kunde_id = k.id and f.aktiv and length(btrim(f.fin)) >= 11
                and right(upper(btrim(f.fin)), 4) = right(upper(regexp_replace(p_fin, '[^0-9A-Za-z]', '', 'g')), 4));
    else return jsonb_build_object('ok', false, 'leer', true);
    end if;
  end if;

  if not coalesce(v_ok, false) then
    insert into werkstatt_intern.portal_versuch (kunde_id) values (k.id);
    if n + 1 >= 5 then
      perform werkstatt_intern.ereignis('portal', 'Kundenportal von Kunde ' || k.kundennr || ': fünf falsche Eingaben, eine Stunde gesperrt', true);
    end if;
    if (select count(*) from werkstatt_intern.portal_versuch where kunde_id = k.id) >= 10 then
      update kunde set portal_token = null where id = k.id;
      delete from werkstatt_intern.portal_sitzung where kunde_id = k.id;
      delete from werkstatt_intern.portal_versuch where kunde_id = k.id;
      perform werkstatt_intern.ereignis('portal', 'Kundenportal von Kunde ' || k.kundennr || ': zu viele falsche Eingaben, der Link ist ungültig. Bei Bedarf neuen Link schicken', true);
      return null;
    end if;
    return jsonb_build_object('ok', false, 'gesperrt', n + 1 >= 5, 'rest', greatest(4 - n, 0));
  end if;

  if not v_werkstatt then delete from werkstatt_intern.portal_versuch where kunde_id = k.id; end if;
  delete from werkstatt_intern.portal_sitzung where pruefwert in (select pruefwert from werkstatt_intern.portal_sitzung where kunde_id = k.id order by erstellt_am desc offset 19);
  s := gen_random_uuid();
  v_bis := now() + case when v_werkstatt then interval '2 hours' when p_merken then interval '30 days' else interval '12 hours' end;
  insert into werkstatt_intern.portal_sitzung (pruefwert, kunde_id, link, gueltig_bis) values (werkstatt_intern.portal_pruefwert(s), k.id, werkstatt_intern.portal_pruefwert(k.portal_token), v_bis);
  return jsonb_build_object('ok', true, 'sitzung', s, 'bis', v_bis);
end $$;

revoke all on function public.portal_anmelden(uuid, text, text, text, boolean, text) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on function werkstatt_intern.namenswoerter(text), werkstatt_intern.portal_name_ok(uuid, text) from anon, authenticated, service_role;
  grant execute on function public.portal_anmelden(uuid, text, text, text, boolean, text) to anon, authenticated, service_role;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
