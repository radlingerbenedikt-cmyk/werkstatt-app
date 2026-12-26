-- =====================================================================
--  105: Chats löschen und Einwilligung im Kundenportal
--    Ein Chat wird ganz gelöscht: Texte, Bilder, die Vorschau in den Meldungen und Kopien im Änderungsprotokoll.
--    Übrig bleibt nur ein Vermerk ohne Inhalt: wer, wann, wie viele. Geht nur ausdrücklich, mit Grund und mit dem Recht „Löschen“.
--    Im Portal kreuzt der Kunde selbst an, ob er Werbung möchte, und nimmt es dort ebenso leicht zurück (Art. 7 Abs. 3 DSGVO).
--    Beim Einspielen wird nichts gelöscht. Mehrfach ausführbar.
-- =====================================================================

/* Genau eins angeben: p_kunde (Kunden-Chat), p_auftrag (Team-Chat am Auftrag) oder p_allgemein (Team-Chat ohne Auftrag) */
create or replace function public.chat_loeschen(p_grund text, p_kunde uuid default null, p_auftrag uuid default null, p_allgemein boolean default false) returns int
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare ids uuid[]; n int; ziel text; was text;
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    if not public.ist_mitarbeiter() then raise exception using errcode = '42501', message = 'Konto nicht freigeschaltet'; end if;
    if not public.darf('loeschen') then perform werkstatt_intern.recht_fehlt('loeschen'); end if;
  end if;
  if length(btrim(coalesce(p_grund, ''))) not between 3 and 300 then raise exception 'Bitte einen kurzen Grund angeben.'; end if;
  if (p_kunde is not null)::int + (p_auftrag is not null)::int + coalesce(p_allgemein, false)::int <> 1 then raise exception 'Bitte genau einen Chat wählen.'; end if;
  perform werkstatt_intern.trigger_schalten(false);     -- sperrt die Tabellen bis zum Ende, danach zählt die Liste
  select coalesce(array_agg(id), '{}') into ids from nachricht
   where case when p_kunde is not null then kanal = 'kunde' and kunde_id = p_kunde
              when p_auftrag is not null then kanal = 'team' and auftrag_id = p_auftrag
              else kanal = 'team' and auftrag_id is null end;
  n := cardinality(ids);
  if n > 0 then
    -- Meldungen zeigen die ersten 140 Zeichen
    ziel := case when p_kunde is not null then '#/chat?kunde=' || p_kunde when p_auftrag is not null then '#/chat?team=' || p_auftrag else '#/chat?team=allgemein' end;
    delete from meldung where link = ziel and art in ('chat', 'team');
    perform werkstatt_intern.protokoll_leeren('nachricht', ids::text[], array['text', 'bild', 'autor']);
    delete from nachricht where id = any(ids);
  end if;
  perform werkstatt_intern.trigger_schalten(true);
  if n = 0 then return 0; end if;
  was := case when p_kunde is not null then 'Kunden-Chat' when p_auftrag is not null then 'Team-Chat zu einem Auftrag' else 'Allgemeiner Team-Chat' end;
  insert into datenschutz_vorgang (art, kunde_id, betreff, notiz, status, ergebnis)
  values ('aufraeumen', p_kunde, was || ' gelöscht', 'Grund: ' || btrim(p_grund), 'erledigt', n || case n when 1 then ' Nachricht' else ' Nachrichten' end || ' endgültig gelöscht');
  return n;
end $$;

create or replace function public.portal_einwilligungen(p_token uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'werbung_email', (select min(e.erteilt_am) from einwilligung e where e.kunde_id = k.id and e.zweck = 'werbung_email' and e.widerrufen_am is null),
    'werbung_telefon', (select min(e.erteilt_am) from einwilligung e where e.kunde_id = k.id and e.zweck = 'werbung_telefon' and e.widerrufen_am is null))
  from kunde k where k.portal_token = p_token and k.portal_bis > now() and k.aktiv
$$;

/* p_text: der Satz, den der Kunde angekreuzt hat. Er gehört zum Nachweis */
create or replace function public.portal_einwilligung(p_token uuid, p_zweck text, p_an boolean, p_text text default null) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare k uuid;
begin
  select id into k from kunde where portal_token = p_token and portal_bis > now() and aktiv and anonymisiert_am is null for no key update;
  if not found then raise exception 'Link ungültig'; end if;
  if p_zweck is null or p_zweck not in ('werbung_email', 'werbung_telefon') or p_an is null then raise exception 'Unbekannte Einwilligung'; end if;
  if p_an then
    if length(btrim(coalesce(p_text, ''))) not between 10 and 240 then raise exception 'Der Text der Einwilligung fehlt.'; end if;
    if (select count(*) from einwilligung where kunde_id = k and erteilt_am > now() - interval '1 day') >= 10 then raise exception 'Heute wurde das schon oft geändert. Bitte morgen wieder oder die Werkstatt anrufen.'; end if;
    insert into einwilligung (kunde_id, zweck, quelle, erstellt_von) values (k, p_zweck, 'Im Kundenportal angekreuzt: „' || btrim(p_text) || '“', 'Kunde (Portal)')
    on conflict (kunde_id, zweck) where widerrufen_am is null do nothing;
  else
    update einwilligung set widerrufen_am = now() where kunde_id = k and zweck = p_zweck and widerrufen_am is null;
  end if;
  return public.portal_einwilligungen(p_token);
end $$;

revoke all on function public.chat_loeschen(text, uuid, uuid, boolean), public.portal_einwilligungen(uuid), public.portal_einwilligung(uuid, text, boolean, text) from public;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then return; end if;   -- Browser-Demo
  revoke all on function public.chat_loeschen(text, uuid, uuid, boolean) from anon, service_role;
  grant execute on function public.chat_loeschen(text, uuid, uuid, boolean) to authenticated;
  revoke all on function public.portal_einwilligungen(uuid), public.portal_einwilligung(uuid, text, boolean, text) from service_role;
  grant execute on function public.portal_einwilligungen(uuid), public.portal_einwilligung(uuid, text, boolean, text) to anon, authenticated;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then perform pg_notify('pgrst', 'reload schema'); end if;
end $$;
