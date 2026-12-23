-- =====================================================================
--  096: Rechte je Mitarbeiter frei belegen
--  Chefs dürfen immer alles. Für jeden Mitarbeiter kreuzt ein Chef einzeln an:
--    rechnungen     Rechnungen, Zahlungen, Mahnungen und Umsatz sehen und bearbeiten
--    bank           Kontoumsätze sehen und zuordnen (schließt rechnungen ein)
--    einkauf        Bestellungen, Wareneingang und Lieferanten bearbeiten
--    lager          Bestand von Hand korrigieren und Inventur
--    preise         Verkaufspreise, Pakete, Aktionen und Kundenaufschläge ändern
--    loeschen       Fotos, Dokumente und Zeitbuchungen löschen (Kunden und Aufträge löscht niemand)
--    einstellungen  Einstellungen der Werkstatt ändern (Bank und Steuer bleiben Chefsache)
--  Vorhandene Konten behalten alles, neu freigeschaltete beginnen ohne diese Rechte.
--  Durchgesetzt wird es hier in der Datenbank; die App blendet nur passend aus.
--  Mehrfach ausführbar.
-- =====================================================================
create or replace function werkstatt_intern.alle_rechte() returns text[]
language sql immutable set search_path = public, pg_temp as $$ select array['rechnungen', 'bank', 'einkauf', 'lager', 'preise', 'loeschen', 'einstellungen'] $$;

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'mitarbeiter_zugang' and column_name = 'rechte') then
    alter table mitarbeiter_zugang add column rechte text[] not null default array['rechnungen', 'bank', 'einkauf', 'lager', 'preise', 'loeschen', 'einstellungen'];
    alter table mitarbeiter_zugang alter column rechte set default '{}';
  end if;
end $$;

create or replace function public.darf(p_recht text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid;
begin
  if to_regprocedure('auth.uid()') is null then return true; end if;   -- Browser-Demo ohne Konten
  if public.ist_chef() then return true; end if;
  if not public.ist_mitarbeiter() then return false; end if;
  execute 'select auth.uid()' into u;
  return exists (select 1 from mitarbeiter_zugang where user_id = u and p_recht = any(rechte));
end $$;

create or replace function werkstatt_intern.recht_fehlt(p_recht text) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception using errcode = '42501', message = 'Dafür fehlt deinem Konto das Recht „' || case p_recht
    when 'rechnungen' then 'Rechnungen' when 'bank' then 'Bank' when 'einkauf' then 'Einkauf' when 'lager' then 'Lager'
    when 'preise' then 'Preise' when 'loeschen' then 'Löschen' else 'Einstellungen' end || '“. Ein Chef kann es unter Einstellungen → Zugänge vergeben.';
end $$;

-- Für Funktionen mit erhöhten Rechten, an denen die Tabellenregeln vorbeigehen
create or replace function werkstatt_intern.recht_noetig(p_recht text) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  if (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role') is distinct from 'authenticated' then return; end if;
  if not public.darf(p_recht) then perform werkstatt_intern.recht_fehlt(p_recht); end if;
end $$;

-- Je Befehl, vor den Zeilenregeln: verständliche Meldung statt „0 Zeilen geändert“
create or replace function trg_recht() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  -- Zwei Schritte: In einer gemeinsamen Bedingung prüft Postgres das Aufrufrecht auch für den Server-Zugang, der hier frei ist
  if current_user <> 'authenticated' then return null; end if;
  if not public.darf(tg_argv[0]) then perform werkstatt_intern.recht_fehlt(tg_argv[0]); end if;
  return null;
end $$;

-- Je Zeile, wo es auf das Feld ankommt
create or replace function trg_recht_feld() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare n jsonb := to_jsonb(new); a jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_table_name = 'artikel' then
    -- Einkauf legt Artikel aus Belegen an und schreibt Einkaufspreise fort; fertige Verkaufspreise ändert nur „Preise“
    if (tg_op = 'INSERT' or n -> 'ek_netto' is distinct from a -> 'ek_netto') and not public.darf('preise') and not public.darf('einkauf') then perform werkstatt_intern.recht_fehlt('preise'); end if;
    if tg_op = 'UPDATE' and n -> 'vk_netto' is distinct from a -> 'vk_netto' and not public.darf('preise') then perform werkstatt_intern.recht_fehlt('preise'); end if;
  elsif tg_table_name = 'kunde' then
    if n -> 'aufschlag_prozent' is distinct from coalesce(a -> 'aufschlag_prozent', 'null'::jsonb) and not public.darf('preise') then perform werkstatt_intern.recht_fehlt('preise'); end if;
  elsif tg_table_name = 'lagerbewegung' then
    -- Mit Wareneingang gehört die Buchung zum Einkauf, sonst ist sie eine Korrektur
    if n ->> 'wareneingang_id' is not null then
      if not public.darf('einkauf') then perform werkstatt_intern.recht_fehlt('einkauf'); end if;
    elsif not public.darf('lager') then perform werkstatt_intern.recht_fehlt('lager'); end if;
  end if;
  return new;
end $$;

do $$
declare r record; t text;
begin
  for r in select * from (values
      ('rechnungen', array['rechnung', 'rechnungsposition', 'zahlung', 'mahnung', 'datev_export'], 'insert or update or delete'),
      ('bank', array['bankumsatz'], 'insert or update or delete'),
      ('einkauf', array['bestellung', 'bestellposition', 'wareneingang', 'wareneingang_position', 'lieferant', 'lieferant_artikel'], 'insert or update or delete'),
      ('lager', array['inventur', 'inventur_position'], 'insert or update or delete'),
      ('preise', array['paket', 'paket_position', 'aktionstag'], 'insert or update or delete'),
      ('loeschen', array['auftrag_foto', 'dokument', 'auftrag_zeit'], 'delete'),
      ('einstellungen', array['firma', 'dokument_vorlage', 'hebebuehne', 'termin_leistung', 'betriebsruhe'], 'insert or update or delete')) x(recht, tabellen, wann) loop
    foreach t in array r.tabellen loop
      execute format('drop trigger if exists aa_recht on public.%I', t);
      execute format('create trigger aa_recht before %s on public.%I for each statement execute function trg_recht(%L)', r.wann, t, r.recht);
    end loop;
  end loop;
  foreach t in array array['artikel', 'kunde', 'lagerbewegung'] loop
    execute format('drop trigger if exists aa_recht_feld on public.%I', t);
    execute format('create trigger aa_recht_feld before insert or update on public.%I for each row execute function trg_recht_feld()', t);
  end loop;
end $$;

-- Diese Prüfung las Rechnungen mit den Rechten des Mitarbeiters und wäre ohne Rechnungsrecht ins Leere gelaufen
create or replace function werkstatt_intern.auftrag_berechnet(p_auftrag uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from rechnung r where r.auftrag_id = p_auftrag and r.status = 'festgeschrieben' and r.typ = 'rechnung'
                    and not exists (select 1 from rechnung s where s.storno_von_id = r.id and s.status = 'festgeschrieben'))
$$;

-- Bestehende Funktionen ergänzen, ohne sie hier zu wiederholen
do $$
declare x record; d text;
begin
  for x in select * from (values
      ('trg_auftrag_abrechnung', 'exists \(select 1 from rechnung r where r\.auftrag_id = old\.id.*?s\.status = ''festgeschrieben''\)\)', 'werkstatt_intern.auftrag_berechnet(old.id)', 'auftrag_berechnet'),
      ('rechnung_festschreiben', 'perform werkstatt_intern\.nur_freigeschaltet\(\);', 'perform werkstatt_intern.nur_freigeschaltet(); perform werkstatt_intern.recht_noetig(''rechnungen'');', 'recht_noetig'),
      ('assistent_abfrage', '\mcase p_art\M', 'if p_art in (''offene_posten'', ''umsatz'') then perform werkstatt_intern.recht_noetig(''rechnungen''); end if; case p_art', 'recht_noetig')) v(name, suche, ersatz, marke) loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace in ('public'::regnamespace, 'werkstatt_intern'::regnamespace) and p.proname = x.name;
    if position(x.marke in d) = 0 then
      if d !~ x.suche then raise exception '096: % hat einen unerwarteten Stand', x.name; end if;
      execute regexp_replace(d, x.suche, x.ersatz);
    end if;
  end loop;
end $$;

create or replace function public.zugang_rechte(p_user uuid, p_rechte text[]) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare neu text[]; z mitarbeiter_zugang;
begin
  perform werkstatt_intern.nur_chef();
  if p_rechte is null or not p_rechte <@ werkstatt_intern.alle_rechte() then raise exception 'Unbekanntes Recht.'; end if;
  if 'bank' = any(p_rechte) then p_rechte := p_rechte || 'rechnungen'::text; end if;   -- Zuordnen heißt: Zahlung auf eine Rechnung buchen
  select coalesce(array_agg(a.r order by a.nr), '{}') into neu from unnest(werkstatt_intern.alle_rechte()) with ordinality a(r, nr) where a.r = any(p_rechte);
  select * into z from mitarbeiter_zugang where user_id = p_user for update;
  if not found then raise exception 'Konto ist nicht freigeschaltet.'; end if;
  if z.rolle = 'chef' then raise exception 'Chefs haben immer alle Rechte. Bitte zuerst die Rolle auf Mitarbeiter ändern.'; end if;
  if z.rechte is distinct from neu then
    update mitarbeiter_zugang set rechte = neu where user_id = p_user;
    perform werkstatt_intern.ereignis('rechte', 'Rechte geändert: ' || coalesce(z.email, '?') || ' (' || coalesce(nullif(array_to_string(neu, ', '), ''), 'nur Werkstatt') || ')', false);
  end if;
  return public.zugang_liste();
end $$;

-- Antworten von 073 um die Rechte ergänzen
do $$
declare d text;
begin
  select pg_get_functiondef('public.zugang_ich()'::regprocedure) into d;
  if position('rechte' in d) = 0 then
    if position('''chef'', chef,' in d) = 0 then raise exception '096: zugang_ich hat einen unerwarteten Stand'; end if;
    execute replace(d, '''chef'', chef,', '''chef'', chef, ''rechte'', case when chef then to_jsonb(werkstatt_intern.alle_rechte()) else (select to_jsonb(rechte) from mitarbeiter_zugang where user_id = u) end,');
  end if;
  select pg_get_functiondef('public.zugang_liste()'::regprocedure) into d;
  if position('rechte' in d) = 0 then
    if position('''rolle'', z.rolle,' in d) = 0 then raise exception '096: zugang_liste hat einen unerwarteten Stand'; end if;
    execute replace(d, '''rolle'', z.rolle,', '''rolle'', z.rolle, ''rechte'', z.rechte,');
  end if;
end $$;

revoke all on function public.darf(text), public.zugang_rechte(uuid, text[]), trg_recht(), trg_recht_feld() from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$
declare t text;
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on function public.darf(text), public.zugang_rechte(uuid, text[]), trg_recht(), trg_recht_feld() from anon, service_role;
  grant execute on function public.darf(text), public.zugang_rechte(uuid, text[]), trg_recht(), trg_recht_feld() to authenticated;
  grant execute on function trg_recht(), trg_recht_feld() to service_role;
  grant execute on function werkstatt_intern.recht_fehlt(text), werkstatt_intern.recht_noetig(text), werkstatt_intern.auftrag_berechnet(uuid) to authenticated;   -- der Server-Zugang braucht sie nicht
  perform werkstatt_intern.nur_mitarbeiter_absichern();

  -- Lesen: Zeilenregeln zusätzlich zu „nur Mitarbeiter“; Auswertungen rechnen als Ansicht mit denselben Rechten
  foreach t in array array['rechnung', 'rechnungsposition', 'zahlung', 'mahnung', 'datev_export', 'bankumsatz'] loop
    execute format('drop policy if exists recht on public.%I', t);
    execute format('create policy recht on public.%I as restrictive for all to authenticated using ((select public.darf(%L)))', t, case t when 'bankumsatz' then 'bank' else 'rechnungen' end);
  end loop;
  drop policy if exists recht on public.rechnung_versand;
  create policy recht on public.rechnung_versand as restrictive for all to authenticated using (rechnung_id is null or (select public.darf('rechnungen')));

  if to_regclass('storage.objects') is not null then
    drop policy if exists belege_recht on storage.objects;
    create policy belege_recht on storage.objects as restrictive for all to authenticated
      using (bucket_id <> 'belege' or split_part(name, '/', 1) <> 'rechnungen' or (select public.darf('rechnungen')));
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
