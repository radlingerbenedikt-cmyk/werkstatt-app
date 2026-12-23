-- =====================================================================
--  094: Ein Gerät mit altem Stand kann nichts überschreiben
--   1. Bankumsatz: Eine gebuchte Zuordnung verschwindet nur über „Zuordnung aufheben“ (mit Gegenbuchung).
--      Zwei Umsätze gleichzeitig auf dieselbe Rechnung: Der zweite wird abgelehnt.
--   2. Terminanfrage, Beleg im Posteingang, Bestellung: Erledigtes bleibt erledigt.
--   3. Wird der Entwurf eines Wareneingangs gelöscht, steht sein Beleg wieder unter „Neu“ (bisher ging das Löschen nicht).
--   4. Fertig, storniert oder abgerechnet: Die Arbeitszeit-Uhr hält in derselben Transaktion an.
--   5. Wer seine Uhr startet, hält nur die eigene laufende Uhr an, nicht mehr die der Kollegen.
--  Benötigt 093. Mehrfach ausführbar.
-- =====================================================================
create or replace function werkstatt_intern.trg_stand_bankumsatz() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare neu boolean := new.status = 'zugeordnet' and old.status <> 'zugeordnet';
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if old.status = 'zugeordnet' and (new.status, new.rechnung_id, new.zahlung_id, new.wareneingang_id) is distinct from (old.status, old.rechnung_id, old.zahlung_id, old.wareneingang_id) then
    if new.status <> 'offen' or new.rechnung_id is not null or new.zahlung_id is not null or new.wareneingang_id is not null
       or (old.zahlung_id is not null and not exists (select 1 from zahlung z join zahlung g on g.rechnung_id = z.rechnung_id and g.betrag = -z.betrag and g.erstellt_am = now() where z.id = old.zahlung_id)) then
      raise exception 'Dieser Umsatz ist inzwischen einer Rechnung zugeordnet. Bitte die Seite neu laden und bei Bedarf „Zuordnung aufheben“ benutzen.';
    end if;
  end if;
  if neu and new.rechnung_id is not null then
    perform pg_advisory_xact_lock(hashtext('zahlung'), hashtext(new.rechnung_id::text));   -- dieselbe Sperre wie in 086
    if (select sum(z.betrag) > max(r.summe_brutto) + 0.01 from zahlung z join rechnung r on r.id = z.rechnung_id where r.id = new.rechnung_id) then
      raise exception 'Die Rechnung wurde gerade schon bezahlt gebucht. Bitte die Seite neu laden.';
    end if;
  end if;
  if neu and new.wareneingang_id is not null then
    perform pg_advisory_xact_lock(hashtext('lieferant_bezahlt'), hashtext(new.wareneingang_id::text));
    if exists (select 1 from bankumsatz b where b.wareneingang_id = new.wareneingang_id and b.status = 'zugeordnet' and b.id <> new.id) then
      raise exception 'Diese Lieferantenrechnung ist bereits als bezahlt zugeordnet.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists ad_stand on bankumsatz;
create trigger ad_stand before update on bankumsatz for each row execute function werkstatt_intern.trg_stand_bankumsatz();

create or replace function werkstatt_intern.trg_stand() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') or new.status = old.status then return new; end if;
  if tg_table_name = 'termin_anfrage' and old.status <> 'neu' then
    raise exception 'Diese Anfrage wurde inzwischen schon %. Bitte die Seite neu laden.', case old.status when 'bestaetigt' then 'bestätigt' else 'abgelehnt' end;
  elsif tg_table_name = 'bestellung' and old.status in ('geliefert', 'storniert') then
    raise exception 'Diese Bestellung ist inzwischen %. Bitte die Seite neu laden.', old.status;
  elsif tg_table_name = 'posteingang' and old.status = 'importiert'
    and not (new.status = 'neu' and to_jsonb(new) ->> 'wareneingang_id' is null
             and not exists (select 1 from wareneingang w where w.id = (to_jsonb(old) ->> 'wareneingang_id')::uuid and w.status <> 'entwurf')) then
    raise exception 'Dieser Beleg wurde inzwischen übernommen. Bitte die Seite neu laden.';
  end if;
  return new;
end $$;
do $$ declare t text;
begin
  foreach t in array array['termin_anfrage', 'bestellung', 'posteingang'] loop
    execute format('drop trigger if exists ad_stand on %I', t);
    execute format('create trigger ad_stand before update on %I for each row execute function werkstatt_intern.trg_stand()', t);
  end loop;
end $$;

create or replace function werkstatt_intern.trg_beleg_freigeben() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  -- Mit Notiz, damit ihn das automatische Einordnen nicht sofort wieder anlegt
  if old.status = 'entwurf' then
    update posteingang set status = 'neu', wareneingang_id = null, notiz = 'Entwurf gelöscht' where wareneingang_id = old.id;
  end if;
  return old;
end $$;
drop trigger if exists zz_beleg_freigeben on wareneingang;
create trigger zz_beleg_freigeben before delete on wareneingang for each row execute function werkstatt_intern.trg_beleg_freigeben();

create or replace function werkstatt_intern.trg_uhr_anhalten() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.status <> old.status and new.status in ('fertig', 'storniert', 'abgerechnet') then
    -- Ohne Netz fertig gemeldet: Zeitpunkt vom Handy (fertig_am), nicht der Zeitpunkt der Übertragung
    update auftrag_zeit set ende = greatest(least(case when new.fertig_am is distinct from old.fertig_am then new.fertig_am end, now()), start + interval '1 minute')
     where auftrag_id = new.id and ende is null;
  end if;
  return new;
end $$;
drop trigger if exists zz_uhr_anhalten on auftrag;
create trigger zz_uhr_anhalten before update on auftrag for each row execute function werkstatt_intern.trg_uhr_anhalten();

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
  update auftrag_zeit set ende = greatest(v_t, start + interval '1 minute') where ende is null and auftrag_id <> p_auftrag and erfasst_von = app_benutzer();
  insert into auftrag_zeit (auftrag_id, start) values (p_auftrag, v_t) returning * into v;
  return v;
end $$;

revoke all on all functions in schema werkstatt_intern from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
