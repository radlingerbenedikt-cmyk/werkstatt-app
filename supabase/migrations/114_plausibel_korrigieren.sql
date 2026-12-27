-- =====================================================================
--  114: Unmögliche Werte abweisen, Fehler korrigieren können
--   1. Grenzen für Pakete, Lieferanten, Wareneingang, Reifen und Kostengrenze; Datum in der Zukunft; Bankverbindung der Werkstatt.
--      Geprüft wird nur, was sich ändert: Alte Datensätze bleiben, wie sie sind, und lassen sich weiter bearbeiten.
--   2. Rückgabe eines Leihwagens berichtigen, solange sie nicht berechnet ist. Der alte Wert bleibt in der Notiz stehen.
--   3. Unbenutzte Stammdaten löschen. Sobald irgendetwas darauf verweist, wird abgelehnt.
--   4. Löschen nach DSGVO nennt bei einer Überzahlung den echten Grund.
--   5. Bankverbindung beim Lieferanten.
--  Mehrfach ausführbar. Benötigt 113.
-- =====================================================================
alter table lieferant add column if not exists iban text;
alter table lieferant add column if not exists bic text;
do $$ declare alt text; begin
  select pg_get_expr(conbin, conrelid) into alt from pg_constraint where conrelid = 'public.lieferant'::regclass and conname = 'eingaben_gueltig';
  if alt like '%iban%' then return; end if;
  if alt is not null then alter table lieferant drop constraint eingaben_gueltig; end if;
  execute format('alter table lieferant add constraint eingaben_gueltig check (%s length(iban) <= 40 and length(bic) <= 20) not valid', case when alt is null then '' else '(' || alt || ') and' end);
  begin
    alter table lieferant validate constraint eingaben_gueltig;
  exception when check_violation then raise warning 'In „lieferant“ stehen schon ungültige Werte. Neue werden abgewiesen, die alten bleiben stehen.';
  end;
end $$;

-- ---------- 1. Grenzen ----------
create or replace function werkstatt_intern.iban_ok(p text) returns boolean
language plpgsql immutable set search_path = public, pg_temp as $$
declare s text := upper(regexp_replace(coalesce(p, ''), '\s', '', 'g')); r int := 0; c text;
begin
  if s !~ '^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$' or (s like 'DE%' and s !~ '^DE\d{20}$') then return false; end if;
  foreach c in array string_to_array(substr(s, 5) || left(s, 4), null) loop
    r := case when c ~ '\d' then r * 10 + c::int else r * 100 + ascii(c) - 55 end % 97;
  end loop;
  return r = 1;
end $$;

create or replace function werkstatt_intern.trg_moeglich() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  n jsonb := to_jsonb(new); a jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  heute date := (now() at time zone 'Europe/Berlin')::date; g record;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  for g in select * from (values
      ('paket', 'festpreis_netto', 0, 1000000, 'Festpreis'), ('paket_position', 'menge', 0, 100000, 'Menge'),
      ('lieferant', 'skonto_prozent', 0, 50, 'Skonto (%)'), ('lieferant', 'skonto_tage', 0, 365, 'Skontotage'), ('lieferant', 'zahlungsziel_tage', 0, 365, 'Zahlungsziel (Tage)'),
      ('wareneingang', 'skonto_prozent', 0, 50, 'Skonto (%)'),
      ('reifeneinlagerung', 'profil_vl', 0, 20, 'Profil (mm)'), ('reifeneinlagerung', 'profil_vr', 0, 20, 'Profil (mm)'), ('reifeneinlagerung', 'profil_hl', 0, 20, 'Profil (mm)'),
      ('reifeneinlagerung', 'profil_hr', 0, 20, 'Profil (mm)'), ('reifeneinlagerung', 'preis_saison_netto', 0, 10000, 'Preis je Saison'),
      ('auftrag', 'kostengrenze', 0, 1000000, 'Kostengrenze'), ('unfall', 'selbstbeteiligung', 0, 100000, 'Selbstbeteiligung')) v(tabelle, feld, von, bis, name)
    where tabelle = tg_table_name loop
    if n -> g.feld is distinct from a -> g.feld and jsonb_typeof(n -> g.feld) = 'number' and (n ->> g.feld)::numeric not between g.von and g.bis then
      raise exception '% muss zwischen % und % liegen. Bitte die Eingabe prüfen.', g.name, g.von, replace(to_char(g.bis, 'FM999,999,990'), ',', '.');
    end if;
  end loop;
  for g in select * from (values
      ('unfall', 'unfall_am', 'Der Unfall'), ('leihvertrag', 'fahrer_geburtsdatum', 'Das Geburtsdatum'), ('datenschutz_vorgang', 'eingang_am', 'Der Eingang der Anfrage')) v(tabelle, feld, name)
    where tabelle = tg_table_name loop
    if n -> g.feld is distinct from a -> g.feld and n ->> g.feld is not null and isfinite((n ->> g.feld)::timestamptz) and (n ->> g.feld)::timestamptz > heute + 1 then
      raise exception '% liegt in der Zukunft. Bitte das Datum prüfen.', g.name;
    end if;
  end loop;
  if tg_table_name = 'lieferant' and coalesce(btrim(n ->> 'name'), '') = '' then raise exception 'Bitte einen Namen für den Lieferanten eintragen.'; end if;
  if tg_table_name in ('firma', 'lieferant') then
    if n -> 'iban' is distinct from a -> 'iban' and coalesce(btrim(n ->> 'iban'), '') <> '' and not werkstatt_intern.iban_ok(n ->> 'iban') then
      raise exception 'Die IBAN stimmt nicht. Bitte noch einmal vergleichen.';
    end if;
    if n -> 'bic' is distinct from a -> 'bic' and coalesce(btrim(n ->> 'bic'), '') <> '' and upper(regexp_replace(n ->> 'bic', '\s', '', 'g')) !~ '^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$' then
      raise exception 'Der BIC hat 8 oder 11 Zeichen, z. B. COBADEFFXXX.';
    end if;
  end if;
  if tg_table_name = 'firma' and n -> 'ust_id' is distinct from a -> 'ust_id' and upper(regexp_replace(coalesce(n ->> 'ust_id', ''), '\s', '', 'g')) like 'DE%'
     and upper(regexp_replace(n ->> 'ust_id', '\s', '', 'g')) !~ '^DE\d{9}$' then
    raise exception 'Die USt-IdNr. besteht aus DE und neun Ziffern.';
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['paket', 'paket_position', 'lieferant', 'wareneingang', 'reifeneinlagerung', 'auftrag', 'unfall', 'leihvertrag', 'datenschutz_vorgang', 'firma'] loop
    execute format('drop trigger if exists ad_moeglich on %I', t);
    execute format('create trigger ad_moeglich before insert or update on %I for each row execute function werkstatt_intern.trg_moeglich()', t);
  end loop;
end $$;

-- ---------- 2. Rückgabe berichtigen ----------
do $$ declare d text := pg_get_functiondef('public.trg_leihvertrag_pruefen()'::regprocedure); marke text := 'if old.status = ''ausgegeben'' then'; begin
  if position('114: Rückgabe' in d) > 0 then return; end if;
  if position(marke in d) = 0 then raise exception '114: Der Leihvertrag konnte nicht ergänzt werden (060 fehlt?)'; end if;
  execute overlay(d placing '-- 114: Rückgabe berichtigen, solange nicht berechnet
      if old.status = ''zurueck'' and new.status = ''zurueck'' and old.auftragsposition_id is null and new.auftragsposition_id is null then
        frei := frei || array[''rueckgabe_km'', ''rueckgabe_tank''];
      end if;
      ' || marke from position(marke in d) for length(marke));
end $$;

create or replace function werkstatt_intern.trg_rueckgabe_berichtigt() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if old.status <> 'zurueck' or new.status <> 'zurueck' or (new.rueckgabe_km, new.rueckgabe_tank) is not distinct from (old.rueckgabe_km, old.rueckgabe_tank) then return new; end if;
  if new.rueckgabe_km is null or new.rueckgabe_km < old.ausgabe_km then raise exception 'km-Stand bei Rückgabe muss mindestens % sein.', old.ausgabe_km; end if;
  new.notiz := concat_ws(E'\n', nullif(old.notiz, ''), format('Rückgabe berichtigt am %s von %s: vorher %s km, Tank %s/8',
    to_char(now() at time zone 'Europe/Berlin', 'DD.MM.YYYY HH24:MI'), app_benutzer(), old.rueckgabe_km, coalesce(old.rueckgabe_tank::text, '?')));
  -- Der Wagen bekommt den neuen Stand nur, wenn er seitdem nicht wieder unterwegs war
  update leihwagen set km_stand = new.rueckgabe_km, tank = new.rueckgabe_tank where id = new.leihwagen_id and km_stand = old.rueckgabe_km
    and not exists (select 1 from leihvertrag l where l.leihwagen_id = new.leihwagen_id and l.id <> new.id and l.ausgabe_am > old.rueckgabe_am);
  return new;
end $$;
drop trigger if exists ac_rueckgabe_berichtigt on leihvertrag;
create trigger ac_rueckgabe_berichtigt before update on leihvertrag for each row execute function werkstatt_intern.trg_rueckgabe_berichtigt();

-- ---------- 3. Unbenutztes löschen ----------
create or replace function public.unbenutzt_loeschen(p_art text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare r record; v_n bigint; v_recht text;
begin
  if (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role') = 'authenticated' and not public.ist_mitarbeiter() then
    raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet';
  end if;
  v_recht := case p_art when 'artikel' then 'lager' when 'inventur' then 'lager' when 'lieferant' then 'einkauf' when 'fahrzeug' then 'loeschen' when 'leihwagen' then 'loeschen' when 'aktionstag' then 'loeschen' end;
  if v_recht is null then raise exception 'Das lässt sich nicht löschen.'; end if;
  perform werkstatt_intern.recht_noetig('loeschen');
  perform werkstatt_intern.recht_noetig(v_recht);
  execute format('select count(*) from public.%I where id = $1', p_art) into v_n using p_id;
  if v_n = 0 then raise exception 'Der Eintrag ist schon gelöscht. Bitte die Seite neu laden.'; end if;
  if p_art = 'inventur' then
    if (select status from inventur where id = p_id for update) <> 'offen' then raise exception 'Eine gebuchte Zählung bleibt erhalten.'; end if;
    delete from inventur_position where inventur_id = p_id;
  end if;
  for r in select c.conrelid::regclass as tab, a.attname from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
            where c.contype = 'f' and c.confrelid = format('public.%I', p_art)::regclass and c.confdeltype <> 'c' loop
    execute format('select count(*) from %s where %I = $1', r.tab, r.attname) into v_n using p_id;
    if v_n > 0 then raise exception 'Das wird schon verwendet und bleibt deshalb erhalten. Du kannst es auf „inaktiv“ stellen.'; end if;
  end loop;
  execute format('delete from public.%I where id = $1', p_art) using p_id;
end $$;

-- ---------- 4. Löschen nach DSGVO: echter Grund ----------
do $$ declare d text := pg_get_functiondef('werkstatt_intern.kunde_hindernisse(uuid)'::regprocedure); marke text := 'from v_offene_posten o join rechnung r on r.id = o.id where r.kunde_id = p_kunde)'; begin
  if position('Überzahlte Rechnungen' in d) > 0 then return; end if;
  if position(marke in d) = 0 then raise exception '114: kunde_hindernisse konnte nicht ergänzt werden (067 fehlt?)'; end if;
  execute replace(d, marke, left(marke, -1) || ' and o.offen > 0),
    (select ''Überzahlte Rechnungen (Guthaben auszahlen oder Zahlung berichtigen): '' || string_agg(o.rechnungsnr, '', '' order by o.rechnungsnr) ' || left(marke, -1) || ' and o.offen < 0)');
end $$;

revoke all on function public.unbenutzt_loeschen(text, uuid) from public;
revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on function public.unbenutzt_loeschen(text, uuid) from anon;
  grant execute on function public.unbenutzt_loeschen(text, uuid) to authenticated;
  grant execute on function werkstatt_intern.iban_ok(text) to authenticated;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
