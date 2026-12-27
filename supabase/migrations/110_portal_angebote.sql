-- =====================================================================
--  110: Angebote im Kundenportal
--    1. angebot: was der Kunde gesehen und bestätigt hat, als fester Stand. Ändert die Werkstatt danach Positionen,
--       bleibt der Stand gleich, bis sie das Angebot neu ins Portal stellt.
--    2. Bestätigen oder ablehnen kann nur der Kunde über seinen Link. Die Antwort steht wie jede Zusatzarbeit unter
--       „Freigaben“: gleicher Nachweis, gleiche Bestätigung per E-Mail, gleiches Widerrufsrecht (068).
--    3. portal_lesen: Solange das Angebot nicht zugesagt ist, sieht der Kunde keinen laufenden Auftrag.
--  Benötigt 109. Mehrfach ausführbar.
-- =====================================================================
create table if not exists angebot (
  id            uuid primary key default gen_random_uuid(),
  auftrag_id    uuid not null references auftrag(id) on delete cascade,
  nr            text not null,
  status        text not null default 'offen' check (status in ('offen', 'bestaetigt', 'abgelehnt', 'zurueckgezogen')),
  positionen    jsonb not null check (jsonb_typeof(positionen) = 'array' and octet_length(positionen::text) <= 200000),
  klein         boolean not null default false,
  km_stand      int,
  netto         numeric(12,2) not null,
  brutto        numeric(12,2) not null check (brutto > 0),
  gueltig_bis   date not null,
  freigabe_id   uuid references freigabe(id),
  erstellt_am   timestamptz not null default now(),
  erstellt_von  text not null default app_benutzer(),
  constraint werte_gueltig check (isfinite(gueltig_bis) and isfinite(erstellt_am) and netto <> 'NaN' and brutto <> 'NaN'),
  constraint eingaben_gueltig check (length(nr) <= 60 and length(status) <= 100000 and length(erstellt_von) <= 100000 and gueltig_bis >= '1800-01-01' and gueltig_bis < '2200-01-01'
    and erstellt_am >= '1800-01-01' and erstellt_am < '2200-01-01')
);
create index if not exists angebot_auftrag_idx on angebot (auftrag_id, erstellt_am desc);
create unique index if not exists angebot_offen_uidx on angebot (auftrag_id) where status = 'offen';   -- immer nur eines zum Bestätigen
create index if not exists angebot_freigabe_idx on angebot (freigabe_id);
drop trigger if exists angebot_audit on angebot;
create trigger angebot_audit after insert or update or delete on angebot for each row execute function trg_audit();
drop trigger if exists aa_urheber on angebot;
create trigger aa_urheber before insert or update on angebot for each row execute function trg_urheber('erstellt_von');

-- Was im Portal stand, bleibt, wie es war
create or replace function trg_angebot_fest() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if old.status <> 'offen' or (to_jsonb(new) - 'status' - 'freigabe_id') is distinct from (to_jsonb(old) - 'status' - 'freigabe_id') then
    raise exception 'Ein Angebot im Kundenportal kann nicht geändert werden. Bitte neu ins Portal stellen.';
  end if;
  return new;
end $$;
drop trigger if exists angebot_fest on angebot;
create trigger angebot_fest before update on angebot for each row execute function trg_angebot_fest();

/* Werkstatt: jetzigen Stand der Positionen ins Portal stellen. Ein früheres offenes Angebot wird dabei zurückgezogen */
create or replace function public.angebot_ins_portal(p_auftrag uuid, p_tage int default 14) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare a auftrag; f firma; v_pos jsonb; v_netto numeric; v_brutto numeric; n angebot;
begin
  perform werkstatt_intern.nur_freigeschaltet();
  if p_tage is null or p_tage not between 1 and 90 then raise exception 'Ein Angebot kann 1 bis 90 Tage gelten.'; end if;
  select * into a from auftrag where id = p_auftrag for update;
  if not found then raise exception 'Auftrag nicht gefunden'; end if;
  if a.status <> 'angenommen' or a.angebot = 'zugesagt' then raise exception 'Das Angebot ist schon zugesagt oder der Auftrag läuft bereits. Zusatzarbeiten bitte als Freigabe anfragen.'; end if;
  select * into f from firma where id = 1;
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('pos', p.pos, 'bezeichnung', p.bezeichnung, 'menge', p.menge, 'einheit', p.einheit, 'einzelpreis_netto', p.einzelpreis_netto,
           'rabatt_prozent', p.rabatt_prozent, 'ust_satz', coalesce(p.ust_satz, f.standard_ust, 19), 'altteil_netto', p.altteil_netto, 'ust_art', p.ust_art)) order by p.pos)
    into v_pos from auftragsposition p where p.auftrag_id = a.id;
  if v_pos is null then raise exception 'Bitte zuerst Arbeit und Teile eintragen.'; end if;
  -- Steuer je Satz gerundet, genau wie auf der Rechnung
  select sum(g.netto), sum(g.netto + g.ust) into v_netto, v_brutto
    from (select sum(x.netto) as netto, round((sum(x.netto) + sum(x.altteil)) * x.satz / 100, 2) as ust
            from (select round(p.menge * p.einzelpreis_netto * (1 - p.rabatt_prozent / 100), 2) as netto,
                         case when coalesce(f.kleinunternehmer, false) then 0 else coalesce(p.ust_satz, f.standard_ust, 19) end as satz,
                         case when coalesce(f.kleinunternehmer, false) then 0 else coalesce(p.altteil_netto, 0) end as altteil,
                         case when coalesce(f.kleinunternehmer, false) then null else p.ust_art end as art
                    from auftragsposition p where p.auftrag_id = a.id) x group by x.satz, x.art) g;
  if v_brutto <= 0 then raise exception 'Das Angebot hat noch keinen Preis.'; end if;
  update angebot set status = 'zurueckgezogen' where auftrag_id = a.id and status = 'offen';
  insert into angebot (auftrag_id, nr, positionen, klein, km_stand, netto, brutto, gueltig_bis)
    values (a.id, 'AN-' || regexp_replace(a.auftragsnr, '^\D+', ''), v_pos, coalesce(f.kleinunternehmer, false), a.km_stand, v_netto, v_brutto, (now() at time zone 'Europe/Berlin')::date + p_tage)
    returning * into n;
  update auftrag set angebot = 'verschickt', angebot_am = now() where id = a.id;
  return jsonb_build_object('id', n.id, 'nr', n.nr, 'brutto', n.brutto, 'gueltig_bis', n.gueltig_bis);
end $$;

create or replace function public.angebot_zurueckziehen(p_auftrag uuid) returns boolean
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform werkstatt_intern.nur_freigeschaltet();
  perform 1 from auftrag where id = p_auftrag for update;
  update angebot set status = 'zurueckgezogen' where auftrag_id = p_auftrag and status = 'offen';
  if not found then return false; end if;
  update auftrag set angebot = 'offen', angebot_am = null where id = p_auftrag and angebot = 'verschickt';
  return true;
end $$;

/* Kunde: seine Angebote. Ohne Einkaufspreise und interne Notizen */
create or replace function public.portal_angebote(p_token uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'firma', (select to_jsonb(x) from (select f.name, f.strasse, f.plz, f.ort, f.telefon, f.email, f.web, f.geschaeftsfuehrer, f.handelsregister, f.steuernummer, f.ust_id, f.iban, f.bic, f.bank from firma f where f.id = 1) x),
    'kunde', jsonb_build_object('anrede', k.anrede, 'vorname', k.vorname, 'nachname', k.nachname, 'firmenname', k.firmenname, 'strasse', k.strasse, 'plz', k.plz, 'ort', k.ort, 'land', k.land, 'kundennr', k.kundennr),
    'angebote', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'nr', n.nr, 'positionen', n.positionen, 'klein', n.klein, 'km_stand', n.km_stand, 'netto', n.netto, 'brutto', n.brutto,
        'erstellt_am', n.erstellt_am, 'gueltig_bis', n.gueltig_bis, 'wunsch', a.kundenwunsch,
        'status', case when n.status <> 'offen' then n.status when a.angebot = 'zugesagt' or a.status <> 'angenommen' then 'erledigt' when n.gueltig_bis < (now() at time zone 'Europe/Berlin')::date then 'abgelaufen' else 'offen' end,
        'fahrzeug', case when fz.id is not null then jsonb_build_object('kennzeichen', fz.kennzeichen, 'marke', fz.marke, 'modell', fz.modell, 'fin', fz.fin) end,
        'entschieden_am', fr.entschieden_am, 'freigabe', case when fr.status = 'freigegeben' then fr.token end) order by n.erstellt_am desc)
      from angebot n join auftrag a on a.id = n.auftrag_id left join fahrzeug fz on fz.id = a.fahrzeug_id left join freigabe fr on fr.id = n.freigabe_id
     where a.kunde_id = k.id and n.status <> 'zurueckgezogen' and a.status <> 'storniert' and n.erstellt_am > now() - interval '12 months'), '[]'),
    'widerruf', (select f.widerruf_online from firma f where f.id = 1) and k.typ = 'privat',
    'hat_email', nullif(btrim(k.email), '') is not null)
  from kunde k where (k.portal_token = p_token and k.portal_bis > now()) and k.aktiv
$$;

/* Kunde: bestätigen oder ablehnen. p_brutto ist der Preis, der auf seinem Bildschirm stand */
create or replace function public.portal_angebot_entscheiden(p_token uuid, p_angebot uuid, p_ok boolean, p_name text, p_brutto numeric, p_sofort boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare n angebot; a auftrag; fr freigabe; v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); v_text text; v_satz numeric;
begin
  if p_ok is null then raise exception 'Bitte bestätigen oder ablehnen.'; end if;
  if length(v_name) not between 2 and 100 then raise exception 'Bitte Ihren Namen eingeben.'; end if;
  -- erst der Auftrag, dann das Angebot: gleiche Reihenfolge wie beim Einstellen
  select u.* into a from auftrag u join angebot x on x.auftrag_id = u.id join kunde k on k.id = u.kunde_id
   where x.id = p_angebot and (k.portal_token = p_token and k.portal_bis > now()) and k.aktiv for update of u;
  if not found then raise exception 'Angebot nicht gefunden'; end if;
  select * into n from angebot where id = p_angebot for update;
  if n.status = 'zurueckgezogen' then raise exception 'Dieses Angebot wurde inzwischen geändert. Bitte laden Sie die Seite neu.'; end if;
  if n.status <> 'offen' then raise exception 'Dieses Angebot haben Sie schon beantwortet.'; end if;
  if a.status <> 'angenommen' or a.angebot is distinct from 'verschickt' then raise exception 'Dieses Angebot ist schon erledigt. Bei Fragen rufen Sie uns bitte an.'; end if;
  if n.gueltig_bis < (now() at time zone 'Europe/Berlin')::date then raise exception 'Dieses Angebot ist abgelaufen. Bitte rufen Sie uns an.'; end if;
  if p_ok and p_brutto is distinct from n.brutto then raise exception 'Der Preis hat sich geändert. Bitte laden Sie die Seite neu.'; end if;

  v_text := left('Angebot ' || n.nr || ': ' || (select string_agg(btrim(x ->> 'bezeichnung'), ', ' order by (x ->> 'pos')::int) from jsonb_array_elements(n.positionen) x), 1000);
  v_satz := case when n.netto > 0 then round((n.brutto / n.netto - 1) * 100, 2) else 0 end;
  insert into freigabe (auftrag_id, text, betrag_netto, ust_satz) values (a.id, v_text, greatest(n.netto, 0), v_satz) returning * into fr;
  update freigabe set status = case when p_ok then 'freigegeben' else 'abgelehnt' end, entschieden_am = now(), entschieden_von = v_name where id = fr.id;
  if p_ok then
    update freigabe_vertrag set sofort_beginn = coalesce(p_sofort, false) where freigabe_id = fr.id;
    update auftrag set angebot = 'zugesagt', angebot_am = now() where id = a.id;
  end if;
  update angebot set status = case when p_ok then 'bestaetigt' else 'abgelehnt' end, freigabe_id = fr.id where id = n.id;
  return jsonb_build_object('freigabe', case when p_ok then fr.token end, 'vertrag', case when p_ok then freigabe_vertrag_lesen(fr.token) end);
end $$;

-- Kein laufender Auftrag im Portal, solange der Kunde das Angebot nicht zugesagt hat. Auf den Cent derselbe Preis in der Auftragsbestätigung
do $$
declare d text; neu text;
begin
  d := pg_get_functiondef('public.portal_lesen(uuid)'::regprocedure);
  if d !~ 'verschickt' then
    neu := replace(d, $x$a.status in ('angenommen', 'in_arbeit', 'fertig')$x$, $x$a.status in ('angenommen', 'in_arbeit', 'fertig') and not (a.status = 'angenommen' and coalesce(a.angebot, '') in ('offen', 'verschickt'))$x$);
    if neu = d then raise exception '110: portal_lesen hat eine unerwartete Fassung'; end if;
    execute neu;
  end if;
  d := pg_get_functiondef('public.bestaetigung_holen(text,uuid)'::regprocedure);
  if d !~ 'from angebot' then
    neu := replace(d, $x$'brutto', round(fr.betrag_netto * (1 + fr.ust_satz / 100), 2)$x$, $x$'brutto', coalesce((select x.brutto from angebot x where x.freigabe_id = fr.id), round(fr.betrag_netto * (1 + fr.ust_satz / 100), 2))$x$);
    if neu = d then raise exception '110: bestaetigung_holen hat eine unerwartete Fassung'; end if;
    execute neu;
  end if;
end $$;

revoke all on function trg_angebot_fest(), public.angebot_ins_portal(uuid, int), public.angebot_zurueckziehen(uuid), public.portal_angebote(uuid), public.portal_angebot_entscheiden(uuid, uuid, boolean, text, numeric, boolean) from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  alter table angebot enable row level security;
  revoke all on angebot from anon, authenticated;
  drop policy if exists angebot_angemeldet on angebot;
  create policy angebot_angemeldet on angebot for select to authenticated using (true);   -- dazu gilt „nur_mitarbeiter“; geschrieben wird nur über die Funktionen
  grant select on angebot to authenticated;
  grant all on angebot to service_role;
  revoke all on function trg_angebot_fest(), public.angebot_ins_portal(uuid, int), public.angebot_zurueckziehen(uuid) from anon, authenticated, service_role;
  grant execute on function public.angebot_ins_portal(uuid, int), public.angebot_zurueckziehen(uuid) to authenticated;
  grant execute on function public.portal_angebote(uuid), public.portal_angebot_entscheiden(uuid, uuid, boolean, text, numeric, boolean) to anon, authenticated, service_role;
  perform werkstatt_intern.nur_mitarbeiter_absichern();
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
